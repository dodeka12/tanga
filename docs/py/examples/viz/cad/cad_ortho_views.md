# Orthographic 3D pane, named views and fit-to-bounds

**Keywords:** cad · camera · orthographic · named view · fit to bounds · projection

A small scene (a unit-cube `Mesh` and a corner point) is shown in an
**orthographic** 3D pane: orbit controls still rotate/pan/zoom, but the
projection stays parallel so a CAD part keeps its proportions.  Clicking the
cube cycles the named views (`front` → `top` → `right` → `iso`): each
click changes the bounds the camera should contain and re-frames them with
`fit_to_bounds` before pointing the named view at them.

## Run

```bash
uv run python py/examples/viz/cad/cad_ortho_views.py
```

## Source

[`viz/cad/cad_ortho_views.py`](https://github.com/dodeka12/tanga/blob/main/py/examples/viz/cad/cad_ortho_views.py)

## Code

````python
# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""cad_ortho_views.py — Orthographic 3D pane, named views and fit-to-bounds.

A small scene (a unit-cube ``Mesh`` and a corner point) is shown in an
**orthographic** 3D pane: orbit controls still rotate/pan/zoom, but the
projection stays parallel so a CAD part keeps its proportions.  Clicking the
cube cycles the named views (``front`` → ``top`` → ``right`` → ``iso``): each
click changes the bounds the camera should contain and re-frames them with
``fit_to_bounds`` before pointing the named view at them.

Run with:  uv run python py/examples/viz/cad/cad_ortho_views.py

Keywords: cad, camera, orthographic, named view, fit to bounds, projection
"""

from pytanga.geometry import Mesh, MeshGroup, Point
from pytanga.viz import (
    CameraConfig3d,
    ClickEvent,
    InteractionConfig,
    InteractionEventType,
    InteractionTrigger,
    MeshStyle,
    PointStyle,
    Visualizer,
)

_VIEW_NAMES = ("front", "top", "right", "iso")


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
        (0, 2, 1),
        (4, 5, 6),
        (4, 6, 7),
        (0, 4, 7),
        (0, 7, 3),
        (1, 2, 6),
        (1, 6, 5),
        (0, 1, 5),
        (0, 5, 4),
        (3, 7, 6),
        (3, 6, 2),
    ]
    keys = ("face:-z", "face:+z", "face:-x", "face:+x", "face:-y", "face:+y")
    groups = tuple(
        MeshGroup(key=key, start=2 * i, count=2) for i, key in enumerate(keys)
    )
    return Mesh(positions, indices, groups)


viz = Visualizer(
    title="Tanga — CAD Orthographic Views",
    camera=CameraConfig3d(
        position=(4.0, 3.0, 5.0),
        target=(0.0, 0.0, 0.0),
        projection="orthographic",
        height=3.0,
    ),
)
viz.add(
    unit_cube(),
    entity_id="box",
    style=MeshStyle(color="#9fb4cc", shading="flat"),
)
viz.add(
    Point(0.5, 0.5, 0.5),
    entity_id="corner",
    style=PointStyle(color="#ff8844", size=0.08),
)

_step = 0


async def on_click(event: ClickEvent) -> None:
    """Cycle the named views and re-frame the changed bounds."""
    global _step
    name = _VIEW_NAMES[_step % len(_VIEW_NAMES)]
    # Grow the bounds every click so the re-framing is visible.
    reach = 1.0 + (_step % 3) * 0.5
    _step += 1
    min_pt = (-reach, -reach, -reach)
    max_pt = (reach, reach, reach)
    viz.fit_to_bounds(min_pt, max_pt, projection="orthographic")
    viz.set_named_view(name, min_pt=min_pt, max_pt=max_pt, projection="orthographic")
    print(f"click: object_id={event.object_id} view={name} bounds=±{reach:.1f}")


viz.set_interaction(
    "box",
    InteractionConfig(
        enabled=True,
        triggers=[InteractionTrigger(event_type=InteractionEventType.CLICK)],
    ),
)
viz.on_interaction("box", InteractionEventType.CLICK, on_click)

viz.show()
viz.wait()
````
