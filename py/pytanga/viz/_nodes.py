# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Scene-graph node classes for the Tanga 3D viewer.

Node hierarchy:

- :class:`Transform` — canonical TRS (translation + Euler-``"XYZ"`` rotation +
  scale) with a derived 4×4 matrix and mutators; defined in
  :mod:`pytanga.geometry.transform` and re-exported here.
- :class:`VizNode` — base node (id/name/layer/kind/visible) with aspect-dirty
  tracking.
- :class:`VizSceneObject` — scene-layer node carrying an entity, a resolved
  style, a :class:`Transform`, and a parent/child graph.
- :class:`VizOverlayObject` — overlay-layer node (label/annotation/title)
  carrying a ``position`` anchor, an optional ``attach_to`` scene-node
  reference, and a resolved style — **no** :class:`Transform`.
- :class:`VizGroup` — a :class:`VizSceneObject` container with no
  entity/style, ``kind == "VizGroup"``.
"""

from __future__ import annotations

from copy import copy
from typing import Any, cast

import numpy as np

from pytanga.geometry.transform import Transform

from ._decompose import (
    DEFAULT_DIFF_EPSILON,
    _entity_decompose,
    is_placement_entity,
    shapes_differ,
    transforms_differ,
)
from . import _transforms as _T
from ._ids import generate_id
from ._style_dict import StylesMap, _merge_style
from ._types import (
    TransformInput,
    TransformRotation,
    Triple,
    Vec3,
    _as_vec3,
)
from pytanga.geometry.matrix import MatrixProvider


def _assign_style_field(style: Any, key: str, value: Any) -> Any:
    """Return a copy of *style* with ``style[key]``/``style.key`` set to *value*.

    Handles dict- and instance-backed resolved styles uniformly.
    """
    if isinstance(style, dict):
        result = copy(style)
        result[key] = value
        return result
    if style is not None and hasattr(style, key):
        result = copy(style)
        setattr(result, key, value)
        return result
    return style


def _merge_style_into(base: Any, override: Any) -> Any:
    """Merge a style override (instance or dict) onto *base* (non-``None``).

    Returns a new resolved style.  ``base`` may be ``None``, a style instance,
    or a dict.
    """
    if override is None:
        return base
    if isinstance(override, dict):
        if base is None:
            return copy(override)
        if isinstance(base, dict):
            result = copy(base)
            for key, value in override.items():
                if value is not None:
                    result[key] = value
            return result
        result = copy(base)
        for key, value in override.items():
            if value is not None and hasattr(result, key):
                setattr(result, key, value)
        return result
    # override is a style instance
    if base is None:
        return copy(override)
    if isinstance(base, dict):
        result = copy(base)
        if hasattr(override, "to_dict"):
            override_items = override.to_dict().items()
        else:
            override_items = getattr(override, "__dict__", {}).items()
        for key, value in override_items:
            if value is not None:
                result[key] = value
        return result
    return _merge_style(base, override, deep=True)


def _style_to_dict(style: Any) -> dict[str, Any]:
    """Return *style* as a plain dict (from an instance, a dict, or ``None``)."""
    if style is None:
        return {}
    if isinstance(style, dict):
        return dict(style)
    if hasattr(style, "to_dict"):
        return dict(style.to_dict())
    return dict(getattr(style, "__dict__", {}))


def _coerce_transform_matrix(obj: Any) -> np.ndarray:
    """Return the 4×4 matrix for a transform argument.

    Accepts anything satisfying :class:`MatrixProvider` (a ``Transform``,
    ``Matrix``, or ``CoordinateFrame``), a raw multivector (analyzed to an
    operator), or a GA operator dataclass (``Rotor``/``GeneralRotor``/``Motor``/
    ``Translator``/``Dilator``).
    """
    if isinstance(obj, MatrixProvider):
        return obj.to_matrix()
    from pytanga.algebra import MV

    if isinstance(obj, MV):
        from pytanga.geometry import analyze_operator

        op = analyze_operator(obj)
        if op is None:
            raise TypeError(f"Could not analyze multivector as an operator: {obj!r}")
        return _T.operator_to_matrix(cast("_T.TransformOperator", op))
    # Anything left is expected to be one of the transform operator dataclasses;
    # ``operator_to_matrix`` raises for anything else.
    return _T.operator_to_matrix(cast("_T.TransformOperator", obj))


def _normalize_visible_in(visible_in: Any) -> set[str] | None:
    """Validate a ``visible_in`` scope to a set of non-empty strings (or ``None``)."""
    if visible_in is None:
        return None
    result: set[str] = set()
    for view_id in visible_in:
        if not isinstance(view_id, str) or not view_id:
            raise ValueError(
                f"visible_in entries must be non-empty strings, got {view_id!r}"
            )
        result.add(view_id)
    return result or None


class VizNode:
    """Base scene-graph node with aspect-dirty tracking."""

    def __init__(
        self,
        id: str,
        *,
        name: str = "",
        layer: str = "scene",
        kind: str = "",
        visible: bool = True,
    ) -> None:
        self.id: str = id
        self.name: str = name
        self.layer: str = layer
        self.kind: str = kind
        self.visible: bool = visible
        self._dirty_aspects: set[str] = {"full"}

    # ── Aspect tracking ─────────────────────────────────────

    def mark(self, kind: str = "full") -> None:
        """Set a dirty aspect.  ``"full"`` clears the other aspects.

        A sub-aspect patch (``transform`` / ``style`` / ``content``) is only
        meaningful once the client already has the node, so a pending ``full``
        flag dominates: marking a sub-aspect must never downgrade ``full``.
        """
        if kind == "full":
            self._dirty_aspects = {"full"}
        elif "full" not in self._dirty_aspects:
            self._dirty_aspects.add(kind)

    def dirty_for(self, aspect: str) -> bool:
        """Return whether *aspect* is dirty."""
        return aspect in self._dirty_aspects

    def consume_dirty(self) -> set[str]:
        """Return and clear the dirty aspects."""
        dirty = set(self._dirty_aspects)
        self._dirty_aspects.clear()
        return dirty

    def serialize(self) -> dict[str, Any]:
        """Serialize the base node fields."""
        return {
            "id": self.id,
            "layer": self.layer,
            "kind": self.kind,
            "visible": self.visible,
        }

    def patch(self, aspect: str) -> dict[str, Any]:
        """Return an aspect-scoped patch dict for this node.

        Implemented by the concrete node kinds: :class:`VizSceneObject` serves
        the scene aspects (``full`` / ``style`` / ``transform`` / ``content``),
        :class:`VizOverlayObject` the overlay ones.
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not implement aspect patches"
        )

    # ── Resolved style (shared by scene and overlay nodes) ──

    #: Resolved style — a ``VizStyle`` instance or a plain dict, or ``None``
    #: when the node is rendered with the client-side defaults.
    style: Any

    def set_style(self, style: Any) -> None:
        """Merge non-``None`` style fields (marks ``style``)."""
        self.style = _merge_style_into(self.style, style)
        self.mark("style")

    def set_color(self, color: Any) -> None:
        """Set the resolved style color (marks ``style``)."""
        self.style = _assign_style_field(self.style, "color", color)
        self.mark("style")

    def set_opacity(self, opacity: float) -> None:
        """Set the resolved style opacity (marks ``style``)."""
        self.style = _assign_style_field(self.style, "opacity", opacity)
        self.mark("style")

    def set_visible(self, visible: bool) -> None:
        """Set the node's visibility (marks ``visible``)."""
        self.visible = bool(visible)
        self.mark("visible")


