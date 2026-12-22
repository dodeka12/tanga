# Phase 2 — Group-scoped styling

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [Python coding style guide](../../../docs/dev/guides/py-coding-style-guide.md),
> the [typing & annotations policy](../../../docs/dev/architecture/typing-and-annotations.md),
> and [viz architecture](../../../docs/dev/architecture/viz-architecture.md)
> (§ "Granular updates, not a layout re-push", § "Surface material (extension
> recipe)" — the `surface_update` seam is the template).

## Goal

Add the ability to restyle **one group inside one entity** without re-sending the
mesh: a per-entity `group_styles` overlay on the scene node, a granular
`group_style_update` wire message, and public `set_group_style` /
`clear_group_style` / `set_group_styles` forwarders. The frontend applies the
override to the group's material (and the group-level `visible` flag removes the
group from picking). This is the whole selection/preselection mechanism for the
CAD app.

## Inputs From Previous Phase

Read `README.md` → **Decisions (confirmed)**, then `handoff.md` → Phase 1, then
this file. Reuse verbatim: the `Mesh` entity + `mesh.userData.groupKeys` /
`groupRanges` from phase 1 and the `kind == "Mesh"` dispatch. Chat history is
not a source of truth.

## Files

- Edit: `py/pytanga/viz/_nodes.py` — a `group_styles` store on `VizSceneObject` (serialized + patched)
- Edit: `py/pytanga/viz/scene.py` — `set_group_style` / `clear_group_style` / `set_group_styles` + push
- Edit: `py/pytanga/viz/_scene_handle.py`, `py/pytanga/viz/_object_ref.py`, `py/pytanga/viz/visualizer.py` — forwarders
- Edit: `py/pytanga/viz/templates/viewer.js` (or `views/three-view.js`) — route `group_style_update`
- Edit: `py/pytanga/viz/templates/renderers/mesh.js` — apply group overrides to the per-group material array
- New: `py/tests/viz/test_group_style.py` (store + message + forwarders + frontend application)
- Edit: `py/examples/viz/cad/cad_mesh_box.py` — show `set_group_style` highlight + hide (README → **Hands-on examples**)

## Steps

- [x] **2.1 — `group_styles` store on the node**
  - Add `self.group_styles: dict[str, dict[str, Any]]` (default `{}`) to `VizSceneObject`, a `set_group_style`/`clear_group_style`/`set_group_styles` on the node that mutate it and emit a dedicated `group_style_update` patch (not a `content`/`style` aspect). Include `group_styles` in full re-serialization so a reconnect replays overrides.
  - **Tests:** node-level set/clear round-trips and marks only the group-style aspect.

- [x] **2.2 — `Scene` API + push**
  - `Scene.set_group_style(entity_id, group_key, *, color=None, opacity=None, emissive=None, visible=None)` resolves the node and pushes `{"type": "group_style_update", "entity_id", "styles": {group_key: {…}}}`; `clear_group_style(entity_id, group_key)` pushes `{styles: {group_key: None}}`; `set_group_styles(entity_id, styles: dict[str, …])` batches. Keep the style value dict minimal (only set fields).
  - Mirror the existing granular-seam pattern (`set_surface_uniform` / `depth_image_update`): store first, then `Transport.send`/`send_async`.
  - **Tests:** a fake transport records exactly one `group_style_update` per call; clearing sends `null`.

- [x] **2.3 — Forwarders**
  - Add `set_group_style`/`clear_group_style`/`set_group_styles` to `Visualizer` (main scene), `VizSceneHandle`, and `VizObjectRef` (bound to the node's id), delegating to `Scene`.
  - **Tests:** forwarding resolves to the scene and emits the message.

- [x] **2.4 — Frontend routing + application**
  - Route `group_style_update` in the message dispatch (next to `scene_update`/`object_update`) to the owning entity, and apply: map `group_key` → material index via `mesh.userData.groupKeys`; set `color`/`opacity`/`emissive` on that group's material; `visible=False` sets `geometry.groups[gi]` count to `0` (hides and un-raycasts, since three.js skips empty groups) and records the original range to restore on `visible=True`. Apply the same override for `Curve`/`PointSet` in phase 4.
  - Respect the `applyOpacityUpdate` contract (`renderers/utils.js`) when changing `opacity` so transparent/depth-write flags stay consistent.
  - **Tests:** JS unit test — applying then clearing a group override restores the base material; `visible=False` empties the group and `visible=True` restores it.

- [x] **2.5 — Example: extend `cad_mesh_box.py` with group styling**
  - After adding the box, highlight one face with `viz.set_group_style("box", "face:+z", color="#ff8844")` and hide another with `visible=False`; leave a commented `viz.clear_group_style("box", "face:+z")` line. Regenerate the gallery (`uv run python tools/generate-example-docs.py`).
  - **Tests:** `uv run python tools/generate-example-docs.py --check`; run the example and confirm the highlighted and hidden faces.

- [x] **2.6 — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field).
  - Commit code, plan files and `handoff.md` together on the checked-out branch.
  - Mark this step `- [x]` only after the handoff section is written and committed.

## Validation

```
uv run pytest py/tests/viz/test_group_style.py py/tests/viz/test_node_serialization.py -q
uv run ruff check .
uv run ruff format --check .
uv run ty check
npm --prefix js/dev test
uv run python tools/build-viewer-js.py --check
uv run python tools/generate-example-docs.py --check
```

## Notes

- Group overrides ride a **separate** message from `content`/`style` patches so a
  parameter drag that rebuilds the mesh never clobbers the selection highlight.
- The `visible=False → geometry.groups[gi].count = 0` trick is the three.js-native
  way to hide a group *and* make it un-raycastable; store the pre-hide range so
  `visible=True` restores it without re-sending geometry.
