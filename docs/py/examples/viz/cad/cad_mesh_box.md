# One unit-cube Mesh with six named face groups

**Keywords:** cad · mesh · Mesh · sub-shape · groups · group style · picking · CAD

A CAD solid is drawn as **one** `Mesh` entity: 8 vertices, 12 triangles and
six named triangle groups (one per B-Rep face).  The top face is highlighted
and the bottom face is hidden through the per-group style overlay, which
restyles a sub-shape without re-sending the mesh.  Clicking a face reports its
group key, triangle index and world-space normal, and moves the highlight to
the picked face.  Orbit the viewer to see the whole box.

## Run

```bash
uv run python py/examples/viz/cad/cad_mesh_box.py
```

## Source

[`viz/cad/cad_mesh_box.py`](https://github.com/dodeka12/tanga/blob/main/py/examples/viz/cad/cad_mesh_box.py)

## Code

````python
# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""cad_mesh_box.py — One unit-cube Mesh with six named face groups.

A CAD solid is drawn as **one** ``Mesh`` entity: 8 vertices, 12 triangles and
six named triangle groups (one per B-Rep face).  The top face is highlighted
and the bottom face is hidden through the per-group style overlay, which
restyles a sub-shape without re-sending the mesh.  Clicking a face reports its
group key, triangle index and world-space normal, and moves the highlight to
the picked face.  Orbit the viewer to see the whole box.

Run with:  uv run python py/examples/viz/cad/cad_mesh_box.py

Keywords: cad, mesh, Mesh, sub-shape, groups, group style, picking, CAD
"""

from pytanga.geometry import Mesh, MeshGroup
from pytanga.viz import (
    ClickEvent,
    InteractionConfig,
    InteractionEventType,
    InteractionTrigger,
    MeshStyle,
    Visualizer,
)


def unit_cube() -> Mesh:
    """Return a unit cube centred at the origin as one Mesh with six face groups."""
    h = 0.5
    positions = [
        (-h, -h, -h),
        (h, -h, -h),
        (h, h, -h),
        (-h, h, -h),
        (-h, -h, h),
        (h, -h, h),
        (h, h, h),
        (-h, h, h),
    ]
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
    return Mesh(positions, indices, groups)


viz = Visualizer(title="Tanga — CAD Mesh Box")
box = unit_cube()
viz.add(
    box,
    entity_id="box",
    style=MeshStyle(color="#9fb4cc", shading="flat"),
)

# Per-group styling: restyle or hide one named sub-shape without re-sending the
# mesh.  ``visible=False`` hides the group and removes it from picking.
viz.set_group_style("box", "face:+z", color="#ff8844")
viz.set_group_style("box", "face:-y", visible=False)
# Restore the top face's default look:
# viz.clear_group_style("box", "face:+z")

# Click picking: a 12 px screen-space pick radius widens the hit threshold.
viz.set_interaction(
    "box",
    InteractionConfig(
        enabled=True,
        triggers=[InteractionTrigger(event_type=InteractionEventType.CLICK)],
        hit_priority=0,
        pick_radius_px=12,
    ),
)

_highlighted: str | None = "face:+z"


async def on_click(event: ClickEvent) -> None:
    """Report the picked face and move the highlight to it."""
    global _highlighted

    normal = event.world_normal
    normal_text = (
        "(non-surface)"
        if normal is None
        else f"({normal.x:+.2f}, {normal.y:+.2f}, {normal.z:+.2f})"
    )
    print(
        f"click: object_id={event.object_id} group_id={event.group_id} "
        f"triangle_index={event.triangle_index} world_normal={normal_text}"
    )
    if event.group_id is None:
        return
    if _highlighted is not None and _highlighted != event.group_id:
        viz.clear_group_style("box", _highlighted)
    viz.set_group_style("box", event.group_id, color="#ffcc44")
    _highlighted = event.group_id


viz.on_interaction("box", InteractionEventType.CLICK, on_click)

viz.show()
viz.wait()
````
