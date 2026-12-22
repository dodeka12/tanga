# Viz CAD Mesh & Sub-Shape Picking — Phase Handoff

> Context bridge for this plan. Read `README.md` → **Decisions (confirmed)**
> first, then the completed sections below, then the phase file you are about to
> implement. Chat history is not authoritative.
>
> Hands-on demos: record in **Changed files** the `py/examples/viz/cad/` script
> the phase added or extended (README → **Hands-on examples**).

## Status

| Phase | State | Notes |
|-------|-------|-------|
| 1 | Complete | |
| 2 | Complete | |
| 3 | Complete | |
| 4 | Complete | |
| 5 | Complete | |
| 6 | Complete | |
| 7 | Complete | |
| 8 | Complete | |
| 9 | Complete | |
| 10 | Complete | |

## Phase 1 — Mesh entity

**State:** `Complete`

**Changed files:**

- New: `py/pytanga/geometry/entities/mesh.py` (`MeshGroup`, `Mesh`), exported from `pytanga.geometry` and `pytanga.geometry.entities`.
- Edited: `py/pytanga/viz/_styles/_entity_styles.py` (`MeshStyle`), `py/pytanga/viz/_styles/__init__.py` (union + `_DEFAULT_STYLE_FOR_KIND["Mesh"]`), `py/pytanga/viz/__init__.py` (`MeshStyle` export).
- Edited: `py/pytanga/viz/serializer.py` (`_serialize_mesh`, `_dispatch_entity` branch), `py/pytanga/viz/_decompose.py` (docstring only — `Mesh` is out of scope, identity transform).
- New: `py/pytanga/viz/templates/renderers/mesh-geometry.js` (three-free helpers), `py/pytanga/viz/templates/renderers/mesh.js` (`createMesh`, `updateMesh`).
- Edited: `py/pytanga/viz/templates/renderers/factory.js` (`Mesh` create/update dispatch), `py/pytanga/viz/export/_bootstrap/_html.py` (`mesh-geometry.js` + `mesh.js` in `_RENDERER_FILES`), `js/tanga-viewer.js` + manifest (rebuilt bundle).
- New: `py/tests/viz/test_mesh_entity.py`, `js/dev/tests/mesh-renderer.test.mjs`.
- Example: new `py/examples/viz/cad/cad_mesh_box.py`; `tools/generate-example-docs.py` gains `"cad": "CAD Mesh & Sub-Shape"`; gallery regenerated (`docs/py/examples/viz/cad/…`).

**Stable contracts:**

- `Mesh(positions, indices, groups, normals=None)`: frozen, shape-only; validates non-empty positions/indices, index range, unique group keys, non-overlapping group ranges within `len(indices)`, normals length == positions length. `len(mesh)` = triangle count; iteration yields index triples.
- `MeshGroup(key, start, count, visible=True)` with `to_dict()`; `start`/`count` are **triangle** units.
- Wire dict: `{"kind": "Mesh", "positions": [[x,y,z]…], "indices": [[a,b,c]…], "groups": [{key,start,count,visible}], "normals": [...]?}` — `normals` omitted when `None`.
- `MeshStyle` wire `style_type: "MeshStyle"`; fields `color`, `opacity`, `wireframe`, `double_sided`, `shading` ("flat"|"smooth"), unset fields omitted. Default: `MeshStyle(color="#9fb4cc", opacity=1.0, double_sided=False)`.
- `mesh.userData.groupKeys` (array of keys, index == material index) and `mesh.userData.groupRanges` (`[{key,start,count,visible}]`, triangle units) — phase 2/3 reuse these.
- Pure JS helpers in `mesh-geometry.js`: `buildMeshArrays(ent)`, `groupRangeForTriangle(ranges, triangleIndex)`, `meshLayout(ent)` (reads JSON arrays or `mesh_meta`), `canUpdateMeshInPlace(ent, prev)`.

**Tests:**

