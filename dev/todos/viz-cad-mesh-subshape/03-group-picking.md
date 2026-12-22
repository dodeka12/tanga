# Phase 3 — Group-aware picking + pick radius

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [typing & annotations policy](../../../docs/dev/architecture/typing-and-annotations.md)
> and [viz controls & interactions](../../../docs/dev/architecture/viz-controls-and-interactions.md)
> (§ "Pick precedence", § "Event hierarchy").

## Goal

Make a click resolve to the hit **group**: add `group_id` / `triangle_index` to
the click payload, fix `world_normal` to be world-space (and `None` for
non-surface hits), add a screen-space `pick_radius_px` to `InteractionConfig`,
and ensure hidden groups / invisible / fully-transparent entities are not
pickable. Candidate ordering is unchanged — the radius only widens the hit.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–2,
then this file. Reuse verbatim: `mesh.userData.groupKeys` / `groupRanges` from
phase 1, the group `visible=False → count=0` hide from phase 2. Chat history is
not a source of truth.

## Files

- Edit: `py/pytanga/viz/_interaction.py` — `ClickEvent` fields, `InteractionConfig.pick_radius_px`, `_parse_event`
- Edit: `py/pytanga/viz/templates/hit-resolution.js` — candidate carries `group_id`/`triangle_index`; pick-radius threshold
- Edit: `py/pytanga/viz/templates/interaction.js` — world-space normal, group id resolution, radius, invisibility skip
- New: `py/tests/viz/test_group_picking.py`; JS unit tests in `js/dev/tests/`
- Edit: `py/examples/viz/cad/cad_mesh_box.py` — click reports `group_id`/`triangle_index` + world-space `world_normal`

## Steps

- [x] **3.1 — Backend event model**
  - `ClickEvent` gains `group_id: str | None = None` and `triangle_index: int | None = None`; change `world_normal: Direction = field(...)` to `world_normal: Direction | None = None`. Update the docstring (defaults keep existing handlers unchanged).
  - `InteractionConfig` gains `pick_radius_px: float | None = None`; `to_dict()` emits it only when set (pattern of the `hover_*` fields).
  - `_parse_event` reads `group_id` (str|None), `triangle_index` (int|None), and `world_normal` (list|None → `Direction|None`).
  - **Tests:** parse round-trips the new fields; a payload with `world_normal: null` yields `None`; defaults stay backward-compatible.

- [x] **3.2 — Hit candidate carries the group**
  - `orderHitCandidates`/`resolveHitTarget` candidates extend to `{ objectId, intersect, screenSpace, groupId, triangleIndex }` (pure functions; no DOM). `getConfig` unchanged.
  - **Tests:** JS — candidates preserve `groupId`/`triangleIndex` through ordering and resolution.

- [x] **3.3 — Frontend: world-space normal + group id + radius + invisibility**
  - In `interaction.js`, transform `intersect.face.normal` into world space via the object's `normalMatrix` (or the world transform's rotation) instead of forwarding the object-local value; omit (`null`) when `intersect.face` is absent (no more `(0,0,1)` fallback).
  - Resolve `groupId`/`triangleIndex` from `intersect.faceIndex` + `mesh.userData.groupRanges`/`groupKeys` (triangles outside any group → `groupId` = the entity's default, or `None`). Emit both in the click/dblclick payload.
  - Honour `pick_radius_px`: widen the raycaster threshold to `pick_radius_px * screenWorldScale(camera, viewportPx, …)` (from `camera-fit.js`), applied per entity in `_getInteractiveHits`.
  - Skip `object.visible === false`, entities with `opacity === 0`, and groups whose `geometry.groups[gi].count === 0` (hidden by phase 2) so they do not produce candidates.
  - **Tests:** JS — normal is world-space under a rotation; a non-surface hit has no normal; a hidden group is not returned.

- [x] **3.4 — Example: extend `cad_mesh_box.py` with click reporting**
  - Register a click handler via `viz.on_interaction("box", InteractionEventType.CLICK, ...)` that prints `event.object_id`, `event.group_id`, `event.triangle_index` and `event.world_normal`; highlight the picked face with `set_group_style` and clear the previous highlight; set `InteractionConfig(..., pick_radius_px=12)`. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm a click on a face reports and highlights that face's group key.

- [x] **3.5 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_group_picking.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- The world-space normal fix also corrects the long-standing object-local bug for
  *existing* solid entities — validate the rotated-`Disk`/`Sphere` case in a test
  so the fix is regression-covered beyond `Mesh`.
- The radius only gates *whether* a candidate exists; `orderHitCandidates` stays
  the single ordering source of truth.
