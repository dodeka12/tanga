# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for the ``Mesh`` entity, ``MeshStyle``, serializer and decompose."""

from __future__ import annotations

import pytest

from pytanga.geometry import Mesh, MeshGroup


def _unit_cube() -> tuple[list[tuple[float, float, float]], list[tuple[int, int, int]]]:
    """Return the 8 positions and 12 triangles of a unit cube centred at origin."""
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
        (0, 2, 1),  # -z
        (4, 5, 6),
        (4, 6, 7),  # +z
        (0, 4, 7),
        (0, 7, 3),  # -x
        (1, 2, 6),
        (1, 6, 5),  # +x
        (0, 1, 5),
        (0, 5, 4),  # -y
        (3, 7, 6),
        (3, 6, 2),  # +y
    ]
    return positions, indices


def _cube_groups() -> tuple[MeshGroup, ...]:
    """Return the six face groups of :func:`_unit_cube` (2 triangles each)."""
    keys = ("face:-z", "face:+z", "face:-x", "face:+x", "face:-y", "face:+y")
    return tuple(MeshGroup(key=key, start=2 * i, count=2) for i, key in enumerate(keys))


def cube_mesh() -> Mesh:
    """Return the shared unit-cube ``Mesh`` used across the mesh tests."""
    positions, indices = _unit_cube()
    return Mesh(positions, indices, _cube_groups())


class TestMeshGroupConstruction:
    def test_fields_and_defaults(self) -> None:
        group = MeshGroup(key="face:+z", start=2, count=2)
        assert group.key == "face:+z"
        assert group.start == 2
        assert group.count == 2
        assert group.visible is True

    def test_to_dict(self) -> None:
        assert MeshGroup("g", 0, 3, visible=False).to_dict() == {
            "key": "g",
            "start": 0,
            "count": 3,
            "visible": False,
        }

    def test_rejects_empty_key(self) -> None:
        with pytest.raises(ValueError, match="key"):
            MeshGroup(key="", start=0, count=1)

    def test_rejects_non_string_key(self) -> None:
        with pytest.raises(ValueError, match="key"):
            MeshGroup(key=3, start=0, count=1)  # type: ignore[arg-type]

    def test_rejects_negative_start(self) -> None:
        with pytest.raises(ValueError, match="start"):
            MeshGroup("g", -1, 1)

    def test_rejects_zero_count(self) -> None:
        with pytest.raises(ValueError, match="count"):
            MeshGroup("g", 0, 0)

    def test_rejects_negative_count(self) -> None:
        with pytest.raises(ValueError, match="count"):
            MeshGroup("g", 0, -2)

    def test_rejects_bool_start(self) -> None:
        with pytest.raises(ValueError, match="start"):
            MeshGroup("g", True, 1)  # type: ignore[arg-type]


class TestMeshConstruction:
    def test_unit_cube_shape(self) -> None:
        mesh = cube_mesh()
        assert len(mesh.positions) == 8
        assert len(mesh.indices) == 12
        assert len(mesh.groups) == 6
        assert mesh.normals is None

    def test_len_is_triangle_count(self) -> None:
        assert len(cube_mesh()) == 12

    def test_iteration_yields_triangles(self) -> None:
        mesh = cube_mesh()
        assert next(iter(mesh)) == mesh.indices[0]
        assert list(mesh) == list(mesh.indices)

    def test_repr_mentions_counts(self) -> None:
        text = repr(cube_mesh())
        assert "vertices=8" in text
        assert "triangles=12" in text
        assert "groups=6" in text

    def test_coerces_lists_to_tuples(self) -> None:
        positions, indices = _unit_cube()
        mesh = Mesh(positions, indices, list(_cube_groups()))
        assert isinstance(mesh.positions[0], tuple)
        assert isinstance(mesh.indices[0], tuple)
        assert isinstance(mesh.groups, tuple)

    def test_rejects_empty_positions(self) -> None:
        with pytest.raises(ValueError, match="positions"):
            Mesh([], [(0, 0, 0)], ())

    def test_rejects_empty_indices(self) -> None:
        with pytest.raises(ValueError, match="indices"):
            Mesh([(0.0, 0.0, 0.0)], [], ())

    def test_rejects_wrong_position_arity(self) -> None:
        with pytest.raises(ValueError, match=r"positions\[0\]"):
            Mesh([(1.0, 2.0)], [(0, 0, 0)], ())

    def test_rejects_non_finite_position(self) -> None:
        with pytest.raises(ValueError, match="finite"):
            Mesh([(float("nan"), 0.0, 0.0)], [(0, 0, 0)], ())

    def test_rejects_out_of_range_index(self) -> None:
        with pytest.raises(ValueError, match="outside"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0, 1)], ())

    def test_rejects_negative_index(self) -> None:
        with pytest.raises(ValueError, match="outside"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0, -1)], ())

    def test_rejects_wrong_triangle_arity(self) -> None:
        with pytest.raises(ValueError, match=r"indices\[0\]"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0)], ())

    def test_rejects_group_range_past_end(self) -> None:
        with pytest.raises(ValueError, match="exceeds"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0, 0)], [MeshGroup("g", 0, 2)])

    def test_rejects_duplicate_group_key(self) -> None:
        groups = [MeshGroup("g", 0, 1), MeshGroup("g", 0, 1)]
        with pytest.raises(ValueError, match="Duplicate"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0, 0)], groups)

    def test_rejects_overlapping_groups(self) -> None:
        positions = [(0.0, 0.0, 0.0), (1.0, 0.0, 0.0)]
        indices = [(0, 1, 0), (1, 0, 1), (0, 0, 1)]
        groups = [MeshGroup("a", 0, 2), MeshGroup("b", 1, 2)]
        with pytest.raises(ValueError, match="overlap"):
            Mesh(positions, indices, groups)

    def test_rejects_non_group_entry(self) -> None:
        with pytest.raises(TypeError, match="MeshGroup"):
            Mesh([(0.0, 0.0, 0.0)], [(0, 0, 0)], ["g"])  # type: ignore[list-item]

    def test_normals_must_match_positions(self) -> None:
        positions, indices = _unit_cube()
        with pytest.raises(ValueError, match="normals"):
            Mesh(positions, indices, (), normals=[(0.0, 0.0, 1.0)])

    def test_accepts_matching_normals(self) -> None:
        positions, indices = _unit_cube()
        normals = [(0.0, 0.0, 1.0)] * len(positions)
        mesh = Mesh(positions, indices, (), normals=normals)
        assert mesh.normals is not None
        assert len(mesh.normals) == len(positions)