- `uv run pytest py/tests/viz/test_mesh_entity.py py/tests/viz/test_export_renderers.py -q` → 44 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 148 passed (13 new mesh-renderer tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- `uv run ruff format --check .` → pre-existing drift only (see Open issues); all files this phase touched are formatted.
- Ran the example briefly (`timeout 20 uv run python py/examples/viz/cad/cad_mesh_box.py`): server starts, no traceback.

**Deviations:**

- The three.js renderer cannot be imported in the Node test toolchain (`three` is not a js/dev dependency), so the JS tests exercise the pure `mesh-geometry.js` helpers rather than `createMesh`/`updateMesh` directly; `mesh.js` is the thin three.js adapter over them. `canUpdateMeshInPlace` returns false on a triangle-count change (the updater-contract test).
- `mesh-geometry.js` was added as its own module under `renderers/` and registered in `_RENDERER_FILES` (the export-renderer parity test requires every on-disk renderer file to be listed).

**Carry-forward:**

- `mesh.js` currently has no group-style application; phase 2 applies overrides to the per-group material array and the `visible=False → group count 0` hide.
- `mesh.userData.groupKeys` / `groupRanges` already carry the triangle→group mapping phase 3 picks with.

**Open issues:**

- `uv run ruff format --check .` fails on `main` too (7 pre-existing files: `js/dev/tests/serve-anim-export-smoke.py`, `py/pytanga/viz/_active.py`, `py/pytanga/viz/_point_path.py`, `py/pytanga/viz/labelme.py`, `py/tests/viz/test_act_polygon_tags.py`, `py/tests/viz/test_calibrated_labeling_example.py`, `py/tests/viz/test_image_labeling_app.py`). Confirmed pre-existing on `main`; left untouched to avoid unrelated restyling — needs a separate formatting commit by the user.

## Phase 2 — Group-scoped styling

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/_nodes.py` (`group_styles` store, `_pending_group_styles`, `set_group_style` / `clear_group_style` / `set_group_styles`, `serialize` replay, `patch("group_style")`).
- Edited: `py/pytanga/viz/scene.py` (`set_group_style` / `clear_group_style` / `set_group_styles`, `_send_group_style`, `_group_style_node`).
- Edited: `py/pytanga/viz/visualizer.py`, `py/pytanga/viz/_scene_handle.py`, `py/pytanga/viz/_object_ref.py` (forwarders).
- New: `py/pytanga/viz/templates/renderers/group-style.js` (pure override state machine + `applyEntityGroupStyles`), registered in `_RENDERER_FILES`.
- Edited: `py/pytanga/viz/templates/renderers/mesh.js` (applies `ent.group_styles` on create, re-applies stored overrides on update), `py/pytanga/viz/templates/views/three-view.js` (`group_style_update` routing), `py/pytanga/viz/templates/viewer.js` (scene filter), `js/tanga-viewer.js` + manifest (rebuilt).
- New: `py/tests/viz/test_group_style.py`, `js/dev/tests/group-style.test.mjs`.
- Example: extended `py/examples/viz/cad/cad_mesh_box.py` (highlight `face:+z`, hide `face:-y`, commented clear); gallery regenerated.

**Stable contracts:**

- Wire message: `{"type": "group_style_update", "scene": <name>, "entity_id": <id>, "styles": {<group_key>: {color?, opacity?, emissive?, visible?} | null}}`; `null` clears the group's override. One message per API call (batch = one message).
- `Scene.set_group_style(entity_id, group_key, *, color=None, opacity=None, emissive=None, visible=None)` stores the override on the node and pushes immediately (no `flush()` needed); `clear_group_style` sends `{key: null}`; `set_group_styles(entity_id, styles)` batches and drops `None` fields.
- `VizSceneObject.group_styles: dict[str, dict[str, Any]]`; the node also keeps `_pending_group_styles` for `patch("group_style")` (`{"id", "aspect": "group_style", "value": {"styles": {...}}}`). `serialize()` includes `group_styles` when non-empty so a reconnect / export replays the overrides. `flush()` does not emit a `group_style` object patch (consumed; the granular push already happened).
- Frontend `applyEntityGroupStyles(root, styles)` in `group-style.js`: Mesh → per-group material (`color`/`opacity`/`emissive`) and `visible=False → geometry.groups[gi].count = 0` (restored on `visible=True` from `userData.groupRanges`); Curve/PointSet → per-child (`userData.groupKey`) material / `child.visible`. Merged overrides live in `userData.groupStyles`, state in `userData.groupStyleStates`.
- Forwarders: `Visualizer.set_group_style/clear_group_style/set_group_styles(..., scene_name=...)`, `VizSceneHandle.*`, `VizObjectRef.set_group_style(key, ...)/clear_group_style(key)/set_group_styles(styles)` (bound to the object id).

**Tests:**

- `uv run pytest py/tests/viz/test_group_style.py py/tests/viz/test_node_serialization.py -q` → 40 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean (format drift pre-existing, see Phase 1 open issue).
- `npm --prefix js/dev test` → 159 passed (11 new group-style tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran the example briefly: starts cleanly, no traceback.

**Deviations:**

- The group-style state machine lives in a new pure module `renderers/group-style.js` (not `utils.js`) so it is unit-testable without three.js; `mesh.js` / `three-view.js` call it. `parseGroupHexColor` was renamed to avoid the bundle-wide top-level collision with `shader-lighting.js::parseHexColor` (the export-renderer duplicate-name test caught it).
- `emissive` is applied only when the material has an `emissive` colour (MeshPhongMaterial does); LineMaterial/point materials get no emissive.
- Visibility for hidden groups uses the geometry-group count trick for Mesh and `child.visible` for Curve/PointSet (the renderers' per-group children), per the plan.

**Carry-forward:**

- Phase 3 skipping must treat a mesh group whose `geometry.groups[gi].count === 0` as hidden (the `groupRanges[gi].visible` flag stays `true` — the live hide is the count). Use `root.userData.groupStyles[key]?.visible === false` OR the geometry count check.
- `applyEntityGroupStyles` already handles Curve/PointSet children keyed with `userData.groupKey`; phase 4 only needs to tag the children and record `userData.groupKeys`.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1 (untouched files on `main`).

## Phase 3 — Group-aware picking

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/_interaction.py` (`ClickEvent.group_id` / `triangle_index`, `world_normal: Direction | None = None`, `InteractionConfig.pick_radius_px`, `_parse_vec3_optional`, `_parse_event`).
- Edited: `py/pytanga/viz/templates/hit-resolution.js` (`normalToWorld`, `worldNormalForHit`, `resolveHitGroup`, `isObjectVisible`, `isHiddenGroupHit`; candidate docs).
- Edited: `py/pytanga/viz/templates/interaction.js` (per-entity pick threshold, hidden/invisible/opacity-0 skip, group fields + world-space-or-null normal in click/dblclick payloads, multi-candidate hits without per-object dedupe).
- New: `py/tests/viz/test_group_picking.py`; JS tests appended to `js/dev/tests/hit-resolution.test.mjs`.
- Example: extended `py/examples/viz/cad/cad_mesh_box.py` (click handler printing `object_id`/`group_id`/`triangle_index`/`world_normal`, `pick_radius_px=12`, highlight follows the picked face); gallery regenerated.

**Stable contracts:**

- Click / dblclick wire payload gains `group_id` (string | null), `triangle_index` (int | null), and `world_normal` is now the **world-space** normal (inverse-transpose of the object's world matrix upper 3x3, normalized) or `null` for non-surface hits (no `(0,0,1)` fallback).
- `ClickEvent.world_normal: Direction | None = None`; `_parse_event` accepts an absent/`null` normal as `None` and rejects a non-string `group_id`.
- `InteractionConfig.pick_radius_px: float | None` (emitted in `to_dict` only when set). The raycaster `Line`/`Points` threshold is set per entity to `pick_radius_px * screenWorldScale(camera, viewportHeight, meshWorldPos, viewDir)` before its raycast, then reset to 0.
- `_getInteractiveHits` returns **all** intersections (one candidate per hit, no per-object de-dupe) with `{objectId, intersect, screenSpace, groupId, triangleIndex}`; ordering is unchanged (`orderHitCandidates`).
- Skip rules: `mesh.visible === false`, entity `opacity === 0` (`data.style.opacity` / `data.opacity`), an invisible object or ancestor (`isObjectVisible`), and a group hidden via `geometry.groups[gi].count === 0` (`isHiddenGroupHit`).
- `resolveHitGroup(root, intersect)`: keyed child `userData.groupKey` wins; otherwise `intersect.faceIndex` is resolved against `root.userData.groupRanges`; a triangle outside every group yields `groupId: null`.

**Tests:**

- `uv run pytest py/tests/viz/test_group_picking.py -q` → 12 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 168 passed (9 new hit-resolution tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran the example briefly: starts cleanly, no traceback.

**Deviations:**

- The world-space normal math lives in the pure `hit-resolution.js` (`normalToWorld`) so the rotation case is unit-tested without three.js; the rotated-`Disk`/`Sphere` regression is covered by the same helper (the math is entity-agnostic).
- `worldNormalForHit` reads `intersect.object.matrixWorld.elements` (a full world matrix), not a `normalMatrix` — mathematically identical (normalized inverse-transpose of the upper 3x3).
- Step 3.2's commit also contains the pure world-normal/group helpers that step 3.3 wires into `interaction.js`; the helpers were needed to keep step 3.2's tests three-free.

**Carry-forward:**

- `_getInteractiveHits` now emits one candidate per intersection; phase 5's select-through (`collectHitList`, per-object hit index) builds on that.
- `InteractionConfig.to_dict` has `pick_radius_px`; phase 5 adds `pick_through` / `pick_through_modifiers` there.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 4 — Keyed Curve & PointSet

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/geometry/entities/plane_conic.py` (`Curve.group_keys`), `py/pytanga/geometry/entities/point_set.py` (`PointSet.group_keys`).
- Edited: `py/pytanga/viz/serializer.py` (`_serialize_curve` / `_serialize_point_set` emit `group_keys` only when present).
- Edited: `py/pytanga/viz/templates/renderers/curve.js`, `point_set.js` (per-child `userData.groupKey`, root `userData.groupKeys`, apply `ent.group_styles`, `contentChanged` includes `group_keys`), `group-style.js` (`groupKeysOf`), `interaction.js` (`Line2` threshold for `pick_radius_px`).
- New: `py/tests/viz/test_keyed_curve_pointset.py`; JS tests in `js/dev/tests/group-style.test.mjs` and `js/dev/tests/hit-resolution.test.mjs`.
- Example: new `py/examples/viz/cad/cad_subshape_select.py` (cube `Mesh` + keyed edge `Curve` (12 paths) + keyed vertex `PointSet` (8 corners), priorities 0/5/10); gallery regenerated.

**Stable contracts:**

- `Curve(paths, group_keys=None)` and `PointSet(points, kind=None, group_keys=None)`: optional keyword parallel to `paths`/`points`; length mismatch or a non-string/empty key raises `ValueError`. `None` keeps today's behaviour and the unkeyed wire is byte-for-byte unchanged (`group_keys` key absent).
- Wire: `group_keys: ["edge:0", …]` emitted alongside `paths` / `points` only when present.
- Renderers: `curve.js` tags each `makeFatLine` child `userData.groupKey = ent.group_keys[pathIndex]` (index == path index, including skipped short paths); `point_set.js` tags each point marker the same way. Root `userData.groupKeys` mirrors the list. `updateCurve`/`updatePointSet` rebuild (`return false`) when `paths`/`points` **or** `group_keys` change.
- `groupKeysOf(ent)` (group-style.js) returns a copy of `ent.group_keys` or null.
- Picking: `resolveHitGroup` reads the hit child's `userData.groupKey`; a hidden keyed child (`child.visible === false`, set by `visible=False` group styling) is skipped via `isHiddenGroupHit`. `pick_radius_px` widens `raycaster.params.Line2.threshold` too (three.js `Line2` fat lines read their own threshold).
- **Bug fix:** `createPointSet` now positions each point marker at its `points[i]` (`createPoint` builds at the origin); previously all points of a `PointSet` rendered at the origin — the keyed-vertex example needs the markers at the cube corners.

**Tests:**

- `uv run pytest py/tests/viz/test_keyed_curve_pointset.py -q` → 17 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 171 passed (groupKeysOf + keyed-path hit tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran `cad_subshape_select.py` briefly: server starts cleanly, no traceback.

**Deviations:**

- The three.js renderers cannot be imported in the Node toolchain, so the JS tests cover the shared pure helpers (`groupKeysOf`, `resolveHitGroup`, `isHiddenGroupHit`); the renderer tagging/positioning itself is exercised only by the live example.
- The `PointSet` positioning fix landed in step 4.5's commit (it is what makes the keyed-vertex example render at the cube corners).

**Carry-forward:**

- Hover (phase 5) should key enter/leave by `(objectId, groupId)`; the group id resolution is already shared.
- `applyEntityGroupStyles` handles the keyed children; `Curve`/`PointSet` need no further group-style work.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 5 — Hover & select-through

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/_interaction.py` (`InteractionEventType.HOVER`, `HoverEvent`, `ClickEvent.hit_index`/`hit_count`, `InteractionConfig.pick_through`/`pick_through_modifiers`, `_parse_event` hover branch + hit fields).
- Edited: `py/pytanga/viz/__init__.py` (`HoverEvent` export), `py/pytanga/viz/_hosts.py` (docstring: hover takes the click dispatch path).
- Edited: `py/pytanga/viz/templates/hit-resolution.js` (`hoverTransition`, `collectHitList`, `nextPickThroughIndex`), `py/pytanga/viz/templates/interaction.js` (hover enter/leave with `(objectId, groupId)` change detection, `_sendHoverEvent`, `_resolvePickThrough`, `hit_index`/`hit_count` in the click payload, pick-through index reset on unregister).
- New: `py/tests/viz/test_hover_select_through.py`; JS tests appended to `js/dev/tests/hit-resolution.test.mjs`; `js/tanga-viewer.js` + manifest rebuilt.
- Example: extended `py/examples/viz/cad/cad_subshape_select.py` (hover preset on enter / clear on leave; `pick_through=True` + Shift-click on the face entity printing `hit_index`/`hit_count`); gallery regenerated.

**Stable contracts:**

- `InteractionEventType.HOVER = "hover"`; `HoverEvent(InteractionEvent)` carries `object_id`, `group_id`, `enter`, `screen_position`, `world_position`, `world_normal: Direction | None`, `ray_origin`, `ray_direction`. Wire: `{"type": "interaction:hover", "event_type": "hover", "object_id", "group_id", "enter": bool, …}`.
- Frontend emits `enter:true` when the hovered `(objectId, groupId)` pair changes to a new pair and `enter:false` (with the previous pair) when it leaves; a stationary hover emits nothing (`hoverTransition`). Throttled via `_throttledSend(objectId, 'hover', …)` with the entity's `throttle_ms` (so rapid same-object group changes collapse to the last enter).
- Dispatch: `interaction:hover` uses the existing `interaction:*` prefix route and `InteractionHandlerRegistry.dispatch` with the `(object_id, "hover")` handler — hover is not a `DragEvent`, so no coalescing; no production change was needed beyond the parse branch.
- `InteractionConfig.pick_through: bool = False`, `pick_through_modifiers: frozenset[ModifierKey] = frozenset()` (emitted only when set). The entity must also register a click trigger matching the stepping modifiers (the frontend resolves the target through `matchTriggers` first).
- Select-through: `_resolvePickThrough` keeps a per-object hit index in `_pickThroughIndex`; `collectHitList(candidates)` orders the object's hits front-to-back; `nextPickThroughIndex(current, count)` starts at 0, steps forward and wraps. Stepping happens on pointer-up (a real click), never on pointer-down. `hit_index` / `hit_count` are added to the click payload **only** for `pick_through` entities (absent otherwise, so existing click payloads are unchanged).
- `__init__` of `InteractionController` gained `_hoveredGroupId`, `_hoveredKey`, `_hoveredHit`, `_pickThroughIndex`; `unregisterInteractive` / `clearAllInteractive` reset them.

**Tests:**

- `uv run pytest py/tests/viz/test_hover_select_through.py -q` → 13 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 177 passed (6 new hover/select-through tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran `cad_subshape_select.py` briefly: server starts cleanly, no traceback.

**Deviations:**

- Steps 5.2 (hover) and 5.4 (select-through) share `interaction.js` / `hit-resolution.js` and landed in one commit (`5.2 + 5.4`); 5.3 was a docstring-only commit because the dispatch path already worked.
- The hover transition/ordering/stepping logic is in pure `hit-resolution.js` helpers and unit-tested there (three.js is not importable in the Node toolchain); `InteractionController` itself is exercised only by the live example.
- Stepping requires the entity's click trigger to match the stepping modifiers (documented above); `matchTriggers` compares modifiers exactly, so the example registers both a plain click and a Shift+click trigger.

**Carry-forward:**

- Rendering conventions (phase 6) reuse the group material array, the opacity/depth-write rule and `applyEntityGroupStyles`.
- `InteractionConfig.to_dict` now has `pick_through`/`pick_through_modifiers`; phase 7+ must keep the JSON config untouched.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 6 — Rendering conventions

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/_styles/_entity_styles.py` (`MeshStyle` + `CurveStyle` gain `depth_bias` / `render_order`; `MeshStyle` gains `transparent_order`).
- New: `py/pytanga/viz/templates/renderers/transparency.js` (`opacityFlags`, `applyTransparencyStrategy`, `applyDepthBias`, `applyDepthBiasAndOrder`), registered in `_RENDERER_FILES`.
- Edited: `py/pytanga/viz/templates/renderers/utils.js` + `group-style.js` (use the shared `opacityFlags` rule), `mesh.js` (strategy + depth bias + render order + sidedness), `curve.js` (`applyDepthBiasAndOrder`), `js/tanga-viewer.js` + manifest (rebuilt).
- New: `py/tests/viz/test_rendering_conventions.py`, `js/dev/tests/transparency.test.mjs`.
- Example: extended `py/examples/viz/cad/cad_subshape_select.py` (transparent double-sided faces with `alpha_hash`, edges with `depth_bias=-2.0` + `render_order=1`); gallery regenerated.

**Stable contracts:**

- `MeshStyle`: `depth_bias: float | None`, `render_order: int | None`, `transparent_order: Literal["back_to_front", "alpha_hash", "render_order"] | None`; `CurveStyle`: `depth_bias`, `render_order`. All omitted from the wire when `None`.
- `opacityFlags(opacity, {alphaTexture})` in `transparency.js` is the one opacity → `transparent`/`depthWrite` rule (`transparent` below 1.0 or with an alpha texture; `depthWrite` at `>= 0.99` without one); `utils.applyOpacityUpdate`, `group-style.applyGroupStyle` and `applyTransparencyStrategy` all call it.
- `applyTransparencyStrategy(material, {strategy, doubleSided, opacity, sides})`: sets `side` (`sides.double` / `sides.front`); `alpha_hash` → `alphaHash = true`, `transparent = true`; `back_to_front` → `transparent = true`, `depthWrite = false`; `render_order` / `null` keep the opacity flags. `sides` defaults match `THREE.FrontSide=0` / `THREE.DoubleSide=2`; `mesh.js` passes the real `THREE` constants.
- `applyDepthBias(material | material[], depthBias)` sets/clears `polygonOffset` + factor/units; `applyDepthBiasAndOrder(root, {depthBias, renderOrder})` applies to a group's children (Curve) or to the leaf itself (Mesh).
- `mesh.js` applies `_applyMaterialStyle` on create (and on in-place update) so the transparency strategy, depth bias and `renderOrder` are always in sync with the style.

**Tests:**

- `uv run pytest py/tests/viz/test_rendering_conventions.py -q` → 6 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 187 passed (10 new transparency/depth-bias tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran `cad_subshape_select.py` briefly: server starts cleanly, no traceback.

**Deviations:**

- The transparency/bias helpers live in the pure `renderers/transparency.js` (the plan named `utils.js`) so they are unit-testable without three.js; `utils.js` imports `opacityFlags` from it. `transparency.js` is listed in `_RENDERER_FILES` for the export bundle.
- `back_to_front` relies on three.js' own transparent-object sorting (documented in the module header); no custom two-pass material was added.
- Step 6.3's `applyDepthBiasAndOrder` consolidation landed in 6.3's commit; the mesh/curve renderer wiring arrived in 6.2's commit.

**Carry-forward:**

- `transparency.js` is a renderer file (bundled in HTML exports).
- The transparent-solid example gives `cad_export.py` (phase 9) a group-styled mesh to export; keep face opacity/colors visible in the glTF export note.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 7 — Binary mesh transport

**State:** `Complete`

**Changed files:**

- New: `py/pytanga/viz/_mesh_wire.py` (`MeshFrameHeader`, `mesh_should_use_binary`, `mesh_group_index`, `encode_mesh_frame`, `decode_mesh_frame`).
- Edited: `py/pytanga/viz/scene.py` (`_pending_mesh_frames`, `_mesh_binary_frame`, `_strip_mesh_arrays`, `mesh_frames`, `take_pending_mesh_frames`, `flush` strips arrays + queues frames, `full_state(binary_meshes=True)`).
- Edited: `py/pytanga/viz/visualizer.py` (`_flush_scene_async` pushes queued frames before the JSON; `_image_frames_for` appends `scene.mesh_frames()`); `py/pytanga/viz/export/_exporter.py` (all four `full_state` calls pass `binary_meshes=False`).
- New: `py/pytanga/viz/templates/mesh-frames.js` (decode + pending-frame store + late consumer, registered in `_SHARED_JS_FILES`).
- Edited: `py/pytanga/viz/templates/renderers/mesh-geometry.js` (`resolveMeshArrays`), `mesh.js` (`_arraysFor`, `_writeGeometry`, frame hydration + late-frame consumer), `viewer.js` (binary frames dispatched by magic — `TGM ` mesh vs `TGI ` image), `js/tanga-viewer.js` + manifest (rebuilt).
- New: `py/tests/viz/test_mesh_wire.py`, `js/dev/tests/mesh-frames.test.mjs`.
- Example: new `py/examples/viz/cad/cad_binary_stream.py` (UV sphere 24×40 with `south`/`north` groups → binary path; click cycles the resolution via `update_entity`); gallery regenerated.

**Stable contracts:**

- Frame: magic `TGM `, header `<BBBBBIIQ` = version 1, type 1, id_len, group_dtype (2|4), has_normals, vertex_count, triangle_count, payload_len; payload float32 positions, uint32 indices, per-triangle group index (all-ones = outside every group; uint16 when max group <= 65534), optional float32 normals.
- `mesh_should_use_binary(vertex_count, triangle_count)`: true when `vertex_count >= 512` **or** `triangle_count >= 1024` (`BINARY_VERTEX_THRESHOLD` / `BINARY_TRIANGLE_THRESHOLD`). `index_count` in `mesh_meta` is the **triangle** count.
- Wire: for a binary-path Mesh the JSON carries `mesh_meta: {frame_id, vertex_count, index_count, has_normals, groups: [{key,start,count,visible}]}` and no `positions`/`indices`/`normals`; the binary frame is pushed **before** that JSON (`_flush_scene_async` awaits `server.push_bytes` first; the connect path sends `scene.mesh_frames()` with the image frames, before the scene state). Small meshes keep the JSON arrays.
- Reconnect: `Scene.mesh_frames()` returns `(entity_id, frame)` for every binary-path Mesh; `Scene.full_state()` emits `mesh_meta`, `full_state(binary_meshes=False)` keeps the arrays for exports.
- Frontend: `mesh-frames.js` mirrors the codec (`decodeMeshFrame`, `storeMeshFrame`, `peekMeshFrame`, `takeMeshFrame`, `hasMeshFrame`, `removeMeshFrame`, `registerMeshFrameConsumer`); `mesh.js` resolves arrays via `resolveMeshArrays(ent, frame)` (frame first, JSON fallback, `null` if neither) and registers a one-shot consumer to hydrate a placeholder if the frame arrives after the entity.

**Tests:**

- `uv run pytest py/tests/viz/test_mesh_wire.py py/tests/viz/test_image_wire.py -q` → 32 passed (20 mesh-wire + 12 image-wire).
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 196 passed (9 new mesh-frames tests, including a frame produced by the Python encoder); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran `cad_binary_stream.py` briefly: server starts cleanly, no traceback.

**Deviations:**

- The plan said flush should call `Transport.send_bytes(frame)` directly; instead `flush()` queues the frames (`take_pending_mesh_frames()`) and `_flush_scene_async` awaits `server.push_bytes` **before** `push_raw(json)` — the direct `send_bytes` schedules a second coroutine on the loop and would not guarantee the bytes-before-JSON order. The observable contract (bytes first, `mesh_meta` JSON second) is the one the plan asks for, and the test records the exact order.
- `full_state` gained `binary_meshes: bool = True`; the four exporter calls pass `False` now so the HTML/glTF exports keep self-contained arrays (phase 9 relies on this).
- The JS decoder copies payload elements with a `DataView` instead of typed-array views, because the header is 25 bytes + id length (not 4-byte aligned).

**Carry-forward:**

- Export state uses JSON arrays (`full_state(binary_meshes=False)`), so phase 9's HTML/glTF work sees `positions`/`indices` directly.
- `mesh_meta` counts (`vertex_count`, `index_count`, `groups`) are what `meshLayout`/`canUpdateMeshInPlace` compare for the binary path.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 8 — Orthographic 3D camera

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/camera.py` (`CameraConfig3d.projection`/`height`, `_derive_ortho_height`, custom `to_dict`, `NAMED_VIEW_DIRECTIONS`/`NAMED_VIEW_UP`, `fit_camera_to_bounds`, `named_view_camera`).
- Edited: `py/pytanga/viz/templates/camera-fit.js` (`ortho3dFrustum`, `isOrthographic3dConfig`), `py/pytanga/viz/templates/view_mode.js` (orthographic 3D branch + `handleResize` rebuild for `_ortho3d`), `js/tanga-viewer.js` + manifest (rebuilt).
- Edited: `py/pytanga/viz/visualizer.py` (`fit_to_bounds`, `set_named_view`), `py/pytanga/viz/_scene_handle.py` (same, scene-scoped).
- New: `py/tests/viz/test_ortho_camera.py`, `js/dev/tests/ortho-camera.test.mjs`.
- Examples: new `py/examples/viz/cad/cad_ortho_views.py` (orthographic pane + cube/point scene, click cycles `front`/`top`/`right`/`iso` with growing bounds and `fit_to_bounds`); extended `cad_binary_stream.py` (re-fits on the sphere bounds after each re-tessellation); gallery regenerated.

**Stable contracts:**

- `CameraConfig3d(projection="perspective"|"orthographic", height: float|None)`; an orthographic config derives `height` from `fov` + the position→target distance (`2 * d * tan(fov/2)`, `10.0` without a placement) and validates `height > 0`; `height` on a perspective config raises. `to_dict()` omits the default `projection` (legacy perspective wire identical), an orthographic config emits `projection` + `height`.
- Frontend: `switchToCamera` builds an `OrthographicCamera` for `type == "3d" && projection == "orthographic"` (frustum from `ortho3dFrustum(height, aspect)`) and keeps OrbitControls attached (`controls.object = cam`); `handleResize` rebuilds the frustum from `camera.userData._ortho3d.height`. A later perspective config (or the default 3D branch) restores the perspective camera.
- `fit_camera_to_bounds(min_pt, max_pt, *, margin=1.1, projection="perspective", fov=50.0, direction=None, up=None)`: target = box centre, distance = `margin * radius / sin(fov/2)` (orthographic: `height = 2 * radius * margin`, placement distance `max(2*height, 4*radius)`); raises on inverted bounds, `margin <= 0`, zero direction, bad tuples.
- `named_view_camera(name, *, min_pt=(-1,)*3, max_pt=(1,)*3, margin=1.1, projection, fov)` for `front` (+z, up +y), `top` (+y, up -z), `right` (+x, up +y), `iso` (+1,+1,+1); unknown name raises.
- `Visualizer.fit_to_bounds(...)` / `set_named_view(...)` with `view: SceneView | None` (per-pane `view_camera` message) or `scene_name` (scene camera via `scene_config`); `VizSceneHandle.fit_to_bounds` / `set_named_view` forward scene-scoped. No layout re-push.

**Tests:**

- `uv run pytest py/tests/viz/test_ortho_camera.py py/tests/viz/test_camera_fit_math.py -q` → 32 passed.
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `npm --prefix js/dev test` → 199 passed (3 new ortho-camera tests); `npm --prefix js/dev run check` → ok.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran both examples briefly: each starts cleanly, no traceback.

**Deviations:**

- The fit-to-bounds / named-view math lives Python-side (`camera.py`) and reaches the browser as a `CameraConfig3d` through the existing `set_camera` / `set_view_camera` seams, so no new frontend fit code was needed beyond the ortho-3D branch (`camera-fit.js`/`view_mode.js`).
- The JS test covers the pure `ortho3dFrustum`/`isOrthographic3dConfig` helpers because three.js is not importable in the Node toolchain; the camera construction itself is exercised by the live example.

**Carry-forward:**

- `CameraConfig3d.to_dict()` omits `projection` for perspective; phase 9's glTF camera export reads the same config and must tolerate the orthographic fields (it only reads position/target/up/fov today).

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 9 — Export parity

**State:** `Complete`

**Changed files:**

- Edited: `py/pytanga/viz/export/_gltf.py` (per-primitive material in `_add_entity`; `_mesh_primitives`, `_curve_primitives`, `_point_set_primitives`; `Mesh`/`Curve`/`PointSet` dispatch in `_make_primitives`), `py/pytanga/viz/export/_gltf_primitives.py` (`_Primitive.color`/`opacity`, `vertex_normals`, `mesh_triangles`).
- New: `py/tests/viz/test_export_mesh.py` (HTML state + glTF export).
- Example: new `py/examples/viz/cad/cad_export.py` (group-styled box → `_output/cad_mesh.html` + `_output/cad_mesh.glb`); gallery regenerated.

**Stable contracts:**

- HTML export state = `Scene.full_state(binary_meshes=False)`: Mesh entities keep their JSON arrays (`positions`/`indices`/`normals`), their `groups` and their `group_styles` override map (`{"kind": "Mesh", …, "group_styles": {"face:+z": {"color": "#ff8844"}}}`); no `mesh_meta` in export state. The renderer bundle already ships `mesh.js`, `group-style.js`, `transparency.js` and `mesh-frames.js` via `_RENDERER_FILES`/`_SHARED_JS_FILES`.
- glTF Mesh: an **un-styled** mesh (no `group_styles`) exports as one TRIANGLES primitive with the entity colour/opacity; with `group_styles` it exports one TRIANGLES primitive per **visible** group (`visible=false` on the group or its style omits it), each with a per-primitive material carrying the group's `color`/`opacity` override (opacity < 1 → `alphaMode: BLEND`); normals come from `ent.normals` or area-weighted `vertex_normals`. `emissive` and `visible` are not represented in glTF (glow is viewer-only; hidden groups are omitted).
- glTF Curve: one `LINES` primitive per path; PointSet: one small sphere primitive (radius from style `size`) per point.
- `_Primitive` carries optional `color`/`opacity` hints; `_add_entity` resolves `prim.color or ent.color` / `prim.opacity ?? ent.opacity` through `_get_or_create_material` (materials dedupe on colour+opacity).

**Tests:**

- `uv run pytest py/tests/viz/test_export_mesh.py py/tests/viz/test_export_static.py -q` → 29 passed (8 new export-mesh tests).
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- Ran `cad_export.py`: writes `_output/cad_mesh.html` (contains `#ff8844` and `group_styles`) and `_output/cad_mesh.glb` (1 mesh, 5 primitives, 2 materials).

**Deviations:**

- Step 9.1 needed no production change: the HTML export state already carried `group_styles` (phase 2) and JSON arrays (`full_state(binary_meshes=False)`, phase 7); 9.1's commit adds the HTML-state tests. 9.2's glTF tests were added in the same test file (9.1 commit) and pass with 9.2's code.
- `cad_export.py` writes to `_output/` (matching the other export examples) rather than the repo root names in the plan.

**Carry-forward:**

- Phase 10 documents the new entity/message/interaction/pick contracts in the developer docs and writes the branch changelog.

**Open issues:**

- Same pre-existing `ruff format --check .` drift as Phase 1.

## Phase 10 — Docs & changelog

**State:** `Complete`

**Changed files:**

- Edited: `docs/dev/architecture/viz-architecture.md` ("Mesh entity & sub-shape picking (extension recipe)" + file-map rows for `_mesh_wire.py`, `mesh-frames.js`, `mesh.js`/`mesh-geometry.js`, `group-style.js`, `transparency.js`), `docs/dev/architecture/viz-controls-and-interactions.md` (event hierarchy with `HoverEvent` and the new click fields; pick-precedence update; new "Pick radius, sub-shape groups and select-through" section incl. the group-style seam), `docs/dev/architecture/system-overview.md` (Python visualization toolkit pointer), `docs/dev/index.md` (reading-order pointer to the recipe).
- New: `docs/changelog/2026/12/22_feat-viz-cad-mesh-subshape.md` (title from `uv run python tools/last-release.py` → `2.28.1`).
- Edited: `py/tests/viz/test_icon_point_alpha.py` (the opacity-rule structural guard now points at the shared `opacityFlags` rule in `transparency.js` and the two `utils.js` call sites), `py/pytanga/viz/_object_ref.py` (ruff format of the new forwarder methods).
- Gallery: `docs/py/examples/viz/cad/` holds all five CAD demo pages (`cad_mesh_box`, `cad_subshape_select`, `cad_binary_stream`, `cad_ortho_views`, `cad_export`) plus the topic index.

**Stable contracts:**

- Developer docs now name the sub-shape layer, the `group_style_update` seam, `mesh_meta`/`_mesh_wire.py`, the `pick_radius_px` / `HOVER` / `pick_through` contracts and the `py/examples/viz/cad/` demos as the runnable reference.
- Branch changelog follows `dev/workflows/changelog.md` (`# Changes since version 2.28.1`, New Features / Bug Fixes / Refactor sections).

**Tests:**

- `uv run pytest -rs` → 4397 passed, 1 skipped (the documented pre-existing flaky-under-load skip in `py/tests/viz/test_app.py:138`; the offline-export tests did not skip in this environment — the Node/esbuild toolchain is present).
- `uv run ruff check .` → clean; `uv run ty check` → clean.
- `uv run ruff format --check .` → only the 7 pre-existing unformatted files on `main` (see open issue); every file this plan touched is formatted.
- `uv run python tools/build-viewer-js.py --check` → up to date; `uv run python tools/generate-example-docs.py --check` → up to date.
- `npm --prefix js/dev test` → 199 passed; `npm --prefix js/dev run check` → ok.
- `uv run mkdocs build --strict` → exit 0.

**Deviations:**

- `test_icon_point_alpha.py` was updated because the phase-6 refactor moved the opacity rule into `transparency.js` (`opacityFlags`), which the old textual assertion in `utils.js` no longer matched; the update preserves the intent (both branches honour the alpha-texture tag through the shared rule).
- `system-overview.md` had no Python viz entity list (C++ only); a short "Python visualization toolkit" pointer was added instead.

**Carry-forward:**

- Plan complete. The plan folder is still under `dev/todos/viz-cad-mesh-subshape/` — moving it to `dev/todos/_done/` waits for the user's go-ahead.
- Branch `feat/viz-cad-mesh-subshape` holds the commits; no push / PR (user's step).

**Open issues:**

- `uv run ruff format --check .` fails on 7 files that are unformatted on `main` too (`js/dev/tests/serve-anim-export-smoke.py`, `py/pytanga/viz/_active.py`, `py/pytanga/viz/_point_path.py`, `py/pytanga/viz/labelme.py`, `py/tests/viz/test_act_polygon_tags.py`, `py/tests/viz/test_calibrated_labeling_example.py`, `py/tests/viz/test_image_labeling_app.py`). Left untouched; needs a separate formatting commit.
