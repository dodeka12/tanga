# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Tests for the binary mesh-frame codec (``_mesh_wire.py``)."""

from __future__ import annotations

import struct

import numpy as np
import pytest

from pytanga.geometry import MeshGroup
from pytanga.viz._mesh_wire import (
    _HEADER,
    _MAGIC,
    _NO_GROUP_U32,
    decode_mesh_frame,
    encode_mesh_frame,
    mesh_group_index,
    mesh_should_use_binary,
)


def _quad() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    positions = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], dtype=np.float32)
    indices = np.array([[0, 1, 2], [0, 2, 3]], dtype=np.uint32)
    group_index = np.array([0, 1], dtype=np.int64)
    return positions, indices, group_index


def test_round_trip_without_normals() -> None:
    positions, indices, group_index = _quad()
    frame = encode_mesh_frame("box", positions, indices, group_index)
    decoded = decode_mesh_frame(frame)
    assert decoded["id"] == "box"
    assert decoded["vertex_count"] == 4
    assert decoded["triangle_count"] == 2
    assert decoded["normals"] is None
    assert decoded["group_dtype"] == 2
    assert np.array_equal(decoded["positions"], positions)
    assert np.array_equal(decoded["indices"], indices)
    assert np.array_equal(decoded["group_index"], group_index)


def test_round_trip_with_normals() -> None:
    positions, indices, group_index = _quad()
    normals = np.tile(np.array([[0.0, 0.0, 1.0]], dtype=np.float32), (4, 1))
    frame = encode_mesh_frame("box", positions, indices, group_index, normals=normals)
    decoded = decode_mesh_frame(frame)
    assert decoded["normals"] is not None
    assert np.array_equal(decoded["normals"], normals)


def test_no_group_sentinel_round_trips_as_minus_one() -> None:
    positions, indices, _ = _quad()
    group_index = np.array([0, -1], dtype=np.int64)
    decoded = decode_mesh_frame(
        encode_mesh_frame("box", positions, indices, group_index)
    )
    assert list(decoded["group_index"]) == [0, -1]


def test_wide_group_index_uses_u32_when_needed() -> None:
    positions, indices, _ = _quad()
    # Group index 70000 does not fit in uint16 (max 65534).
    group_index = np.array([70000, 0], dtype=np.int64)
    decoded = decode_mesh_frame(
        encode_mesh_frame("box", positions, indices, group_index)
    )
    assert decoded["group_dtype"] == 4
    assert list(decoded["group_index"]) == [70000, 0]


def test_header_fields() -> None:
    positions, indices, group_index = _quad()
    frame = encode_mesh_frame("box", positions, indices, group_index)
    assert frame[:4] == _MAGIC
    header = _HEADER.unpack_from(frame, 4)
    version, ftype, id_len, group_dtype, has_normals, v_count, t_count, _length = header
    assert version == 1
    assert ftype == 1
    assert id_len == 3
    assert group_dtype == 2
    assert has_normals == 0
    assert v_count == 4
    assert t_count == 2


def test_bad_magic_raises() -> None:
    positions, indices, group_index = _quad()
    frame = bytearray(encode_mesh_frame("box", positions, indices, group_index))
    frame[:4] = b"XXXX"
    with pytest.raises(ValueError, match="magic"):
        decode_mesh_frame(bytes(frame))


def test_too_short_raises() -> None:
    with pytest.raises(ValueError, match="too short"):
        decode_mesh_frame(_MAGIC[:2])
    with pytest.raises(ValueError, match="too short"):
        decode_mesh_frame(_MAGIC + b"\x00")


def test_unknown_version_raises() -> None:
    positions, indices, group_index = _quad()
    frame = bytearray(encode_mesh_frame("box", positions, indices, group_index))
    struct.pack_into("<B", frame, 4, 9)
    with pytest.raises(ValueError, match="version"):
        decode_mesh_frame(bytes(frame))


def test_wrong_frame_type_raises() -> None:
    positions, indices, group_index = _quad()
    frame = bytearray(encode_mesh_frame("box", positions, indices, group_index))
    struct.pack_into("<B", frame, 5, 7)
    with pytest.raises(ValueError, match="frame type"):
        decode_mesh_frame(bytes(frame))


def test_truncated_payload_raises() -> None:
    positions, indices, group_index = _quad()
    frame = encode_mesh_frame("box", positions, indices, group_index)
    with pytest.raises(ValueError, match="length mismatch"):
        decode_mesh_frame(frame[:-3])


def test_entity_id_too_long_raises() -> None:
    positions, indices, group_index = _quad()
    with pytest.raises(ValueError, match="255"):
        encode_mesh_frame("x" * 256, positions, indices, group_index)


def test_group_index_shape_must_match_triangles() -> None:
    positions, indices, _ = _quad()
    with pytest.raises(ValueError, match="one entry per triangle"):
        encode_mesh_frame("box", positions, indices, [0, 0, 0])


def test_normals_shape_must_match_positions() -> None:
    positions, indices, group_index = _quad()
    with pytest.raises(ValueError, match="normals must match"):
        encode_mesh_frame(
            "box", positions, indices, group_index, normals=np.zeros((2, 3))
        )


