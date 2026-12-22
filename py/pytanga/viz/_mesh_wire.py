# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Binary WebSocket frame codec for mesh geometry arrays.

A frame is self-describing: its little-endian header carries the entity id
length, the vertex and triangle counts, the group-index element width and a
normals flag, followed by the entity id bytes and the payload::

    magic  b"TGM\\x00"
    header version u8 (=1), type u8 (=1 mesh), id_len u8,
           group_dtype u8 (2 or 4 bytes), has_normals u8,
           vertex_count u32, triangle_count u32, payload_len u64
    payload float32 positions (3 * vertex_count),
            uint32 indices (3 * triangle_count),
            group index per triangle (uint16 or uint32; the all-ones value
            means "outside every group"),
            optional float32 normals (3 * vertex_count)

Group **keys** stay on the JSON side (``mesh_meta.groups``): only the numeric
buffers travel binary, so the group-style and picking seams are unaffected.

Size ceiling: ``vertex_count`` and ``triangle_count`` are uint32 (up to
2^32 - 1 each), the group index is uint32 at most (so up to 2^32 - 2 groups;
the all-ones value is the "no group" sentinel), the entity id is at most 255
ASCII bytes and the payload length is uint64.  uint16 group indices are used
whenever the largest group index fits in 65534, halving that part of the frame
for the common few-faces case.

