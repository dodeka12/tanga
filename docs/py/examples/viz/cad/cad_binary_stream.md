# High-resolution Mesh over the binary frame path

**Keywords:** cad · mesh · binary frame · websocket · tessellation · update_entity · Mesh

A UV sphere is tessellated into one `Mesh` with two named hemisphere groups
(`south` / `north`).  At this resolution the geometry is well above the
binary threshold, so the vertex/triangle arrays travel as a binary WebSocket
frame (`TGM` magic) and the JSON carries only `mesh_meta` (counts + group
keys).  Clicking the sphere re-tessellates it at the next resolution in a
short cycle; the rebuild again uses the binary frame path and re-fits the camera
to the solid's bounds.

## Run

```bash
uv run python py/examples/viz/cad/cad_binary_stream.py
```

## Source

[`viz/cad/cad_binary_stream.py`](https://github.com/dodeka12/tanga/blob/main/py/examples/viz/cad/cad_binary_stream.py)

## Code

````python
# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""cad_binary_stream.py — High-resolution Mesh over the binary frame path.

A UV sphere is tessellated into one ``Mesh`` with two named hemisphere groups
(``south`` / ``north``).  At this resolution the geometry is well above the
binary threshold, so the vertex/triangle arrays travel as a binary WebSocket
frame (``TGM`` magic) and the JSON carries only ``mesh_meta`` (counts + group
keys).  Clicking the sphere re-tessellates it at the next resolution in a
short cycle; the rebuild again uses the binary frame path and re-fits the camera
to the solid's bounds.

Run with:  uv run python py/examples/viz/cad/cad_binary_stream.py

Keywords: cad, mesh, binary frame, websocket, tessellation, update_entity, Mesh
"""

import math

from pytanga.geometry import Mesh, MeshGroup
from pytanga.viz import (
    ClickEvent,
    InteractionConfig,
    InteractionEventType,
    InteractionTrigger,
    MeshStyle,
    Visualizer,
)

# Sphere resolutions cycled on each click: (latitude rings, longitude segments).
_RESOLUTIONS: tuple[tuple[int, int], ...] = ((24, 40), (16, 28), (32, 56))


def uv_sphere(lat_rings: int, lon_segments: int, radius: float = 1.0) -> Mesh:
    """Return a UV sphere as one Mesh with ``south`` / ``north`` hemisphere groups."""
    positions: list[tuple[float, float, float]] = []
    for lat in range(lat_rings + 1):
        theta = math.pi * lat / lat_rings
        sin_t, cos_t = math.sin(theta), math.cos(theta)
        for lon in range(lon_segments + 1):
            phi = 2.0 * math.pi * lon / lon_segments
            positions.append(
                (
                    radius * sin_t * math.cos(phi),
                    radius * cos_t,
                    radius * sin_t * math.sin(phi),
                )
            )
    stride = lon_segments + 1
    indices: list[tuple[int, int, int]] = []
    for lat in range(lat_rings):
        for lon in range(lon_segments):
            a = lat * stride + lon
            b = a + stride
            indices.append((a, b, a + 1))
            indices.append((b, b + 1, a + 1))
    south_rows = lat_rings // 2
    south_count = south_rows * lon_segments * 2
    north_count = len(indices) - south_count
    groups = (
        MeshGroup(key="south", start=0, count=south_count),
        MeshGroup(key="north", start=south_count, count=north_count),
    )
    return Mesh(positions, indices, groups)


viz = Visualizer(title="Tanga — CAD Binary Mesh Stream")
_step = 0

viz.add(
    uv_sphere(*_RESOLUTIONS[0]),
    entity_id="solid",
    style=MeshStyle(color="#9fb4cc", shading="smooth", double_sided=True),
)


async def on_click(event: ClickEvent) -> None:
    """Re-tessellate the solid at the next resolution in the cycle."""
    global _step
    _step = (_step + 1) % len(_RESOLUTIONS)
    lat_rings, lon_segments = _RESOLUTIONS[_step]
    viz.update_entity("solid", uv_sphere(lat_rings, lon_segments))
    # Re-frame the rebuilt solid (its extent is the unit sphere).
    viz.fit_to_bounds((-1.0, -1.0, -1.0), (1.0, 1.0, 1.0))
    print(
        f"click: object_id={event.object_id} group_id={event.group_id} "
        f"→ re-tessellated to {lat_rings}×{lon_segments} rings "
        f"({lat_rings * lon_segments * 2} triangles, binary frame path)"
    )
    viz.flush()


viz.set_interaction(
    "solid",
    InteractionConfig(
        enabled=True,
        triggers=[InteractionTrigger(event_type=InteractionEventType.CLICK)],
        pick_radius_px=10,
    ),
)
viz.on_interaction("solid", InteractionEventType.CLICK, on_click)

viz.show()
viz.wait()
````
