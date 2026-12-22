# Phase 6 — Solid rendering conventions

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [JS/TS coding style guide](../../../docs/dev/guides/js-coding-style-guide.md)
> and [viz controls & interactions](../../../docs/dev/architecture/viz-controls-and-interactions.md)
> (§ "Texture alpha in style and hover updates" — the opacity/depth-write contract).

## Goal

Make a CAD-grade solid read correctly: transparent solids show their back faces
without depth artefacts, and edges drawn on faces do not z-fight — via
`double_sided` + a documented transparency strategy (back-then-front /
`alphaHash` / per-group `render_order`) and a per-group / per-entity
`depth_bias` (polygon offset) with matching pick preference.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–5,
then this file. Reuse verbatim: `MeshStyle` fields from phase 1, the
`applyOpacityUpdate` contract and group material array from phase 2. Chat history
is not a source of truth.

## Files

- Edit: `py/pytanga/viz/_styles/_entity_styles.py` — `depth_bias`/`render_order` on `MeshStyle` + `CurveStyle`
- Edit: `py/pytanga/viz/templates/renderers/mesh.js`, `curve.js` — apply polygon offset / render order / transparency
- Edit: `py/pytanga/viz/templates/renderers/utils.js` — transparency strategy helper (alphaHash / depth-sorted back-face pass)
- New: `py/tests/viz/test_rendering_conventions.py` (style serialization); JS unit tests
- Edit: `py/examples/viz/cad/cad_subshape_select.py` — transparent faces + depth-biased edges

## Steps

- [x] **6.1 — Style fields**
  - Add to `MeshStyle` and `CurveStyle`: `depth_bias: float | None` (a polygon-offset factor; `None` = off) and `render_order: int | None` (explicit three.js `renderOrder`). `to_dict()` emits them only when set. Optionally a `transparent_order: Literal["back_to_front","alpha_hash","render_order"] | None` on `MeshStyle` selecting the transparency strategy.
  - **Tests:** serialization round-trips the new fields; unset fields are omitted.

- [x] **6.2 — Frontend transparency strategy**
  - In `utils.js` add `applyTransparencyStrategy(material, strategy, side)` used by `mesh.js`: `double_sided` sets `Side = DoubleSide`; `alphaHash` sets `material.alphaHash = true` (three.js) with `transparent = true`; `back_to_front` keeps `depthWrite = false` + `transparent = true` and relies on a documented two-pass back-face render; `render_order` sets `material.renderOrder`. Derive `transparent`/`depthWrite` through `applyOpacityUpdate` so the phase-2/§-contract stays the single source of truth.
  - **Tests:** JS — a transparent `double_sided` mesh has `depthWrite=false` + `alphaHash`/`transparent` set per the chosen strategy; opaque meshes are unchanged.

- [x] **6.3 — Depth bias for edges over faces**
  - In `curve.js`, apply `material.polygonOffset = true` + `polygonOffsetFactor`/`Units` from `depth_bias` and `material.renderOrder` from `render_order`, so an edge entity over a face entity renders in front without z-fighting. Ensure picking preference matches: the higher `render_order`/bias is also the nearer pick (the existing `hit_priority` on the edge entity already provides this at the entity level).
  - **Tests:** JS — a `Curve` with `depth_bias` sets polygon offset on its materials; `Mesh` honours `render_order`.

- [x] **6.4 — Example: transparent solid + depth-biased edges**
  - Give the mesh faces `opacity` ≈ 0.35 with `double_sided=True`, and a `depth_bias` on the edge `Curve` style so the edges draw cleanly over both front and back faces; the vertex `PointSet` stays on top via its `hit_priority`. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm back faces show through and edges do not z-fight.

- [x] **6.5 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_rendering_conventions.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- Per-triangle depth sorting of one transparent mesh is not offered by three.js;
  `alphaHash` (available in the pinned three.js version — verify) is the
  recommended documented default for transparent solids; `render_order` is the
  per-group escape hatch the request asks for.
- Keep the opacity/depth-write derivation in `applyOpacityUpdate` as the one
  place that decides `transparent`/`depthWrite`, so phase-2 group overrides and
  hover restyles never diverge.
