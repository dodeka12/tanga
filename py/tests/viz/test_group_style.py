# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for group-scoped styling (node store, message, forwarders)."""

from __future__ import annotations

from typing import Any

import pytest

from pytanga.geometry import Mesh, MeshGroup


def small_mesh() -> Mesh:
    """Return a one-triangle mesh with a single named group."""
    positions = [(0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)]
    return Mesh(positions, [(0, 1, 2)], [MeshGroup("face:+z", 0, 1)])


class RecordingTransport:
    """Fake transport capturing the messages a scene pushes."""

    def __init__(self) -> None:
        self.messages: list[dict[str, Any]] = []
        self.frames: list[bytes] = []

    def send(self, message: dict[str, Any]) -> None:
        self.messages.append(message)

    def send_bytes(self, payload: bytes) -> None:
        self.frames.append(payload)


class FakeHost:
    """Minimal host exposing the ``_transport`` seam a Scene pushes through."""

    def __init__(self) -> None:
        self._transport = RecordingTransport()


def scene_with_box() -> tuple[Any, FakeHost]:
    """Return a scene holding one mesh node plus its fake host."""
    from pytanga.viz.scene import Scene

    host = FakeHost()
    scene = Scene(host=host)
    scene.add(small_mesh(), entity_id="box")
    return scene, host


