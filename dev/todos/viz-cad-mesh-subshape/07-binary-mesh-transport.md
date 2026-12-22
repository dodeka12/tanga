# Phase 7 — Binary mesh transport

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular
> [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "Image canvas (extension recipe)" — the binary-frame + JSON-metadata split is
> the template) and
> [build/test/navigation](../../../docs/dev/workflows/build-test-and-navigation.md).

## Goal

Send mesh geometry arrays as a binary WebSocket frame (not decimal JSON), so a
10k–50k-triangle rebuild stays small and fast. The codec mirrors `_image_wire.py`
(magic + self-describing little-endian header + `Transport.send_bytes` /
`server.push_bytes`); group **keys** stay on the JSON side in a `mesh_meta`
field. JSON remains a fallback.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–6,
then this file. Reuse verbatim: the `Mesh` entity + `_RENDERER_FILES` + the
`kind == "Mesh"` dispatch. Chat history is not a source of truth.

## Files

- New: `py/pytanga/viz/_mesh_wire.py` — `encode_mesh_frame` / `decode_mesh_frame` (+ header dataclass)
- Edit: `py/pytanga/viz/scene.py` — push binary frames on Mesh add/update; re-send on connect
- Edit: `py/pytanga/viz/templates/viewer.js` (or the binary-frame intake) — decode + hydrate
- Edit: `py/pytanga/viz/templates/renderers/mesh.js` — consume decoded arrays
- New: `py/tests/viz/test_mesh_wire.py`; integration test
- New: `py/examples/viz/cad/cad_binary_stream.py` — high-resolution mesh over the binary path

## Steps

- [x] **7.1 — Codec**
  - `_mesh_wire.py` with a distinct magic + a header encoding `entity_id` length, vertex count, index count, group-index dtype, normal flag, and payload length; payload = `float32` positions, `uint32` indices, `uint16`/`uint32` per-triangle group index, optional `float32` normals. Pure data (no server imports), mirroring `_image_wire.py`. Add a `use_binary` threshold helper (`mesh_should_use_binary(vertex_count, index_count)`) with a documented size ceiling in the module docstring.
  - **Tests:** encode → decode round-trip preserves positions/indices/group-index/normals; short/corrupt frames raise.

- [x] **7.2 — Scene push + reconnect**
  - In `Scene`, when a `Mesh` exceeds the threshold, encode the arrays and `Transport.send_bytes(frame)` **before** the JSON `entity_add`/`entity_update`; the JSON carries `mesh_meta: {frame_id, vertex_count, index_count, groups: [{key, start, count, visible}]}` (no arrays). Add a `mesh_frames()` accessor (like `depth_image_frames()`) that `Visualizer` re-sends on connect.
  - **Tests:** a fake transport records one binary frame + one JSON message; reconnect re-sends the frame.

- [x] **7.3 — Frontend decode + hydrate**
  - Decode the binary frame on receipt into a `{frame_id → {positions, indices, groupIndex, normals}}` store; `mesh.js` consumes the store when `ent.mesh_meta` is present, else falls back to the JSON arrays. Ensure `updateMesh` still rewrites from either source.
  - **Tests:** JS — a hydrated binary mesh renders with the right triangle count; missing frame falls back to JSON.

- [x] **7.4 — Example: `cad_binary_stream.py`**
  - Tessellate a higher-resolution solid (e.g. a UV sphere or a subdivided box) into a `Mesh` large enough to take the binary path; on click rebuild it at a different resolution with `viz.update_entity(...)` (the example docstring notes that the geometry uses the binary frame path). Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm the re-tessellation updates in place.

- [x] **7.5 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_mesh_wire.py py/tests/viz/test_image_wire.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- Follow `_image_wire.py`'s v1/v2 header evolution discipline: decode accepts the
  current version and rejects unknown versions, never silently guessing.
- The JSON `mesh_meta` keeps group **keys** as strings; only the numeric buffers
  go binary, so the pick/g style seams from phases 2–4 are unaffected.
