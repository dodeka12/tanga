# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for the orthographic 3D camera, named views and fit-to-bounds."""

from __future__ import annotations

import json
import math

import pytest

from pytanga.viz import CameraConfig3d


class TestCameraConfig3dProjection:
    def test_default_is_perspective_without_height(self) -> None:
        cam = CameraConfig3d()
        assert cam.projection == "perspective"
        assert cam.height is None

    def test_default_wire_is_unchanged(self) -> None:
        assert CameraConfig3d().to_dict() == {"type": "3d", "fov": 50.0}

    def test_orthographic_derives_height_from_fov_and_distance(self) -> None:
        cam = CameraConfig3d(
            position=(0.0, 0.0, 10.0),
            target=(0.0, 0.0, 0.0),
            fov=50.0,
            projection="orthographic",
        )
        expected = 2.0 * 10.0 * math.tan(math.radians(50.0) / 2.0)
        assert cam.height == pytest.approx(expected)

    def test_orthographic_without_placement_gets_default_height(self) -> None:
        cam = CameraConfig3d(projection="orthographic")
        assert cam.height == pytest.approx(10.0)

    def test_orthographic_explicit_height_is_kept(self) -> None:
        cam = CameraConfig3d(projection="orthographic", height=4.5)
        assert cam.height == pytest.approx(4.5)

    def test_orthographic_wire_emits_projection_and_height(self) -> None:
        cam = CameraConfig3d(projection="orthographic", height=6.0)
        data = cam.to_dict()
        assert data["projection"] == "orthographic"
        assert data["height"] == 6.0
        json.dumps(data)

    def test_projection_validation(self) -> None:
        with pytest.raises(ValueError, match="projection"):
            CameraConfig3d(projection="isometric")  # type: ignore[arg-type]

    def test_non_positive_height_raises(self) -> None:
        with pytest.raises(ValueError, match="height"):
            CameraConfig3d(projection="orthographic", height=0.0)
        with pytest.raises(ValueError, match="height"):
            CameraConfig3d(projection="orthographic", height=-2.0)

    def test_height_on_perspective_raises(self) -> None:
        with pytest.raises(ValueError, match="orthographic"):
            CameraConfig3d(height=5.0)


class TestFitCameraToBounds:
    def test_target_is_box_center_and_distance_contains_box(self) -> None:
        from pytanga.viz.camera import fit_camera_to_bounds

        cam = fit_camera_to_bounds((-1.0, -2.0, -3.0), (1.0, 2.0, 3.0))
        assert cam.target == (0.0, 0.0, 0.0)
        assert cam.position is not None
        distance = math.dist(cam.position, cam.target or (0.0, 0.0, 0.0))
        radius = math.sqrt(1.0 + 4.0 + 9.0)
        assert distance >= radius

    def test_distance_scales_with_margin(self) -> None:
        from pytanga.viz.camera import fit_camera_to_bounds

        near = fit_camera_to_bounds((0.0, 0.0, 0.0), (2.0, 2.0, 2.0), margin=1.0)
        far = fit_camera_to_bounds((0.0, 0.0, 0.0), (2.0, 2.0, 2.0), margin=2.0)
        d_near = math.dist(near.position or (0, 0, 0), near.target or (0, 0, 0))
        d_far = math.dist(far.position or (0, 0, 0), far.target or (0, 0, 0))
        assert d_far == pytest.approx(2.0 * d_near)

    def test_orthographic_height_fits_the_box(self) -> None:
        from pytanga.viz.camera import fit_camera_to_bounds

        cam = fit_camera_to_bounds(
            (-1.0, -1.0, -1.0), (1.0, 1.0, 1.0), projection="orthographic"
        )
        assert cam.projection == "orthographic"
        radius = math.sqrt(3.0)
        assert cam.height == pytest.approx(2.0 * radius * 1.1)

    def test_invalid_bounds_raise(self) -> None:
        from pytanga.viz.camera import fit_camera_to_bounds

        with pytest.raises(ValueError, match="min_pt"):
            fit_camera_to_bounds((1.0, 0.0, 0.0), (0.0, 0.0, 0.0))

    def test_non_positive_margin_raises(self) -> None:
        from pytanga.viz.camera import fit_camera_to_bounds

        with pytest.raises(ValueError, match="margin"):
            fit_camera_to_bounds((0.0, 0.0, 0.0), (1.0, 1.0, 1.0), margin=0.0)


