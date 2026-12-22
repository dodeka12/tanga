# Phase 10 — Docs & changelog

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular
> [viz architecture](../../../docs/dev/architecture/viz-architecture.md),
> [viz controls & interactions](../../../docs/dev/architecture/viz-controls-and-interactions.md),
> and the changelog workflow `dev/workflows/changelog.md`.

## Goal

Close the plan: document the new architecture (sub-shape/group layer, `Mesh`
entity, `group_style_update` seam, group-aware hit + pick radius, hover,
select-through, binary mesh transport, ortho-3D camera, export parity), close
out the per-phase `py/examples/viz/cad/` demos in the gallery, and write the
branch changelog.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–9,
then this file. Chat history is not a source of truth.

## Files

- Edit: `docs/dev/architecture/viz-architecture.md` — "Mesh entity & sub-shape picking" recipe + file map entries
- Edit: `docs/dev/architecture/viz-controls-and-interactions.md` — pick radius, hover, select-through, group-aware payload, group-style seam
- Edit: `docs/dev/architecture/system-overview.md` / `docs/dev/index.md` — entity + module map
- Verify: `py/examples/viz/cad/` — the per-phase demos are complete and in the gallery (no new example file here)
- Edit: changelog file per `dev/workflows/changelog.md`

## Steps

- [x] **10.1 — Architecture docs**
  - Add a "Mesh entity & sub-shape picking" extension recipe to `viz-architecture.md` (the group layer, `Mesh`/`MeshGroup`, `group_style_update`, `mesh_meta`, `_mesh_wire.py`, `MeshStyle`) and update the file map. Update `viz-controls-and-interactions.md` for `pick_radius_px`, `HOVER`/`HoverEvent`, `group_id`/`triangle_index`/world-space `world_normal`, and `pick_through`. Update the system-overview entity list and `docs/dev/index.md`. Link the `py/examples/viz/cad/` demos as the runnable reference for the recipe.
  - **Tests:** `uv run mkdocs build --strict`.

- [x] **10.2 — Example gallery close-out**
  - The hands-on demos were created phase by phase under `py/examples/viz/cad/` (`cad_mesh_box.py`, `cad_subshape_select.py`, `cad_binary_stream.py`, `cad_ortho_views.py`, `cad_export.py`). Confirm each carries the example-docstring header (description, `Run with:`, `Keywords:`), appears in the generated gallery under the `cad` topic, and that the architecture docs name the subfolder. Regenerate with `uv run python tools/generate-example-docs.py`.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`.

- [x] **10.3 — Changelog**
  - Write the branch changelog per `dev/workflows/changelog.md` (title from `uv run python tools/last-release.py`, never a predicted version).
  - **Tests:** `uv run python tools/last-release.py` output used as the title.

- [x] **10.4 — Full gate + Record phase handoff**
  - Run the full gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest -rs
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run mkdocs build --strict
```

## Notes

- Confirm every expected skip in `uv run pytest -rs` is the offline-export
  Node/esbuild set (`py/tests/viz/test_export_delivery.py`); investigate anything
  else before marking the phase complete.
- This is the final phase: after it, the plan moves to `dev/todos/_done/` with its
  `handoff.md`; the branch becomes a PR only on an explicit user request.
