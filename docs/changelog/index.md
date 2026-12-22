# Changelog

## [Since 2.28.1] — 2026-12-22
- CAD `Mesh` entity with named face groups, group-scoped styling and group-aware picking (hover, pick radius, select-through) · binary mesh transport · orthographic 3D camera with named views and fit-to-bounds · HTML/glTF export parity for groups and keyed sub-shapes · `py/examples/viz/cad/` demos
→ [Details](2026/12/22_d2959f181.md)

## [Since 2.28.1] — 2026-12-22
- Canonical agent setup: `AGENTS.md` + `ai/skills/` with thin Cline and GitHub Copilot adapters · three plan forms in `dev/todos/` with a cumulative `handoff.md`
→ [Details](2026/12/22_ef085bb9d.md)

## [Since 2.28.0] — 2026-12-20
- Docs version retention — prune old `gh-pages` versions and collapse its history to one commit
→ [Details](2026/12/20_ef0f86e5f.md)

## [Since 2.27.0 (2.28.0-rc2)] — 2026-11-13
- Tagging a vertex keeps it selected in `calibrated_labeling_app.py` (re-tag without re-clicking)
→ [Details](2026/11/13_af3d7af5d.md)
- PointPath segment colours clear in the browser (`segmentColors` serializes as an empty list when cleared, so the stale coloured list is not inherited)
→ [Details](2026/11/13_8ecc667a3.md)

## [Since 2.27.0 (2.28.0-rc1)] — 2026-11-13
- PointPath segment colours now clear in the browser (a cleared update resets the path to its uniform colour)
→ [Details](2026/11/13_561c393ef.md)

## [Since 2.27.0] — 2026-11-13
- `ActPolygon` per-vertex tags, tag→color palette, and selected-vertex style · per-segment `PointPath`/`ActPolygon` colors (`segmentColors`) · labelme `vertex_tags`/`segment_colors` round-trip with `iter_shapes` · tagged-labeling examples (`1`/`2` keys, magenta segments)
→ [Details](2026/11/13_056e7dc68.md)

## [Since 2.26.1 (2.27.0-rc3)] — 2026-11-13
- Pick precedence via `InteractionConfig.hit_priority` — control points beat the body they edit · icon points keep their texture alpha · `visible=False` hides whole panes and Parameters rows (title included) · group ids work in `set_control_visible`/`set_control_enabled`
→ [Details](2026/11/13_4a5524a.md)

## [Since 2.26.1 (2.27.0-rc2)] — 2026-11-12
- Growing `PointPath` renders every appended segment in animated/exported scenes (stale three.js instance bound reset) · unit and exported-animation smoke coverage
→ [Details](2026/11/12_6b31b5ccc.md)

## [Since 2.26.1 (2.27.0-rc1)] — 2026-11-12
- Expanded `GroupView` keeps its flex gap and layout across fold redraws and re-pushes · runtime-registered theme CSS is served with `Cache-Control: no-cache`
→ [Details](2026/11/12_0a4e4fed1.md)

## [Since 2.26.1] — 2026-11-12
- Themeable spacing/typography/control-chrome tokens · GroupView variants and header controls · click-to-fold headers · per-instance log/markdown font sizes · styled markdown tables · compact control density
- Bug fixes: group fold arrow folds exactly once · fully clickable menu rows · ParamsView row-title tooltips · explicit stack gaps
→ [Details](2026/11/12_4082b7cd8.md)

## [Since 2.25.1 (2.26.0-rc1)] — 2026-11-10
- Exported animations no longer rebuild unchanged entities (source-object identity skip) · frame application serialized through a frame pump · `PointPath`/`Axis`/`Axes2D`/`Axes3D`/`Grid` update in place · self-checking export example
→ [Details](2026/11/10_57fe1dc51.md)

## [Since 2.25.1] — 2026-11-09
- macOS wheels build on `macos-15` again (macOS 14 runners were retired) · wheel tag pinned through `MACOSX_DEPLOYMENT_TARGET=14.0` · debug build workflow and installation docs updated
→ [Details](2026/11/09_7bd13e117.md)

## [Since 2.25.1] — 2026-11-09
- Tooltips on controls, groups, and menus (`tooltip=`, `set_tooltip`, `set_control_tooltip`) · page-wide `Visualizer.set_tooltips_enabled` switch over a new `ui_options` message
- Fix: value-edit steppers focus only on an explicit click (hover no longer steals scene shortcuts)
→ [Details](2026/11/09_e6c7c3cd7.md)

## [Since 2.25.0 (2.25.1-rc2)] — 2026-10-26
- Background tiled-pyramid initial level is picked from the pane size instead of a hardcoded 2048 budget
→ [Details](2026/10/26_67f12da72.md)

## [Since 2.25.0 (2.25.1-rc1)] — 2026-10-26
- Tiled-pyramid no longer falls back to level 0 while the viewport is initializing
→ [Details](2026/10/26_b5cc82d64.md)

## [Since 2.25.0] — 2026-10-26
- Tiled-pyramid LOD no longer oscillates (debounced level re-resolution + wider hysteresis + level preserved on re-push) · full pyramid level is fetched in batches so large level-0 loads complete
→ [Details](2026/10/26_b27a88e13.md)

