# Face, edge and vertex picking precedence on a box

**Keywords:** cad · sub-shape · picking · hit_priority · hover · select-through · Mesh

One unit cube is drawn as three sub-shape entities with per-entity pick
precedence (`hit_priority`):

* `box`      — one `Mesh` with the six named faces (priority 0)
* `edges`    — a keyed `Curve` with the twelve edges (priority 5)
* `vertices` — a keyed `PointSet` with the eight corners (priority 10)

Click anywhere on the cube: the handler prints the picked entity and its
`group_id`.  Near a corner the vertex wins over the edge, near an edge the
edge wins over the face, and on a face interior the face group is reported.
The faces are transparent (opacity 0.35, double-sided with alpha-hashed
transparency) so the back faces show through, and the edge curve carries a
negative `depth_bias` so the edges draw cleanly over front and back faces
without z-fighting.  Hovering a sub-shape applies a highlight preset (cleared
when the pointer leaves).  On the face entity, Shift-click steps through the
faces along the ray (`pick_through`): each Shift-click reports the next
`hit_index` of `hit_count` so a face behind the front one can be selected.

## Run

```bash
uv run python py/examples/viz/cad/cad_subshape_select.py
```

## Source

[`viz/cad/cad_subshape_select.py`](https://github.com/dodeka12/tanga/blob/main/py/examples/viz/cad/cad_subshape_select.py)

## Code

````python
# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""cad_subshape_select.py — Face, edge and vertex picking precedence on a box.

One unit cube is drawn as three sub-shape entities with per-entity pick
precedence (``hit_priority``):

* ``box``      — one ``Mesh`` with the six named faces (priority 0)
* ``edges``    — a keyed ``Curve`` with the twelve edges (priority 5)
* ``vertices`` — a keyed ``PointSet`` with the eight corners (priority 10)

Click anywhere on the cube: the handler prints the picked entity and its
``group_id``.  Near a corner the vertex wins over the edge, near an edge the
edge wins over the face, and on a face interior the face group is reported.
The faces are transparent (opacity 0.35, double-sided with alpha-hashed
transparency) so the back faces show through, and the edge curve carries a
negative ``depth_bias`` so the edges draw cleanly over front and back faces
without z-fighting.  Hovering a sub-shape applies a highlight preset (cleared
when the pointer leaves).  On the face entity, Shift-click steps through the
faces along the ray (``pick_through``): each Shift-click reports the next
``hit_index`` of ``hit_count`` so a face behind the front one can be selected.

Run with:  uv run python py/examples/viz/cad/cad_subshape_select.py

Keywords: cad, sub-shape, picking, hit_priority, hover, select-through, Mesh
"""

from pytanga.geometry import Curve, Mesh, MeshGroup, Point, PointSet
from pytanga.viz import (
    ClickEvent,
    CurveStyle,
    HoverEvent,
    InteractionConfig,
    InteractionEventType,
    InteractionTrigger,
    MeshStyle,
    ModifierKey,
    PointStyle,
    Visualizer,
)

# Cube corners, indexed 0..7 (bottom face z = -0.5, top face z = +0.5).
_CORNERS = [
    (-0.5, -0.5, -0.5),
    (0.5, -0.5, -0.5),
    (0.5, 0.5, -0.5),
    (-0.5, 0.5, -0.5),
    (-0.5, -0.5, 0.5),
    (0.5, -0.5, 0.5),
    (0.5, 0.5, 0.5),
    (-0.5, 0.5, 0.5),
]

# The twelve cube edges as corner-index pairs.
_EDGES = [
    (0, 1),
    (1, 2),
    (2, 3),
    (3, 0),
    (4, 5),
    (5, 6),
    (6, 7),
    (7, 4),
    (0, 4),
    (1, 5),
    (2, 6),
    (3, 7),
]


def unit_cube_mesh() -> Mesh:
    """Return the unit cube as one Mesh with six named face groups."""
    indices = [
        (0, 3, 2),
        (0, 2, 1),  # face:-z
        (4, 5, 6),
        (4, 6, 7),  # face:+z
        (0, 4, 7),
        (0, 7, 3),  # face:-x
        (1, 2, 6),
        (1, 6, 5),  # face:+x
        (0, 1, 5),
        (0, 5, 4),  # face:-y
        (3, 7, 6),
        (3, 6, 2),  # face:+y
    ]
    keys = ("face:-z", "face:+z", "face:-x", "face:+x", "face:-y", "face:+y")
    groups = tuple(
        MeshGroup(key=key, start=2 * i, count=2) for i, key in enumerate(keys)
    )
    return Mesh(_CORNERS, indices, groups)


def unit_cube_edges() -> Curve:
    """Return the twelve cube edges as one keyed Curve (12 paths)."""
    paths = [[Point(*_CORNERS[a]), Point(*_CORNERS[b])] for a, b in _EDGES]
    keys = tuple(f"edge:{i}" for i in range(len(_EDGES)))
    return Curve(paths, group_keys=keys)


def unit_cube_vertices() -> PointSet:
    """Return the eight cube corners as one keyed PointSet (8 points)."""
    keys = tuple(f"vertex:{i}" for i in range(len(_CORNERS)))
    return PointSet([Point(*c) for c in _CORNERS], group_keys=keys)


viz = Visualizer(title="Tanga — CAD Sub-Shape Selection")

viz.add(
    unit_cube_mesh(),
    entity_id="box",
    style=MeshStyle(
        color="#9fb4cc",
        shading="flat",
        opacity=0.35,
        double_sided=True,
        transparent_order="alpha_hash",
    ),
)
viz.add(
    unit_cube_edges(),
    entity_id="edges",
    style=CurveStyle(
        color="#223344",
        opacity=0.95,
        thickness=2.5,
        depth_bias=-2.0,
        render_order=1,
    ),
)
viz.add(
    unit_cube_vertices(),
    entity_id="vertices",
    style=PointStyle(color="#ff8844", size=0.06),
)


_hovered: tuple[str, str] | None = None


async def on_hover(event: HoverEvent) -> None:
    """Highlight the hovered sub-shape and clear the preset on leave."""
    global _hovered
    print(
        f"hover: object_id={event.object_id} group_id={event.group_id} "
        f"enter={event.enter}"
    )
    if _hovered is not None:
        entity_id, group_key = _hovered
        viz.clear_group_style(entity_id, group_key)
        _hovered = None
    if event.enter and event.group_id is not None:
        viz.set_group_style(event.object_id, event.group_id, color="#ffcc44")
        _hovered = (event.object_id, event.group_id)


async def on_click(event: ClickEvent) -> None:
    """Print the picked entity, its sub-shape group and the hit-list position."""
    hit_text = ""
    if event.hit_count is not None:
        hit_text = f" hit_index={event.hit_index} hit_count={event.hit_count}"
    print(f"click: object_id={event.object_id} group_id={event.group_id}{hit_text}")


_CLICK = InteractionTrigger(event_type=InteractionEventType.CLICK)
_SHIFT_CLICK = InteractionTrigger(
    event_type=InteractionEventType.CLICK,
    modifiers=frozenset({ModifierKey.SHIFT}),
)
_configs = {
    "box": InteractionConfig(
        enabled=True,
        triggers=[_CLICK, _SHIFT_CLICK],
        hit_priority=0,
        pick_radius_px=8,
        pick_through=True,
        pick_through_modifiers=frozenset({ModifierKey.SHIFT}),
    ),
    "edges": InteractionConfig(
        enabled=True,
        triggers=[_CLICK],
        hit_priority=5,
        pick_radius_px=8,
    ),
    "vertices": InteractionConfig(
        enabled=True,
        triggers=[_CLICK],
        hit_priority=10,
        pick_radius_px=8,
    ),
}
for _entity_id, _config in _configs.items():
    viz.set_interaction(_entity_id, _config)
    viz.on_interaction(_entity_id, InteractionEventType.CLICK, on_click)
    viz.on_interaction(_entity_id, InteractionEventType.HOVER, on_hover)

viz.show()
viz.wait()
````
