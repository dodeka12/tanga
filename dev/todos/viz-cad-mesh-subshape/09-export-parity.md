# Phase 9 — Export parity

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular
> [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "Image canvas (extension recipe)" export paragraphs) and
> [build/test/navigation](../../../docs/dev/workflows/build-test-and-navigation.md).

## Goal

Make standalone-HTML and glTF exports carry the `Mesh` entity, its group styles,
and the keyed polyline/point sets, so a snapshot of a CAD document looks like the
live view.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–8,
then this file. Reuse verbatim: `_RENDERER_FILES` registration (phase 1), the
group-style store (phase 2), the keyed `Curve`/`PointSet` (phase 4), and the
binary `mesh_meta` (phase 7). Chat history is not a source of truth.

## Files

- Edit: `py/pytanga/viz/export/_gltf.py` / `_gltf_primitives.py` — emit `Mesh` + group materials
- Edit: `py/pytanga/viz/export/_bootstrap/_entities.py` / `_html.py` — serialize group styles + `mesh_meta` into the exported state
- New: `py/tests/viz/test_export_mesh.py`
- New: `py/examples/viz/cad/cad_export.py` — HTML + glTF export of a group-styled mesh

## Steps

- [x] **9.1 — HTML export state**
  - Ensure the exported entity state includes `group_styles` and `mesh_meta` (for binary-decoded meshes, the export must embed the decoded arrays or keep JSON, so the static bundle self-contained). The renderer already ships via `_RENDERER_FILES`.
  - **Tests:** an exported HTML string contains the `Mesh` content and group-style overrides.

- [x] **9.2 — glTF export**
  - `_gltf_primitives.py` emits the `Mesh` as one glTF primitive per **visible group** (positions/indices/normals + a per-group material carrying the color/opacity override), so group colors survive; keyed `Curve`/`PointSet` export as line/point primitives using the existing paths. A mesh with no group overrides may export as one primitive.
  - **Tests:** a 6-group box exports 6 primitives (or one when un-styled); material color/opacity match the group style.

- [x] **9.3 — Example: `cad_export.py`**
  - Build the group-styled box (same geometry as `cad_mesh_box.py` plus two group overrides) and export with `viz.export_snapshot("cad_mesh.html", overwrite=True)` and `viz.export_glb("cad_mesh.glb", overwrite=True)`; confirm the group colours appear in the HTML and in a glTF viewer. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and inspect the written files.

- [x] **9.4 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_export_mesh.py py/tests/viz/test_export_static.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- glTF has no per-primitive "emissive" pick-only concept; group `emissive` is a
  viewer-only selection glow and can be dropped or baked as a material emissive
  factor. Decide in the phase: bake `color`/`opacity`, drop `emissive`/`visible`.
- The offline-export tests under `py/tests/viz/test_export_delivery.py` may need
  the Node/esbuild toolchain; treat their skips as expected per the project gate.
