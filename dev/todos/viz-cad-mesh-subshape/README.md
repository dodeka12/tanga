# Viz CAD Mesh & Sub-Shape Picking — Overview

**Created:** 2026-12-22 | **Status:** Done | **Branch:** `feat/viz-cad-mesh-subshape`

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [Python coding style guide](../../../docs/dev/guides/py-coding-style-guide.md),
> the [JS/TS coding style guide](../../../docs/dev/guides/js-coding-style-guide.md),
> the [typing & annotations policy](../../../docs/dev/architecture/typing-and-annotations.md),
> [viz architecture](../../../docs/dev/architecture/viz-architecture.md), and
> [viz controls & interactions](../../../docs/dev/architecture/viz-controls-and-interactions.md).
> See the subsystem docs for the area each step touches.

## Goal

Give the viewer a first-class way to draw and pick **one CAD solid as one entity
with named sub-shapes** — a triangle-`Mesh` entity whose named triangle groups are
the B-Rep faces, plus id-carrying `Curve` (edges) and `PointSet` (vertices) — and
the matching picking contract (group-aware hit payload, group-scoped styling, a
screen-space pick radius, hover preselection, transparent/depth-stable rendering,
binary mesh transport, an orthographic 3D camera, and export parity), so BladeCAD
can display and select arbitrary trimmed/freeform faces without splitting a body
into per-face entities.

This plan implements P0 (T1–T5) and P1 (T6–T11) of the feature request
`_input/tanga-feature-request-cad-mesh-and-subshape-picking.md`. P2 (T12–T14) is
out of scope here.

## Architecture (short)

One general concept — **"an entity with named, individually-addressable
sub-shapes"** — implemented across three entity kinds, rather than a one-off
`Mesh` special case:

- **`Mesh`** (new geometry entity) — triangle soup with **contiguous, named
  triangle ranges** (`MeshGroup{key, start, count, visible}`). Contiguous ranges
  map directly onto three.js `BufferGeometry.addGroup(start, count,
  materialIndex)`, so per-group coloring is a small material array and a pick
  resolves `intersect.faceIndex` → group → group key.
- **`Curve`** (extend) — gains optional **per-path group keys** (one key per
  polyline); **`PointSet`** (extend) gains optional **per-point group keys**.
- **Group-scoped styling** — a per-entity `group_styles` overlay, mutated by
  `set_group_style` / `clear_group_style` / `set_group_styles` and pushed as a
  granular `group_style_update` message (no geometry re-send), in the spirit of
  the existing `surface_update` / `depth_image_update` / `set_visible` seams.
- **Group-aware hit** — `group_id` (and optional `triangle_index`) threaded
  through the hit candidate in `hit-resolution.js` / `interaction.js` and added
  to `ClickEvent` / `DblClick` / the new `HoverEvent`; `world_normal` becomes
  world-space and `None` for non-surface hits.
- **Pick radius** — a new `InteractionConfig.pick_radius_px` that widens the
  raycaster threshold in screen space only; the existing order
  (`hit_priority` → marker → distance → input order) is unchanged.

The precedence rule "vertex (10) > edge (5) > face (0)" is expressed by adding
the three sub-shapes as **three separate entities** with per-entity
`hit_priority` — the existing mechanism, not a new per-group priority.

## Decisions (confirmed)

Locked before implementation; later phases do not reopen these.

- **Entity kind string** — the new entity class is `Mesh`; its serialized
  `kind` is `"Mesh"` (the existing `type(entity).__name__` convention, like
  `PointSet`/`Curve`/`Rectangle2D`), not `"mesh"`.

- **`Mesh` / `MeshGroup` dataclasses** (frozen, in
  `py/pytanga/geometry/entities/mesh.py`):
  `MeshGroup(key: str, start: int, count: int, visible: bool = True)` and
  `Mesh(positions: tuple[tuple[float,float,float], ...],
  indices: tuple[tuple[int,int,int], ...],
  groups: tuple[MeshGroup, ...],
  normals: tuple[tuple[float,float,float], ...] | None = None)`.
  Group keys are **caller-owned strings** (BladeCAD sub-shape uuids); the viewer
  never invents or renames them.

- **Wire content** — `Mesh` serializes shape-only content (no placement, like
  every other entity): `{"kind": "Mesh", "positions": [[x,y,z],…],
  "indices": [[a,b,c],…], "groups": [{"key","start","count","visible"},…],
  "normals": [[…],…] | null}`. `_entity_decompose` returns `(Transform(), {})`
  for `Mesh` (it is an out-of-scope, rebuild-on-change kind, joining
  `Curve`/`PointSet`/`PointPath`).

