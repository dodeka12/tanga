# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Scene configuration and state management for the Tanga 3D viewer.

Provides CameraConfig and SceneConfig dataclasses (sent to the browser on
initial WebSocket handshake), plus a Scene class that tracks objects
(entities, labels, overlays) in a unified ``SceneObject`` registry,
generates unique IDs, and computes dirty/removal diffs for efficient updates.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Iterator, Literal, cast

from pytanga.geometry.entities import Entity as GeoEntity

from .camera import CameraAction, CameraConfig, ViewportConfig
from ._ids import generate_id
from ._lighting import SceneLighting
from ._nodes import (
    Transform,
    VizDepthImage,
    VizGroup,
    VizImage,
    VizNode,
    VizOverlayObject,
    VizSceneObject,
)
from ._types import SceneEntity, TransformRotation, Triple, Vec3, VizInputType
from ._props import _normalize_color
from ._style_dict import StylesMap, _resolve_label_style, _resolve_tex_label_style
from ._viz_styles import VizStyles, make_styles
from .surface.material import (
    SurfaceMaterial,
    SurfaceShader,
    SurfaceTexture,
    surface_material,
)

if TYPE_CHECKING:
    from ._interaction import InteractionConfig, MouseButton
    from ._styles import LabelStyle, ObjVizStyle, TextureLabelStyle

# ── Configuration ──────────────────────────────────────────


