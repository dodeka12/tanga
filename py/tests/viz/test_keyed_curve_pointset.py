# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for keyed ``Curve`` / ``PointSet`` sub-shape attributes."""

from __future__ import annotations

import pytest

from pytanga.geometry import Curve, Point, PointSet
from pytanga.viz.serializer import _dispatch_entity


def _edge_points() -> list[Point]:
    return [Point(0.0, 0.0, 0.0), Point(1.0, 0.0, 0.0)]


class TestCurveGroupKeys:
    def test_default_is_none(self) -> None:
        curve = Curve([_edge_points()])
        assert curve.group_keys is None

    def test_accepts_matching_keys(self) -> None:
        curve = Curve([_edge_points(), _edge_points()], group_keys=("edge:0", "edge:1"))
        assert curve.group_keys == ("edge:0", "edge:1")

    def test_key_list_is_coerced_to_tuple(self) -> None:
        curve = Curve([_edge_points()], group_keys=["edge:0"])
        assert curve.group_keys == ("edge:0",)

    def test_length_mismatch_raises(self) -> None:
        with pytest.raises(ValueError, match="group_keys must match paths"):
            Curve([_edge_points(), _edge_points()], group_keys=("edge:0",))

    def test_empty_key_raises(self) -> None:
        with pytest.raises(ValueError, match="non-empty strings"):
            Curve([_edge_points()], group_keys=("",))

    def test_none_keeps_equality_with_unkeyed_construction(self) -> None:
        assert Curve([_edge_points()]) == Curve([_edge_points()], group_keys=None)

    def test_unkeyed_wire_is_unchanged(self) -> None:
        data = _dispatch_entity(Curve([_edge_points()]), "Curve", {}, None)
        assert "group_keys" not in data


class TestPointSetGroupKeys:
    def test_default_is_none(self) -> None:
        points = PointSet([Point(0.0, 0.0, 0.0)])
        assert points.group_keys is None

    def test_accepts_matching_keys(self) -> None:
        points = PointSet(
            [Point(0.0, 0.0, 0.0), Point(1.0, 0.0, 0.0)],
            kind="pair",
            group_keys=("vertex:0", "vertex:1"),
        )
        assert points.group_keys == ("vertex:0", "vertex:1")
        assert points.kind == "pair"

    def test_length_mismatch_raises(self) -> None:
        with pytest.raises(ValueError, match="group_keys must match points"):
            PointSet([Point(0.0, 0.0, 0.0)], group_keys=("vertex:0", "vertex:1"))

    def test_empty_key_raises(self) -> None:
        with pytest.raises(ValueError, match="non-empty strings"):
            PointSet([Point(0.0, 0.0, 0.0)], group_keys=("",))

    def test_none_keeps_equality_with_unkeyed_construction(self) -> None:
        assert PointSet([Point(0.0, 0.0, 0.0)]) == PointSet(
            [Point(0.0, 0.0, 0.0)], group_keys=None
        )

    def test_unkeyed_wire_is_unchanged(self) -> None:
        data = _dispatch_entity(PointSet([Point(0.0, 0.0, 0.0)]), "PointSet", {}, None)
        assert "group_keys" not in data


class TestKeyedSerialization:
    def test_keyed_curve_emits_group_keys(self) -> None:
        curve = Curve([_edge_points(), _edge_points()], group_keys=("edge:0", "edge:1"))
        data = _dispatch_entity(curve, "Curve", {}, None)
        assert data["group_keys"] == ["edge:0", "edge:1"]
        assert len(data["paths"]) == 2

    def test_unkeyed_curve_wire_is_byte_for_byte_unchanged(self) -> None:
        unkeyed = _dispatch_entity(Curve([_edge_points()]), "Curve", {}, None)
        keyed_none = _dispatch_entity(
            Curve([_edge_points()], group_keys=None), "Curve", {}, None
        )
        assert unkeyed == keyed_none
        assert "group_keys" not in unkeyed

    def test_keyed_point_set_emits_group_keys(self) -> None:
        points = PointSet(
            [Point(0.0, 0.0, 0.0), Point(1.0, 0.0, 0.0)],
            group_keys=("vertex:0", "vertex:1"),
        )
        data = _dispatch_entity(points, "PointSet", {}, None)
        assert data["group_keys"] == ["vertex:0", "vertex:1"]

    def test_unkeyed_point_set_wire_is_unchanged(self) -> None:
        unkeyed = _dispatch_entity(
            PointSet([Point(0.0, 0.0, 0.0)]), "PointSet", {}, None
        )
        assert "group_keys" not in unkeyed
