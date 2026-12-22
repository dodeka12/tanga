# Export a group-styled Mesh to HTML and glTF

**Keywords:** cad · mesh · export · HTML · glTF · group style · snapshot

A unit-cube `Mesh` with two group overrides (`face:+z` highlighted, `face:-y`
hidden) is exported two ways: a self-contained HTML snapshot that opens in any
browser with the group colours intact, and a binary glTF (`.glb`) where every
visible group becomes its own primitive/material.

## Run

```bash
uv run python py/examples/viz/cad/cad_export.py
```

## Source

[`viz/cad/cad_export.py`](https://github.com/dodeka12/tanga/blob/main/py/examples/viz/cad/cad_export.py)

## Code

````python
# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""cad_export.py — Export a group-styled Mesh to HTML and glTF.

A unit-cube ``Mesh`` with two group overrides (``face:+z`` highlighted, ``face:-y``
hidden) is exported two ways: a self-contained HTML snapshot that opens in any
browser with the group colours intact, and a binary glTF (``.glb``) where every
visible group becomes its own primitive/material.

Run with:  uv run python py/examples/viz/cad/cad_export.py

Keywords: cad, mesh, export, HTML, glTF, group style, snapshot
"""

from pathlib import Path

from pytanga.geometry import Mesh, MeshGroup
from pytanga.viz import MeshStyle, Visualizer

_OUTPUT_DIR = Path("_output")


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


viz = Visualizer(
    title="Tanga — CAD Mesh Export",
    add_default_axes=False,
    add_default_grid=False,
)
viz.add(
    unit_cube(),
    entity_id="box",
    style=MeshStyle(color="#9fb4cc", shading="flat"),
)

# Two group overrides: one highlight, one hidden face.
viz.set_group_style("box", "face:+z", color="#ff8844")
viz.set_group_style("box", "face:-y", visible=False)

# Static exports read the in-memory scene — no server needed.
_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
html_path = _OUTPUT_DIR / "cad_mesh.html"
glb_path = _OUTPUT_DIR / "cad_mesh.glb"

viz.export_snapshot(html_path, overwrite=True)
print(f"Exported {html_path} — open it in any browser (group colours included).")

viz.export_glb(glb_path, overwrite=True)
print(f"Exported {glb_path} — open with Blender or <model-viewer>.")
````
