# Changes since version 2.28.1

## New Features
- **CAD `Mesh` entity with named sub-shapes** — a new `Mesh` entity draws a
  CAD solid as one indexed triangle mesh whose contiguous `MeshGroup` triangle
  ranges are its B-Rep faces; `MeshStyle` controls colour, opacity, wireframe,
  double-sided rendering, flat/smooth shading, polygon offset and draw order,
  and `update_entity` rewrites the buffers in place when the layout is unchanged.
- **Group-scoped styling** — `set_group_style` / `clear_group_style` /
  `set_group_styles` restyle, highlight or hide one named group through a
  granular `group_style_update` message (no geometry re-send); a hidden group
  is also removed from picking. Available on `Visualizer`, `VizSceneHandle` and
  `VizObjectRef`.
- **Group-aware picking** — click/double-click payloads and events now carry
  `group_id` and `triangle_index`, `world_normal` is world-space (and absent
  for non-surface hits), and `InteractionConfig.pick_radius_px` widens pick
  targets in screen-space pixels. Hidden groups, invisible entities and fully
  transparent entities are not pickable.
- **Keyed `Curve` and `PointSet`** — both entities accept optional per-path /
  per-point `group_keys` so edges and vertices are addressable sub-shapes for
  styling and picking; the wire payload is unchanged when no keys are given.
- **Hover and select-through** — a new `HOVER` interaction event
  (`HoverEvent`) reports enter/leave per `(object, group)` pair, and
  `InteractionConfig.pick_through` with `pick_through_modifiers` lets a click
  step through the hit list front-to-back (`hit_index`/`hit_count`), so a face
  behind a transparent solid can be selected.
- **Binary mesh transport** — large meshes send their vertex/triangle/group
  arrays as a binary WebSocket frame (`_mesh_wire.py`, `TGM` frame) before the
  JSON `mesh_meta` description; JSON remains the fallback for small meshes and
  for exports.
- **Orthographic 3D camera, named views and fit-to-bounds** — `CameraConfig3d`
  gained an orthographic projection knob, and `Visualizer.fit_to_bounds` /
  `set_named_view` frame a bounding box or a standard `front`/`top`/`right`/
  `iso` view either for a whole scene or a single pane.
- **CAD demos** — five runnable examples under `py/examples/viz/cad/` cover
  the mesh box, face/edge/vertex selection precedence, the binary stream, the
  orthographic views and HTML/glTF export.

## Bug Fixes
- **`PointSet` markers now sit at their points** — the point-set renderer built
  every marker at the origin; each marker is now placed at its point.
- **Hover/click normals are world-space** — the interactive click normal is
  transformed by the object's world matrix and is `null` instead of a made-up
  `(0, 0, 1)` when the hit has no surface.

## Refactor
- **Export parity for mesh sub-shapes** — HTML snapshots embed the mesh arrays
  and group-style overrides; glTF exports a group-styled mesh as one primitive
  per visible group with per-group materials and exports keyed curves/point
  sets as line/point primitives.
- **Shared opacity/transparency rule** — the opacity → `transparent`/`depthWrite`
  contract and the new transparency/depth-bias helpers live in one renderer
  module used by both the generic style update and the group-style overlay.
