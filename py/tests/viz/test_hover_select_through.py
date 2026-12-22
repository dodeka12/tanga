# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for the hover interaction event and select-through payload fields."""

from __future__ import annotations

import asyncio

import pytest

from pytanga.geometry import Direction
from pytanga.viz import Visualizer
from pytanga.viz._interaction import (
    ClickEvent,
    HoverEvent,
    InteractionConfig,
    InteractionEventType,
    ModifierKey,
    _parse_event,
)


class TestHoverEventModel:
    def test_enum_value(self) -> None:
        assert InteractionEventType.HOVER.value == "hover"

    def test_defaults(self) -> None:
        event = HoverEvent(object_id="box")
        assert event.event_type is InteractionEventType.HOVER
        assert event.group_id is None
        assert event.enter is True
        assert event.world_normal is None


class TestParseHoverEvent:
    def _payload(self, **extra: object) -> dict[str, object]:
        data: dict[str, object] = {
            "type": "interaction:hover",
            "event_type": "hover",
            "object_id": "box",
            "group_id": "face:+z",
            "enter": True,
            "screen_position": [12.0, 34.0],
            "world_position": [1.0, 2.0, 3.0],
            "world_normal": [0.0, 0.0, 1.0],
            "ray_origin": [0.0, 0.0, 10.0],
            "ray_direction": [0.0, 0.0, -1.0],
        }
        data.update(extra)
        return data

    def test_parse_enter(self) -> None:
        event = _parse_event(self._payload())
        assert isinstance(event, HoverEvent)
        assert event.object_id == "box"
        assert event.group_id == "face:+z"
        assert event.enter is True
        assert event.world_position == (1.0, 2.0, 3.0)
        assert event.world_normal == Direction(0.0, 0.0, 1.0)
        assert event.ray_direction == Direction(0.0, 0.0, -1.0)

    def test_parse_leave_without_normal(self) -> None:
        event = _parse_event(self._payload(enter=False, world_normal=None))
        assert isinstance(event, HoverEvent)
        assert event.enter is False
        assert event.world_normal is None

    def test_parse_group_id_must_be_string(self) -> None:
        with pytest.raises(ValueError, match="group_id"):
            _parse_event(self._payload(group_id=7))


class TestSelectThroughPayload:
    def test_click_defaults_have_no_hit_fields(self) -> None:
        event = ClickEvent(object_id="box")
        assert event.hit_index is None
        assert event.hit_count is None

    def test_parse_click_hit_index_and_count(self) -> None:
        event = _parse_event(
            {
                "type": "interaction:click",
                "event_type": "click",
                "object_id": "box",
                "hit_index": 2,
                "hit_count": 3,
            }
        )
        assert isinstance(event, ClickEvent)
        assert event.hit_index == 2
        assert event.hit_count == 3

    def test_parse_click_without_hit_fields(self) -> None:
        event = _parse_event(
            {
                "type": "interaction:click",
                "event_type": "click",
                "object_id": "box",
            }
        )
        assert isinstance(event, ClickEvent)
        assert event.hit_index is None
        assert event.hit_count is None


class TestPickThroughConfig:
    def test_defaults(self) -> None:
        config = InteractionConfig(enabled=True)
        assert config.pick_through is False
        assert config.pick_through_modifiers == frozenset()

    def test_to_dict_omits_defaults(self) -> None:
        data = InteractionConfig(enabled=True).to_dict()
        assert "pick_through" not in data
        assert "pick_through_modifiers" not in data

    def test_to_dict_emits_when_set(self) -> None:
        config = InteractionConfig(
            enabled=True,
            pick_through=True,
            pick_through_modifiers=frozenset({ModifierKey.SHIFT}),
        )
        data = config.to_dict()
        assert data["pick_through"] is True
        assert data["pick_through_modifiers"] == ["shift"]


class TestHoverDispatch:
    def test_hover_handler_receives_hover_event(self) -> None:
        async def _run() -> None:
            viz = Visualizer(add_default_axes=False, add_default_grid=False)
            received: list[HoverEvent] = []

            async def on_hover(event: HoverEvent) -> None:
                received.append(event)

            viz.on_interaction("box", InteractionEventType.HOVER, on_hover)
            await viz._dispatch_interaction_event(  # noqa: SLF001
                "interaction:hover",
                {
                    "type": "interaction:hover",
                    "event_type": "hover",
                    "object_id": "box",
                    "group_id": "face:+z",
                    "enter": True,
                },
            )
            await asyncio.sleep(0)

            assert len(received) == 1
            assert isinstance(received[0], HoverEvent)
            assert received[0].group_id == "face:+z"
            assert received[0].enter is True

        asyncio.run(_run())

    def test_hover_leave_reaches_handler(self) -> None:
        async def _run() -> None:
            viz = Visualizer(add_default_axes=False, add_default_grid=False)
            received: list[HoverEvent] = []

            async def on_hover(event: HoverEvent) -> None:
                received.append(event)

            viz.on_interaction("box", InteractionEventType.HOVER, on_hover)
            await viz._dispatch_interaction_event(  # noqa: SLF001
                "interaction:hover",
                {
                    "type": "interaction:hover",
                    "event_type": "hover",
                    "object_id": "box",
                    "group_id": None,
                    "enter": False,
                },
            )
            await asyncio.sleep(0)

            assert len(received) == 1
            assert received[0].enter is False
            assert received[0].group_id is None

        asyncio.run(_run())