class TestMeshStyle:
    def test_style_type(self) -> None:
        from pytanga.viz import MeshStyle

        style = MeshStyle(color="#112233", opacity=0.5, shading="flat")
        assert style.to_dict()["style_type"] == "MeshStyle"

    def test_unset_fields_are_omitted(self) -> None:
        from pytanga.viz import MeshStyle

        data = MeshStyle().to_dict()
        assert data == {"style_type": "MeshStyle"}

    def test_all_fields_round_trip(self) -> None:
        from pytanga.viz import MeshStyle

        data = MeshStyle(
            color="#112233",
            opacity=0.5,
            wireframe=True,
            double_sided=True,
            shading="flat",
        ).to_dict()
        assert data == {
            "style_type": "MeshStyle",
            "color": "#112233",
            "opacity": 0.5,
            "wireframe": True,
            "double_sided": True,
            "shading": "flat",
        }

    def test_default_style_is_registered(self) -> None:
        from pytanga.viz._styles import _DEFAULT_STYLE_FOR_KIND

        style = _DEFAULT_STYLE_FOR_KIND["Mesh"]
        assert style.to_dict()["style_type"] == "MeshStyle"
        assert style.to_dict()["color"] == "#9fb4cc"
        assert style.to_dict()["double_sided"] is False

    def test_styles_map_resolves_mesh(self) -> None:
        from pytanga.viz import MeshStyle, Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        assert isinstance(viz.styles["Mesh"], MeshStyle)


class TestMeshSerialization:
    def test_serializes_kind_and_arrays(self) -> None:
        from pytanga.viz.serializer import _dispatch_entity

        data = _dispatch_entity(cube_mesh(), "Mesh", {}, None)
        assert data["kind"] == "Mesh"
        assert len(data["positions"]) == 8
        assert len(data["indices"]) == 12
        assert len(data["groups"]) == 6
        assert data["groups"][0] == {
            "key": "face:-z",
            "start": 0,
            "count": 2,
            "visible": True,
        }
        assert "normals" not in data

    def test_serializes_normals_when_present(self) -> None:
        from pytanga.viz.serializer import _dispatch_entity

        positions, indices = _unit_cube()
        normals = [(0.0, 0.0, 1.0)] * len(positions)
        mesh = Mesh(positions, indices, (), normals=normals)
        data = _dispatch_entity(mesh, "Mesh", {}, None)
        assert len(data["normals"]) == len(positions)
        assert data["normals"][0] == [0.0, 0.0, 1.0]

    def test_style_is_serialized(self) -> None:
        from pytanga.viz import MeshStyle
        from pytanga.viz.serializer import _dispatch_entity

        data = _dispatch_entity(
            cube_mesh(),
            "Mesh",
            {"style": MeshStyle(color="#123456")},
            None,
        )
        assert data["style"]["style_type"] == "MeshStyle"
        assert data["style"]["color"] == "#123456"

    def test_node_serialize_identity_transform(self) -> None:
        from pytanga.viz.scene import Scene

        scene = Scene()
        eid = scene.add(cube_mesh(), entity_id="box")
        node = scene.get_node(eid)
        data = node.serialize()
        assert data["kind"] == "Mesh"
        assert data["transform"] == {
            "position": [0.0, 0.0, 0.0],
            "rotation": [0.0, 0.0, 0.0, 1.0],
            "scale": [1.0, 1.0, 1.0],
        }

    def test_decompose_returns_identity_transform(self) -> None:
        from pytanga.viz._decompose import _entity_decompose

        transform, shape = _entity_decompose(cube_mesh())
        assert transform.to_dict() == {
            "position": [0.0, 0.0, 0.0],
            "rotation": [0.0, 0.0, 0.0, 1.0],
            "scale": [1.0, 1.0, 1.0],
        }
        assert shape == {}

    def test_mesh_is_not_a_placement_entity(self) -> None:
        from pytanga.viz._decompose import is_placement_entity

        assert is_placement_entity(cube_mesh()) is False
