# Phase 1 — Mesh entity foundation

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [Python coding style guide](../../../docs/dev/guides/py-coding-style-guide.md),
> the [JS/TS coding style guide](../../../docs/dev/guides/js-coding-style-guide.md),
> the [typing & annotations policy](../../../docs/dev/architecture/typing-and-annotations.md),
> and [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "New entity kind", § "Canonical frame + transform placement").

## Goal

Introduce the `Mesh` geometry entity end to end: Python data model, `MeshStyle`,
serializer, node + decompose integration, a frontend renderer with create +
in-place update, factory dispatch, and export-bundle registration. A tessellated
box draws as **one** entity; `viz.update_entity("box", scaled_box)` replaces the
geometry while the id / interaction config / style stay put (the existing
`set_entity` aspect-diffing guarantees the survival; the renderer's in-place
updater is the perf half).

## Inputs From Previous Phase

Phase 1 has no prior phases. Read `README.md` → **Decisions (confirmed)** first,
then this file.

## Files

- New: `py/pytanga/geometry/entities/mesh.py` (`MeshGroup`, `Mesh`)
- Edit: `py/pytanga/geometry/entities/__init__.py`, `py/pytanga/geometry/__init__.py`
- Edit: `py/pytanga/viz/_styles/_entity_styles.py` (`MeshStyle`), `py/pytanga/viz/_styles/__init__.py` (`_DEFAULT_STYLE_FOR_KIND`)
- Edit: `py/pytanga/viz/serializer.py` (`_serialize_mesh` + `_dispatch_entity` branch)
- Edit: `py/pytanga/viz/_decompose.py` (confirm `Mesh` not in `_PLACEMENT_TYPES`)
- New: `py/pytanga/viz/templates/renderers/mesh.js` (`createMesh`, `updateMesh`)
- Edit: `py/pytanga/viz/templates/renderers/factory.js`, `py/pytanga/viz/export/_bootstrap/_html.py` (`_RENDERER_FILES`), `py/pytanga/viz/__init__.py`
- New: `py/tests/viz/test_mesh_entity.py`
- New: `py/examples/viz/cad/cad_mesh_box.py` — first hands-on demo of the new subfolder (README → **Hands-on examples**)
- Edit: `tools/generate-example-docs.py` — register `"cad"` in `TOPIC_TITLES`

## Steps

- [x] **1.1 — `Mesh` / `MeshGroup` data classes**
  - Frozen dataclasses exactly as locked in `README.md` → **Decisions**: `MeshGroup(key, start, count, visible=True)` and `Mesh(positions, indices, groups, normals=None)` with `__post_init__` validation (non-empty, indices in range, group ranges within `len(indices)`, no overlap/duplicates). SPDX header.
  - **Tests:** construction + validation errors; `len`/iteration/repr.

- [x] **1.2 — `MeshStyle` + default registration**
  - `MeshStyle(VizStyle)` with `color`, `opacity`, `wireframe`, `double_sided`, and shading mode (`flat` vs `smooth`), `to_dict()` → `style_type: "MeshStyle"` (pattern of `CurveStyle`/`CylinderLineStyle`).
  - Add `"Mesh": MeshStyle(color="#9fb4cc", opacity=1.0, double_sided=False)` to `_DEFAULT_STYLE_FOR_KIND`; export the class from `_styles/__init__.py`.
  - **Tests:** `to_dict()` has the right `style_type`; `styles["Mesh"]` resolves.

- [x] **1.3 — Serializer + decompose wiring**
  - `_serialize_mesh(ent, props, kind, styles_map)` emits `{"positions", "indices", "groups": [{"key","start","count","visible"}], "normals"}` (normals only when present); add `isinstance(entity, Mesh)` before the `Curve` branch in `_dispatch_entity`.
  - Verify `Mesh` flows through `_resolve_scene_entity` via the `GeoEntity` pass-through once in the `Entity` union (no special-casing).
  - **Tests:** a small box serializes to `kind == "Mesh"` (8 positions / 12 triangles / 6 groups); `_entity_decompose(Mesh(...))` returns an identity transform.

- [x] **1.4 — Frontend renderer + in-place updater**
  - `createMesh(ent)` builds an indexed `BufferGeometry`, sets normals (`computeVertexNormals()` fallback), calls `geometry.addGroup(start*3, count*3, gi)` per group (index-count units), stores `mesh.userData.groupKeys`/`groupRanges` for later picking, honours `MeshStyle`, `tagEntity`.
  - `updateMesh(mesh, ent, prev)` rewrites buffers in place via `setPositions`/`setIndex`/`setAttribute` when counts are unchanged (re-asserting groups); returns `false` on a count/representation change (updater contract in `viz-architecture.md`).
  - **Tests:** JS unit test (mirror `js/dev/tests/`): `createMesh` + `updateMesh` round-trip; `updateMesh` returns `false` on triangle-count change.

- [x] **1.5 — Factory dispatch + export bundle**
  - `case 'Mesh': mesh = createMesh(ent);` in `createEntityMesh`; `case 'Mesh': return updateMesh(mesh, ent, prev);` in `updateEntityMesh`; import from `./mesh.js`.
  - Register `"mesh.js"` in `_RENDERER_FILES` (the `test_renderer_files_match_live_view_directory` guard enforces this).
  - **Tests:** `uv run pytest py/tests/viz/test_export_renderers.py`; `uv run python tools/build-viewer-js.py --check`.

- [x] **1.6 — Example: create `py/examples/viz/cad/cad_mesh_box.py`**
  - Create the `py/examples/viz/cad/` subfolder. Build a unit cube as one `Mesh` (8 positions, 12 triangles) with six named face groups (`face:-z`, `face:+z`, `face:-x`, `face:+x`, `face:-y`, `face:+y`), add it with `viz.add(box, entity_id="box", style=MeshStyle(...))`, and show it. Docstring per `dev/workflows/example-docs.md` (license header, `cad_mesh_box.py — …` first line, `Run with:` line, `Keywords:` line). Register `"cad": "CAD Mesh & Sub-Shape"` in `tools/generate-example-docs.py`'s `TOPIC_TITLES`, then regenerate with `uv run python tools/generate-example-docs.py`.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm the box draws as one entity.

- [x] **1.7 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch (commit only — no push, no pull request).
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_mesh_entity.py py/tests/viz/test_export_renderers.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py
uv run python tools/generate-example-docs.py --check
```

## Notes

- `geometry.addGroup` on an indexed geometry takes **index-count** offsets, so a
  `MeshGroup{start, count}` over triangles becomes `addGroup(start * 3, count * 3, gi)`; keep the triangle→group mapping in `groupRanges` for phase 3 picking.
- The id/interaction/style survival across `update_entity` is already provided by `VizSceneObject.set_entity`; do not re-implement it.
