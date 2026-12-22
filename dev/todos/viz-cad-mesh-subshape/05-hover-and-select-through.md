# Phase 5 — Hover preselection & select-through

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular
> [viz controls & interactions](../../../docs/dev/architecture/viz-controls-and-interactions.md)
> (§ "Event hierarchy", § "Interactive objects", § "Pick precedence").

## Goal

Add a `HOVER` interaction event (enter + leave, throttled, group-aware) reported
to Python, and an ordered **select-through** capability (`pick_through` +
`hit_index`/`hit_count` + a modifier step) so the user can pick the face *behind*
the front wall of a transparent solid.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phases 1–4,
then this file. Reuse verbatim: the group-aware hit candidate/payload and the
`throttle_ms` field from phase 3. Chat history is not a source of truth.

## Files

- Edit: `py/pytanga/viz/_interaction.py` — `InteractionEventType.HOVER`, `HoverEvent`, `_parse_event`, `InteractionConfig.pick_through`
- Edit: `py/pytanga/viz/_hosts.py` / `visualizer.py` — hover dispatch (mirror click path)
- Edit: `py/pytanga/viz/templates/hit-resolution.js` — ordered hit list (front-to-back)
- Edit: `py/pytanga/viz/templates/interaction.js` — hover enter/leave + pick-through step
- New: `py/tests/viz/test_hover_select_through.py`; JS unit tests
- Edit: `py/examples/viz/cad/cad_subshape_select.py` — hover preset + select-through

## Steps

- [x] **5.1 — `HoverEvent` + `HOVER` enum**
  - `InteractionEventType.HOVER = "hover"`. `HoverEvent(InteractionEvent)` carries `object_id`, `group_id: str | None`, `enter: bool`, `world_position`, `world_normal: Direction | None`, `ray_origin`, `ray_direction` (mirroring T3). `_parse_event` parses the `hover` event type (it is not a drag/click/scroll, so it gets its own branch).
  - `InteractionConfig.pick_through: bool = False` (+ `to_dict` only when `True`).
  - **Tests:** parse round-trip; defaults.

- [x] **5.2 — Frontend hover enter/leave**
  - In `interaction.js`'s pointer-move path, resolve the hovered `(objectId, groupId)` (reusing the group-aware hit) and emit `{type: "interaction:hover", event_type: "hover", enter: bool, …}` on change, throttled with `InteractionConfig.throttle_ms` (reuse the `_throttledSend` machinery). Emit `enter:false` with the previous id when leaving.
  - **Tests:** JS — entering a group emits `enter:true` once, leaving emits `enter:false`; throttling collapses rapid moves.

- [x] **5.3 — Backend hover dispatch**
  - Route `interaction:hover` through `InteractionHost._dispatch_interaction_event` and `InteractionHandlerRegistry.dispatch` like click (fire the `(object_id, "hover")` handler). No drag coalescing needed.
  - **Tests:** a registered hover handler receives `HoverEvent` with the right `group_id`/`enter`.

- [x] **5.4 — Select-through hit list**
  - `hit-resolution.js` gains `collectHitList(candidates)` returning ordered hits (front-to-back); `interaction.js` keeps, for a `pick_through` entity, the current hit index and emits `hit_index`/`hit_count` in the click payload. A configurable modifier (default none; add `pick_through_modifiers: frozenset[ModifierKey]` to `InteractionConfig`) steps to the next hit behind the current one instead of resolving to the nearest.
  - **Tests:** JS — repeated stepping cycles front-to-back and wraps; non-`pick_through` entities are unaffected.

- [x] **5.5 — Example: extend `cad_subshape_select.py` with hover + select-through**
  - Add a hover handler (`on_interaction(..., InteractionEventType.HOVER, ...)`) that prints the hovered `object_id`/`group_id` and clears the visual preset when `enter` is `False`; enable `pick_through=True` with a modifier (e.g. Shift) on the face entity and print `hit_index`/`hit_count` on click so a face behind another can be picked. Regenerate the gallery.
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm the hover preset and Shift-click stepping.

- [x] **5.6 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_hover_select_through.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
npm --prefix js/dev run check
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- Hover uses the **same** `(id, event)` registry (origin `INTERACTION`) as click —
  no new registry. Keep `hover` visual-only behaviour unchanged when no handler
  is registered.
- `hit_index`/`hit_count` are additive payload fields; absent for non-pick-through
  entities, so existing click payloads stay identical.
