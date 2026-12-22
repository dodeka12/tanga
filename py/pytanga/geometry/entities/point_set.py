# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""PointSet entity data class."""

from __future__ import annotations

from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from typing import TYPE_CHECKING

from ._coerce import to_point
from .point import Point

if TYPE_CHECKING:
    from pytanga.algebra._mv import MV


@dataclass(frozen=True)
class PointSet:
    """A finite collection of points (single / pair / triplet / … / n-tuple).

    ``kind`` is an optional descriptive tag (``single``, ``pair``,
    ``triplet``, ``quadruplet``, ``n_tuple``) used by the visualizer.
    ``group_keys`` optionally names each point (parallel to ``points``) so the
    viewer can address, style and pick sub-shapes (e.g. CAD vertices) —
    ``None`` keeps the ungrouped behaviour.
    """

    points: tuple[Point, ...]
    kind: str | None = None
    group_keys: tuple[str, ...] | None = None

    def __init__(
        self,
        points: Iterable["Point | MV"],
        kind: str | None = None,
        group_keys: Iterable[str] | None = None,
    ) -> None:
        converted = tuple(to_point(p) for p in points)
        keys: tuple[str, ...] | None = None
        if group_keys is not None:
            keys = tuple(group_keys)
            if len(keys) != len(converted):
                raise ValueError(
                    f"group_keys must match points: got {len(keys)} keys for "
                    f"{len(converted)} points"
                )
            for key in keys:
                if not isinstance(key, str) or not key:
                    raise ValueError(
                        f"group_keys entries must be non-empty strings, got {key!r}"
                    )
        object.__setattr__(self, "points", converted)
        object.__setattr__(self, "kind", kind)
        object.__setattr__(self, "group_keys", keys)

    def __len__(self) -> int:
        return len(self.points)

    def __iter__(self) -> Iterator[Point]:
        return iter(self.points)

    def __getitem__(self, index: int) -> Point:
        return self.points[index]

    def __repr__(self) -> str:
        return f"PointSet({self.points})"