## [Since 2.24.1] — 2026-10-23
- Image load events (`on_image_loaded` / `on_image_tile_load` / `on_image_tile_loaded`) with typed `ImageStatusHandler`/`ImageStatusRecord` · Bug fixes: tiled-pyramid LOD no longer toggles at zoom boundaries
→ [Details](2026/10/23_559d10941.md)

## [Since 2.23.2 (2.24.0-rc2)] — 2026-10-23
- `Ellipse.angle` is serialized to the frontend (non-zero-angle ellipses draw rotated)
→ [Details](2026/10/23_3d3e9a548.md)

## [Since 2.23.2 (2.24.0-rc1)] — 2026-10-23
- Legacy 3-point ellipses wrap in an act again (orthonormal basis + consistent plane normal)
→ [Details](2026/10/23_af2a0cdab.md)

## [Since 2.23.2] — 2026-10-23
- Interactive shapes use the plane's pixel basis (`dir_u`/`dir_v`, `from_entity`, `axis_directions()`) · labelme ellipse `angle` is in the pixel frame
→ [Details](2026/10/23_1a612aa0f.md)

## [Since 2.23.1] — 2026-10-22
- Rectangle2D body/handles share a deterministic in-plane frame on tilted planes · labelme 2D shapes round-trip on any plane (plane-basis rectangles/circles + scalar ellipse storage)
→ [Details](2026/10/22_c05d2cd7d.md)

## [Since 2.22.0 (2.23.0-rc3)] — 2026-10-22
- Screen-space markers stay concentric at pixel zoom (depth-bias layering) · hover scaling no longer compounds (leaf-owned scale + hover multiplier)
→ [Details](2026/10/22_aff7a90bb.md)

## [Since 2.22.0 (2.23.0-rc2)] — 2026-10-21
- ParamsView follow-up: full-width rows (`ControlUI.full_width`) + `ButtonUI.label`, nested-group `on_change` with dotted `event.key`, dotted row API + recursive `set_state`, `GroupView` `set_visible`/`set_enabled`/`set_title`, `GroupUI.extra_rows`
→ [Details](2026/10/21_e1b7f575b.md)

## [Since 2.22.0 (2.23.0-rc1)] — 2026-10-21
- ParamsView enhancements: nested dataclass groups, `extra_rows`, per-row `set_visible`/`set_enabled`/`set_title`/`set_options`, `set_state`/`add`/`remove`, type coercion + `Enum`/`Literal` inference, `(value, label)` dropdowns, `validate`, tooltips, `Visualizer(theme=…)`
- Breaking: dropdown `options` serialize as `{"value","label"}` objects
→ [Details](2026/10/21_55c921c5f.md)

## [Since 2.21.1 (2.22.0-rc2)] — 2026-10-21
- Compact control theme (density variant) · ParamsView (dict/dataclass → two-column controls, `ControlUI` + `param_ui()` metadata) · fully themed controls with narrower min-widths
- Breaking: control-view `min_width`/`min_height` floors moved to the theme (now `None` by default)
→ [Details](2026/10/21_546548f83.md)

## [Since 2.21.1 (2.22.0-rc1)] — 2026-10-20
- DepthImage grazing-angle filter (`max_grazing_angle` → live `u_max_stretch` uniform) · `pinhole_depth.py` box-in-plane + sine slider example
- Bug fixes: background image layers no longer lose their textures after rapid `set_layer` updates
→ [Details](2026/10/20_3a4b0aad9.md)

## [Since 2.21.1 (2.21.2-rc1)] — 2026-10-20
- Per-pane runtime visibility (SceneView.set_visible + visible_in) · depth surface scoped to the 3D pane in pinhole_depth.py
- Breaking: SceneView(hide/show) removed · docs/examples install path refactor
→ [Details](2026/10/20_4d22d807b.md)

## [Since 2.21.1] — 2026-10-20
- Depth images render in every pane (shared frames) · pinhole depth surfaces no longer mirror vertically
- pinhole_depth.py two-pane image/3D example with a sine-pattern-driven depth map
→ [Details](2026/10/20_618cbeea4.md)

## [Since 2.21.0] — 2026-10-20
- Tiled background images register on self-push, re-resolve on zoom, and survive reconnect · solid-surface opacity 1.0 & texture-alpha
- huge_image_background.py example · depth_surface noise/scale examples
→ [Details](2026/10/20_10ef04db2.md)

## [Since 2.20.0] — 2026-10-19
- Surface texture mapping (image / custom shader / both) + standard surface shaders · in-place shader uniform updates batched on `flush()` · shader compile error reporting · scrollable banners · layered image views (8 layers, per-layer colormap + RGBA alpha) · pinhole depth mode · `look_at_matrix`
→ [Details](2026/10/19_05574a546.md)

## [Since 2.19.1] — 2026-10-19
- Depth image (2.5D surface) entity · multi-layer image canvas & calibrated background (enable/opacity/blend + per-layer value-range normalization) · `ImageLayerStyle` layer descriptor · per-scene lighting (ambient + directional + specular) · animated HTML export per-frame entity deltas
- Breaking: tiled cache key `version` → `tile_version` · `LayerBlendMode` string enum · `add_image` → `add_layer` · Bug fixes: SDF objects render again
→ [Details](2026/10/19_d66649688.md)

