// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Pure, DOM-free hit-resolution helpers for the interaction controller.
//
// `orderHitCandidates` puts the raycast hits in pick order (explicit
// `hit_priority` desc → screen-space marker → distance asc → input order);
// `resolveHitTarget` then walks that order and returns the first candidate
// whose interaction triggers match the gesture, falling back to the pane's
// surface (the background candidate).  Extracted so the arbitration is
// unit-testable with `node --test` (mirrors the repo convention of keeping pure
// logic out of DOM/WebGL modules).
//
// A candidate is `{ objectId, intersect, screenSpace, groupId, triangleIndex }`;
// the group fields ride along untouched through ordering and resolution.

import { groupRangeForTriangle } from './renderers/mesh-geometry.js';

// Return the subset of `config.triggers` matching the gesture (event type + mouse
// button + held modifiers).  Modifiers match exactly: a trigger with no
// `modifiers` fires only when no modifiers are held (not "any modifier").
export function matchTriggers(config, eventType, button, modifiers) {
    if (!config || !Array.isArray(config.triggers)) return [];
    return config.triggers.filter((t) => {
        if (t.event_type !== eventType) return false;
        if (t.mouse_button != null && t.mouse_button !== button) return false;
        const reqMods = t.modifiers || [];
        if (modifiers.size !== reqMods.length) return false;
        for (const m of reqMods) {
            if (!modifiers.has(m)) return false;
        }
        return true;
    });
}

// Pick precedence of one interaction config.  Missing/NaN => 0, so an older
// backend payload (no `hit_priority`) keeps today's behaviour.
export function hitPriority(config) {
    const value = config ? config.hit_priority : 0;
    return Number.isFinite(value) ? value : 0;
}

// Order candidates best-first: hit_priority desc → screen-space marker before
// world-space body → distance asc → input order (stable).
//
// A candidate is `{ objectId, intersect, screenSpace, groupId, triangleIndex }`;
// `getConfig(id)` returns the target's interaction config (or null).
export function orderHitCandidates(candidates, getConfig) {
    return (candidates || [])
        .map((candidate, index) => ({ candidate, index }))
        .sort((a, b) => {
            const pa = hitPriority(getConfig(a.candidate.objectId));
            const pb = hitPriority(getConfig(b.candidate.objectId));
            if (pa !== pb) return pb - pa;
            const sa = a.candidate.screenSpace ? 1 : 0;
            const sb = b.candidate.screenSpace ? 1 : 0;
            if (sa !== sb) return sb - sa;
            const da = a.candidate.intersect?.distance ?? Infinity;
            const db = b.candidate.intersect?.distance ?? Infinity;
            if (da !== db) return da - db;
            return a.index - b.index;
        })
        .map((entry) => entry.candidate);
}

// Resolve which target receives a gesture.
//
// `candidates` is a best-first list of `{ objectId, intersect, groupId,
// triangleIndex }` as produced by `orderHitCandidates`; `surface` is the
// pane's `{ objectId, intersect }` background candidate (or null).
// `getConfig(id)` returns the target's interaction config (or null).
// Returns the chosen candidate unchanged (group fields included) or null.
export function resolveHitTarget(candidates, surface, getConfig, eventType, button, modifiers) {
    for (const candidate of candidates || []) {
        const config = getConfig(candidate.objectId);
        if (matchTriggers(config, eventType, button, modifiers).length > 0) {
            return candidate;
        }
    }
    if (surface) {
        const config = getConfig(surface.objectId);
        if (matchTriggers(config, eventType, button, modifiers).length > 0) {
            return surface;
        }
    }
    return null;
}


// ── Group-aware hit helpers ─────────────────────────────────────

// Transform an object-local normal into world space.  `matrixWorldElements`
// is a 16-float column-major 4x4 matrix (THREE.Matrix4.elements); the normal
// uses the inverse-transpose of the upper-left 3x3 so non-uniform scale and
// rotations stay correct.  Falls back to the input normal for a degenerate
// (singular) matrix.
//
// @param {{x: number, y: number, z: number}} normal
// @param {ArrayLike<number>} matrixWorldElements
// @returns {{x: number, y: number, z: number}}
export function normalToWorld(normal, matrixWorldElements) {
    const n = { x: normal.x, y: normal.y, z: normal.z };
    if (!matrixWorldElements || matrixWorldElements.length < 11) return n;
    const m = matrixWorldElements;
    // Upper-left 3x3 in column-major order: columns (m0..m2), (m4..m6), (m8..m10).
    const a00 = m[0], a10 = m[1], a20 = m[2];
    const a01 = m[4], a11 = m[5], a21 = m[6];
    const a02 = m[8], a12 = m[9], a22 = m[10];
    // Cofactor matrix (row-major entries of adjugate = transpose of cofactor).
    const c00 = a11 * a22 - a12 * a21;
    const c01 = -(a10 * a22 - a12 * a20);
    const c02 = a10 * a21 - a11 * a20;
    const c10 = -(a01 * a22 - a02 * a21);
    const c11 = a00 * a22 - a02 * a20;
    const c12 = -(a00 * a21 - a01 * a20);
    const c20 = a01 * a12 - a02 * a11;
    const c21 = -(a00 * a12 - a02 * a10);
    const c22 = a00 * a11 - a01 * a10;
    const det = a00 * c00 + a01 * c01 + a02 * c02;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return n;
    // normal' = inverse-transpose(A) * n = cofactor(A) * n / det
    const x = (c00 * n.x + c01 * n.y + c02 * n.z) / det;
    const y = (c10 * n.x + c11 * n.y + c12 * n.z) / det;
    const z = (c20 * n.x + c21 * n.y + c22 * n.z) / det;
    const len = Math.hypot(x, y, z);
    if (!(len > 0)) return { x: 0, y: 0, z: 0 };
    return { x: x / len, y: y / len, z: z / len };
}