def test_too_many_groups_raises() -> None:
    positions, indices, _ = _quad()
    with pytest.raises(ValueError, match="too many mesh groups"):
        encode_mesh_frame(
            "box",
            positions,
            indices,
            np.array([0, _NO_GROUP_U32], dtype=np.int64),
        )


def test_mesh_group_index_maps_ranges_and_ungrouped() -> None:
    groups = [MeshGroup("a", 0, 2), MeshGroup("b", 3, 1)]
    index = mesh_group_index(groups, 5)
    assert list(index) == [0, 0, -1, 1, -1]


def test_should_use_binary_thresholds() -> None:
    assert mesh_should_use_binary(4, 2) is False
    assert mesh_should_use_binary(512, 2) is True
    assert mesh_should_use_binary(4, 1024) is True
    assert mesh_should_use_binary(511, 1023) is False


def _large_mesh(vertex_count: int = 600) -> object:
    """Return a mesh large enough to take the binary frame path."""
    from pytanga.geometry import Mesh

    positions = [(float(i), 0.0, 0.0) for i in range(vertex_count)]
    indices = [
        (i % vertex_count, (i + 1) % vertex_count, (i + 2) % vertex_count)
        for i in range(vertex_count)
    ]
    groups = [MeshGroup("body", 0, vertex_count)]
    return Mesh(positions, indices, groups)


class TestSceneBinaryMeshPush:
    def test_flush_strips_arrays_and_queues_frame(self) -> None:
        from pytanga.viz.scene import Scene

        scene = Scene()
        scene.add(_large_mesh(), entity_id="solid")
        patches, _removed = scene.flush()
        mesh_patches = [
            p
            for p in patches
            if isinstance(p.get("value"), dict) and p["value"].get("kind") == "Mesh"
        ]
        assert len(mesh_patches) == 1
        value = mesh_patches[0]["value"]
        assert "positions" not in value
        assert "indices" not in value
        assert value["mesh_meta"]["frame_id"] == "solid"
        assert value["mesh_meta"]["vertex_count"] == 600
        assert value["mesh_meta"]["index_count"] == 600
        assert value["mesh_meta"]["groups"] == [
            {"key": "body", "start": 0, "count": 600, "visible": True}
        ]
        frames = scene.take_pending_mesh_frames()
        assert len(frames) == 1
        frame_id, frame = frames[0]
        assert frame_id == "solid"
        decoded = decode_mesh_frame(frame)
        assert decoded["vertex_count"] == 600
        assert decoded["triangle_count"] == 600
        # The queue is drained by the take call.
        assert scene.take_pending_mesh_frames() == []

    def test_small_mesh_keeps_json_arrays(self) -> None:
        from pytanga.geometry import Mesh
        from pytanga.viz.scene import Scene

        scene = Scene()
        small = Mesh(
            [(0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)],
            [(0, 1, 2)],
            [MeshGroup("g", 0, 1)],
        )
        scene.add(small, entity_id="box")
        patches, _removed = scene.flush()
        value = next(
            p["value"]
            for p in patches
            if isinstance(p.get("value"), dict) and p["value"].get("kind") == "Mesh"
        )
        assert "mesh_meta" not in value
        assert len(value["positions"]) == 3
        assert scene.take_pending_mesh_frames() == []

    def test_mesh_frames_and_full_state_replay_on_reconnect(self) -> None:
        from pytanga.viz.scene import Scene

        scene = Scene()
        scene.add(_large_mesh(), entity_id="solid")
        frames = scene.mesh_frames()
        assert [fid for fid, _ in frames] == ["solid"]
        assert decode_mesh_frame(frames[0][1])["triangle_count"] == 600

        state = scene.full_state()
        mesh_state = next(e for e in state if e.get("kind") == "Mesh")
        assert "mesh_meta" in mesh_state
        assert "positions" not in mesh_state

        export_state = scene.full_state(binary_meshes=False)
        export_mesh = next(e for e in export_state if e.get("kind") == "Mesh")
        assert "mesh_meta" not in export_mesh
        assert len(export_mesh["positions"]) == 600

    def test_flush_pushes_frame_before_json(self) -> None:
        import asyncio

        from pytanga.viz import Visualizer

        class _FakeServer:
            def __init__(self) -> None:
                self.events: list[tuple[str, object]] = []

            async def push_bytes(self, data: bytes) -> None:
                self.events.append(("bytes", data))

            async def push_raw(self, data: str) -> None:
                self.events.append(("json", data))

        async def _run() -> None:
            viz = Visualizer(add_default_axes=False, add_default_grid=False)
            server = _FakeServer()
            viz._server = server  # noqa: SLF001
            viz.add(_large_mesh(), entity_id="solid")
            await viz._flush_scene_async("")  # noqa: SLF001
            kinds = [kind for kind, _ in server.events]
            assert kinds == ["bytes", "json"]
            assert decode_mesh_frame(server.events[0][1])["id"] == "solid"
            assert "mesh_meta" in str(server.events[1][1])

        asyncio.run(_run())
