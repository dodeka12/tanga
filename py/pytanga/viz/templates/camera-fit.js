// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Shared camera-fit math used by the live viewer, the HTML export bootstrap,
// and (because it has no `three`/DOM dependency) the Node unit tests.  This is
// the single source of truth for the 2D ortho frustum and the finite-aspect
// computation — `view_mode.js`, `fit_camera.js`, and `js_apply_camera`
// (export) all call these, so the three can never drift apart.  Everything
// here is `three`/DOM-free; `applyOrthoFrustum` additionally mutates a camera
// object (`left`/`right`/`top`/`bottom`) but remains dependency-free.

/**
 * Return a finite aspect ratio (width / height), or NaN when the size is not
 * usable (zero, negative, or non-finite).  Callers must never write NaN into a
 * camera frustum, so they guard on this result.
 *
 * @param {number} width
 * @param {number} height
 * @returns {number}
 */
export function finiteAspect(width, height) {
    const w = Number(width);
    const h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        return NaN;
    }
    return w / h;
}

/**
 * Compute the orthographic left/right/top/bottom for a 2D camera.
 *
 * @param {number} xmin
 * @param {number} xmax
 * @param {number} ymin
 * @param {number} ymax
 * @param {string} stretch  "fit" (letterbox) | "fill" | "fill_x" | "fill_y"
 * @param {number} borderPx  pixel margin (all modes)
 * @param {number} width     viewport width in CSS pixels
 * @param {number} height    viewport height in CSS pixels
 * @returns {{left:number, right:number, top:number, bottom:number}}
 */
export function orthoFrustum(xmin, xmax, ymin, ymax, stretch, borderPx, width, height) {
    const extX = Math.abs(xmax - xmin) || 10;
    const extY = Math.abs(ymax - ymin) || 10;
    const w = Number(width);
    const h = Number(height);
    const bp = borderPx || 0;
    const cw = w - 2 * bp;
    const ch = h - 2 * bp;
    const mode = stretch || 'fit';

    if (mode === 'fill') {
        // Stretch-to-fill: the rectangle's width/height each fill the content
        // area (viewport inset by border_px), scaling X and Y independently
        // (non-uniform).  The camera is centered on the rectangle, so use
        // symmetric half-extents expanded back to the full viewport.
        const fX = cw > 0 ? w / cw : 1;
        const fY = ch > 0 ? h / ch : 1;
        return {
            left: -(extX / 2) * fX,
            right: (extX / 2) * fX,
            top: (extY / 2) * fY,
            bottom: -(extY / 2) * fY,
        };
    }

    // fill_x / fill_y: one axis fills the content area at a uniform scale;
    // the other keeps the aspect ratio and may over- or under-fill.
    if (mode === 'fill_x' && cw > 0 && ch > 0) {
        const fullW = extX * w / cw;
        const fullH = extX * h / cw;
        return {
            left: -fullW / 2,
            right: fullW / 2,
            top: fullH / 2,
            bottom: -fullH / 2,
        };
    }
    if (mode === 'fill_y' && cw > 0 && ch > 0) {
        const fullW = extY * w / ch;
        const fullH = extY * h / ch;
        return {
            left: -fullW / 2,
            right: fullW / 2,
            top: fullH / 2,
            bottom: -fullH / 2,
        };
    }

    // Undistorted letterboxing (fit, the default): a single
    // world-units-per-pixel scale so the full requested rectangle is
    // contained.  An optional pixel border shrinks the effective content area
    // before the fit.
    const aspect = finiteAspect(w, h);
    const safeAspect = Number.isFinite(aspect) ? aspect : 1;
    const aspectContent = (cw > 0 && ch > 0) ? (cw / ch) : safeAspect;
    const fit = Math.max(extX / aspectContent, extY);
    // Expand the fitted content frustum back to the full viewport so the
    // border appears as extra margin (still uniform scale).
    const fitFull = (bp > 0 && cw > 0 && ch > 0) ? (fit * h / ch) : fit;

    return {
        left: -fitFull * safeAspect / 2,
        right: fitFull * safeAspect / 2,
        top: fitFull / 2,
        bottom: -fitFull / 2,
    };
}