class TestNamedViews:
    def test_front_view_looks_along_minus_z(self) -> None:
        from pytanga.viz.camera import named_view_camera

        cam = named_view_camera("front")
        assert cam.target == (0.0, 0.0, 0.0)
        assert cam.position is not None
        assert cam.position[2] > 0
        assert cam.position[0] == pytest.approx(0.0)
        assert cam.up == (0.0, 1.0, 0.0)

    def test_top_view_is_above_with_minus_z_up(self) -> None:
        from pytanga.viz.camera import named_view_camera

        cam = named_view_camera("top")
        assert cam.position is not None
        assert cam.position[1] > 0
        assert cam.up == (0.0, 0.0, -1.0)

    def test_right_view_is_on_plus_x(self) -> None:
        from pytanga.viz.camera import named_view_camera

        cam = named_view_camera("right")
        assert cam.position is not None
        assert cam.position[0] > 0
        assert cam.position[2] == pytest.approx(0.0)

    def test_iso_view_is_diagonal(self) -> None:
        from pytanga.viz.camera import named_view_camera

        cam = named_view_camera("iso")
        assert cam.position is not None
        assert cam.position[0] == pytest.approx(cam.position[1])
        assert cam.position[1] == pytest.approx(cam.position[2])

    def test_named_view_uses_bounds_center(self) -> None:
        from pytanga.viz.camera import named_view_camera

        cam = named_view_camera(
            "front", min_pt=(9.0, 9.0, 9.0), max_pt=(11.0, 11.0, 11.0)
        )
        assert cam.target == (10.0, 10.0, 10.0)

    def test_unknown_name_raises(self) -> None:
        from pytanga.viz.camera import named_view_camera

        with pytest.raises(ValueError, match="Unknown named view"):
            named_view_camera("back")  # type: ignore[arg-type]


class TestVisualizerCameraHelpers:
    def test_fit_to_bounds_updates_scene_camera(self) -> None:
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        viz.fit_to_bounds((-1.0, -1.0, -1.0), (1.0, 1.0, 1.0))
        cam = viz._config.camera  # noqa: SLF001
        assert isinstance(cam, CameraConfig3d)
        assert cam.target == (0.0, 0.0, 0.0)
        assert cam.position is not None

    def test_set_named_view_updates_scene_camera(self) -> None:
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        viz.set_named_view("top", projection="orthographic")
        cam = viz._config.camera  # noqa: SLF001
        assert isinstance(cam, CameraConfig3d)
        assert cam.projection == "orthographic"
        assert cam.up == (0.0, 0.0, -1.0)

    def test_fit_to_bounds_targets_a_pane(self) -> None:
        from pytanga.viz import SceneView, Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        pane = SceneView("pane")
        viz.fit_to_bounds((-2.0, -2.0, -2.0), (2.0, 2.0, 2.0), view=pane)
        assert pane.camera_view is not None
        cam = pane.camera_view.camera
        assert isinstance(cam, CameraConfig3d)
        assert cam.target == (0.0, 0.0, 0.0)

    def test_scene_handle_forwards_fit_to_bounds(self) -> None:
        from pytanga.viz import CameraConfig3d as Cam3d
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        handle = viz.scene("cad")
        handle.fit_to_bounds((0.0, 0.0, 0.0), (2.0, 2.0, 2.0))
        cam = handle.scene.config.camera
        assert isinstance(cam, Cam3d)
        assert cam.target == (1.0, 1.0, 1.0)