@dataclass
class SceneConfig:
    """Configuration for the 3D viewer scene.

    Sent to the browser on initial WebSocket handshake as a ``scene_config``
    message, before any entity data.
    """

    background_color: str | None = None
    camera: CameraConfig | None = None  # None = auto-fit from entities
    title: str = "Tanga 3D Viewer"  # viewport title overlay
    annotation: str | None = None  # markdown annotation text
    name: str = ""  # scene name (empty string = main scene)
    space_dim: int = 3  # 2 or 3 — controls camera mode, controls, and rendering
    # Optional mouse-button → camera-action rebinding (overrides the frontend
    # defaults for the scene's space dimension).  ``None`` keeps the defaults.
    controls: dict[MouseButton, CameraAction | None] | None = None
    # Optional CSS cursor override for the whole scene (e.g. ``"crosshair"``
    # while drawing).  ``None`` = use the default cursor.
    cursor: str | None = None
    # Scene-wide default viewport (zoom + pan) for panes that do not set their
    # own per-pane ``CameraView.viewport``.
    viewport: ViewportConfig | None = None
    # Per-scene keyboard shortcuts: list of {"key": str, "modifiers": [str, ...]}.
    keyboard: list[dict[str, Any]] | None = None
    # Per-scene lighting (ambient + directional).  ``None`` = frontend default.
    lighting: SceneLighting | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to a JSON-compatible dict."""
        result: dict[str, Any] = {
            "type": "scene_config",
            "title": self.title,
            "name": self.name,
            "scene": self.name,
            "space_dim": self.space_dim,
        }
        if self.background_color is not None:
            # Omitted (not ``None``) means "follow the active theme's
            # ``--tanga-bg`` token" on the frontend.
            result["background_color"] = self.background_color
        if self.camera is not None:
            cam = self.camera.to_dict()
            if cam:
                result["camera"] = cam
        if self.annotation is not None:
            result["annotation"] = self.annotation
        if self.controls is not None:
            result["controls"] = {
                button.value: (action.value if action is not None else None)
                for button, action in self.controls.items()
            }
        if self.cursor is not None:
            result["cursor"] = self.cursor
        if self.viewport is not None:
            result["viewport"] = self.viewport.to_dict()
        if self.keyboard:
            result["keyboard"] = self.keyboard
        if self.lighting is not None:
            result["lighting"] = self.lighting.to_dict()
        return result


# ── Scene Object ────────────────────────────────────────────


@dataclass
class SceneObject:
    """A drawable element in the scene, overlay, or underlay layer.

    Replaces the old ``SceneEntity`` / label split.  Every piece of content
    — geometric entity, operator, label, slider, button — is a ``SceneObject``
    with a ``layer`` that tells the frontend how to render it.  ``"underlay"``
    objects render behind the scene (e.g. the coordinate-system grid).
    """

    id: str  # unique ID (UUID8)
    layer: Literal["scene", "overlay", "underlay"] = "scene"
    kind: str = ""  # "Point", "Sphere", "label", "slider", "button", ...
    data: Any = None  # GeoEntity, Label, dict, ...
    properties: dict[str, Any] = field(default_factory=dict)
    dirty: bool = True
    visible_in: set[str] | None = None


# ── Scene State Manager ────────────────────────────────────


class Scene:
    """Manages the state of all drawable objects and scene configuration.

    Uses a single ``_objects`` dict — no separate entity / label / control
    storage.  The ``layer`` field routes each object to the correct renderer
    on the frontend.
    """

    def __init__(
        self,
        config: SceneConfig | None = None,
        *,
        name: str = "",
        styles: VizStyles | None = None,
        host: Any = None,
    ) -> None:
        self.config = config or SceneConfig()
        self.config.name = name
        self.name: str = name
        self.styles: VizStyles = styles or make_styles()
        self._host = host
        self._objects: dict[str, SceneObject] = {}
        self._nodes: dict[str, VizNode] = {}
        self._order: list[str] = []
        self._removed_ids: list[str] = []
        self._controls: dict[str, Any] = {}
        self._groups: dict[str, Any] = {}
        self._interaction_configs: dict[str, Any] = {}
        self._surface_textures: dict[str, list[SurfaceTexture]] = {}
        self._pending_surface_uniforms: dict[str, dict[str, Any]] = {}
        # Binary mesh frames queued by the last flush (pushed before the JSON).
        self._pending_mesh_frames: list[tuple[str, bytes]] = []

    # -- Object lifecycle -------------------------------------

    def add_object(
        self,
        obj: SceneObject,
        *,
        object_id: str | None = None,
    ) -> str:
        """Add a SceneObject and return its ID.

        Also builds and stores the corresponding scene-graph node (with a
        resolved style) in ``_nodes``.
        """
        oid = object_id or _generate_id()
        obj.id = oid
        self._objects[oid] = obj
        self._order.append(oid)
        self._nodes[oid] = self._make_node(obj)
        return oid

    # -- Node construction / accessors -----------------------

    def _make_node(self, obj: SceneObject) -> VizNode:
        """Build the scene-graph node for *obj*, resolving its style."""
        if obj.layer in ("overlay", "underlay"):
            return self._make_overlay_node(obj)
        return self._make_scene_node(obj)

    def _make_scene_node(self, obj: SceneObject) -> VizSceneObject:
        """Build a scene-layer node with a resolved style (canonical + user)."""
        from ._styles import _style_to_output

        props = obj.properties or {}
        kind = obj.kind
        merged = _style_to_output(props.get("style"), kind, styles_map=self.styles.kind)
        if props.get("color") is not None:
            merged["color"] = props["color"]
        if props.get("opacity") is not None:
            merged["opacity"] = props["opacity"]
        node = VizSceneObject(
            obj.id,
            obj.data,
            merged,
            name=obj.kind,
            kind=kind,
            props=props,
            styles_map=self.styles.kind,
            visible_in=obj.visible_in,
        )
        # An SdfGroup mutated directly through `ref.entity.set_member_transform()`
        # must mark its node's content dirty; wire a change hook for that.
        from .sdf.group import SdfGroup

        if isinstance(node.entity, SdfGroup):
            node.entity.on_change = lambda: node.mark("content")
        return node

    def _make_overlay_node(self, obj: SceneObject) -> VizOverlayObject:
        """Build an overlay/underlay-layer node from a payload-style object."""
        if obj.kind == "label":
            label = obj.data
            return VizOverlayObject(
                obj.id,
                kind="label",
                layer=obj.layer,
                style=getattr(label, "style", None) or self.styles.label_base,
                position=getattr(label, "position", (0.0, 0.0, 0.0)),
                attach_to=getattr(label, "parent_id", None),
                payload=getattr(label, "text", None),
            )
        data = obj.data if isinstance(obj.data, dict) else {}
        payload = data.get("spec") if "spec" in data else data.get("text", "")
        return VizOverlayObject(
            obj.id,
            kind=obj.kind,
            layer=obj.layer,
            style=data.get("style", {}),
            payload=payload,
        )

    def get_node(self, object_id: str) -> VizNode:
        """Return the scene-graph node for *object_id*."""
        node = self._nodes.get(object_id)
        if node is None:
            raise KeyError(f"Object {object_id!r} not found")
        return node

    def add_node(self, node: VizNode, *, object_id: str | None = None) -> str:
        """Register a scene-graph node and return its ID."""
        oid = object_id or node.id or _generate_id()
        node.id = oid
        self._nodes[oid] = node
        if oid not in self._order:
            self._order.append(oid)
        return oid

    def add_subtree(self, root: VizSceneObject, *, object_id: str | None = None) -> str:
        """Register *root* and every scene-layer descendant; return the root id.

        Descendants are registered in ``_nodes`` so they are individually
        addressable, but only the root is appended to ``_order``
        (``_dfs_preorder`` reaches descendants through ``parent.children``).
        """
        if object_id is not None:
            root.id = object_id

        visited: set[int] = set()

        def _register(node: VizSceneObject) -> None:
            if id(node) in visited:
                return
            visited.add(id(node))
            node.id = node.id or generate_id()
            existing = self._nodes.get(node.id)
            if existing is not None and existing is not node:
                raise ValueError(f"Node id {node.id!r} is already registered")
            self._nodes[node.id] = node
            if node.entity is not None:
                self._backfill_node_style(node)
            for child in node.children:
                if isinstance(child, VizSceneObject):
                    _register(child)

        _register(root)
        if root.id not in self._order:
            self._order.append(root.id)
        return root.id

    def _backfill_node_style(self, node: VizSceneObject) -> None:
        """Resolve *node*'s partial style against the scene's per-kind defaults.

        Mirrors ``_make_scene_node``'s merge (canonical defaults + the node's
        partial style, then top-level ``color``/``opacity``), and stores the
        result back on the node so it serializes like a node added via ``add``.
        """
        from ._styles import _style_to_output

        props = dict(node._props) if node._props else {}
        partial = props.get("style") if props.get("style") is not None else node.style
        merged = dict(_style_to_output(partial, node.kind, styles_map=self.styles.kind))
        if props.get("color") is not None:
            merged["color"] = props["color"]
        if props.get("opacity") is not None:
            merged["opacity"] = props["opacity"]
        node.style = merged
        node._styles_map = self.styles.kind

    def add_group(self, name: str | None = None) -> VizGroup:
        """Create and register a scene-graph group (``kind == "VizGroup"``)."""
        gid = _generate_id()
        group = VizGroup(gid, name=name or "")
        self._nodes[gid] = group
        self._order.append(gid)
        return group

    def add_image(
        self, image_id: str, payload: dict[str, Any], images: list[Any] | None = None
    ) -> str:
        """Register an ``image`` scene node and return its id."""
        node = VizImage(image_id, payload, images=images)
        self._nodes[image_id] = node
        if image_id not in self._order:
            self._order.append(image_id)
        return image_id

    def upsert_image(
        self,
        image_id: str,
        payload: dict[str, Any],
        images: list[Any] | None = None,
    ) -> str:
        """Update an existing image node's payload, or create it."""
        node = self._nodes.get(image_id)
        if isinstance(node, VizImage):
            node.payload = payload
            if images is not None:
                node.images = list(images)
            node.mark("full")
            return image_id
        return self.add_image(image_id, payload, images=images)

    def image_frames(self) -> list[tuple[str, bytes]]:
        """Return ``(id, encoded_frame)`` for every image node with pixel data."""
        from ._image_wire import encode_image_frame

        frames: list[tuple[str, bytes]] = []
        for node in self._dfs_preorder():
            if isinstance(node, VizImage):
                for img in node.images:
                    if img.data is not None:
                        frames.append((img.id, encode_image_frame(img.id, img.data)))
        return frames

    def add_depth_image(
        self,
        image_id: str,
        payload: dict[str, Any],
        images: list[Any] | None = None,
        transform: Transform | None = None,
        visible_in: set[str] | None = None,
    ) -> str:
        """Register a ``depth_image`` scene node and return its id."""
        node = VizDepthImage(
            image_id, payload, images=images, transform=transform, visible_in=visible_in
        )
        self._nodes[image_id] = node
        if image_id not in self._order:
            self._order.append(image_id)
        # DEBUG
        frames = [
            (img.id, None if img.data is None else img.data.shape, img.dtype)
            for img in (images or [])
        ]
        print(
            f"[depth-image] add_depth_image id={image_id} "
            f"frame={payload.get('frame')} mesh={payload.get('mesh')} "
            f"frames={frames}"
        )
        self._push_depth_image_frames(node)
        return image_id

    def upsert_depth_image(
        self,
        image_id: str,
        payload: dict[str, Any],
        images: list[Any] | None = None,
        transform: Transform | None = None,
    ) -> str:
        """Update an existing depth image node's payload, or create it."""
        node = self._nodes.get(image_id)
        if isinstance(node, VizDepthImage):
            node.payload = payload
            if images is not None:
                node.images = list(images)
            if transform is not None:
                node.transform = transform
            node.mark("full")
            return image_id
        return self.add_depth_image(
            image_id, payload, images=images, transform=transform
        )

    def depth_image_frames(self) -> list[tuple[str, bytes]]:
        """Return ``(id, encoded_frame)`` for every depth image node with pixels."""
        from ._image_wire import encode_image_frame

        frames: list[tuple[str, bytes]] = []
        for node in self._dfs_preorder():
            if isinstance(node, VizDepthImage):
                for img in node.images:
                    if img.data is not None:
                        frame = encode_image_frame(
                            img.id,
                            img.data,
                            codec=img.codec,
                            jpeg_quality=img.jpeg_quality or 85,
                        )
                        print(
                            f"[depth-image] depth_image_frames id={img.id} "
                            f"shape={img.data.shape} bytes={len(frame)}"
                        )
                        frames.append((img.id, frame))
        return frames

    def surface_texture_frames(self) -> list[tuple[str, bytes]]:
        """Return ``(id, encoded_frame)`` for every surface texture with pixels."""
        from ._image_wire import encode_image_frame

        frames: list[tuple[str, bytes]] = []
        for textures in self._surface_textures.values():
            for texture in textures:
                if texture.image.data is not None:
                    frames.append(
                        (
                            texture.image.id,
                            encode_image_frame(
                                texture.image.id,
                                texture.image.data,
                                codec=texture.image.codec,
                                jpeg_quality=texture.image.jpeg_quality or 85,
                            ),
                        )
                    )
        return frames

    def _set_surface_textures(self, oid: str, material: SurfaceMaterial | None) -> None:
        """Register (or drop) the surface textures for a scene object id."""
        if material is not None and material.textures:
            self._surface_textures[oid] = list(material.textures)
        else:
            self._surface_textures.pop(oid, None)

    def _push_surface_texture_frames(self, textures: list[SurfaceTexture]) -> None:
        """Send surface texture frames over the live transport, if connected."""
        transport = getattr(getattr(self, "_host", None), "_transport", None)
        if transport is None:
            return
        from ._image_wire import encode_image_frame

        for texture in textures:
            if texture.image.data is not None:
                transport.send_bytes(
                    encode_image_frame(
                        texture.image.id,
                        texture.image.data,
                        codec=texture.image.codec,
                        jpeg_quality=texture.image.jpeg_quality or 85,
                    )
                )

    def _push_depth_image_frames(self, node: VizDepthImage) -> None:
        """Send a node's binary frames over the live transport, if connected."""
        transport = getattr(getattr(self, "_host", None), "_transport", None)
        if transport is None:
            return
        from ._image_wire import encode_image_frame

        for img in node.images:
            if img.data is not None:
                transport.send_bytes(
                    encode_image_frame(
                        img.id,
                        img.data,
                        codec=img.codec,
                        jpeg_quality=img.jpeg_quality or 85,
                    )
                )
                print(
                    f"[depth-image] push frame id={img.id} "
                    f"bytes={img.data.nbytes} codec={img.codec}"
                )

    def _depth_image_node(self, object_id: str) -> VizDepthImage:
        node = self._nodes.get(object_id)
        if not isinstance(node, VizDepthImage):
            raise TypeError(f"Object {object_id!r} is not a depth image")
        return node

    def _send_depth_image_uniforms(
        self, node: VizDepthImage, uniforms: dict[str, Any]
    ) -> None:
        """Push a granular ``depth_image_update`` over the live transport."""
        transport = getattr(getattr(self, "_host", None), "_transport", None)
        if transport is None:
            return
        transport.send(
            {
                "type": "depth_image_update",
                "scene": self.name,
                "id": node.id,
                "uniforms": uniforms,
            }
        )

    def set_depth_image_uniform(
        self, object_id: str, name: str, value: float | int
    ) -> None:
        """Update one depth image uniform and push a granular update."""
        node = self._depth_image_node(object_id)
        if node.payload is None:
            node.payload = {"uniforms": {}}
        uniforms = node.payload.setdefault("uniforms", {})
        uniforms[name] = value
        self._send_depth_image_uniforms(node, {name: value})

    def set_depth_image_selected_segments(
        self, object_id: str, ids: list[int] | set[int] | None
    ) -> None:
        """Update the selected-segment uniform block and push a granular update."""
        from .depth_image import MAX_SELECTED_SEGMENTS

        node = self._depth_image_node(object_id)
        selected = [int(v) for v in (list(ids) if ids else [])]
        selected = selected[:MAX_SELECTED_SEGMENTS]
        if node.payload is None:
            node.payload = {"uniforms": {}}
        uniforms = node.payload.setdefault("uniforms", {})
        if selected:
            uniforms["u_seg_enabled"] = 1
            uniforms["u_num_selected"] = len(selected)
            uniforms["u_selected_segments"] = selected + [0] * (
                MAX_SELECTED_SEGMENTS - len(selected)
            )
        else:
            uniforms["u_seg_enabled"] = 0
            uniforms["u_num_selected"] = 0
            uniforms["u_selected_segments"] = [0] * MAX_SELECTED_SEGMENTS
        self._send_depth_image_uniforms(
            node,
            {
                "u_seg_enabled": uniforms["u_seg_enabled"],
                "u_num_selected": uniforms["u_num_selected"],
                "u_selected_segments": uniforms["u_selected_segments"],
            },
        )

    def set_surface_uniform(
        self, object_id: str, name: str, value: float | int | list[float]
    ) -> None:
        """Queue a surface-shader uniform change (applied on :meth:`flush`).

        Mutates the node's resolved style in place so a later full
        re-serialization (e.g. reconnect) keeps the updated value.
        """
        node = self._nodes.get(object_id)
        if isinstance(node, VizSceneObject) and isinstance(node.style, dict):
            surface = node.style.get("surface")
            if isinstance(surface, dict) and isinstance(surface.get("shader"), dict):
                surface["shader"].setdefault("uniforms", {})[name] = value
        self._pending_surface_uniforms.setdefault(object_id, {})[name] = value

    # -- Group-scoped styling ---------------------------------

    def _group_style_node(self, entity_id: str) -> VizSceneObject:
        """Resolve *entity_id* to a scene-layer node, raising when absent."""
        node = self._nodes.get(entity_id)
        if node is None:
            raise KeyError(f"Object {entity_id!r} not found")
        if not isinstance(node, VizSceneObject):
            raise TypeError(f"Object {entity_id!r} is not a scene object")
        return node

    def _send_group_style(
        self, entity_id: str, styles: dict[str, dict[str, Any] | None]
    ) -> None:
        """Push a granular ``group_style_update`` over the live transport."""
        transport = getattr(getattr(self, "_host", None), "_transport", None)
        if transport is None:
            return
        transport.send(
            {
                "type": "group_style_update",
                "scene": self.name,
                "entity_id": entity_id,
                "styles": styles,
            }
        )

    def set_group_style(
        self,
        entity_id: str,
        group_key: str,
        *,
        color: str | None = None,
        opacity: float | None = None,
        emissive: str | None = None,
        visible: bool | None = None,
    ) -> None:
        """Override one group's style and push a granular message.

        The override is stored on the node first (so a reconnect / export
        replays it) and then pushed as ``{"type": "group_style_update",
        "styles": {group_key: {...}}}`` with only the set fields.
        """
        node = self._group_style_node(entity_id)
        style: dict[str, Any] = {}
        for name, value in (
            ("color", color),
            ("opacity", opacity),
            ("emissive", emissive),
            ("visible", visible),
        ):
            if value is not None:
                style[name] = value
        node.set_group_style(group_key, style)
        self._send_group_style(entity_id, {group_key: style})

    def clear_group_style(self, entity_id: str, group_key: str) -> None:
        """Clear one group's override and push it (``null`` value)."""
        node = self._group_style_node(entity_id)
        node.clear_group_style(group_key)
        self._send_group_style(entity_id, {group_key: None})

    def set_group_styles(
        self, entity_id: str, styles: dict[str, dict[str, Any] | None]
    ) -> None:
        """Apply a batch of group overrides and push one message."""
        node = self._group_style_node(entity_id)
        normalized: dict[str, dict[str, Any] | None] = {}
        for key, style in styles.items():
            normalized[key] = (
                None
                if style is None
                else {k: v for k, v in style.items() if v is not None}
            )
        node.set_group_styles(normalized)
        self._send_group_style(entity_id, normalized)

    # -- Binary mesh transport ---------------------------------

    @staticmethod
    def _mesh_binary_frame(
        entity_id: str, content: dict[str, Any]
    ) -> tuple[dict[str, Any], bytes] | None:
        """Build ``mesh_meta`` + binary frame for one Mesh content dict.

        Returns ``None`` when *content* is not a Mesh or is below the binary
        threshold (the JSON array fallback stays in place).
        """
        if content.get("kind") != "Mesh":
            return None
        positions = content.get("positions") or []
        indices = content.get("indices") or []
        groups = content.get("groups") or []
        from ._mesh_wire import (
            encode_mesh_frame,
            mesh_group_index,
            mesh_should_use_binary,
        )

        if not mesh_should_use_binary(len(positions), len(indices)):
            return None
        normals = content.get("normals")
        group_index = mesh_group_index(groups, len(indices))
        frame = encode_mesh_frame(
            entity_id, positions, indices, group_index, normals=normals
        )
        meta = {
            "frame_id": entity_id,
            "vertex_count": len(positions),
            "index_count": len(indices),
            "has_normals": normals is not None,
            "groups": [
                {
                    "key": group["key"],
                    "start": group["start"],
                    "count": group["count"],
                    "visible": bool(group.get("visible", True)),
                }
                for group in groups
            ],
        }
        return meta, frame

    def _strip_mesh_arrays(
        self, entity_id: str, content: dict[str, Any]
    ) -> bytes | None:
        """Replace a Mesh content's arrays with ``mesh_meta``; return the frame."""
        result = self._mesh_binary_frame(entity_id, content)
        if result is None:
            return None
        meta, frame = result
        content.pop("positions", None)
        content.pop("indices", None)
        content.pop("normals", None)
        content["mesh_meta"] = meta
        return frame

    def mesh_frames(self) -> list[tuple[str, bytes]]:
        """Return ``(entity_id, frame)`` for every binary-path Mesh (reconnect)."""
        frames: list[tuple[str, bytes]] = []
        for node in self._dfs_preorder():
            if not isinstance(node, VizSceneObject) or node.kind != "Mesh":
                continue
            result = self._mesh_binary_frame(node.id, node.serialize())
            if result is not None:
                frames.append((node.id, result[1]))
        return frames

    def take_pending_mesh_frames(self) -> list[tuple[str, bytes]]:
        """Return and clear the binary mesh frames queued by the last flush."""
        frames = list(self._pending_mesh_frames)
        self._pending_mesh_frames.clear()
        return frames

    @property
    def group_ids(self) -> list[str]:
        """IDs of all scene-graph groups."""
        return [oid for oid, node in self._nodes.items() if node.kind == "VizGroup"]

    def _dfs_preorder(self) -> list[VizNode]:
        """Return all nodes in DFS pre-order (parents before children)."""
        result: list[VizNode] = []
        visited: set[str] = set()

        def visit(node: VizSceneObject) -> None:
            if node.id in visited:
                return
            visited.add(node.id)
            result.append(node)
            for child in node.children:
                visit(child)

        for oid in self._order:
            node = self._nodes.get(oid)
            if node is None:
                continue
            if isinstance(node, VizSceneObject) and node.parent is None:
                visit(node)
            elif node.id not in visited:
                visited.add(node.id)
                result.append(node)
        return result

    def _get(self, object_id: str) -> SceneObject:
        ent = self._objects.get(object_id)
        if ent is None:
            raise KeyError(f"Object {object_id!r} not found")
        return ent

    # -- Backward-compat helper for Visualizer.add() ---------

    def add(
        self,
        entity: "SceneEntity | None",
        *,
        entity_id: str | None = None,
        visible_in: set[str] | None = None,
        **properties: Any,
    ) -> str:
        """Add a scene-layer entity (backward-compat wrapper for ``add_object``)."""
        eid = entity_id or _generate_id()
        resolved_kind = type(entity).__name__ if entity else "Unknown"
        obj = SceneObject(
            id=eid,
            layer="scene",
            kind=resolved_kind,
            data=entity,
            properties=dict(properties),
            dirty=True,
            visible_in=visible_in,
        )
        return self.add_object(obj, object_id=eid)

    def add_label(self, label: Any, *, label_id: str | None = None) -> str:
        """Add a label as an overlay object (backward-compat wrapper)."""
        lid = label_id or _generate_id()
        obj = SceneObject(
            id=lid,
            layer="overlay",
            kind="label",
            data=label,
            properties={},
            dirty=True,
        )
        return self.add_object(obj, object_id=lid)

    # ── High-level entity facade (moved from Visualizer) ────
    def add_viz(
        self,
        obj: VizInputType | None = None,
        *,
        entity_id: str | None = None,
        color: Any = None,
        opacity: float | None = None,
        style: ObjVizStyle | None = None,
        label: str | None = None,
        label_style: LabelStyle | None = None,
        tex_label: str | None = None,
        tex_label_style: "TextureLabelStyle | None" = None,
        parent_id: str | None = None,
        attach_to: str | None = None,
        surface: SurfaceMaterial
        | SurfaceShader
        | SurfaceTexture
        | list[SurfaceTexture]
        | tuple[SurfaceTexture, ...]
        | None = None,
        visible_in: set[str] | None = None,
    ) -> str:
        """Add an entity to this scene.

        ``parent_id`` parents the new scene node under an existing scene node;
        ``attach_to`` sets the scene-node reference for a label created here.
        """
        from ._active import ActSceneObject
        from ._label import Label
        from ._nodes import VizGroup, VizSceneObject
        from ._scene_handle import VizSceneHandle
        from ._styles import TextureLabelStyle as _TLS
        from ._styles import _style_to_output
        from .depth_image import DepthImage, camera_transform

        if isinstance(obj, VizGroup):
            from .scene import _generate_id

            gid = entity_id or obj.id or _generate_id()
            obj.id = gid
            self.add_subtree(obj, object_id=gid)
            if parent_id is not None:
                parent = self.get_node(parent_id)
                if isinstance(parent, VizSceneObject):
                    parent.add_child(obj)
            return gid

        if isinstance(obj, DepthImage):
            eid = entity_id or generate_id()
            resolved = _style_to_output(
                style, "DepthImage", styles_map=self.styles.kind
            )
            if color is not None:
                normalized = _normalize_color(color)
                if isinstance(normalized, tuple):
                    resolved["color"] = normalized[0]
                    if opacity is None:
                        resolved["opacity"] = normalized[1]
                else:
                    resolved["color"] = normalized
            if opacity is not None:
                resolved["opacity"] = float(opacity)
            content, frames = obj._build(resolved, eid)
            transform = camera_transform(
                resolved.get("camera"), resolved.get("apply_pose", True)
            )
            self.add_depth_image(
                eid, content, images=frames, transform=transform, visible_in=visible_in
            )
            self._attach_to_parent(eid, parent_id)
            return eid

        if isinstance(obj, ActSceneObject):
            properties: dict[str, Any] = {}
            if color is not None:
                normalized = _normalize_color(color)
                if isinstance(normalized, tuple):
                    properties["color"] = normalized[0]
                    if opacity is None:
                        properties["opacity"] = normalized[1]
                else:
                    properties["color"] = normalized
            if opacity is not None:
                properties["opacity"] = float(opacity)
            body_style = getattr(obj, "body_style", None)
            if style is not None:
                properties["style"] = style
            elif body_style is not None:
                properties["style"] = body_style
            eid = self.add(
                obj.entity, entity_id=entity_id, visible_in=visible_in, **properties
            )
            obj._init(VizSceneHandle(self._host, self.name), eid)
            self._host._act_objects[eid] = obj
            self._attach_to_parent(eid, parent_id)
            self._add_label_for_entity(
                obj.entity,
                eid,
                label=label,
                label_style=label_style,
                attach_to=attach_to,
                properties=properties,
            )
            return eid

        if isinstance(obj, Label):
            if attach_to is not None:
                obj.parent_id = attach_to
            return self.add_label(obj)

        properties: dict[str, Any] = {}

        if color is not None:
            normalized = _normalize_color(color)
            if isinstance(normalized, tuple):
                properties["color"] = normalized[0]
                if opacity is None:
                    properties["opacity"] = normalized[1]
            else:
                properties["color"] = normalized

        if opacity is not None:
            properties["opacity"] = float(opacity)

        # Normalize the surface convenience input (shader / texture / material).
        surface_mat: SurfaceMaterial | None = None
        if surface is not None:
            surface_mat = surface_material(surface)

        # Build texture label convenience style if tex_label is set
        _tex_label_merged: _TLS | None = None
        if tex_label is not None:
            entity_for_kind = _resolve_scene_entity(obj)
            kind = type(entity_for_kind).__name__
            _tex_label_merged = _resolve_tex_label_style(
                self.styles.tex_label_base,
                self.styles.tex_label_kind.get(kind),
                tex_label_style,
            )
            _tex_label_merged.text = tex_label

        # Merge texture label into style if the user didn't provide
        # texture_label explicitly via style
        if _tex_label_merged is not None:
            if style is not None:
                from ._styles import PlaneStyle, SphereStyle

                style_for_check = style
                if isinstance(style_for_check, (SphereStyle, PlaneStyle)):
                    if style_for_check.texture_label is None:
                        style_for_check.texture_label = _tex_label_merged
                # Otherwise leave the user's explicit style alone
            else:
                kind_for_style = None
                entity_for_style = _resolve_scene_entity(obj)
                if entity_for_style is not None:
                    kind_for_style = type(entity_for_style).__name__
                if kind_for_style == "Sphere":
                    from ._styles import SphereStyle as SS

                    style = SS(
                        texture_label=_tex_label_merged,
                        wireframe=False,
                        # double_sided=True,
                    )
                elif kind_for_style == "Plane":
                    from ._styles import PlaneStyle as PS

                    style = PS(texture_label=_tex_label_merged, wireframe=False)

        # Merge the surface material into the style when not already set.
        if surface_mat is not None:
            if style is not None:
                if getattr(style, "surface", None) is None:
                    setattr(style, "surface", surface_mat)
            else:
                kind_for_surface = type(_resolve_scene_entity(obj)).__name__
                surface_style = _style_for_surface(kind_for_surface, surface_mat)
                if surface_style is not None:
                    style = surface_style

        if style is not None:
            properties["style"] = style

        entity = _resolve_scene_entity(obj)

        # Viz-level drawables (PointPath, etc.) go through add_object
        from pytanga.geometry.entities import Entity as GeoEntity
        from pytanga.geometry.operators import Operator as GeoOperator

        if not isinstance(entity, (GeoEntity, GeoOperator)):
            kind = type(entity).__name__
            oid = self.add_object(
                SceneObject(
                    id=entity_id or "",
                    layer="scene",
                    kind=kind,
                    data=entity,
                    properties=properties,
                    dirty=True,
                    visible_in=visible_in,
                ),
                object_id=entity_id,
            )
            self._attach_to_parent(oid, parent_id)
            self._add_label_for_entity(
                entity,
                oid,
                label=label,
                label_style=label_style,
                attach_to=attach_to,
                properties=properties,
            )
            self._set_surface_textures(oid, surface_mat)
            if surface_mat is not None and surface_mat.textures:
                self._push_surface_texture_frames(surface_mat.textures)
            return oid

        eid = self.add(entity, entity_id=entity_id, visible_in=visible_in, **properties)
        self._attach_to_parent(eid, parent_id)

        self._add_label_for_entity(
            entity,
            eid,
            label=label,
            label_style=label_style,
            attach_to=attach_to,
            properties=properties,
        )
        self._set_surface_textures(eid, surface_mat)
        if surface_mat is not None and surface_mat.textures:
            self._push_surface_texture_frames(surface_mat.textures)
        return eid

    def _attach_to_parent(self, oid: str, parent_id: str | None) -> None:
        """Attach a scene node to a parent scene node (no-op when ``parent_id`` is ``None``)."""
        if parent_id is None:
            return
        from ._nodes import VizSceneObject

        child = self.get_node(oid)
        parent = self.get_node(parent_id)
        if isinstance(child, VizSceneObject) and isinstance(parent, VizSceneObject):
            parent.add_child(child)

    def _add_label_for_entity(
        self,
        entity: Any,
        eid: str,
        *,
        label: str | None,
        label_style: LabelStyle | None,
        attach_to: str | None,
        properties: dict[str, Any],
    ) -> None:
        """Create a label for *entity* attached to *eid*.

        No-op when *label* is ``None``.  Shared by the regular entity path and
        the :class:`ActSceneObject` path so active objects support ``label=``.
        """
        if label is None:
            return
        from ._label import Label
        from ._label_frame import compute_label_position
        from .serializer import resolve_line_length

        from pytanga.geometry.entities import Line
        from pytanga.geometry.operators import ReflectionLine

        kind = type(entity).__name__
        resolved_ls = _resolve_label_style(
            self.styles.label_base,
            self.styles.label_kind.get(kind),
            label_style,
        )

        line_length = None
        if isinstance(entity, Line):
            line_length = resolve_line_length(
                entity, styles_map=self.styles.kind, props=properties
            )
        elif isinstance(entity, ReflectionLine):
            line_length = resolve_line_length(
                entity.line, styles_map=self.styles.kind, props=properties
            )

        position = compute_label_position(
            entity,
            resolved_ls.offset_local,
            along=resolved_ls.along,
            line_length=line_length,
        )
        lbl = Label(
            text=label,
            position=position,
            parent_id=attach_to if attach_to is not None else eid,
            style=resolved_ls,
        )
        self.add_label(lbl)

    def update(self, object_id: str, **properties: Any) -> None:
        """Update rendering properties of an existing object.

        Node-only entries (e.g. descendants of a detached subtree) are updated
        directly; ids present in ``_objects`` keep the legacy bookkeeping too.
        """
        obj = self._objects.get(object_id)
        if obj is not None:
            obj.properties.update(properties)
            obj.dirty = True

        node = self._nodes.get(object_id)
        if isinstance(node, VizSceneObject):
            node.apply_props(dict(properties))
        elif obj is None:
            raise KeyError(f"Object {object_id!r} not found")

    def update_label(
        self,
        object_id: str,
        *,
        text: str | None = None,
        style: Any | None = None,
    ) -> None:
        """Update a label's text and/or style (and position when the anchor changes)."""
        obj = self._get(object_id)
        node = self._nodes.get(object_id)

        if text is not None:
            obj.data.text = text

        new_position: tuple[float, float, float] | None = None
        if style is not None:
            if obj.data.style is None:
                obj.data.style = style
            else:
                for field_name, value in style.__dict__.items():
                    if value is not None:
                        setattr(obj.data.style, field_name, value)
            # If the anchor offset or the along parameter changed, recompute
            # the label position.
            if (
                style.offset_local is not None or style.along is not None
            ) and obj.data.parent_id is not None:
                parent_obj = self._objects.get(obj.data.parent_id)
                if parent_obj is not None and parent_obj.layer == "scene":
                    from ._label_frame import compute_label_position
                    from .serializer import resolve_line_length

                    from pytanga.geometry.entities import Line
                    from pytanga.geometry.operators import ReflectionLine

                    merged = obj.data.style
                    parent_entity = parent_obj.data
                    line_length = None
                    if isinstance(parent_entity, Line):
                        line_length = resolve_line_length(
                            parent_entity, styles_map=self.styles.kind
                        )
                    elif isinstance(parent_entity, ReflectionLine):
                        line_length = resolve_line_length(
                            parent_entity.line, styles_map=self.styles.kind
                        )

                    new_position = compute_label_position(
                        parent_entity,
                        merged.offset_local,
                        along=merged.along,
                        line_length=line_length,
                    )

        if new_position is not None:
            obj.data.position = new_position
        obj.dirty = True

        if isinstance(node, VizOverlayObject):
            if text is not None:
                node.set_payload(text)
            if style is not None:
                node.set_style(style)
            if new_position is not None:
                node.set_position(new_position)

    def update_entity(self, entity_id: str, entity: "SceneEntity") -> None:
        """Replace the geometry entity for an existing scene-layer ID.

        Node-only entries (e.g. descendants of a detached subtree) are updated
        directly; ids present in ``_objects`` keep the legacy bookkeeping too.
        """
        obj = self._objects.get(entity_id)
        if obj is not None:
            obj.data = entity
            obj.kind = type(entity).__name__
            obj.dirty = True

        node = self._nodes.get(entity_id)
        if isinstance(node, VizSceneObject):
            node.set_entity(entity)
        elif obj is None:
            raise KeyError(f"Object {entity_id!r} not found")

    def set_visible(self, object_id: str, visible: bool) -> None:
        """Set the visibility of an existing scene-layer object.

        Node-only entries (e.g. descendants of a detached subtree) are updated
        directly; ids present in ``_objects`` keep the legacy bookkeeping too.
        """
        obj = self._objects.get(object_id)
        if obj is not None:
            obj.dirty = True

        node = self._nodes.get(object_id)
        if isinstance(node, VizSceneObject):
            node.set_visible(visible)
        elif obj is None:
            raise KeyError(f"Object {object_id!r} not found")

    def update_sdf_group_member(
        self,
        object_id: str,
        member: int | str,
        *,
        position: Vec3 | None = None,
        rotation: TransformRotation | None = None,
        scale: Triple | None = None,
    ) -> None:
        """Update an ``SdfGroup`` member's runtime transform.

        *member* is either the member's 0-based index or its ``id``. Marks the
        node's ``content`` aspect dirty so the next flush pushes the updated
        member transform (the frontend updates the member uniform and resizes
        the proxy box in place).
        """
        from .sdf.group import SdfGroup

        node = self._nodes.get(object_id)
        if node is None:
            raise KeyError(f"Object {object_id!r} not found")
        if not isinstance(node, VizSceneObject):
            raise TypeError(f"Object {object_id!r} is not a scene object")
        group = node.entity
        if not isinstance(group, SdfGroup):
            raise TypeError(f"Object {object_id!r} is not an SdfGroup")
        group.set_member_transform(
            member, position=position, rotation=rotation, scale=scale
        )
        node.mark("content")

    def remove(self, object_id: str) -> None:
        """Mark an object (or group node) for removal in the next flush.

        Removing a group node also removes its whole descendant subtree.
        Labels attached (via ``parent_id``) to the removed object or any of
        its descendants are removed too.
        """
        removed_ids: set[str] = set()
        if object_id in self._objects or object_id in self._nodes:
            self._removed_ids.append(object_id)
            removed_ids.add(object_id)
        node = self._nodes.get(object_id)
        if isinstance(node, VizSceneObject):
            for descendant in self._descendants(node):
                if descendant.id not in self._removed_ids:
                    self._removed_ids.append(descendant.id)
                removed_ids.add(descendant.id)
                self._interaction_configs.pop(descendant.id, None)
        self._interaction_configs.pop(object_id, None)

        # Remove labels attached to the removed object (or any descendant).
        for oid, obj in list(self._objects.items()):
            if obj.layer == "overlay" and obj.kind == "label":
                if getattr(obj.data, "parent_id", None) in removed_ids:
                    if oid not in self._removed_ids:
                        self._removed_ids.append(oid)
        for oid in removed_ids:
            self._surface_textures.pop(oid, None)

    @staticmethod
    def _descendants(node: VizSceneObject) -> "Iterator[VizSceneObject]":
        """Yield *node*'s descendants in DFS pre-order (children first)."""
        for child in node.children:
            yield child
            yield from Scene._descendants(child)

    def clear(self) -> None:
        """Remove all objects and group nodes."""
        for oid in list(self._objects):
            self._removed_ids.append(oid)
        for oid in list(self._nodes):
            if oid not in self._removed_ids:
                self._removed_ids.append(oid)
        self._interaction_configs.clear()
        self._surface_textures.clear()

    # -- Interaction config management -----------------------

    def set_interaction(self, object_id: str, config: InteractionConfig) -> None:
        """Set or update the interaction configuration for an entity.

        The config is a :class:`~pytanga.viz._interaction.InteractionConfig`
        instance.  It is included in the entity JSON on the next flush.
        """
        self._interaction_configs[object_id] = config
        # Mark the interaction aspect dirty so the config is re-sent without a
        # full entity rebuild (a full rebuild would re-upload image pixels).
        obj = self._objects.get(object_id)
        if obj is not None:
            obj.dirty = True
        node = self._nodes.get(object_id)
        if node is not None:
            node.mark("interaction")

    def get_interaction(self, object_id: str) -> Any | None:
        """Get the interaction config for an entity, or ``None``."""
        return self._interaction_configs.get(object_id)

    def remove_interaction(self, object_id: str) -> None:
        """Remove the interaction config for an entity."""
        self._interaction_configs.pop(object_id, None)

    # -- Sync / flush ----------------------------------------

    def flush(
        self,
        *,
        styles_map: StylesMap | None = None,
    ) -> tuple[list[dict[str, Any]], list[str]]:
        """Return (aspect_patches, removed_ids) and reset dirty tracking.

        Walks the scene-graph nodes in DFS pre-order and collects one
        aspect-scoped patch per dirty aspect (``full`` / ``style`` /
        ``transform`` / ``content``).  Nodes use their scene-snapshotted
        styles by default.
        """
        patches: list[dict[str, Any]] = []
        removed = list(self._removed_ids)

        for oid in list(self._removed_ids):
            self._objects.pop(oid, None)
            self._nodes.pop(oid, None)
            try:
                self._order.remove(oid)
            except ValueError:
                pass
        self._removed_ids.clear()

        for node in self._dfs_preorder():
            dirty_aspects = node.consume_dirty()
            if not dirty_aspects:
                continue
            for aspect in (
                "full",
                "style",
                "transform",
                "content",
                "interaction",
                "visible",
            ):
                if aspect not in dirty_aspects:
                    continue
                if aspect == "interaction":
                    ic = self._interaction_configs.get(node.id)
                    if ic is not None:
                        patches.append(
                            {
                                "id": node.id,
                                "aspect": "interaction",
                                "value": {"interaction": ic.to_dict()},
                            }
                        )
                    continue
                patch = node.patch(aspect)
                if aspect == "full" and node.layer == "scene":
                    _inject_interaction(
                        patch["value"], node.id, self._interaction_configs
                    )
                patches.append(patch)

        for object_id in removed:
            self._pending_surface_uniforms.pop(object_id, None)

        for object_id, uniforms in self._pending_surface_uniforms.items():
            patches.append(
                {
                    "id": object_id,
                    "aspect": "surface_uniforms",
                    "value": {"uniforms": dict(uniforms)},
                }
            )
        self._pending_surface_uniforms.clear()

        # Large Meshes travel as binary frames: queue the frame and replace the
        # arrays in the JSON patch with ``mesh_meta``.  The caller pushes the
        # queued frames before the JSON message.
        for patch in patches:
            value = patch.get("value")
            if not isinstance(value, dict):
                continue
            if patch.get("aspect") not in ("full", "content"):
                continue
            frame = self._strip_mesh_arrays(patch["id"], value)
            if frame is not None:
                self._pending_mesh_frames.append((patch["id"], frame))

        return patches, removed

    def full_state(
        self,
        *,
        styles_map: StylesMap | None = None,
        binary_meshes: bool = True,
    ) -> list[dict[str, Any]]:
        """Return all nodes serialized (for initial client sync / export).

        With ``binary_meshes=True`` (the default, client sync) a large Mesh's
        arrays are replaced by ``mesh_meta``; the frames are delivered by
        :meth:`mesh_frames`.  Export paths pass ``binary_meshes=False`` to keep
        the self-contained JSON arrays.
        """
        result: list[dict[str, Any]] = []
        for node in self._dfs_preorder():
            if isinstance(node, VizSceneObject):
                entity_dict = node.serialize(styles_map=styles_map)
            else:
                entity_dict = node.serialize()
            if node.layer == "scene":
                _inject_interaction(entity_dict, node.id, self._interaction_configs)
            if binary_meshes and node.layer == "scene":
                self._strip_mesh_arrays(node.id, entity_dict)
            result.append(entity_dict)
        return result

    def clear_dirty(self) -> None:
        """Reset dirty tracking on all nodes.

        Called after an initial full-state sync so a subsequent :meth:`flush`
        only sends changes made after the sync — not a redundant re-send of the
        whole scene, which would otherwise force the frontend to rebuild every
        object and orphan their CSS2D labels.
        """
        for node in self._dfs_preorder():
            node.consume_dirty()

    # -- Label look-up -----------------------------------------

    def get_label_ids(self, entity_id: str) -> list[str]:
        """Return the IDs of all labels attached to *entity_id*."""
        result: list[str] = []
        for oid, obj in self._objects.items():
            if obj.layer == "overlay" and obj.kind == "label":
                if getattr(obj.data, "parent_id", None) == entity_id:
                    result.append(oid)
        return result

    # -- Helpers -----------------------------------------------

    @property
    def entity_count(self) -> int:
        """Number of live objects."""
        return len(self._objects)

    # -- Control storage ---------------------------------------

    def add_control(self, ctrl: Any) -> None:
        """Register a control on the scene (stored separately from scene objects)."""
        self._controls[ctrl.id] = ctrl

    def add_control_group(self, group: Any) -> None:
        """Register a control group (UI controls) on the scene."""
        self._groups[group.id] = group

    def remove_control(self, cid: str) -> None:
        """Remove a control by ID."""
        self._controls.pop(cid, None)

    def remove_control_group(self, gid: str) -> None:
        """Remove a control group by ID."""
        self._groups.pop(gid, None)

    def clear_controls(self) -> None:
        """Remove all controls and groups."""
        self._controls.clear()
        self._groups.clear()


