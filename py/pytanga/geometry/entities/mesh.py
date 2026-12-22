# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Triangle-mesh entity data classes.

A :class:`Mesh` is a triangle soup with contiguous, named triangle ranges
(:class:`MeshGroup`).  The groups are the visualizer's unit of sub-shape
addressing: styling, hiding and picking all speak in group keys, which the
caller owns (e.g. BladeCAD sub-shape identifiers) — the viewer never invents
or renames them.

Like :class:`~pytanga.geometry.Box`, a mesh is visualization-only: it has no
multivector representation and cannot be passed to
:func:`~pytanga.geometry.create` or produced by
:func:`~pytanga.geometry.analyze`.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Iterator
from dataclasses import dataclass

Vec3 = tuple[float, float, float]
Triangle = tuple[int, int, int]


def _as_vec3(value: Iterable[float], *, what: str, index: int) -> Vec3:
    """Coerce one 3-vector to a finite float triple."""
    coords = tuple(float(v) for v in value)
    if len(coords) != 3:
        raise ValueError(f"{what}[{index}] must have 3 coordinates, got {len(coords)}")
    if not all(math.isfinite(c) for c in coords):
        raise ValueError(f"{what}[{index}] must be finite, got {coords!r}")
    return (coords[0], coords[1], coords[2])


def _as_triangle(value: Iterable[int], *, index: int, vertex_count: int) -> Triangle:
    """Coerce one index triple, validating every vertex index is in range."""
    raw = tuple(value)
    if len(raw) != 3:
        raise ValueError(f"indices[{index}] must have 3 entries, got {len(raw)}")
    tri: list[int] = []
    for v in raw:
        if isinstance(v, bool) or not isinstance(v, int):
            raise ValueError(
                f"indices[{index}] must contain integers, got {type(v).__name__}"
            )
        if v < 0 or v >= vertex_count:
            raise ValueError(
                f"indices[{index}] has vertex index {v} outside [0, {vertex_count})"
            )
        tri.append(v)
    return (tri[0], tri[1], tri[2])


@dataclass(frozen=True)
class MeshGroup:
    """One named, contiguous range of triangles inside a :class:`Mesh`.

    Attributes:
        key: Caller-owned group identifier (unique within the mesh).
        start: First triangle index of the range (0-based).
        count: Number of triangles in the range (must be positive).
        visible: Whether the group is drawn and pickable.
    """

    key: str
    start: int
    count: int
    visible: bool = True

    def __post_init__(self) -> None:
        if not isinstance(self.key, str) or not self.key:
            raise ValueError(
                f"MeshGroup key must be a non-empty string, got {self.key!r}"
            )
        if isinstance(self.start, bool) or not isinstance(self.start, int):
            raise ValueError(
                f"MeshGroup start must be an int, got {type(self.start).__name__}"
            )
        if self.start < 0:
            raise ValueError(f"MeshGroup start must be >= 0, got {self.start}")
        if isinstance(self.count, bool) or not isinstance(self.count, int):
            raise ValueError(
                f"MeshGroup count must be an int, got {type(self.count).__name__}"
            )
        if self.count <= 0:
            raise ValueError(f"MeshGroup count must be > 0, got {self.count}")
        object.__setattr__(self, "visible", bool(self.visible))

    def to_dict(self) -> dict[str, object]:
        """Return the group's wire dict (the serializer's ``groups`` entry)."""
        return {
            "key": self.key,
            "start": self.start,
            "count": self.count,
            "visible": self.visible,
        }


@dataclass(frozen=True)
class Mesh:
    """A triangle mesh with named, contiguous triangle groups.

    The mesh stores shape-only data (no placement); move, rotate or scale it
    through the node transform like every other out-of-scope entity.

    Attributes:
        positions: Vertex positions, one ``(x, y, z)`` triple per vertex.
        indices: Triangle vertex-index triples (each within ``positions``).
        groups: Named triangle ranges; ranges must not overlap and keys must
            be unique.  May be empty (a plain unnamed triangle soup).
        normals: Optional per-vertex normals (parallel to ``positions``).
            ``None`` lets the frontend compute smooth normals.
    """

    positions: tuple[Vec3, ...]
    indices: tuple[Triangle, ...]
    groups: tuple[MeshGroup, ...]
    normals: tuple[Vec3, ...] | None = None

    def __init__(
        self,
        positions: Iterable[Iterable[float]],
        indices: Iterable[Iterable[int]],
        groups: Iterable[MeshGroup],
        normals: Iterable[Iterable[float]] | None = None,
    ) -> None:
        pos = tuple(
            _as_vec3(p, what="positions", index=i) for i, p in enumerate(positions)
        )
        if not pos:
            raise ValueError("Mesh positions must not be empty")

        tris = tuple(
            _as_triangle(t, index=i, vertex_count=len(pos))
            for i, t in enumerate(indices)
        )
        if not tris:
            raise ValueError("Mesh indices must not be empty")

        grp = tuple(groups)
        for g in grp:
            if not isinstance(g, MeshGroup):
                raise TypeError(
                    f"Mesh groups must be MeshGroup instances, got {type(g).__name__}"
                )
        self._validate_groups(grp, len(tris))

        nrm: tuple[Vec3, ...] | None = None
        if normals is not None:
            nrm = tuple(
                _as_vec3(n, what="normals", index=i) for i, n in enumerate(normals)
            )
            if len(nrm) != len(pos):
                raise ValueError(
                    f"Mesh normals must match positions: got {len(nrm)} normals "
                    f"for {len(pos)} positions"
                )

        object.__setattr__(self, "positions", pos)
        object.__setattr__(self, "indices", tris)
        object.__setattr__(self, "groups", grp)
        object.__setattr__(self, "normals", nrm)

    @staticmethod
    def _validate_groups(groups: tuple[MeshGroup, ...], triangle_count: int) -> None:
        """Validate keys and ranges against *triangle_count*."""
        seen_keys: set[str] = set()
        for g in groups:
            if g.key in seen_keys:
                raise ValueError(f"Duplicate MeshGroup key {g.key!r}")
            seen_keys.add(g.key)
            if g.start + g.count > triangle_count:
                raise ValueError(
                    f"MeshGroup {g.key!r} range [{g.start}, {g.start + g.count}) "
                    f"exceeds the {triangle_count} triangles"
                )
        ordered = sorted(groups, key=lambda g: g.start)
        for prev, cur in zip(ordered, ordered[1:]):
            if prev.start + prev.count > cur.start:
                raise ValueError(f"MeshGroups {prev.key!r} and {cur.key!r} overlap")

    def __len__(self) -> int:
        """Return the number of triangles."""
        return len(self.indices)

    def __iter__(self) -> Iterator[Triangle]:
        """Iterate over the triangle vertex-index triples."""
        return iter(self.indices)

    def __repr__(self) -> str:
        return (
            f"Mesh(vertices={len(self.positions)}, "
            f"triangles={len(self.indices)}, groups={len(self.groups)})"
        )