## [Since 2.19.0] — 2026-10-15
- View-plane drags use depth (no overshoot under perspective) · polygon Ctrl+drag vertex insert restored · Ctrl+drag only adjusts brightness/contrast · viewport zoom ignored during a drag
→ [Details](2026/10/15_fd2419137.md)

## [Since 2.18.0 (2.18.1-rc2)] — 2026-10-15
- Calibrated background image shaders (brightness/contrast + custom shaders/uniforms) · ctrl+drag brightness/contrast · nearest-to-furthest hit resolution with exact modifier matching · custom background shader example
→ [Details](2026/10/15_70258d8b6.md)

## [Since 2.18.0 (2.18.1-rc1)] — 2026-10-08
- Calibrated background image zoom fills the pane · per-axis pan/zoom tracks the pointer · debounced pane resize without WebGL flicker
→ [Details](2026/10/08_53b28a777.md)

## [Since 2.18.0] — 2026-10-08
- `CameraView.background_image` rebuilds on reconnect (no black pane) · unchanged backgrounds keep their texture on a layout re-push · `ImageData.update()` + per-instance `version` for change detection
→ [Details](2026/10/08_554e05193.md)

## [Since 2.17.0] — 2026-10-07
- Active shapes honor an explicit `normal` plane and edit in the view plane · `ActRectangle2D`/`ActEllipse`/`ActCircle` gain a `normal` param · composite handles drag in `VIEW_PLANE` with full-3D geometry
→ [Details](2026/10/07_0513663ab.md)

## [Since 2.16.1] — 2026-10-06
- Unified `ActiveObject` handle API (enable/visible/drag modifiers) · `ActPoint` as an active object with content/handle styling · new shapes selected on creation · fixed rotate-handle positioning
→ [Details](2026/10/06_8aaed0550.md)

## [Since 2.15.0 (2.16.0-rc1)] — 2026-10-06
- Typed `ControlView` forwarders (replacing `__getattr__`) · runtime-checkable structural `Protocol`s for the view/control tree (replacing `getattr`/`hasattr` duck-typing)
→ [Details](2026/10/06_5859697fd.md)

## [Since 2.15.0] — 2026-10-06
- `image_codec` export option (JPEG/zlib/raw, auto-select) · animated + static HTML image export fixes · offline export works on Linux
- Bug fixes: `storeImageFrame`/`applyOrthoFrustum` bridge · compressed-animation decompression race · node-transform on in-place reconcile
→ [Details](2026/10/06_0833142bb.md)

## [Since 2.14.0] — 2026-10-05
- Preserve stateful views on layout re-push (`log_view`/`file_chooser_view`/`table_view`/`progress_bar_view`/`group`) · `GroupView.on_toggle`/`set_collapsed` backend sync · runtime slider/value-edit range · menu auto-close
- Bug fixes: `LogView` keeps receiving updates after a stable-id re-push · offline export on Windows
→ [Details](2026/10/05_bdf6fe7f4.md)

## [Since 2.13.0] — 2026-10-01
- Calibrated image labeling (drag-to-draw + click-to-place on a calibrated pane) · `CoordinateMapper` (planar + calibrated) · per-pane `InteractionSurface` + `CalibratedSurface` · plane-aware `ActImagePlane` · file-chooser filename entry + save mode · 3D orbit zoom limits · shape selection
- Breaking: `LabelMeStore` loader returns `(result, errors)` · `ImageCanvas.act_plane` → `ImageCanvas.surface`
→ [Details](2026/10/01_22aaa4746.md)

## [Since 2.12.1] — 2026-09-29
- Image labeling app (`ImageLabeler` pane + labelme I/O) · active elements (`ActEllipse`/`ActPolygon`/`ActCircle`/`ActLine`, rectangle rotation) · screen-space point markers · `ImageCanvas.min_zoom` · `StackView(fill=True)` · cross-instance algebra compatibility
→ [Details](2026/09/29_74bfae43d.md)

## [Since 2.12.0] — 2026-09-28
- Bug fixes: tiled background images no longer show the previous image after a same-id swap (versioned tile URLs + `Cache-Control: no-store`)
→ [Details](2026/09/28_391364bba.md)

## [Since 2.11.0] — 2026-09-26
- Themable `ProgressBarView` control (determinate + indeterminate modes, title + status text) · non-dismissable load-progress dialog in `load_image_from_disk.py` · examples + docs
→ [Details](2026/09/26_f4e0a02c4.md)

## [Since 2.11.0] — 2026-09-26
- Dependency-free HDR/EXR readers (`read_exr`/`read_hdr`) · `FileChooserDialog` file chooser · automatic image tiling + load progress · fast PIZ decoding (numpy + compiled `binding_piz`) · float32/uint16 tiles stream lossless zlib into a float texture
- Bug fixes: tiled float PNG crash · pyramid level selection · JPEG orientation · image value-range reset · minification filtering · relative brightness/contrast drag
→ [Details](2026/09/26_f3aaa677b.md)

