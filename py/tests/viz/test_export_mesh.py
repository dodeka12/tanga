# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for HTML and glTF export of Mesh, group styles and keyed sub-shapes."""

from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Any

from pytanga.geometry import Curve, Mesh, MeshGroup, Point, PointSet


def _cube_mesh() -> Mesh:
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


def _glb_json(data: bytes) -> dict[str, Any]:
    """Return the JSON chunk of a GLB byte string."""
    assert data[:4] == b"glTF"
    length, ctype = struct.unpack_from("<II", data, 12)
    assert ctype == 0x4E4F534A
    result: dict[str, Any] = json.loads(data[20 : 20 + length].decode("utf-8"))
    return result


def _styled_scene() -> Any:
    """Return a visualizer with the box, a group highlight and a hidden face."""
    from pytanga.viz import MeshStyle, Visualizer

    viz = Visualizer(add_default_axes=False, add_default_grid=False)
    viz.add(
        _cube_mesh(),
        entity_id="box",
        style=MeshStyle(color="#9fb4cc", opacity=1.0),
    )
    viz.set_group_style("box", "face:+z", color="#ff8844", opacity=0.5)
    viz.set_group_style("box", "face:-z", visible=False)
    return viz


def _unstyled_gltf() -> dict[str, Any]:
    """Return the glTF JSON for the box without group overrides."""
    from pytanga.viz import MeshStyle, Visualizer
    from pytanga.viz.export._gltf import build_glb

    viz = Visualizer(add_default_axes=False, add_default_grid=False)
    viz.add(_cube_mesh(), entity_id="box", style=MeshStyle(color="#9fb4cc"))
    entities = viz._scene.full_state(binary_meshes=False)  # noqa: SLF001
    return _glb_json(build_glb(entities, viz._config))  # noqa: SLF001


class TestHtmlExportMesh:
    def test_exported_state_contains_mesh_arrays_and_group_styles(
        self, tmp_path: Path
    ) -> None:
        viz = _styled_scene()
        out = tmp_path / "cad_mesh.html"
        viz.export_snapshot(out, overwrite=True)
        html = out.read_text(encoding="utf-8")
        assert '"kind": "Mesh"' in html
        assert '"positions"' in html
        assert '"group_styles"' in html
        assert "face:+z" in html
        assert "#ff8844" in html
        # Export keeps the JSON arrays (binary mesh_meta is a wire-only detail).
        assert '"mesh_meta"' not in html

    def test_export_includes_keyed_curve_and_pointset(self, tmp_path: Path) -> None:
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        viz.add(
            Curve(
                [
                    [Point(0.0, 0.0, 0.0), Point(1.0, 0.0, 0.0)],
                    [Point(1.0, 0.0, 0.0), Point(1.0, 1.0, 0.0)],
                ],
                group_keys=("edge:0", "edge:1"),
            ),
            entity_id="edges",
        )
        viz.add(
            PointSet(
                [Point(0.0, 0.0, 0.0), Point(1.0, 1.0, 0.0)],
                group_keys=("vertex:0", "vertex:1"),
            ),
            entity_id="vertices",
        )
        out = tmp_path / "subshape.html"
        viz.export_snapshot(out, overwrite=True)
        html = out.read_text(encoding="utf-8")
        assert '"kind": "Curve"' in html
        assert '"kind": "PointSet"' in html
        assert "edge:0" in html
        assert "vertex:0" in html


class TestGltfExportMesh:
    def test_styled_box_exports_one_primitive_per_visible_group(self) -> None:
        from pytanga.viz.export._gltf import build_glb

        viz = _styled_scene()
        entities = viz._scene.full_state(binary_meshes=False)  # noqa: SLF001
        gltf = _glb_json(build_glb(entities, viz._config))  # noqa: SLF001
        # 6 faces minus the hidden `face:-z` one.
        assert len(gltf["meshes"]) == 1
        assert len(gltf["meshes"][0]["primitives"]) == 5

    def test_styled_group_material_carries_color_and_opacity(self) -> None:
        from pytanga.viz.export._gltf import _hex_to_rgba, build_glb

        viz = _styled_scene()
        entities = viz._scene.full_state(binary_meshes=False)  # noqa: SLF001
        gltf = _glb_json(build_glb(entities, viz._config))  # noqa: SLF001
        expected = [*_hex_to_rgba("#ff8844")[:3], 0.5]
        factors = [
            m["pbrMetallicRoughness"]["baseColorFactor"] for m in gltf["materials"]
        ]
        assert expected in factors
        highlighted = next(
            m
            for m in gltf["materials"]
            if m["pbrMetallicRoughness"]["baseColorFactor"] == expected
        )
        assert highlighted["alphaMode"] == "BLEND"

    def test_unstyled_box_exports_one_primitive(self) -> None:
        gltf = _unstyled_gltf()
        assert len(gltf["meshes"]) == 1
        assert len(gltf["meshes"][0]["primitives"]) == 1
        assert gltf["meshes"][0]["primitives"][0]["mode"] == 4

    def test_glb_export_via_visualizer(self, tmp_path: Path) -> None:
        viz = _styled_scene()
        out = tmp_path / "cad_mesh.glb"
        viz.export_glb(out, overwrite=True)
        gltf = _glb_json(out.read_bytes())
        assert gltf["asset"]["version"] == "2.0"
        assert any(len(mesh["primitives"]) == 5 for mesh in gltf["meshes"])


class TestGltfExportKeyedSubShapes:
    def test_curve_exports_one_lines_primitive_per_path(self) -> None:
        from pytanga.viz.export._gltf import build_glb
        from pytanga.viz.scene import Scene

        scene = Scene()
        scene.add(
            Curve(
                [
                    [Point(0.0, 0.0, 0.0), Point(1.0, 0.0, 0.0)],
                    [Point(1.0, 0.0, 0.0), Point(1.0, 1.0, 0.0)],
                ],
                group_keys=("edge:0", "edge:1"),
            )
        )
        gltf = _glb_json(build_glb(scene.full_state(binary_meshes=False), scene.config))
        mesh = gltf["meshes"][0]
        assert len(mesh["primitives"]) == 2
        assert all(p["mode"] == 1 for p in mesh["primitives"])

    def test_point_set_exports_one_sphere_primitive_per_point(self) -> None:
        from pytanga.viz.export._gltf import build_glb
        from pytanga.viz.scene import Scene

        scene = Scene()
        scene.add(
            PointSet(
                [Point(0.0, 0.0, 0.0), Point(1.0, 1.0, 0.0)],
                group_keys=("vertex:0", "vertex:1"),
            )
        )
        gltf = _glb_json(build_glb(scene.full_state(binary_meshes=False), scene.config))
        mesh = gltf["meshes"][0]
        assert len(mesh["primitives"]) == 2
        assert all(p["mode"] == 4 for p in mesh["primitives"])