def _resolve_scene_entity(obj: Any) -> SceneEntity:
    """Resolve an MV to a :class:`SceneEntity`.

    Viz-level drawables (PointPath, …) are passed through unchanged.
    GeoEntities and Operators are returned as-is.
    MVs are resolved via :func:`pytanga.geometry.analyze`, reading the
    MV's ``algebra.opns`` flag.  A raw :class:`Conic` (an intermediate
    analysis result) is refined to its specific 2D entity so the
    visualizer can serialize it; :class:`Quadric3D` is left alone (it
    renders via the analytic ray path).
    """
    from pytanga.geometry.entities import Conic
    from pytanga.geometry.operators import Operator as GeoOperator

    if isinstance(obj, Conic):
        from pytanga.geometry import refine

        # ``refine`` returns ``object``; the concrete entity depends on the conic.
        return cast("SceneEntity", refine(obj))

    if isinstance(obj, SceneEntity):
        return obj

    from .sdf._compose import SdfElement as _SdfElement
    from .sdf.primitives import SdfNode as _SdfNode

    if isinstance(obj, (_SdfElement, _SdfNode)):
        # SDF objects are valid scene payloads but live outside ``SceneEntity``.
        return cast("SceneEntity", obj)

    if isinstance(obj, (GeoEntity, GeoOperator)):
        return cast("SceneEntity", obj)

    try:
        from pytanga.geometry import analyze

        result = analyze(obj)
        if result is None:
            raise ValueError(f"Could not analyze object: {obj!r}")
        # An MV may analyze to a raw ``Conic`` (grade-5 blade); refine it too,
        # just like the direct-Conic branch above.
        if isinstance(result, Conic):
            from pytanga.geometry import refine

            return cast("SceneEntity", refine(result))
        return result
    except ImportError:
        raise TypeError(
            f"Object of type {type(obj).__name__} is not a recognized "
            f"geometry entity, operator, or multivector."
        ) from None