## [Since 2.10.0 (2.11.0-rc1)] — 2026-09-24
- Image transport (codec byte, tiled images, camera streams, JPEG export) · layout reconciliation by stable view id · granular background-image update · entity/control enable-disable-hide · `EImageCodec` enum + `ImageFrameHeader` header parsing
- Perf: cached blade-name parsing · branch-free `MV` operator dispatch · Bug fixes: SDF `Cylinder` `align_center=0.0` · same-scene pane reuse
→ [Details](2026/09/24_363124a84.md)

## [Since 2.9.0 (2.10.0-rc1)] — 2026-09-24
- GA-only conic/quadric API (`geo(...)` + `op`/`join`/`meet`/`gp`, `dual`, `sp`) · `op`/`join`/`meet`/`gp` sequence products · matrix-accepting `Conic`/`Quadric3D` (`to_matrix()`) · cone lift + `geo(Translator)` linear map · `Hyperboloid`/`Paraboloid` entities · conic/quadric intersection via `analyze` · `@` operator applies a single-variable expression
- Bug fixes: `Expression.lstsq`/`svd` null-space (`full_matrices=True`)
→ [Details](2026/09/24_780f13db4.md)

## [Since 2.9.0] — 2026-09-22
- Calibrated pinhole camera views (`PinholeCamera`/`CameraView`, image background, 2D viewport navigation, per-pane visibility, `Frustum`) · `Matrix`/`MatrixProvider`/`CoordinateFrame`/`OpenCVFrame`/`CameraCalibration` coordinate-frame + calibration types · canonical-frame transform placement (quaternion `Transform` in `pytanga.geometry`, shape-only serialization, re-parameterized `Frustum`) · BOP T-LESS calibrated example
- Bug fixes: data background image orientation · `Circle` center update
→ [Details](2026/09/22_10d3b45a0.md)

## [Since 2.8.1] — 2026-09-19
- 2D overlay coordinate system (`CoordinateSystem(display_mode="overlay")`: fixed screen-space axes frame + grid underlay, live viewer + HTML export) · configurable pan/zoom limits (`pan_xlim`/`pan_ylim`, `min_zoom`/`max_zoom`) · per-axis tick subdivision (`x_intervals`/`y_intervals`) with pixel-based density (`min_tick_spacing_px`)
→ [Details](2026/09/19_c01c4e2f2.md)

## [Since 2.8.0] — 2026-09-18
- `Expression.compile()` / `AffineExpression.compile()` fast repeated evaluation · automatic compiled fast path for fully-bound `MV`/scalar `__call__` · multilinear `AffineExpression.get_tensor()` (rank `1+k`, quadratic operators) · `BladeMask.ids_outside` · `compile_fastpath.py` + `quadratic_get_tensor.py` examples
→ [Details](2026/09/18_e77ed7992.md)

## [Since 2.7.0] — 2026-09-18
- `BladeMask` named bases (`basis_vectors`/`basis_names`/`with_basis`/`basis_matrix`, auto display basis, composed-name parsing, basis-aware `union`/`intersection`) · `Expression.get_tensor()` / `AffineExpression.get_tensor()` + `MVTensor.get_array()` (recombine tensors into named bases) · `TwistBivector` 6-DOF basis · per-algebra `mask_for` named bases
- Bug fixes: `mask_for` now returns hard-coded full type masks (fixes partial-mask derivation, e.g. N2 `Sphere`/`Circle`/`Inversion`)
→ [Details](2026/09/18_896fd7282.md)

## [Since 2.6.0] — 2026-09-17
- Expression / AffineExpression bind-to-subexpression composition (`bind`/`__call__` accept an `Expression` binding value) · repeated occurrences substitute consistently · `bind_subexpression.py` example
→ [Details](2026/09/17_131377c00.md)

## [Since 2.5.0] — 2026-09-17
- Expression / AffineExpression `project_onto` (restrict an expression to a blade subspace) · module-level `project_onto` dispatcher · N3-only `TwistBivector` geometry operator · N3 Euclidean projection example
- Bug fixes: `AffineExpression.rename_var` skips terms missing the variable · `BladeMask(alg, [])` now returns an empty mask
→ [Details](2026/09/17_7dad095fa.md)

## [Since 2.4.1] — 2026-09-16
- Detached scene-subtree insertion (`viz.add(group)` / `viz.new(group)` + `Scene.add_subtree`) · `analyze_operator(expect=…)` half-turn reflection coercion · named GA product functions (`gp`/`ip`/`op`/`vp`/`nvp`/`sp`/`cp`/`acp`/`rc`) on the expression system · expression variable renaming/unifying (`bind(X=X)` / `rename_var` / `unify`)
→ [Details](2026/09/16_a19312c14.md)

## [Since 2.4.0] — 2026-09-14
- Bug fixes: left-mouse 3D orbit rotation restored (`THREE.MOUSE.ROTATE` is `0`, which `|| null` coerced to `null`, silently disabling left-drag rotation)
→ [Details](2026/09/14_f28ced24.md)

## [Since 2.3.0 (2.4.0-rc3)] — 2026-09-14
- `ImageCanvas` display (numpy/PIL) with custom shaders + uniforms · `DragBinding`/`ClickBinding` handlers · rebindable camera controls · `ActRectangle2D` resize/translate · per-handler enable/disable + cursors
- Docs: viz restructured into `ui/` + `image/` sections · new `py/ga/quadric/` guide
→ [Details](2026/09/14_a8b41335.md)

