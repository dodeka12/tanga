# Phase 4 — Keyed Curve & PointSet

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [Python coding style guide](../../../docs/dev/guides/py-coding-style-guide.md),
> the [JS/TS coding style guide](../../../docs/dev/guides/js-coding-style-guide.md),
> and [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "New entity kind").

## Goal

Give `Curve` (a tuple of polylines) and `PointSet` (a tuple of points) optional
**per-path / per-point group keys**, so one B-Rep solid's edges arrive as one
`Curve` entity and its vertices as one `PointSet` entity, each sub-shape
individually pickable and recolourable — completing the
vertex(10) > edge(5) > face(0) precedence story via three entities.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–3,
then this file. Reuse verbatim: the `group_style_update` seam and group-hide
from phase 2, and the group-aware candidate/payload from phase 3 (which must
also work for `Curve`/`PointSet`, not just `Mesh`). Chat history is not a source
of truth.

## Files

- Edit: `py/pytanga/geometry/entities/plane_conic.py` — `Curve` gains `group_keys`
- Edit: `py/pytanga/geometry/entities/point_set.py` — `PointSet` gains `group_keys`
- Edit: `py/pytanga/viz/serializer.py` — `_serialize_curve` / `_serialize_point_set` emit `group_keys`
- Edit: `py/pytanga/viz/templates/renderers/curve.js`, `point_set.js` — per-path/per-point attribution
- Edit: `py/pytanga/viz/templates/interaction.js` — group id for curve segments / point markers
- New: `py/tests/viz/test_keyed_curve_pointset.py`; JS unit tests
- New: `py/examples/viz/cad/cad_subshape_select.py` — mesh + keyed edge `Curve` + keyed vertex `PointSet`

## Steps

- [x] **4.1 — `group_keys` on `Curve` / `PointSet`**
  - Add optional keyword `group_keys: tuple[str, ...] | None = None` to both, parallel to `paths`/`points`; validate equal length when present. `None` = today's behaviour (no groups).
  - **Tests:** length-mismatch raises; `None` keeps old round-trip identical.

- [x] **4.2 — Serializer**
  - `_serialize_curve` / `_serialize_point_set` emit `group_keys` only when present (alongside `paths`/`points`), so an unkeyed entity's wire is byte-for-byte unchanged.
  - **Tests:** keyed vs unkeyed serialization.

- [x] **4.3 — Renderers**
  - `curve.js`: when `ent.group_keys` is present, tag each `makeFatLine` path with its key and record `group.userData.groupKeys` (index = path index). `point_set.js`: same per `createPoint` child.
  - `updateCurve`/`updatePointSet` still return `false` on content change (their current behaviour); no in-place work required here.
  - **Tests:** JS — path/point keys are recorded on the group in order.

- [x] **4.4 — Group picking for curves & points**
  - In `interaction.js`, resolve `groupId` for a `Curve` hit from the raycast child's stored key (and for `PointSet` from the hit point marker's key), and emit it in the payload. Honour `pick_radius_px` and group visibility exactly as in phase 3.
  - **Tests:** JS — clicking near a keyed path reports that path's `group_id`; a hidden path is skipped.

- [x] **4.5 — Example: create `cad_subshape_select.py`**
  - Build the unit cube as one `Mesh` (face entity, `hit_priority=0`) plus a keyed edge `Curve` (`paths=` the 12 cube edges, `group_keys=("edge:0", …, "edge:11")`, `hit_priority=5`) and a keyed vertex `PointSet` (`points=` the 8 corners, `group_keys=("vertex:0", …, "vertex:7")`, `hit_priority=10`); a click prints `object_id` and `group_id` so precedence reads vertex > edge > face. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm a click near a corner reports the vertex group, on an edge the edge group, on a face the face group.

- [x] **4.6 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_keyed_curve_pointset.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- `Curve` already draws one `THREE.Group` of `makeFatLine` children and `PointSet`
  one `THREE.Group` of point markers — the per-child key is a `userData` tag, not
  a new geometry, so the three-entity precedence (T5) costs nothing extra.
- Keep the `group_keys=None` wire unchanged so every existing `Curve`/`PointSet`
  scene serializes identically (regression guarantee).