class TestNodeGroupStyleStore:
    def test_set_group_style_marks_only_group_style(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.consume_dirty()
        node.set_group_style("face:+z", {"color": "#ff8844"})
        assert node.consume_dirty() == {"group_style"}

    def test_set_and_clear_round_trip(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("face:+z", {"color": "#ff8844", "visible": False})
        assert node.group_styles == {"face:+z": {"color": "#ff8844", "visible": False}}
        node.clear_group_style("face:+z")
        assert node.group_styles == {}

    def test_patch_serves_pending_delta(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.consume_dirty()
        node.set_group_style("face:+z", {"color": "#ff8844"})
        patch = node.patch("group_style")
        assert patch == {
            "id": "box",
            "aspect": "group_style",
            "value": {"styles": {"face:+z": {"color": "#ff8844"}}},
        }
        # The delta is consumed once.
        node.set_group_style("face:+z", {"opacity": 0.5})
        assert node.patch("group_style")["value"]["styles"] == {
            "face:+z": {"opacity": 0.5}
        }

    def test_clear_records_null_patch(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("face:+z", {"color": "#ff8844"})
        node.patch("group_style")
        node.clear_group_style("face:+z")
        assert node.patch("group_style")["value"]["styles"] == {"face:+z": None}

    def test_serialize_replays_overrides(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("face:+z", {"color": "#ff8844"})
        assert node.serialize()["group_styles"] == {"face:+z": {"color": "#ff8844"}}

    def test_serialize_omits_group_styles_when_empty(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        assert "group_styles" not in node.serialize()

    def test_merge_keeps_previous_fields(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("face:+z", {"color": "#ff8844"})
        node.set_group_style("face:+z", {"opacity": 0.4})
        assert node.group_styles["face:+z"] == {
            "color": "#ff8844",
            "opacity": 0.4,
        }

    def test_none_value_clears_one_field(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("face:+z", {"color": "#ff8844", "opacity": 0.4})
        node.set_group_style("face:+z", {"color": None})
        assert node.group_styles["face:+z"] == {"opacity": 0.4}

    def test_empty_key_rejected(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        with pytest.raises(ValueError, match="group key"):
            node.set_group_style("", {"color": "#ff8844"})

    def test_batch_applies_and_clears(self) -> None:
        from pytanga.viz._nodes import VizSceneObject

        node = VizSceneObject(id="box", entity=small_mesh())
        node.set_group_style("a", {"color": "#111111"})
        node.set_group_styles({"a": None, "b": {"color": "#222222"}})
        assert node.group_styles == {"b": {"color": "#222222"}}

    def test_scene_flush_does_not_emit_group_style_as_object_patch(self) -> None:
        scene, _ = scene_with_box()
        scene.flush()
        # The direct node setter marks the aspect; flush consumes it without an
        # object_update patch (the granular push happens at the Scene API).
        node = scene.get_node("box")
        node.set_group_style("face:+z", {"color": "#ff8844"})
        patches, _removed = scene.flush()
        assert patches == []


class TestSceneGroupStylePush:
    def test_set_pushes_one_message_with_set_fields(self) -> None:
        scene, host = scene_with_box()
        scene.set_group_style("box", "face:+z", color="#ff8844", visible=False)
        assert host._transport.messages == [
            {
                "type": "group_style_update",
                "scene": "",
                "entity_id": "box",
                "styles": {"face:+z": {"color": "#ff8844", "visible": False}},
            }
        ]

    def test_clear_sends_null(self) -> None:
        scene, host = scene_with_box()
        scene.clear_group_style("box", "face:+z")
        assert host._transport.messages[-1]["styles"] == {"face:+z": None}

    def test_set_then_clear_leaves_no_override(self) -> None:
        scene, _host = scene_with_box()
        scene.set_group_style("box", "face:+z", color="#ff8844")
        scene.clear_group_style("box", "face:+z")
        node = scene.get_node("box")
        assert node.group_styles == {}

    def test_set_stores_override_for_reconnect(self) -> None:
        scene, _host = scene_with_box()
        scene.set_group_style("box", "face:+z", color="#ff8844")
        node = scene.get_node("box")
        assert node.group_styles == {"face:+z": {"color": "#ff8844"}}
        assert node.serialize()["group_styles"] == {"face:+z": {"color": "#ff8844"}}

    def test_batch_sends_one_message(self) -> None:
        scene, host = scene_with_box()
        scene.set_group_styles(
            "box",
            {
                "face:+z": {"color": "#ff8844"},
                "face:-z": {"opacity": 0.5},
            },
        )
        assert len(host._transport.messages) == 1
        assert host._transport.messages[0]["styles"] == {
            "face:+z": {"color": "#ff8844"},
            "face:-z": {"opacity": 0.5},
        }

    def test_batch_normalizes_none_fields(self) -> None:
        scene, host = scene_with_box()
        scene.set_group_styles("box", {"face:+z": {"color": None, "opacity": 0.5}})
        assert host._transport.messages[-1]["styles"] == {"face:+z": {"opacity": 0.5}}

    def test_unknown_entity_raises(self) -> None:
        scene, _host = scene_with_box()
        with pytest.raises(KeyError, match="missing"):
            scene.set_group_style("missing", "face:+z", color="#ff8844")

    def test_non_scene_node_raises(self) -> None:
        from pytanga.viz._nodes import VizOverlayObject

        scene, _host = scene_with_box()
        scene._nodes["overlay"] = VizOverlayObject(id="overlay")  # noqa: SLF001
        with pytest.raises(TypeError, match="scene object"):
            scene.set_group_style("overlay", "face:+z", color="#ff8844")


def viz_with_box() -> tuple[Any, RecordingTransport]:
    """Return a Visualizer holding one mesh plus its fake transport."""
    from pytanga.viz import Visualizer

    viz = Visualizer(add_default_axes=False, add_default_grid=False)
    transport = RecordingTransport()
    viz._transport = transport  # noqa: SLF001
    viz.add(small_mesh(), entity_id="box")
    return viz, transport


class TestForwarders:
    def test_visualizer_set_group_style_emits(self) -> None:
        viz, transport = viz_with_box()
        viz.set_group_style("box", "face:+z", color="#ff8844")
        assert transport.messages[-1] == {
            "type": "group_style_update",
            "scene": "",
            "entity_id": "box",
            "styles": {"face:+z": {"color": "#ff8844"}},
        }

    def test_visualizer_clear_group_style_emits_null(self) -> None:
        viz, transport = viz_with_box()
        viz.clear_group_style("box", "face:+z")
        assert transport.messages[-1]["styles"] == {"face:+z": None}

    def test_visualizer_set_group_styles_batches(self) -> None:
        viz, transport = viz_with_box()
        viz.set_group_styles("box", {"face:+z": {"color": "#ff8844"}, "face:-z": None})
        assert transport.messages[-1]["styles"] == {
            "face:+z": {"color": "#ff8844"},
            "face:-z": None,
        }

    def test_scene_handle_forwards_to_the_scene(self) -> None:
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        transport = RecordingTransport()
        viz._transport = transport  # noqa: SLF001
        handle = viz.scene("t")
        handle.add(small_mesh(), entity_id="box")
        handle.set_group_style("box", "face:+z", visible=False)
        assert transport.messages[-1]["scene"] == "t"
        assert transport.messages[-1]["styles"] == {"face:+z": {"visible": False}}
        handle.clear_group_style("box", "face:+z")
        assert transport.messages[-1]["styles"] == {"face:+z": None}

    def test_object_ref_forwards_bound_to_its_id(self) -> None:
        from pytanga.viz import Visualizer

        viz = Visualizer(add_default_axes=False, add_default_grid=False)
        transport = RecordingTransport()
        viz._transport = transport  # noqa: SLF001
        ref = viz.new(small_mesh())
        ref.set_group_style("face:+z", color="#ff8844")
        assert transport.messages[-1]["entity_id"] == ref.id
        assert transport.messages[-1]["styles"] == {"face:+z": {"color": "#ff8844"}}
        ref.set_group_styles({"face:+z": {"opacity": 0.5}})
        assert transport.messages[-1]["styles"] == {"face:+z": {"opacity": 0.5}}
        ref.clear_group_style("face:+z")
        assert transport.messages[-1]["styles"] == {"face:+z": None}