## [Since 2.3.0 (2.4.0-rc2)] — 2026-09-13
- `py/tests` ANN coverage ratcheted (existing code frozen with per-line `# noqa: ANN…`, new tests enforced) · star imports removed repo-wide (`F403`/`F405` now enforced)
- Bug fixes: `solver_basics_01.py` no longer fails its own `paths disagree!` check (floating-point tolerance comparison)
→ [Details](2026/09/13_3027e8c9.md)

## [Since 2.3.0 (2.4.0-rc1)] — 2026-09-13
- Full `ty` + ruff `ANN` type-hint coverage of `py/pytanga` and `py/examples` · both gates gating in pre-commit and CI · `typing-and-annotations.md` typing policy + handler-types docs · Q3 point tuples analyze to `PointSet` · new `point_tuples_demo.py`
- Breaking: `pytanga.viz.Handler` removed (use `ControlHandler` / `InteractionHandler`) · one `ControlEvent` base + `InteractionEvent` hierarchy · interaction API typed instead of `Any` · Bug fixes: `ReflectionPlane` label frame · `tempfile.mktemp` · example `Reflection(normal=…)` / `wireframe` / `DataArray` bugs
→ [Details](2026/09/13_a4402df9.md)

## [Since 2.3.0] — 2026-09-12
- Projective quadric space (`BasisQ2`/`BasisQ3`) · conic/quadric entities with analysis/creation · quadric-space rotation rotor · plane pairs · two-quadric intersection (plane-conics + sampled curves) · conic/curve renderers
- Bug fixes: unbounded quartic intersection curves now reach the view box via analytic asymptotes
→ [Details](2026/09/12_b355448f.md)

## [Since 2.2.0] — 2026-09-12
- `AffineExpression` counting-axis reduction, broadcast, and linear solve (`.lstsq()`/`.svd()`/`.inv()`) · new `affine_counting_reduction` / `affine_linear_solve` examples
- Bug fixes: serverless inline display (`display_snapshot()`/`display_row`) defaults to `delivery="inline"` (no CDN 404 on unpublished branches) · `HDirection(x, y, z)` construction · `MV`/`Expression` operator return types
→ [Details](2026/09/12_541f8f7d.md)

## [Since 2.1.0] — 2026-09-10
- Jupyter-scoped `Visualizer` singleton (one server + one scene host reused across cell re-runs) · named-scene re-run reset (`viz.scene(name)`) · `PortConflictMode` port-conflict resolution (`CANCEL`/`AUTO`/`KILL`/`ASK`)
- Bug fixes: port re-bind on cell re-run · `interactive.ipynb` wireframe keyword · `SIGTERM` teardown
→ [Details](2026/09/10_fd4465bb.md)

## [Since 2.0.0] — 2026-09-09
- `install_info()` + hardened `install_docs()`/`install_examples()` · `LogView`/`MessageView` local-time timestamp formatting (`show_date`/`show_utc_offset`)
- Bug fixes: animated HTML export froze on frame 0 (missing `updateEntityMesh`/`removeEntityMesh` on the viewer bridge) · exported "Loop" checkbox had no effect
→ [Details](2026/09/09_c331b359.md)

## [Since 1.17.0 (2.0.0-rc4)] — 2026-09-08
- Standalone HTML exports no longer inline UI control/view CSS (base + token shell only) · `delivery="cdn"` references the theme shell from jsDelivr
→ [Details](2026/09/08_7184d679.md)

## [Since 1.17.0 (2.0.0-rc3)] — 2026-09-07
- jsDelivr CDN bundle delivery (default) · `delivery="inline"` / `"offline"` options · committed `js/tanga-viewer.js` bundle + vendored offline assets with CI/pre-commit drift gates · `column`/`custom` table column types · per-control DOM factories moved to `templates/controls/*.js`
→ [Details](2026/09/07_c059c59e.md)

## [Since 1.17.0 (2.0.0-rc2)] — 2026-09-06
- Configurable CSV delimiter & decimal separator in `Table`/`TableView` (auto-detected, overridable)
- Bug fixes: `SplitView` fills flow containers · `TableView` shrinks to fit narrow panes · opaque sticky table headers · column resize grows the table · toolbar checkbox alignment
→ [Details](2026/09/06_a175b015.md)

## [Since 1.17.0 (2.0.0-rc1)] — 2026-09-05
- Native typed/editable `TableView` (column types & editors, JSON/CSV persistence, sorting, zoom/resize, row/column control) · per-scene `space_dim` + live 2D/3D switch · 2D camera `stretch` modes · `fit_view2d` label margins · client→server log channel · `SdfCompose` combine descriptor · unified transform arguments
- Breaking: 2D camera `uniform` replaced by `stretch`
- Bug fixes: split-pane 2D clipping, table editing/scrollbar/toolbar, versor factorization hang
→ [Details](2026/09/05_6ced30c0.md)

## [Since 1.17.0] — 2026-09-03
- Scene/layout/overlay model · control display views (`LabelView`/`MarkdownView`/`LogView`/`SeparatorView`/`ToolbarView`) · `Expression.bind()`/`evaluate()` · `Transform.from_operator()` · smooth SDF CSG
- Breaking: `add_*` control facades, `control_position`, runtime value API, and the legacy `controls_define` path removed
- Bug fixes: reflected `MV ^ Variable` / `MV | Variable` now build an `Expression`
→ [Details](2026/09/03_58f34cb0.md)