- **Group style wire message** — one seam, two shapes:
  `{"type": "group_style_update", "entity_id": …, "styles": {group_key: {…}}}`
  where a style value `null` clears that group's override. Style fields at
  minimum: `color`, `opacity`, `emissive`, `visible` (`visible=False` hides the
  group **and** removes it from picking). Pushed via
  `Scene.set_group_style(entity_id, key, …)` / `clear_group_style` /
  `set_group_styles`, forwarded on `Visualizer`, `VizSceneHandle`, `VizObjectRef`.

- **Hit payload extension** — `ClickEvent`/`DblClick` gain `group_id: str | None`
  and `triangle_index: int | None`; `world_normal` becomes `Direction | None`
  (world-space, `None` for non-surface hits). All defaulted, so existing handlers
  are unchanged. Parsing stays in `_interaction.py::_parse_event`.

- **Pick radius** — `InteractionConfig.pick_radius_px: float | None = None`
  (`None`/`0` = today's behaviour). It widens the raycaster threshold in
  screen-space pixels (via `camera-fit.js::screenWorldScale`, which already has
  an ortho branch) and never reorders candidates.

- **Hover** — a new `InteractionEventType.HOVER = "hover"` reported as a
  `HoverEvent(InteractionEvent)` carrying the same fields as T3 plus
  `enter: bool` (True = enter, False = leave), throttled with
  `InteractionConfig.throttle_ms`. Frontend emits enter/leave on hover change;
  backend parses and dispatches through `InteractionHost`.

- **Keyed `Curve` / `PointSet`** — optional `group_keys: tuple[str, ...] | None`
  keyword parallel to `paths` / `points` (length must match). `None` = no groups
  (today's behaviour); present = per-path / per-point `group_id` on pick and
  per-group style from the group-style overlay.

- **Binary mesh transport** — geometry arrays travel as a binary WebSocket frame
  (`float32` positions/normals, `uint32` indices, and a `uint16`/`uint32`
  per-triangle group index), reusing the `_image_wire.py` pattern (magic +
  self-describing little-endian header + `Transport.send_bytes` /
  `server.push_bytes`). Group **keys** stay strings on the JSON side in a small
  `mesh_meta` field. The codec lives in a new `viz/_mesh_wire.py`, mirrored on the
  frontend, so JSON remains a fallback.

- **Orthographic 3D camera** — extend `CameraConfig3d` with a projection knob
  (`projection: Literal["perspective","orthographic"] = "perspective"` plus an
  orthographic `height` for the visible world span), applied in
  `templates/view_mode.js` next to the existing perspective/2D-ortho switch; the
  orbit controls and `screenWorldScale` already handle orthographic cameras.

- **Examples** — the hands-on demos for this feature live in a new subfolder
  `py/examples/viz/cad/`. Each demo is created in the phase that first makes its
  subject runnable and grown by later phases, so you can run it right after that
  phase (see **Hands-on examples** below). Every example follows
  [dev/workflows/example-docs.md](../../workflows/example-docs.md) (license
  header, `<name>.py — …` first line, `Run with:` line, `Keywords:` line) and is
  picked up by `tools/generate-example-docs.py` (register
  `"cad": "CAD Mesh & Sub-Shape"` in its `TOPIC_TITLES`). Folding the demos into a
  single showcase script is acceptable if you prefer that; no phase or gate
  depends on the split.

## Context Protocol

Each phase ends by recording its outcome in [handoff.md](./handoff.md), the
single cumulative context bridge for this plan. Before implementing a phase,
read `README.md` → **Decisions (confirmed)**, then the completed sections in
`handoff.md`, then the phase file itself. Chat history is not authoritative
across phases.

## Phases

| Phase | File | Summary |
|-------|------|---------|
| 1 | [01-mesh-entity.md](./01-mesh-entity.md) | `Mesh` + `MeshGroup` geometry, `MeshStyle`, serializer, node/decompose, frontend renderer + in-place updater, factory dispatch, export-bundle registration (T1); creates `py/examples/viz/cad/` + `cad_mesh_box.py` ✓ |
| 2 | [02-group-styling.md](./02-group-styling.md) | group-style overlay store + `group_style_update` message + `set_group_style*` API + frontend per-group material application (T2); extends `cad_mesh_box.py` ✓ |
| 3 | [03-group-picking.md](./03-group-picking.md) | group-aware hit (`group_id`/`triangle_index`), world-space `world_normal`, `pick_radius_px`, hidden/invisible-not-pickable (T3, T4); extends `cad_mesh_box.py` with click reporting ✓ |
| 4 | [04-keyed-curve-pointset.md](./04-keyed-curve-pointset.md) | per-path / per-point `group_keys` on `Curve`/`PointSet`, serializer + renderer + group picking (T5); adds `cad_subshape_select.py` ✓ |
| 5 | [05-hover-and-select-through.md](./05-hover-and-select-through.md) | `HOVER` event + `HoverEvent`, and `pick_through` hit-list / select-through (T6, T10); extends `cad_subshape_select.py` ✓ |
| 6 | [06-rendering-conventions.md](./06-rendering-conventions.md) | transparent double-sided depth handling + per-group/per-entity depth bias for edges over faces (T7); extends `cad_subshape_select.py` ✓ |
| 7 | [07-binary-mesh-transport.md](./07-binary-mesh-transport.md) | `_mesh_wire.py` binary codec + `Transport.send_bytes` path + frontend decode + size ceiling doc (T8); adds `cad_binary_stream.py` ✓ |
| 8 | [08-orthographic-camera.md](./08-orthographic-camera.md) | orthographic 3D projection, named views, fit-to-bounds (T9); adds `cad_ortho_views.py` + extends `cad_binary_stream.py` ✓ |
| 9 | [09-export-parity.md](./09-export-parity.md) | HTML + glTF export of Mesh, group styles, keyed polylines/points (T11); adds `cad_export.py` ✓ |
| 10 | [10-docs-and-changelog.md](./10-docs-and-changelog.md) | developer-docs + changelog; closes out the `cad` example gallery ✓ |

**Context handoff:** [handoff.md](./handoff.md)

## Hands-on examples

The demos for this feature live in the new subfolder `py/examples/viz/cad/`.
They are added phase by phase so every feature can be run as soon as its phase
lands. Each follows the example-docstring convention in
[dev/workflows/example-docs.md](../../workflows/example-docs.md) and appears in
the generated gallery under the `cad` topic.

| Script | Created | Extended | Shows |
|--------|---------|----------|-------|
| `cad_mesh_box.py` | Phase 1 | 2, 3 | one unit-cube `Mesh` with six named face groups; `set_group_style` highlight + hide; click → `object_id`/`group_id`/`triangle_index` + world-space `world_normal` |
| `cad_subshape_select.py` | Phase 4 | 5, 6 | box `Mesh` + keyed edge `Curve` + keyed vertex `PointSet` (face 0, edge 5, vertex 10); vertex > edge > face picking; hover + select-through; transparent faces with depth-biased edges |
| `cad_binary_stream.py` | Phase 7 | 8 | a high-resolution tessellated solid over the binary mesh path; click re-tessellates and re-fits |
| `cad_ortho_views.py` | Phase 8 | — | orthographic 3D camera, named views, `fit_to_bounds` |
| `cad_export.py` | Phase 9 | — | HTML + glTF export of a group-styled mesh |

Run a demo with, for example:

```bash
uv run python py/examples/viz/cad/cad_mesh_box.py
```

After adding or editing any example, regenerate the gallery with
`uv run python tools/generate-example-docs.py`; `--check` is part of the phase
gate. If you prefer a single script, the demos can be consolidated into one
`py/examples/viz/cad/cad_showcase.py` — nothing else in the plan changes.

## Testing as you go

| Area | Command |
|------|---------|
| Python tests (viz) | `uv run pytest py/tests/viz -q` |
| Python full suite | `uv run pytest -rs` |
| Python lint | `uv run ruff check .` |
| Python format | `uv run ruff format --check .` |
| Python types | `uv run ty check` |
| JS tests | `npm --prefix js/dev test` |
| JS syntax | `npm --prefix js/dev run check` |
| Viewer bundle | `uv run python tools/build-viewer-js.py --check` |
| Example docs | `uv run python tools/generate-example-docs.py --check` |
| Docs | `uv run mkdocs build --strict` |

## Non-goals

- NURBS evaluation, surface trimming, or tessellation inside TanGA — BladeCAD
  tessellates with OCCT and hands TanGA plain triangles/polylines/points.
- B-Rep topology, persistent naming, snapping, constraints, measurement.
- Hidden-line removal, silhouettes, dimension annotations, section hatching.
- Changes to the math/GA layer, the SDF viewer, or the control/layout system
  (except the small additions above).
- P2 items: marquee/box select (T12), clipping plane/section view (T13),
  per-group pick priority inside one mesh (T14).