class VizSceneObject(VizNode):
    """Scene-layer node: entity + resolved style + transform + parent/child."""

    def __init__(
        self,
        id: str | None = None,
        entity: Any = None,
        style: Any = None,
        *,
        name: str = "",
        kind: str | None = None,
        transform: Transform | None = None,
        parent: "VizSceneObject | None" = None,
        visible: bool = True,
        props: dict[str, Any] | None = None,
        styles_map: StylesMap | None = None,
        epsilon: float = DEFAULT_DIFF_EPSILON,
        visible_in: set[str] | None = None,
    ) -> None:
        super().__init__(
            id or generate_id(),
            name=name,
            layer="scene",
            kind=kind
            if kind is not None
            else (type(entity).__name__ if entity is not None else ""),
            visible=visible,
        )
        self.entity: Any = entity
        self.style: Any = style
        # Derive the per-entity placement transform from the entity (unless an
        # explicit transform was supplied); shape params are cached for the
        # shape-vs-placement diff in ``set_entity``.
        if transform is not None:
            self.transform: Transform = transform
            self._entity_shape: dict[str, Any] = {}
        elif entity is not None:
            derived, shape = _entity_decompose(entity)
            self.transform = derived
            self._entity_shape = shape
        else:
            self.transform = Transform()
            self._entity_shape = {}
        self.entity_epsilon: float = epsilon
        self.parent: VizSceneObject | None = None
        self.children: list[VizSceneObject] = []
        self._props: dict[str, Any] = dict(props) if props else {}
        self._styles_map: StylesMap | None = styles_map
        self.visible_in: set[str] | None = _normalize_visible_in(visible_in)
        # Per-group style overrides, keyed by the caller-owned group key.
        self.group_styles: dict[str, dict[str, Any]] = {}
        # Per-key deltas since the last ``group_style`` patch (None = cleared).
        self._pending_group_styles: dict[str, dict[str, Any] | None] = {}
        if parent is not None:
            parent.add_child(self)

    # ── Parent/child graph ──────────────────────────────────

    def add_child(self, node: "VizSceneObject") -> None:
        """Attach *node* as a child (re-parenting if needed)."""
        if node.parent is not None and node.parent is not self:
            node.parent.remove_child(node)
        node.parent = self
        if node not in self.children:
            self.children.append(node)

    def remove_child(self, node: "VizSceneObject") -> None:
        """Detach *node* from this parent."""
        if node in self.children:
            self.children.remove(node)
        node.parent = None

    def world_matrix(self) -> np.ndarray:
        """Return this node's world transform matrix (parent chain composed)."""
        m = self.transform.matrix()
        if self.parent is not None:
            m = self.parent.world_matrix() @ m
        return m

    # ── Serialization / patches ─────────────────────────────

    def _serialize_content(
        self,
        *,
        styles_map: StylesMap | None = None,
        props: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Return the "leaf" dict: ``kind`` + geometry + resolved style.

        Excludes the node-level fields (``id``/``layer``/``parent_id``/
        ``transform``/``visible``).  Used by ``serialize()`` and the
        ``content`` aspect patch.
        """
        from .serializer import _dispatch_entity

        sm = styles_map if styles_map is not None else self._styles_map
        p = dict(props) if props is not None else dict(self._props)
        leaf = _dispatch_entity(self.entity, self.kind, p, sm)

        # The node's resolved style is authoritative for the style block and
        # its top-level color/opacity mirrors (frontend ``styleParam()``).
        resolved = _style_to_dict(self.style)
        if resolved:
            leaf["style"] = resolved
            if "color" in resolved:
                leaf["color"] = resolved["color"]
            if "opacity" in resolved:
                leaf["opacity"] = resolved["opacity"]
            # Entity-derived geometry params (e.g. ``extent``) that
            # ``_dispatch_entity`` mirrored into the leaf's own style must not
            # be shadowed by the node's canonical style defaults.  ``length``
            # is intentionally NOT mirrored: it is a content field whose ``0``
            # sentinel tells the frontend to fall back to the style default.
            for key in ("extent",):
                if key in leaf:
                    leaf["style"][key] = leaf[key]
        return leaf

    def serialize(
        self,
        *,
        styles_map: StylesMap | None = None,
        props: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Serialize the full node (geometry + resolved style + transform)."""
        result: dict[str, Any] = {
            "id": self.id,
            "layer": "scene",
            "kind": self.kind,
            "parent_id": self.parent.id if self.parent is not None else None,
            "transform": self.transform.to_dict(),
            "visible": self.visible,
        }
        if self.visible_in:
            result["visible_in"] = sorted(self.visible_in)
        if self.group_styles:
            result["group_styles"] = {
                key: dict(style) for key, style in self.group_styles.items()
            }
        result.update(self._serialize_content(styles_map=styles_map, props=props))
        return result

    def patch(self, aspect: str) -> dict[str, Any]:
        """Return an aspect-scoped patch dict for this node."""
        if aspect == "full":
            return {"id": self.id, "aspect": "full", "value": self.serialize()}
        if aspect == "style":
            return {
                "id": self.id,
                "aspect": "style",
                "value": {"style": _style_to_dict(self.style)},
            }
        if aspect == "transform":
            return {
                "id": self.id,
                "aspect": "transform",
                "value": self.transform.to_dict(),
            }
        if aspect == "content":
            return {
                "id": self.id,
                "aspect": "content",
                "value": self._serialize_content(),
            }
        if aspect == "visible":
            return {
                "id": self.id,
                "aspect": "visible",
                "value": {"visible": self.visible},
            }
        if aspect == "group_style":
            pending = dict(self._pending_group_styles)
            self._pending_group_styles.clear()
            return {
                "id": self.id,
                "aspect": "group_style",
                "value": {"styles": pending},
            }
        raise ValueError(f"Unsupported aspect {aspect!r} for scene node {self.kind}")

    # ── Entity / style setters (aspect-correct) ─────────────

    def set_entity(self, entity: Any, *, epsilon: float | None = None) -> None:
        """Replace the geometry entity, diffing placement vs shape.

        Re-derives the per-entity placement transform and diffs it against the
        previous placement/shape (within a settable epsilon): marks ``transform``
        when placement moved, ``content`` when shape changed, ``full`` on a kind
        change, and both aspects when both changed.  Out-of-scope kinds (no
        placement) rebuild content on any change.
        """
        eps = self.entity_epsilon if epsilon is None else epsilon
        old_kind = self.kind
        new_kind = type(entity).__name__
        new_transform, new_shape = _entity_decompose(entity)

        self.entity = entity
        self.kind = new_kind

        if new_kind != old_kind:
            self.transform = new_transform
            self._entity_shape = new_shape
            self.mark("full")
            return

        if not is_placement_entity(entity):
            # Out of scope: no placement to diff — always rebuild content.
            self._entity_shape = {}
            self.mark("content")
            return

        placement_changed = transforms_differ(self.transform, new_transform, eps)
        shape_changed = shapes_differ(
            getattr(self, "_entity_shape", {}), new_shape, eps
        )

        if placement_changed:
            self.transform = new_transform
        self._entity_shape = new_shape

        if placement_changed:
            self.mark("transform")
        if shape_changed:
            self.mark("content")

    # ── Group style overrides ──────────────────────────────

    def set_group_style(self, key: str, style: dict[str, Any]) -> None:
        """Merge *style* fields into one group's override (marks ``group_style``).

        ``None`` values in *style* clear the matching overridden field.  The
        override is recorded per changed key so :meth:`patch` can serve the
        granular delta while a full re-serialization replays the whole map.
        """
        if not key:
            raise ValueError("group key must be a non-empty string")
        current = dict(self.group_styles.get(key, {}))
        for field, value in style.items():
            if value is None:
                current.pop(field, None)
            else:
                current[field] = value
        if current:
            self.group_styles[key] = current
        else:
            self.group_styles.pop(key, None)
        pending = self._pending_group_styles.get(key)
        merged = dict(pending or {})
        for field, value in style.items():
            if value is None:
                merged.pop(field, None)
            else:
                merged[field] = value
        self._pending_group_styles[key] = merged or None
        self.mark("group_style")

    def clear_group_style(self, key: str) -> None:
        """Remove one group's override (marks ``group_style``)."""
        self.group_styles.pop(key, None)
        self._pending_group_styles[key] = None
        self.mark("group_style")

    def set_group_styles(self, styles: dict[str, dict[str, Any] | None]) -> None:
        """Apply a batch of group overrides (``None`` clears a key)."""
        for key, style in styles.items():
            if style is None:
                self.clear_group_style(key)
            else:
                self.set_group_style(key, style)

    def set_texture_label(self, texture_label: Any) -> None:
        """Set/merge the resolved style texture label (marks ``style``)."""
        if self.style is not None and hasattr(self.style, "texture_label"):
            self.style = _assign_style_field(self.style, "texture_label", texture_label)
        elif isinstance(self.style, dict):
            self.style = _assign_style_field(self.style, "texture_label", texture_label)
        self.mark("style")

    def apply_props(self, props: dict[str, Any]) -> None:
        """Merge per-entity rendering props into resolved style + stored props.

        Keeps the node's ``style`` (used for ``style`` patches) and ``_props``
        (used for full re-serialization) in sync, then marks ``style``.
        ``visible`` is a node-level flag, not a style field: it is applied via
        :meth:`set_visible` (marks ``visible``) and excluded from ``_props`` and
        the resolved style.
        """
        if not props:
            return
        if "visible" in props:
            self.set_visible(props["visible"])
        self._props.update({k: v for k, v in props.items() if k != "visible"})
        style_changed = False
        style = props.get("style")
        if style is not None:
            self.style = _merge_style_into(self.style, _style_to_dict(style))
            style_changed = True
        for key in ("color", "opacity"):
            if key in props:
                self.style = _assign_style_field(self.style, key, props[key])
                style_changed = True
        extra = {
            k: v
            for k, v in props.items()
            if k not in ("style", "color", "opacity", "visible")
        }
        if extra:
            self.style = _merge_style_into(self.style, extra)
            style_changed = True
        if style_changed:
            self.mark("style")

    # ── Transform mutators (aspect-correct) ─────────────────

    def set_transform(
        self,
        spec: TransformInput | None = None,
        *,
        position: Vec3 | None = None,
        rotation: TransformRotation | None = None,
        scale: Triple | None = None,
    ) -> None:
        """Set the transform (marks ``transform``).

        ``spec`` replaces the whole transform and may be a :class:`Transform`,
        an ``MV``, or a GA operator (``Rotor``/``GeneralRotor``/``Motor``/
        ``Translator``/``Dilator``). Alternatively, pass explicit ``position``/
        ``rotation``/``scale`` components (only the provided ones change).
        """
        if spec is not None:
            self.transform.set_matrix(_coerce_transform_matrix(spec))
        else:
            self.transform.set(position=position, rotation=rotation, scale=scale)
        self.mark("transform")

    def translate(self, x: Any = 0.0, y: float = 0.0, z: float = 0.0) -> None:
        """Translate the node (marks ``transform``)."""
        self.transform.translate(x, y, z)
        self.mark("transform")

    def rotate(self, axis: Any, angle: float) -> None:
        """Rotate the node (marks ``transform``)."""
        self.transform.rotate(axis, angle)
        self.mark("transform")

    def scale_by(
        self,
        x: float = 1.0,
        y: float | None = None,
        z: float | None = None,
    ) -> None:
        """Scale the node (marks ``transform``)."""
        self.transform.scale_by(x, y, z)
        self.mark("transform")

    def apply_transform(self, spec: TransformInput) -> None:
        """Compose a transform in local space (marks ``transform``).

        ``spec`` may be a :class:`Transform`, an ``MV``, or a GA operator
        (``Rotor``/``GeneralRotor``/``Motor``/``Translator``/``Dilator``) — the
        same inputs :meth:`set_transform` accepts.
        """
        self.transform.apply_matrix(_coerce_transform_matrix(spec), space="local")
        self.mark("transform")


class VizOverlayObject(VizNode):
    """Overlay/underlay-layer node (label/annotation/title/…): position + attach_to."""

    def __init__(
        self,
        id: str | None = None,
        *,
        kind: str = "label",
        name: str = "",
        layer: str = "overlay",
        style: Any = None,
        position: Any = (0.0, 0.0, 0.0),
        attach_to: str | None = None,
        payload: Any = None,
        visible: bool = True,
    ) -> None:
        super().__init__(
            id or generate_id(), name=name, layer=layer, kind=kind, visible=visible
        )
        self.position: tuple[float, float, float] = _as_vec3(position)
        self.attach_to: str | None = attach_to
        self.style: Any = style
        self.payload: Any = payload

    def set_payload(self, payload: Any) -> None:
        """Set the kind-specific payload (marks ``full``)."""
        self.payload = payload
        self.mark("full")

    def set_position(self, position: Any) -> None:
        """Set the anchor position (marks ``full``)."""
        self.position = _as_vec3(position)
        self.mark("full")

    def set_attach_to(self, attach_to: str | None) -> None:
        """Set the referenced scene-node ID (marks ``full``)."""
        self.attach_to = attach_to
        self.mark("full")

    # ── Serialization / patches ─────────────────────────────

    def serialize(self) -> dict[str, Any]:
        """Serialize the full overlay node (position/attach_to + payload + style)."""
        result: dict[str, Any] = {
            "id": self.id,
            "layer": self.layer,
            "kind": self.kind,
            "visible": self.visible,
        }
        if self.kind == "label":
            result["position"] = list(self.position)
            result["attach_to"] = self.attach_to
            result["text"] = self.payload
        elif self.kind == "annotation":
            result["positioning"] = "fixed"
            result["anchor"] = "bottom"
            result["text"] = self.payload
        elif self.kind == "title":
            result["positioning"] = "fixed"
            result["anchor"] = "top"
            result["text"] = self.payload
        elif self.kind in ("axes_overlay", "grid_underlay"):
            result["spec"] = self.payload
        else:
            result["position"] = list(self.position)
            if self.attach_to is not None:
                result["attach_to"] = self.attach_to
            if self.payload is not None:
                result["text"] = self.payload

        style = _style_to_dict(self.style)
        if self.kind == "label":
            style.pop("offset_local", None)
            style.pop("along", None)
        result["style"] = style
        return result

    def patch(self, aspect: str) -> dict[str, Any]:
        """Return an aspect-scoped patch dict for this overlay node."""
        if aspect == "full":
            return {"id": self.id, "aspect": "full", "value": self.serialize()}
        if aspect == "style":
            return {
                "id": self.id,
                "aspect": "style",
                "value": {"style": _style_to_dict(self.style)},
            }
        raise ValueError(f"Unsupported aspect {aspect!r} for overlay node {self.kind}")


class VizGroup(VizSceneObject):
    """A container node with no entity/style, ``kind == "VizGroup"``."""

    def __init__(
        self,
        id: str | None = None,
        *,
        name: str = "",
        transform: Transform | None = None,
        visible: bool = True,
    ) -> None:
        super().__init__(
            id or generate_id(),
            None,
            None,
            name=name,
            kind="VizGroup",
            transform=transform,
            visible=visible,
        )

    def serialize(
        self,
        *,
        styles_map: StylesMap | None = None,
        props: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Serialize a group node (no entity/style, only transform + parenting)."""
        return {
            "id": self.id,
            "layer": "scene",
            "kind": "VizGroup",
            "parent_id": self.parent.id if self.parent is not None else None,
            "transform": self.transform.to_dict(),
            "visible": self.visible,
        }


class VizImage(VizSceneObject):
    """A scene-layer image entity (``kind == "image"``).

    Unlike other scene nodes, an image's content is a pre-serialized payload
    (``frame``/``images``/``shader``/``uniforms``) produced by ``ImageView``, so
    ``serialize`` returns it verbatim rather than dispatching through the entity
    serializer.  Pixel bytes travel separately as binary frames.
    """

    def __init__(
        self,
        id: str | None = None,
        payload: dict[str, Any] | None = None,
        *,
        name: str = "image",
        images: list[Any] | None = None,
    ) -> None:
        super().__init__(id or generate_id(), None, None, name=name, kind="image")
        self.payload = payload
        self.images: list[Any] = list(images) if images else []

    def serialize(
        self,
        *,
        styles_map: StylesMap | None = None,
        props: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Return the stored image payload verbatim."""
        return dict(self.payload or {})

    def patch(self, aspect: str) -> dict[str, Any]:
        """Return a full patch for the image node (no sub-aspect patches)."""
        if aspect == "full":
            return {"id": self.id, "aspect": "full", "value": self.serialize()}
        if aspect == "visible":
            return {
                "id": self.id,
                "aspect": "visible",
                "value": {"visible": self.visible},
            }
        raise ValueError(f"Unsupported aspect {aspect!r} for image node")


class VizDepthImage(VizSceneObject):
    """A scene-layer depth image entity (``kind == "depth_image"``).

    Like :class:`VizImage`, the content is a pre-serialized payload (``frame`` /
    ``depth`` / ``image`` / ``segmentation`` / ``shader`` / ``mesh`` /
    ``uniforms``) produced by ``DepthImage._build``.  Unlike ``VizImage``, the
    node adds the standard scene envelope (``parent_id`` / ``transform`` /
    ``visible``) so it supports parenting and transforms like other entities.
    Pixel bytes travel separately as binary frames.
    """

    def __init__(
        self,
        id: str | None = None,
        payload: dict[str, Any] | None = None,
        *,
        name: str = "depth_image",
        images: list[Any] | None = None,
        transform: Transform | None = None,
        visible_in: set[str] | None = None,
    ) -> None:
        super().__init__(
            id or generate_id(),
            None,
            None,
            name=name,
            kind="depth_image",
            transform=transform,
            visible_in=visible_in,
        )
        self.payload = payload
        self.images: list[Any] = list(images) if images else []

    def serialize(
        self,
        *,
        styles_map: StylesMap | None = None,
        props: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Serialize the node envelope merged with the stored content payload."""
        result: dict[str, Any] = {
            "id": self.id,
            "layer": "scene",
            "kind": "depth_image",
            "parent_id": self.parent.id if self.parent is not None else None,
            "transform": self.transform.to_dict(),
            "visible": self.visible,
        }
        if self.visible_in:
            result["visible_in"] = sorted(self.visible_in)
        result.update(self.payload or {})
        return result

    def patch(self, aspect: str) -> dict[str, Any]:
        """Return an aspect-scoped patch for the depth image node."""
        if aspect == "full":
            return {"id": self.id, "aspect": "full", "value": self.serialize()}
        if aspect == "transform":
            return {
                "id": self.id,
                "aspect": "transform",
                "value": self.transform.to_dict(),
            }
        if aspect == "visible":
            return {
                "id": self.id,
                "aspect": "visible",
                "value": {"visible": self.visible},
            }
        raise ValueError(f"Unsupported aspect {aspect!r} for depth image node")