## [Since 1.16.0 (1.17.0-rc3)] — 2026-09-02
- `DataArray` binding & counting-axis reduction · `RndMV` random multivectors · `Constant`/fixed components in random generators · expression & tensor type hints
- Breaking: `Expression.__call__` accepts only `MV`/`DataArray` (legacy list/`MVTensor`/`(array, specs)` forms removed) · `pytanga.random_mv` removed
→ [Details](2026/09/02_8ac6344a.md)

## [Since 1.16.0 (1.17.0-rc2)] — 2026-09-02
- Flexible flow layout (`gap`/`align`/`justify`) · `Size.fr(n)` grows a child to fill leftover space · Python control size floors · `SpacerView` fills leftover flow space
- Bug fixes: fixed split pane no longer locks unrelated splitters
→ [Details](2026/09/02_d1203c2d.md)

## [Since 1.16.0 (1.17.0-rc1)] — 2026-09-02
- `FileChooserDialog` file-open dialog (`FileChooserView` listing + path line + OK/Cancel) · dialog `width`/`height` + drag-to-resize corner
- Breaking: `FileChooserView` no longer renders a path field or "Browse…" button
- Bug fixes: menu bar renders horizontally, left-aligned · nested bar-menu submenus open downwards · file-chooser "Up" steps one level on every platform
→ [Details](2026/09/02_868c81bb.md)

## [Since 1.16.0] — 2026-09-02
- Stacked `+`/`-` merge & single-stacked `*` composition · integer axis labels (`AxisLabel`) · integer variable-label pool · `project_onto` (MV / `BladeMask`) · constant `Expression(A)`
- Breaking: `MVLabeledTensor.labels` is now structured · `Variable.label` is an integer · `project_to` removed
→ [Details](2026/09/02_951a9a19.md)

## [Since 1.15.0] — 2026-09-01
- CSS theme system · runtime theme switching · themed exports & viewport background · user-provided themes (`register_theme`/`copy_theme`) · theme auto-reload
- Bug fixes: group panel chrome is now token-driven (light/pastel themes render correctly)
→ [Details](2026/09/01_412e5f48.md)

## [Since 1.14.1] — 2026-09-01
- Menu system (`MenuView`, `add_menu`, `serialize_layout(overlay=...)`) · dialogs (`show_dialog`/`remove_dialog`/`clear_dialogs`) · control variants (`EControlVariant`) · `EAnchor` enum · `GroupView` icon/`icon_only` chrome · unified control groups · single-layout scene serving with live overlay updates
- Breaking: control groups are now `GroupView` overlays
→ [Details](2026/09/01_0dcaf306.md)

## [Since 1.14.1] — 2026-09-01
- Table undo/redo (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y + `undo_table`/`redo_table` API) · spreadsheet-style keyboard editing · drag-to-select row deletion
- Bug fixes: table cells editable again (double-click) · cell-edit coordinates preserved · 2D export camera recomputed on resize
→ [Details](2026/09/01_2cf2de71.md)

## [Since 1.14.0] — 2026-09-01
- 2D `fit_camera=True` frames to the pane size (not the window) · unified ortho/aspect camera-fit math in one shared `camera-fit.js`
- Bug fixes: split-view 2D scenes correctly aspected on first paint
→ [Details](2026/09/01_f6125a1e.md)

## [Since 1.13.0] — 2026-09-01
- `ActSceneObject`/`ActPoint` `on_click` handler · ideal-point drag-start & click position · zoom-aware 2D drag scale
- Bug fixes: `clear_controls()` no longer wipes interaction handlers · stationary click no longer emits `drag_end`
→ [Details](2026/09/01_cada3cce.md)

## [Since 1.12.0] — 2026-08-31
- Scrollable `StackView`/`GroupView` panes (`scrollable=True` + custom scrollbar) · horizontal-toolbar example
- Breaking: banner `on_close` now receives the control value, not the banner id
- Bug fixes: `FileChooserView` selected-path write-back & `root=` clamp · `controls_define` no longer wipes layout-view controls · banner button clicks dispatch
- Refactor: unified `(id, event)` control/interaction registry · single control model · single event envelope & dispatch tail
→ [Details](2026/08/31_7848e4a2.md)

## [Since 1.11.1] — 2026-08-31
- Scene-scoped `alert`/`confirm`/`update_control` on `VizSceneHandle` · `Visualizer.scene(add_axes=…, add_grid=…)` · `fit_view2d()` camera helper · `ActSceneObject.drag_anchor()` ideal-drag hook
- Breaking: deprecated `Visualizer`/`VisualizerApp` `port`/`host`/`open_browser` constructor params removed
- Bug fixes: server lifecycle no longer corrupts global state · `update_entity` re-applies rotation & creation-only geometry · per-pane pointer interaction and 2D aspect ratio
→ [Details](2026/08/31_3ea3a8ab.md)

