# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for group-aware picking: event payload fields and pick radius."""

from __future__ import annotations

import pytest

from pytanga.geometry import Direction
from pytanga.viz._interaction import (
    ClickEvent,
    InteractionConfig,
    InteractionEventType,
    _parse_event,
)


class TestClickEventModel:
    def test_defaults_are_backward_compatible(self) -> None:
        event = ClickEvent(object_id="box")
        assert event.group_id is None
        assert event.triangle_index is None
        assert event.world_normal is None

    def test_construction_with_group_fields(self) -> None:
        event = ClickEvent(
            object_id="box",
            event_type=InteractionEventType.CLICK,
            group_id="face:+z",
            triangle_index=5,
            world_normal=Direction(0.0, 0.0, 1.0),
        )
        assert event.group_id == "face:+z"
        assert event.triangle_index == 5
        assert event.world_normal == (0.0, 0.0, 1.0)


class TestParseClickGroupFields:
    def _payload(self, **extra: object) -> dict[str, object]:
        data: dict[str, object] = {
            "type": "interaction:click",
            "event_type": "click",
            "object_id": "box",
            "mouse_button": "left",
            "modifiers": [],
            "screen_position": [10.0, 20.0],
            "world_position": [1.0, 2.0, 3.0],
            "world_normal": [0.0, 0.0, 1.0],
        }
        data.update(extra)
        return data

    def test_parse_group_id_and_triangle_index(self) -> None:
        event = _parse_event(self._payload(group_id="face:+z", triangle_index=5))
        assert isinstance(event, ClickEvent)
        assert event.group_id == "face:+z"
        assert event.triangle_index == 5

    def test_parse_missing_group_fields_default_to_none(self) -> None:
        event = _parse_event(self._payload())
        assert isinstance(event, ClickEvent)
        assert event.group_id is None
        assert event.triangle_index is None

    def test_parse_null_world_normal_yields_none(self) -> None:
        event = _parse_event(self._payload(world_normal=None))
        assert isinstance(event, ClickEvent)
        assert event.world_normal is None

    def test_parse_absent_world_normal_yields_none(self) -> None:
        data = self._payload()
        data.pop("world_normal")
        event = _parse_event(data)
        assert isinstance(event, ClickEvent)
        assert event.world_normal is None

    def test_parse_world_normal_round_trips(self) -> None:
        event = _parse_event(self._payload(world_normal=[0.0, 1.0, 0.0]))
        assert isinstance(event, ClickEvent)
        assert event.world_normal == Direction(0.0, 1.0, 0.0)

    def test_parse_group_id_must_be_string(self) -> None:
        with pytest.raises(ValueError, match="group_id"):
            _parse_event(self._payload(group_id=3))

    def test_parse_dblclick_carries_group_fields(self) -> None:
        data = self._payload(
            event_type="dblclick",
            group_id="edge:3",
            triangle_index=None,
            world_normal=None,
        )
        event = _parse_event(data)
        assert isinstance(event, ClickEvent)
        assert event.group_id == "edge:3"
        assert event.world_normal is None


class TestPickRadiusConfig:
    def test_default_is_none(self) -> None:
        assert InteractionConfig(enabled=True).pick_radius_px is None

    def test_to_dict_omits_when_unset(self) -> None:
        assert "pick_radius_px" not in InteractionConfig(enabled=True).to_dict()

    def test_to_dict_emits_when_set(self) -> None:
        data = InteractionConfig(enabled=True, pick_radius_px=12).to_dict()
        assert data["pick_radius_px"] == 12