/**
 * Recompute an orthographic camera's `left`/`right`/`top`/`bottom` for the
 * given viewport size.  Recomputed from the stored fit
 * (``camera.userData._view2d``) when available; otherwise the current full
 * height is preserved.  Never writes NaN/Infinity — a corrupt frustum is
 * reset to a sane default box.
 *
 * @param {object} camera
 * @param {number} width   viewport width in CSS pixels
 * @param {number} height  viewport height in CSS pixels
 */
export function applyOrthoFrustum(camera, width, height) {
    const aspect = finiteAspect(width, height);
    const v2d = camera.userData?._view2d;
    const finiteRect = v2d
        && Number.isFinite(v2d.xmin) && Number.isFinite(v2d.xmax)
        && Number.isFinite(v2d.ymin) && Number.isFinite(v2d.ymax);

    if (finiteRect) {
        const f = orthoFrustum(
            v2d.xmin, v2d.xmax, v2d.ymin, v2d.ymax,
            v2d.stretch || 'fit', v2d.border_px || 0, width, height
        );
        camera.left = f.left;
        camera.right = f.right;
        camera.top = f.top;
        camera.bottom = f.bottom;
        return;
    }

    // Fall back to preserving the current full height, but never propagate a
    // non-finite/corrupt frustum (Math.max(NaN, …) === NaN).
    const extX = Math.abs(camera.right - camera.left);
    const extY = Math.abs(camera.top - camera.bottom);
    if (!Number.isFinite(extX) || !Number.isFinite(extY) || extX <= 0 || extY <= 0) {
        const height = 10;  // sane default full height
        camera.left = -height * aspect / 2;
        camera.right = height * aspect / 2;
        camera.top = height / 2;
        camera.bottom = -height / 2;
        return;
    }

    const fit = Math.max(extX / aspect, extY);
    camera.left = -fit * aspect / 2;
    camera.right = fit * aspect / 2;
    camera.top = fit / 2;
    camera.bottom = -fit / 2;
}

/**
 * Clamp an interactive 2D ortho camera to the pan/zoom limits stored in
 * ``camera.userData._view2d``.  Pan bounds default to the data rectangle
 * (``xmin``/``xmax``/``ymin``/``ymax``) when the ``pan_*`` fields are absent;
 * zoom is clamped to ``[min_zoom, max_zoom]``.
 *
 * When ``min_zoom`` is absent it is derived so the full data rectangle stays
 * contained (never below ``1.0``): for ``fill_x``/``fill_y`` this lets you zoom
 * out until an overflowing axis is fully visible.
 *
 * No `three`/DOM dependency — operates on the passed camera/controls objects.
 *
 * @param {{position:{x:number,y:number}, zoom:number, left:number, right:number,
 *          top:number, bottom:number, userData:{_view2d:object},
 *          updateProjectionMatrix:Function}} camera
 * @param {{target:{x:number,y:number}}|null} controls
 */
export function clampOrthoView(camera, controls) {
    const v2d = camera.userData && camera.userData._view2d;
    if (!v2d) return;

    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const finiteOr = (v, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
    };

    const pxmin = finiteOr(v2d.pan_xmin, v2d.xmin);
    const pxmax = finiteOr(v2d.pan_xmax, v2d.xmax);
    if (Number.isFinite(pxmin) && Number.isFinite(pxmax) && pxmin < pxmax) {
        const cx = clamp(camera.position.x, pxmin, pxmax);
        camera.position.x = cx;
        if (controls && controls.target) controls.target.x = cx;
    }

    const pymin = finiteOr(v2d.pan_ymin, v2d.ymin);
    const pymax = finiteOr(v2d.pan_ymax, v2d.ymax);
    if (Number.isFinite(pymin) && Number.isFinite(pymax) && pymin < pymax) {
        const cy = clamp(camera.position.y, pymin, pymax);
        camera.position.y = cy;
        if (controls && controls.target) controls.target.y = cy;
    }

    const minZoom = Number.isFinite(Number(v2d.min_zoom))
        ? Number(v2d.min_zoom)
        : _containMinZoom(camera, v2d);
    const maxZoom = finiteOr(v2d.max_zoom, Infinity);
    camera.zoom = clamp(Number(camera.zoom) || 1, minZoom, maxZoom);
    if (typeof camera.updateProjectionMatrix === 'function') {
        camera.updateProjectionMatrix();
    }
}

/**
 * Derive the default max zoom-out: the zoom at which the full data rectangle
 * just fits the base frustum, capped at ``1.0`` (the initial view).  Returns
 * ``1.0`` for degenerate data/frustum spans.
 */