## [Since 1.11.0] — 2026-08-30
- Docs restructured to mirror the example topic layout: GA reference under `docs/py/ga/` · viz docs regrouped into `app/`·`entities/`·`plotting/`·`interaction/`·`labels/`·`styling/`·`sdf/` · new reference page for every declarative `xxxView` control
- Bug fixes: `update_label` now works on entity refs with attached labels
→ [Details](2026/08/30_83af75c1.md)

## [Since 1.10.1] — 2026-08-30
- Editable table control (`add_table` / `TableView`) with per-change async handlers · unified, tighter camera auto-fit shared by live viewer + HTML export
- Bug fixes: standalone HTML export now renders KaTeX math labels
→ [Details](2026/08/30_bd929aad.md)

## [Since 1.10.0] — 2026-08-29
- Searchable example docs gallery: every `py/examples/` example gets a keyworded docs page (with full source) under a new top-level "Examples" nav section · `dev/workflows/example-docs.md` + cline rule
→ [Details](2026/08/29_f2359f9e.md)

## [Since 1.9.1] — 2026-08-28
- Wireframe dash-pattern and control `View` classes re-exported from `pytanga.viz` · viz docs/examples corrected to match the public API
→ [Details](2026/08/28_c050a11d.md)

## [Since 1.9.0] — 2026-08-28
- Documentation fixes: `Inversion(center=…, radius=…)` example · precompiled-wheel binding list (seven bindings) · `Geometry` `BasisXX`-only restriction
- Bug fixes: `GeneralRotor` label frame no longer dereferences a missing `.rotor`
→ [Details](2026/08/28_020ee37f.md)

## [Since 1.8.0] — 2026-08-27
- In-place control value updates (`set_control_value` · `set_control_view_value` · `control_update`) · value-edit stepper control (`add_value_edit` / `ValueEditView`)
- Breaking: control `default` field renamed to `value` (no alias kept)
→ [Details](2026/08/27_0041385d.md)

## [Since 1.7.0] — 2026-08-27
- New interactive controls (`add_text_field` · `add_text_area` · `add_color_picker` · `add_checkbox`) · button icons + icon model · control tooltips · reusable text editor (`open_editor`) · `ActPoint` drag-mode constraint
→ [Details](2026/08/27_265517f8.md)

## [Since 1.6.0] — 2026-08-26
- Extra visualization-only geometry entities (`Disk`/`PartialDisk`/`Box`/`Ellipsoid`/`Ellipse`/`RegularPolygon`) · mesh + SDF style classes and Three.js renderers · new `partialDisk`/`regularPolygon` SDF primitives · analytic SDF silhouette edge anti-aliasing (`SdfStyle.antialias`, off by default)
→ [Details](2026/08/26_c798944f.md)

## [Since 1.5.0] — 2026-08-26
- Awaitable flush (`flush_async`) + blocking `flush(wait=True)` · banners/dialogs (`show_banner`/`alert`/`confirm`, modal + per-scene) · compute offload to the user loop (`submit_user`/`run_user`) · slider `on_press`/`on_release` · file chooser with a backend-driven file browser
→ [Details](2026/08/26_d870e5be.md)

## [Since 1.4.0] — 2026-08-26
- `ActPoint` drag lifecycle handlers (`on_drag_start` / `on_drag_end`) · `ActPoint` label support · `clear(add_axes=, add_grid=)` re-add options
- Bug fixes: 2D pointer interaction (stale camera + orthographic drag scale) · removing an entity now removes its attached labels
→ [Details](2026/08/26_a074adb3.md)

## [Since 1.3.0] — 2026-08-25
- WebGL2 SDF viewer (`SdfVisualizer`) · SDF primitive/combinator GLSL library · analytic entity→SDF serializer · SDF objects in the standard viewer (proxy renderer, `Composed`/`SdfGroup`, per-object CSG + materials) · `SdfObject`/`Combine` + `ECompose` operator object model · per-entity `Sdf*Style` classes · configurable lighting + grid/axes overlays
- Bug fixes: inverted SDF rotations · patchy lighting normals · SDF browser connect/reconnect parity
→ [Details](2026/08/25_cbc7adc7.md)

## [Since 1.2.0] — 2026-08-25
- Per-frame camera playback in animated HTML export · default 2D view now uses an orthographic camera · HTML export honors the live scene camera · viz examples reorganized into topic subfolders
- Bug fixes: default 2D orthographic camera · HTML export applies the full camera config
→ [Details](2026/08/25_88f3e3d9.md)

## [Since 1.1.0] — 2026-08-25
- CoordinateSystem inner data group (`cs.data_group` + `to_data`) · `vline`/`hline`/`line`/`point` annotation helpers (create-or-update by name + `remove_*`)
→ [Details](2026/08/25_c6f85e08.md)

## [Since 1.0.1] — 2026-08-24
- Split views (`SplitView` panes) · `StackView` + control views (`SliderView`/`ButtonView`/`DropdownView`) · multi-scene WebSocket subscription · per-pane scene cameras · viz-only `Cylinder`/`Arc` entities · `CoordinateSystem` plotting helper
- Bug fixes: standalone HTML export no longer crashes on duplicate renderer helper declarations
→ [Details](2026/08/24_d31afff.md)