// World-space normal for a raycast hit, or null for a non-surface hit (no
// `face`; e.g. a curve, a point marker or the background surface).
export function worldNormalForHit(intersect) {
    if (!intersect || !intersect.face || !intersect.face.normal) return null;
    const normal = intersect.face.normal;
    const elements = intersect.object
        && intersect.object.matrixWorld
        && intersect.object.matrixWorld.elements;
    if (!elements) return { x: normal.x, y: normal.y, z: normal.z };
    return normalToWorld(normal, elements);
}

// Resolve the sub-shape group of a hit.  A keyed Curve/PointSet child carries
// `userData.groupKey`; a Mesh names its groups in `userData.groupRanges` and
// resolves `intersect.faceIndex` against those triangle ranges.  Returns
// `{groupId, triangleIndex}` (either may be null).
export function resolveHitGroup(root, intersect) {
    const obj = intersect && intersect.object;
    const localData = (obj && obj.userData) || {};
    const rootData = (root && root.userData) || localData;
    const triangleIndex = intersect && Number.isInteger(intersect.faceIndex)
        ? intersect.faceIndex
        : null;
    let groupId = localData.groupKey ?? null;
    if (groupId === null && triangleIndex !== null && Array.isArray(rootData.groupRanges)) {
        const range = groupRangeForTriangle(rootData.groupRanges, triangleIndex);
        if (range) groupId = range.key ?? null;
    }
    return { groupId, triangleIndex };
}

// True when the object or any ancestor is invisible.
export function isObjectVisible(object) {
    let current = object;
    while (current) {
        if (current.visible === false) return false;
        current = current.parent;
    }
    return true;
}

// True when a hit must be skipped because its group is hidden (a Mesh group
// whose geometry group count was set to 0, or a hidden keyed child).
export function isHiddenGroupHit(root, intersect) {
    const obj = intersect && intersect.object;
    if (!isObjectVisible(obj)) return true;
    const rootData = (root && root.userData) || {};
    const keys = rootData.groupKeys || [];
    const { groupId } = resolveHitGroup(root, intersect);
    const gi = keys.indexOf(groupId);
    if (gi < 0) return false;
    const groups = root && root.geometry && root.geometry.groups;
    if (Array.isArray(groups) && groups[gi] && groups[gi].count === 0) return true;
    return false;
}



// One object's hits ordered front-to-back (nearest first) for select-through.
// `candidates` are the (possibly ordered) raycast candidates of one object;
// the input array is not mutated.
//
// @param {object[]} candidates
// @returns {object[]}
export function collectHitList(candidates) {
    return [...(candidates || [])].sort(
        (a, b) => (a.intersect?.distance ?? Infinity) - (b.intersect?.distance ?? Infinity),
    );
}

// The next pick-through index for a stepping click: starts at 0 (the nearest
// hit), then advances 0..hitCount-1 and wraps.
//
// @param {number|undefined} currentIndex
// @param {number} hitCount
// @returns {number}
export function nextPickThroughIndex(currentIndex, hitCount) {
    const count = Number(hitCount) || 0;
    if (count <= 0) return 0;
    if (!Number.isInteger(currentIndex) || currentIndex < 0) return 0;
    return (currentIndex + 1) % count;
}

// Compute the hover transition between the previous and the new (object,
// group) pair.  `previous`/`next` are `{objectId, groupId}` (or null).  Returns
// `{ key, leave, enter }` where `leave` is the identity left (or null) and
// `enter` the identity entered (or null); both are null when nothing changed
// (so a stationary hover does not re-emit).
//
// @param {{objectId: string|null, groupId?: string|null}|null} previous
// @param {{objectId: string|null, groupId?: string|null}|null} next
// @returns {{key: string|null, leave: object|null, enter: object|null}}
export function hoverTransition(previous, next) {
    const identity = (value) => {
        if (!value || !value.objectId) return null;
        return { objectId: value.objectId, groupId: value.groupId ?? null };
    };
    const prev = identity(previous);
    const nxt = identity(next);
    const keyOf = (id) => (id === null ? null : `${id.objectId} ${id.groupId ?? ''}`);
    const prevKey = keyOf(prev);
    const nextKey = keyOf(nxt);
    if (prevKey === nextKey) return { key: nextKey, leave: null, enter: null };
    return { key: nextKey, leave: prev, enter: nxt };
}
