// Tanga — unit tests for the binary mesh-frame store/decoder (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    decodeMeshFrame,
    hasMeshFrame,
    peekMeshFrame,
    registerMeshFrameConsumer,
    removeMeshFrame,
    storeMeshFrame,
    takeMeshFrame,
} from '../../../py/pytanga/viz/templates/mesh-frames.js';
import { resolveMeshArrays } from '../../../py/pytanga/viz/templates/renderers/mesh-geometry.js';

// A frame produced by the Python encoder (`py/pytanga/viz/_mesh_wire.py`) for a
// 4-vertex quad with two 1-triangle groups (group index 0/1) and normals.
const PY_QUAD_FRAME_B64 =
    'VEdNAAEBAwIBBAAAAAIAAAB8AAAAAAAAAGJveAAAAAAAAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAIA/' +
    'AAAAAAAAAAAAAIA/AAAAAAAAAAABAAAAAgAAAAAAAAACAAAAAwAAAAAAAQAAAAAAAAAAAAAAgD8AAAAAAAAA' +
    'AAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8=';

function pythonFrame() {
    const binary = atob(PY_QUAD_FRAME_B64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

/** Encode a frame in JS (independent of the Python encoder). */
function encodeFrame({
    id = 'box',
    positions = [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    indices = [[0, 1, 2]],
    groupIndex = [0],
    normals = null,
    groupDtype = 2,
} = {}) {
    const idBytes = new TextEncoder().encode(id);
    const vertexCount = positions.length;
    const triangleCount = indices.length;
    const payloadLen = vertexCount * 12 + triangleCount * 12 + triangleCount * groupDtype
        + (normals ? vertexCount * 12 : 0);
    const buffer = new ArrayBuffer(25 + idBytes.length + payloadLen);
    const dv = new DataView(buffer);
    dv.setUint8(0, 0x54); dv.setUint8(1, 0x47); dv.setUint8(2, 0x4d); dv.setUint8(3, 0x00);
    dv.setUint8(4, 1);
    dv.setUint8(5, 1);
    dv.setUint8(6, idBytes.length);
    dv.setUint8(7, groupDtype);
    dv.setUint8(8, normals ? 1 : 0);
    dv.setUint32(9, vertexCount, true);
    dv.setUint32(13, triangleCount, true);
    dv.setBigUint64(17, BigInt(payloadLen), true);
    let offset = 25;
    new Uint8Array(buffer, offset, idBytes.length).set(idBytes);
    offset += idBytes.length;
    for (const p of positions) {
        dv.setFloat32(offset, p[0], true); offset += 4;
        dv.setFloat32(offset, p[1], true); offset += 4;
        dv.setFloat32(offset, p[2], true); offset += 4;
    }
    for (const tri of indices) {
        dv.setUint32(offset, tri[0], true); offset += 4;
        dv.setUint32(offset, tri[1], true); offset += 4;
        dv.setUint32(offset, tri[2], true); offset += 4;
    }
    for (const g of groupIndex) {
        if (groupDtype === 2) { dv.setUint16(offset, g < 0 ? 0xffff : g, true); offset += 2; }
        else { dv.setUint32(offset, g < 0 ? 0xffffffff : g, true); offset += 4; }
    }
    if (normals) {
        for (const n of normals) {
            dv.setFloat32(offset, n[0], true); offset += 4;
            dv.setFloat32(offset, n[1], true); offset += 4;
            dv.setFloat32(offset, n[2], true); offset += 4;
        }
    }
    return buffer;
}

test('decodeMeshFrame decodes a frame written by the Python encoder', () => {
    const frame = decodeMeshFrame(pythonFrame());
    assert.equal(frame.id, 'box');
    assert.equal(frame.vertexCount, 4);
    assert.equal(frame.triangleCount, 2);
    assert.equal(frame.positions.length, 12);
    assert.equal(frame.positions[3], 1); // second vertex x
    assert.equal(frame.indices.length, 6);
    assert.equal(frame.indices[0], 0);
    assert.equal(frame.indices[5], 3);
    assert.equal(frame.groupDtype, 2);
    assert.deepEqual(Array.from(frame.groupIndex), [0, 1]);
    assert.ok(frame.normals instanceof Float32Array);
    assert.equal(frame.normals[2], 1);
});

test('decodeMeshFrame round-trips a JS-encoded frame (u32 group index, ungrouped)', () => {
    const buffer = encodeFrame({
        id: 'solid',
        positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
        indices: [[0, 1, 2], [1, 3, 2]],
        groupIndex: [1, -1],
        groupDtype: 4,
    });
    const frame = decodeMeshFrame(buffer);
    assert.equal(frame.id, 'solid');
    assert.equal(frame.groupDtype, 4);
    assert.equal(frame.normals, null);
    assert.deepEqual(Array.from(frame.groupIndex), [1, 0xffffffff]);
    assert.equal(frame.triangleCount, 2);
});

test('decodeMeshFrame rejects bad magic, version and length', () => {
    const buffer = encodeFrame();
    const badMagic = buffer.slice(0);
    new DataView(badMagic).setUint8(0, 0x58);
    assert.throws(() => decodeMeshFrame(badMagic), /magic/);

    const badVersion = buffer.slice(0);
    new DataView(badVersion).setUint8(4, 9);
    assert.throws(() => decodeMeshFrame(badVersion), /version/);

    assert.throws(() => decodeMeshFrame(buffer.slice(0, buffer.byteLength - 2)), /length/);
});

test('store/peek/take/remove manage the pending mesh-frame store', () => {
    const frame = decodeMeshFrame(encodeFrame({ id: 'stored' }));
    assert.equal(hasMeshFrame('stored'), false);
    storeMeshFrame(frame);
    assert.equal(hasMeshFrame('stored'), true);
    assert.equal(peekMeshFrame('stored').id, 'stored');
    assert.equal(peekMeshFrame('stored').id, 'stored'); // peek does not consume
    assert.equal(takeMeshFrame('stored').id, 'stored');
    assert.equal(hasMeshFrame('stored'), false);

    storeMeshFrame(frame);
    removeMeshFrame('stored');
    assert.equal(hasMeshFrame('stored'), false);
});

test('registerMeshFrameConsumer fires once when the frame arrives', () => {
    const seen = [];
    registerMeshFrameConsumer('late', (frame) => seen.push(frame.id));
    assert.deepEqual(seen, []);
    storeMeshFrame(decodeMeshFrame(encodeFrame({ id: 'late' })));
    assert.deepEqual(seen, ['late']);
});

test('resolveMeshArrays hydrates from the frame when mesh_meta is present', () => {
    const ent = {
        kind: 'Mesh',
        mesh_meta: {
            frame_id: 'box',
            vertex_count: 3,
            index_count: 1,
            has_normals: false,
            groups: [{ key: 'face:a', start: 0, count: 1, visible: true }],
        },
    };
    const frame = decodeMeshFrame(encodeFrame({ id: 'box' }));
    const arrays = resolveMeshArrays(ent, frame);
    assert.equal(arrays.triangleCount, 1);
    assert.equal(arrays.vertexCount, 3);
    assert.deepEqual(arrays.groups, [
        { key: 'face:a', start: 0, count: 1, visible: true },
    ]);
    assert.equal(arrays.indices.length, 3);
});

test('resolveMeshArrays falls back to JSON arrays when the frame is missing', () => {
    const ent = {
        kind: 'Mesh',
        mesh_meta: {
            frame_id: 'box',
            vertex_count: 3,
            index_count: 1,
            has_normals: false,
            groups: [{ key: 'face:a', start: 0, count: 1, visible: true }],
        },
        positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
        indices: [[0, 1, 2]],
    };
    const arrays = resolveMeshArrays(ent, null);
    assert.equal(arrays.triangleCount, 1);
    assert.equal(arrays.vertexCount, 3);
    assert.equal(arrays.positions.length, 9);
});

test('resolveMeshArrays returns null when neither frame nor arrays are available', () => {
    const ent = {
        kind: 'Mesh',
        mesh_meta: {
            frame_id: 'box',
            vertex_count: 3,
            index_count: 1,
            has_normals: false,
            groups: [],
        },
    };
    assert.equal(resolveMeshArrays(ent, null), null);
});

test('resolveMeshArrays uses JSON arrays for an entity without mesh_meta', () => {
    const ent = {
        kind: 'Mesh',
        positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
        indices: [[0, 1, 2]],
        groups: [{ key: 'g', start: 0, count: 1, visible: true }],
    };
    const arrays = resolveMeshArrays(ent, null);
    assert.equal(arrays.triangleCount, 1);
});