## [Since 1.0.0] — 2026-08-24
- `VisualizerApp` shutdown (opt-in Ctrl+Q + `request_shutdown()`) · PGA3/PGA2 `dual`/`undual` Hodge-star sign fixes · blade-name parsing sign fix (`e31` → `-e13`)
- Bug fixes: canonical bivector attributes on 3D-space bases
→ [Details](2026/08/24_b7423f2.md)

## [Since 0.13.0] — 2026-08-22
- `show()` in Jupyter · idempotent `display()`/`show()` · scene context managers · `animate(auto_clear=True)` · `viz(...)` shorthand · viz docs restructure · multi-scene guide · browser full-server stop key · operator visualizations reworked
- Breaking: `animate()` no longer opens the viewer · PGA2/PGA3 `meet`/`join` inverted (Gunn/Dorst) · `e0_inv` → `e0_recip`
→ [Details](2026/08/22_fae3c1e.md)

## [Since 0.12.0] — 2026-08-21
- Per-scene browser interrupt key (`animate(stop_key=...)`, default `q`) · `KeyModifier` enum
- Breaking: `animate()` no longer stops the server on loop exit (teardown moves to the `atexit` hook)
→ [Details](2026/08/21_3b2483e.md)

## [Since 0.11.0] — 2026-08-20
- `Variable`/`Expression` symbolic layer · vectorized batch MV↔tensor conversion · expression inverse/`lstsq`/`svd` · `AffineExpression` · repeated-variable polynomial terms · geometry-derived variable masks · interruptible animation loops
- Bug fixes: snapshot export default camera now matches the live view
→ [Details](2026/08/20_0f11790.md)

## [Since 0.10.0] — 2026-08-20
- Bug fixes: macOS (Apple Clang/libc++) wheel build fails with an ambiguous `operator-` — the generic multivector `operator+`/`operator-` templates are now SFINAE-constrained so they no longer clash with std iterator subtraction via ADL
→ [Details](2026/08/20_8270b99.md)

## [Since 0.10.0] — 2026-08-19
- `meet` operator · `blade_join` renamed to `join` (meet exposed as `meet`) · Windows MSVC auto-detection for JIT compile (no developer shell required)
- Breaking: `LabelStyle.along` for `Circle` now (radius fraction, angle fraction × π) and for `Sphere` (radius fraction, two angle fractions × π)
- Bug fixes: `join` no longer hangs on non-unit blades — projection now uses the conjugate-based pseudo-inverse `conjugate(N) / IP(N, conjugate(N))`
→ [Details](2026/08/19_3745321.md)

## [Since 0.10.0] — 2026-08-18
- Consolidated display/export/serving API (`show`/`wait`/`start_server`/`stop_server` · `export_snapshot`/`export_figure`/`export_glb` · `animation=` keyword) · `display_snapshot()` · `display_row(mode="static")` · frontend version check
- Breaking: `open_figure()` → `open_snapshot()`; `Visualizer(port=..., host=...)` deprecated in favor of `start_server(...)`
- Bug fixes: `display_static()`/`display_snapshot()` renders via `<iframe srcdoc>` (no notebook style leakage) · frontend assets served with `Cache-Control: no-cache` · `start_server()`/`show()` default to port 8765 for reconnect
→ [Details](2026/08/18_95486fd.md)

## [Since 0.9.2] — 2026-08-16
- OPNS/IPNS flag on `Algebra.opns` · typed analyzers · MV-accepting constructors · `Geometry.__call__` · random entity generators · macOS compilation + Apple Silicon wheels · extended algebra/MV operators · `MV.prune(tol)` · `Color` enum · entities-module split
- Breaking: per-call `opns` removed · basis geometry methods removed
→ [Details](2026/08/16_7cb2db1.md)

## [0.9.1] — 2026-08-14
- Camera `up` decoupled · `up` config fields · screen-space fat lines (`Line2`)
→ [Details](2026/08/14_3869da1.md)

## [0.9.0] — 2026-08-12
- `View2DConfig` / `ViewPlaneConfig` · `set_camera()` · `Axis` / `Grid` / `Axes2D` / `Axes3D` · default axes+grid
- Breaking: removed `space_extent` / `show_grid` / `show_axes`
- Bug fixes: WebSocket backoff/reconnect · animated HTML export · `add()` returns `str`
→ [Details](2026/08/12_5d757c9.md)

## [0.8.0] — 2026-08-12
- Interactive 3D manipulation · `ActSceneObject` / `ActPoint` · `ActObjectStyle` / `ActPointStyle` · `set_interaction()` / `on_interaction()` · `DragMode`
- Breaking: `Circle` parameter order changed
→ [Details](2026/08/12_4dcfd2d.md)

## [0.5.3] — 2026-08-10
- `Circle.normal` optional (defaults to +z)
- Bug fixes: WebSocket startup/reconnect · 2D orthographic export · KaTeX titles · `PointPath` export renderer
→ [Details](2026/08/10_4c556d3.md)

## [0.5.2] — 2026-08-10
- `ControlEvent` · `get_label_ids()` · `flush(fit_camera=True)`
- Bug fixes: browser connection detection · GPU crash timeout · orbit target drift · sphere flicker · `reflection_point.js` renderer · `add()` returns `str`
→ [Details](2026/08/10_d9ffba4.md)