def _style_for_surface(kind: str, material: SurfaceMaterial) -> Any:
    """Return a surface-carrying style instance for *kind*, or ``None``."""
    from ._styles import (
        BoxStyle,
        ConeStyle,
        CylinderStyle,
        DiskStyle,
        EllipsoidStyle,
        PlaneStyle,
        SphereStyle,
    )

    style_class = {
        "Box": BoxStyle,
        "Cone": ConeStyle,
        "Cylinder": CylinderStyle,
        "Disk": DiskStyle,
        "Ellipsoid": EllipsoidStyle,
        "Plane": PlaneStyle,
        "Sphere": SphereStyle,
    }.get(kind)
    if style_class is None:
        return None
    return style_class(surface=material)


def _generate_id() -> str:
    return generate_id()


def _inject_interaction(
    entity_dict: dict[str, Any],
    object_id: str,
    interaction_configs: dict[str, Any],
) -> None:
    """Inject the ``"interaction"`` field into a serialized entity dict.

    Only adds the field for scene-layer objects that have an enabled
    interaction config.  Overlay objects (labels, annotations) are
    skipped — they never have interaction configs.
    """
    ic = interaction_configs.get(object_id)
    if ic is not None and getattr(ic, "enabled", False):
        entity_dict["interaction"] = ic.to_dict()