function _containMinZoom(camera, v2d) {
    const extX = Number(v2d.xmax) - Number(v2d.xmin);
    const extY = Number(v2d.ymax) - Number(v2d.ymin);
    const spanX = Number(camera.right) - Number(camera.left);
    const spanY = Number(camera.top) - Number(camera.bottom);
    if (!(extX > 0) || !(extY > 0) || !(spanX > 0) || !(spanY > 0)) return 1.0;
    return Math.min(1.0, Math.min(spanX / extX, spanY / extY));
}

/**
 * Compute the frustum of an orthographic **3D** camera from its view height.
 *
 * The visible world span is `height` vertically; horizontally it scales with
 * the viewport aspect so the projection stays undistorted.
 *
 * @param {number} height  visible world span (view-vertical); falls back to 10
 * @param {number} aspect  width / height; non-finite/non-positive falls back to 1
 * @returns {{left:number, right:number, top:number, bottom:number}}
 */
export function ortho3dFrustum(height, aspect) {
    const h = Number(height) > 0 ? Number(height) : 10;
    const a = Number.isFinite(Number(aspect)) && Number(aspect) > 0 ? Number(aspect) : 1;
    return {
        left: -h * a / 2,
        right: h * a / 2,
        top: h / 2,
        bottom: -h / 2,
    };
}

/**
 * Return true when a camera config asks for an orthographic 3D camera.
 *
 * @param {object|null|undefined} config
 * @returns {boolean}
 */
export function isOrthographic3dConfig(config) {
    return !!config && config.type === '3d' && config.projection === 'orthographic';
}

/**
 * World-units-per-CSS-pixel at `worldPos` — the scale factor to apply to a
 * screen-space marker mesh so its geometry (built with `size` in world units
 * standing for the target CSS-pixel size) renders at that many CSS pixels.
 *
 * - ortho: `(top - bottom) / (viewportPx · zoom)` (uniform across the frustum).
 * - perspective: `2 · depth · tan(fov / 2) / viewportPx` (depth along the view axis; falls back to Euclidean distance when `forward` is omitted).
 *
 * @param {object} camera  { isOrthographicCamera, top, bottom, zoom, fov,
 *                           position: {x, y, z} }
 * @param {number} viewportPx  viewport height in CSS pixels.
 * @param {object} worldPos  {x, y, z} world position of the marker.
 * @param {object} [forward]  {x, y, z} camera view direction (unit length).
 * @returns {number}  positive world-units-per-CSS-pixel scale (1 for degenerate).
 */
export function screenWorldScale(camera, viewportPx, worldPos, forward) {
    const vp = Math.max(1, Number(viewportPx) || 1);
    if (camera && camera.isOrthographicCamera) {
        const span = Number(camera.top) - Number(camera.bottom);
        const zoom = Number(camera.zoom) || 1;
        if (!(span > 0)) return 1;
        return span / (vp * zoom);
    }
    const p = worldPos || {};
    const c = (camera && camera.position) || {};
    const dx = Number(p.x || 0) - Number(c.x || 0);
    const dy = Number(p.y || 0) - Number(c.y || 0);
    const dz = Number(p.z || 0) - Number(c.z || 0);
    // The perspective scale depends on the distance *along the view axis*, not
    // the straight-line distance from the camera.  Use the projected depth when
    // the caller supplies the view direction, and fall back to Euclidean
    // distance (e.g. pure-math callers with no orientation) otherwise.
    let depth = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (forward) {
        const fx = Number(forward.x) || 0;
        const fy = Number(forward.y) || 0;
        const fz = Number(forward.z) || 0;
        const fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
        if (fl > 0) {
            depth = Math.abs((fx * dx + fy * dy + fz * dz) / fl);
        }
    }
    if (!(depth > 0)) return 1;
    // Off-center pinhole: `camera.fov` is stale (the off-center `makePerspective`
    // never updates it), so use the retained frustum span when available.
    const frustum = camera && camera.userData && camera.userData._pinholeFrustum;
    if (frustum && Number(frustum.near) > 0) {
        const span = Number(frustum.top) - Number(frustum.bottom);
        const worldHeight = (span / Number(frustum.near)) * depth;
        return worldHeight / vp;
    }
    const fov = Number(camera && camera.fov) || 50;
    const worldHeight = 2 * depth * Math.tan((fov * Math.PI) / 360);
    return worldHeight / vp;
}