Pure data (no server/rendering imports), mirroring :mod:`._image_wire`, so it
is unit-testable and reusable by the export path.
"""

from __future__ import annotations

import struct
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

import numpy as np

#: Frame magic — ``b"TGM\\x00"``.
_MAGIC = b"TGM\x00"
_VERSION = 1
_TYPE_MESH = 1

#: Header layout: version, type, id_len, group_dtype, has_normals,
#: vertex_count, triangle_count, payload_len.
_HEADER = struct.Struct("<BBBBBIIQ")

#: All-ones group index meaning "outside every group".
_NO_GROUP_U16 = 0xFFFF
_NO_GROUP_U32 = 0xFFFFFFFF

#: Mesh size from which the binary frame path is used instead of JSON arrays.
#: Either threshold triggers it.
BINARY_VERTEX_THRESHOLD = 512
BINARY_TRIANGLE_THRESHOLD = 1024


@dataclass(frozen=True, slots=True)
class MeshFrameHeader:
    """Decoded mesh-frame header fields (magic excluded)."""

    version: int
    ftype: int
    id_len: int
    group_dtype: int
    has_normals: bool
    vertex_count: int
    triangle_count: int
    payload_len: int


def mesh_should_use_binary(
    vertex_count: int,
    triangle_count: int,
    *,
    vertex_threshold: int = BINARY_VERTEX_THRESHOLD,
    triangle_threshold: int = BINARY_TRIANGLE_THRESHOLD,
) -> bool:
    """Return whether a mesh is large enough for the binary frame path.

    Small meshes keep the JSON array path (no extra frame); a mesh with at
    least *vertex_threshold* vertices or *triangle_threshold* triangles uses a
    binary frame.
    """
    return vertex_count >= vertex_threshold or triangle_count >= triangle_threshold


def mesh_group_index(groups: Iterable[Any], triangle_count: int) -> np.ndarray:
    """Return the per-triangle group index (``-1`` outside every group).

    *groups* is an iterable of objects with ``start`` and ``count`` attributes
    (e.g. :class:`~pytanga.geometry.MeshGroup`) or wire dicts with those keys,
    in group order.
    """
    index = np.full(triangle_count, -1, dtype=np.int64)
    for gi, group in enumerate(groups):
        if isinstance(group, dict):
            start = int(group["start"])
            count = int(group["count"])
        else:
            start = int(group.start)
            count = int(group.count)
        index[start : start + count] = gi
    return index


def encode_mesh_frame(
    entity_id: str,
    positions: Any,
    indices: Any,
    group_index: Any,
    *,
    normals: Any = None,
) -> bytes:
    """Encode mesh geometry arrays into a binary frame.

    ``positions`` is ``(V, 3)``, ``indices`` ``(T, 3)`` and ``group_index``
    ``(T,)`` (``-1`` = outside every group); ``normals`` is optional ``(V, 3)``.
    """
    id_bytes = entity_id.encode("ascii")
    if len(id_bytes) > 255:
        raise ValueError("mesh entity id must be at most 255 ASCII bytes")

    pos = np.ascontiguousarray(positions, dtype=np.float32)
    idx = np.ascontiguousarray(indices, dtype=np.uint32)
    if pos.ndim != 2 or pos.shape[1] != 3:
        raise ValueError(f"positions must be (V, 3), got shape {pos.shape}")
    if idx.ndim != 2 or idx.shape[1] != 3:
        raise ValueError(f"indices must be (T, 3), got shape {idx.shape}")
    triangle_count = int(idx.shape[0])
    vertex_count = int(pos.shape[0])

    gidx = np.asarray(group_index, dtype=np.int64)
    if gidx.shape != (triangle_count,):
        raise ValueError(
            f"group_index must have one entry per triangle ({triangle_count}), "
            f"got shape {gidx.shape}"
        )
    if gidx.size and int(gidx.min()) < -1:
        raise ValueError("group_index entries must be >= -1")
    max_group = int(gidx.max()) if gidx.size else -1
    if max_group >= _NO_GROUP_U32:
        raise ValueError("too many mesh groups for the binary frame format")

    use_u16 = max_group <= _NO_GROUP_U16 - 1
    if use_u16:
        group_dtype = 2
        gpayload = np.where(gidx < 0, _NO_GROUP_U16, gidx).astype("<u2")
    else:
        group_dtype = 4
        gpayload = np.where(gidx < 0, _NO_GROUP_U32, gidx).astype("<u4")

    nrm: np.ndarray | None = None
    if normals is not None:
        nrm = np.ascontiguousarray(normals, dtype=np.float32)
        if nrm.shape != pos.shape:
            raise ValueError(
                f"normals must match positions {pos.shape}, got {nrm.shape}"
            )

    parts = [
        pos.astype("<f4", copy=False).tobytes(),
        idx.astype("<u4", copy=False).tobytes(),
        gpayload.tobytes(),
    ]
    if nrm is not None:
        parts.append(nrm.astype("<f4", copy=False).tobytes())
    payload = b"".join(parts)

    header = _HEADER.pack(
        _VERSION,
        _TYPE_MESH,
        len(id_bytes),
        group_dtype,
        1 if nrm is not None else 0,
        vertex_count,
        triangle_count,
        len(payload),
    )
    return _MAGIC + header + id_bytes + payload


def decode_mesh_frame(buf: bytes) -> dict[str, Any]:
    """Decode a binary mesh frame into its arrays.

    Returns ``{id, vertex_count, triangle_count, positions, indices,
    group_index, group_dtype, normals}`` where ``group_index`` uses ``-1`` for
    triangles outside every group.
    """
    if len(buf) < len(_MAGIC):
        raise ValueError("mesh frame too short")
    if buf[: len(_MAGIC)] != _MAGIC:
        raise ValueError("bad mesh frame magic")
    if len(buf) < len(_MAGIC) + _HEADER.size:
        raise ValueError("mesh frame too short")

    (
        version,
        ftype,
        id_len,
        group_dtype,
        has_normals,
        vertex_count,
        triangle_count,
        payload_len,
    ) = _HEADER.unpack_from(buf, len(_MAGIC))
    if version != _VERSION:
        raise ValueError(f"unsupported mesh frame version {version}")
    if ftype != _TYPE_MESH:
        raise ValueError(f"unexpected frame type {ftype}")
    if group_dtype not in (2, 4):
        raise ValueError(f"unsupported group index dtype {group_dtype}")

    offset = len(_MAGIC) + _HEADER.size
    if len(buf) < offset + id_len:
        raise ValueError("mesh frame too short")
    entity_id = buf[offset : offset + id_len].decode("ascii")
    offset += id_len
    if len(buf) - offset != payload_len:
        raise ValueError("mesh frame payload length mismatch")

    pos_end = offset + 12 * vertex_count
    idx_end = pos_end + 12 * triangle_count
    g_end = idx_end + group_dtype * triangle_count
    expected = g_end + (12 * vertex_count if has_normals else 0)
    if expected != len(buf):
        raise ValueError("mesh frame payload length mismatch")

    positions = (
        np.frombuffer(buf, dtype="<f4", count=3 * vertex_count, offset=offset)
        .reshape(vertex_count, 3)
        .astype(np.float32)
    )
    indices = (
        np.frombuffer(buf, dtype="<u4", count=3 * triangle_count, offset=pos_end)
        .reshape(triangle_count, 3)
        .astype(np.uint32)
    )
    raw_dtype = "<u2" if group_dtype == 2 else "<u4"
    raw_group = np.frombuffer(
        buf, dtype=raw_dtype, count=triangle_count, offset=idx_end
    )
    sentinel = _NO_GROUP_U16 if group_dtype == 2 else _NO_GROUP_U32
    group_index = np.where(raw_group == sentinel, -1, raw_group.astype(np.int64))
    normals: np.ndarray | None = None
    if has_normals:
        normals = (
            np.frombuffer(buf, dtype="<f4", count=3 * vertex_count, offset=g_end)
            .reshape(vertex_count, 3)
            .astype(np.float32)
        )
    return {
        "id": entity_id,
        "vertex_count": int(vertex_count),
        "triangle_count": int(triangle_count),
        "positions": positions,
        "indices": indices,
        "group_index": group_index.astype(np.int64),
        "group_dtype": int(group_dtype),
        "normals": normals,
    }
