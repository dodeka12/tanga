# Phase 8 — Orthographic 3D camera, named views, fit-to-bounds

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular
> [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "Calibrated camera view (extension recipe)", § "Per-pane camera view & visibility").

## Goal

Give 3D panes an **orthographic** projection (set/switchable per pane, working
with orbit controls), plus standard view directions (front/top/right/iso) and a
**fit-to-bounds** callable, so a parameter-driven rebuild that changes a solid's
extent can re-frame it.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–7,
then this file. Chat history is not a source of truth.

## Files

- Edit: `py/pytanga/viz/camera.py` — `CameraConfig3d` gains `projection` + `height`
- Edit: `py/pytanga/viz/templates/view_mode.js` — ortho 3D branch (don't force perspective)
- Edit: `py/pytanga/viz/templates/camera-fit.js` / `views/three-view.js` — fit-to-bounds + named views
- Edit: `py/pytanga/viz/views/scene_view.py` / `visualizer.py` — `fit_to_bounds` / named-view helpers
- New: `py/tests/viz/test_ortho_camera.py`; JS unit tests
- New: `py/examples/viz/cad/cad_ortho_views.py` — orthographic 3D, named views, fit-to-bounds
- Edit: `py/examples/viz/cad/cad_binary_stream.py` — re-fit after re-tessellation

## Steps

- [x] **8.1 — `CameraConfig3d` projection knob**
  - Add `projection: Literal["perspective", "orthographic"] = "perspective"` and `height: float | None = None` (visible world span for ortho). Validate in `__post_init__`; `to_dict` omits unset fields. Backward-compatible (existing `fov` configs unchanged).
  - **Tests:** serialization; `projection="orthographic"` requires/derives a `height`.

- [x] **8.2 — Frontend ortho 3D branch**
  - In `view_mode.js`, when a 3D config carries `projection === "orthographic"`, build an `OrthographicCamera` (span from `height`/aspect) and keep `OrbitControls` attached instead of swapping to perspective (the current 3D branch forces perspective). Reuse `applyOrthoFrustum`/`screenWorldScale` which already handle ortho.
  - **Tests:** JS — an ortho 3D config produces `isOrthographicCamera === true` with orbit controls; switching back restores perspective.

- [x] **8.3 — Named views + fit-to-bounds**
  - Add a `fit_to_bounds(min_pt, max_pt, ...)` (and a scene/selection variant) that frames the camera to an axis-aligned bounding box, and named-view helpers (`front`/`top`/`right`/`iso`) setting position/target/up. Expose on `Visualizer`/`VizSceneHandle` (per-pane, via a `view_camera` message — no layout re-push).
  - **Tests:** fit-to-bounds centers the target at the box center and sets a distance that contains it; named views set the expected orientation.

- [x] **8.4 — Example: ortho 3D views + fit-to-bounds**
  - `cad_ortho_views.py`: show a small scene in an orthographic 3D pane, cycle named views (`front`/`top`/`right`/`iso`) and call `fit_to_bounds` after changing the bounds. Extend `cad_binary_stream.py` to call `fit_to_bounds` after each re-tessellation. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run both examples and confirm orthographic rendering and re-framing.

- [x] **8.5 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_ortho_camera.py py/tests/viz/test_camera_fit_math.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- The frontend already has ortho↔perspective machinery for 2D panes; the only
  genuinely new piece is "ortho **3D** with orbit controls", which is a branch in
  `view_mode.js`, not a new camera type.
- Per-pane camera changes reuse the `view_camera` message path; never re-push
  `view_layout` for a camera/fit change.
