// Tanga — unit tests for the pure Mesh geometry/layout helpers (node --test).
//
// The three.js renderer itself is not importable in this toolchain (no `three`
// package); `mesh.js` is the thin three.js adapter around these helpers, which
// carry the buffer layout, the group ranges and the in-place-update decision.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildMeshArrays,
    canUpdateMeshInPlace,
    groupRangeForTriangle,
    meshLayout,
} from '../../../py/pytanga/viz/templates/renderers/mesh-geometry.js';

/** Entity dict for a 2-triangle, 4-vertex quad with two 1-triangle groups. */
function quadEnt() {
    return {
        kind: 'Mesh',
        positions: [
            [0, 0, 0],
            [1, 0, 0],
            [1, 1, 0],
            [0, 1, 0],
        ],
        indices: [
            [0, 1, 2],
            [0, 2, 3],
        ],
        groups: [
            { key: 'face:a', start: 0, count: 1, visible: true },
            { key: 'face:b', start: 1, count: 1, visible: true },
        ],
    };
}

test('buildMeshArrays flattens positions/indices and keeps the groups', () => {
    const { positions, indices, normals, groups } = buildMeshArrays(quadEnt());
    assert.ok(positions instanceof Float32Array);
    assert.ok(indices instanceof Uint32Array);
    assert.equal(positions.length, 12);
    assert.equal(indices.length, 6);
    assert.equal(normals, null);
    assert.deepEqual(groups, [
        { key: 'face:a', start: 0, count: 1, visible: true },
        { key: 'face:b', start: 1, count: 1, visible: true },
    ]);
});

test('buildMeshArrays flattens optional normals', () => {
    const ent = quadEnt();
    ent.normals = [
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
    ];
    const { normals } = buildMeshArrays(ent);
    assert.ok(normals instanceof Float32Array);
    assert.equal(normals.length, 12);
});

test('buildMeshArrays treats missing groups as an empty list', () => {
    const ent = quadEnt();
    delete ent.groups;
    assert.deepEqual(buildMeshArrays(ent).groups, []);
});

test('groupRangeForTriangle maps a triangle to its group or null', () => {
    const groups = buildMeshArrays(quadEnt()).groups;
    assert.equal(groupRangeForTriangle(groups, 0).key, 'face:a');
    assert.equal(groupRangeForTriangle(groups, 1).key, 'face:b');
    assert.equal(groupRangeForTriangle(groups, 2), null);
    assert.equal(groupRangeForTriangle(groups, -1), null);
    assert.equal(groupRangeForTriangle(groups, 0.5), null);
});

test('create/update round-trip: rebuilding the same entity keeps layout', () => {
    const ent = quadEnt();
    const first = buildMeshArrays(ent);
    const second = buildMeshArrays(quadEnt());
    assert.deepEqual(Array.from(first.positions), Array.from(second.positions));
    assert.deepEqual(Array.from(first.indices), Array.from(second.indices));
});

test('canUpdateMeshInPlace is true when counts and groups are unchanged', () => {
    const prev = quadEnt();
    const next = quadEnt();
    next.positions[0] = [0.5, 0.5, 0];
    assert.equal(canUpdateMeshInPlace(next, prev), true);
});

test('canUpdateMeshInPlace is false on a triangle-count change', () => {
    const prev = quadEnt();
    const next = quadEnt();
    next.indices.push([0, 1, 3]);
    assert.equal(canUpdateMeshInPlace(next, prev), false);
});

test('canUpdateMeshInPlace is false on a vertex-count change', () => {
    const prev = quadEnt();
    const next = quadEnt();
    next.positions.push([2, 2, 0]);
    assert.equal(canUpdateMeshInPlace(next, prev), false);
});

test('canUpdateMeshInPlace is false when the group ranges change', () => {
    const prev = quadEnt();
    const next = quadEnt();
    next.groups[0].key = 'face:renamed';
    assert.equal(canUpdateMeshInPlace(next, prev), false);
});

test('canUpdateMeshInPlace is false when normals appear or disappear', () => {
    const prev = quadEnt();
    const next = quadEnt();
    next.normals = [
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
    ];
    assert.equal(canUpdateMeshInPlace(next, prev), false);
});

test('canUpdateMeshInPlace is false without a previous entity', () => {
    assert.equal(canUpdateMeshInPlace(quadEnt(), undefined), false);
});

test('meshLayout reads the binary mesh_meta counts when present', () => {
    const ent = {
        kind: 'Mesh',
        mesh_meta: {
            frame_id: 'box',
            vertex_count: 8,
            index_count: 12,
            has_normals: false,
            groups: [{ key: 'face:a', start: 0, count: 12, visible: true }],
        },
    };
    const layout = meshLayout(ent);
    assert.equal(layout.vertexCount, 8);
    assert.equal(layout.triangleCount, 12);
    assert.equal(layout.hasNormals, false);
    assert.equal(layout.groupSignature, JSON.stringify([['face:a', 0, 12]]));
});
