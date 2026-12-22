# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for the solid rendering conventions (depth bias, render order, transparency)."""

from __future__ import annotations

from pytanga.viz import CurveStyle, MeshStyle


class TestMeshStyleRenderingFields:
    def test_unset_fields_are_omitted(self) -> None:
        data = MeshStyle(color="#9fb4cc").to_dict()
        assert "depth_bias" not in data
        assert "render_order" not in data
        assert "transparent_order" not in data

    def test_fields_round_trip(self) -> None:
        data = MeshStyle(
            depth_bias=-1.5,
            render_order=3,
            transparent_order="alpha_hash",
        ).to_dict()
        assert data["depth_bias"] == -1.5
        assert data["render_order"] == 3
        assert data["transparent_order"] == "alpha_hash"

    def test_default_style_has_no_rendering_extras(self) -> None:
        from pytanga.viz._styles import _DEFAULT_STYLE_FOR_KIND

        data = _DEFAULT_STYLE_FOR_KIND["Mesh"].to_dict()
        assert "depth_bias" not in data
        assert "render_order" not in data
        assert "transparent_order" not in data


class TestCurveStyleRenderingFields:
    def test_unset_fields_are_omitted(self) -> None:
        data = CurveStyle(color="#223344").to_dict()
        assert "depth_bias" not in data
        assert "render_order" not in data

    def test_fields_round_trip(self) -> None:
        data = CurveStyle(depth_bias=-2.0, render_order=5).to_dict()
        assert data["depth_bias"] == -2.0
        assert data["render_order"] == 5

    def test_existing_fields_unchanged(self) -> None:
        data = CurveStyle(
            color="#223344", opacity=0.9, thickness=2.5, depth_bias=-1.0
        ).to_dict()
        assert data == {
            "style_type": "CurveStyle",
            "color": "#223344",
            "opacity": 0.9,
            "thickness": 2.5,
            "depth_bias": -1.0,
        }
