// Tanga Viewer — pending binary mesh-frame store.
//
// Large Meshes arrive as raw binary WebSocket frames (see
// `py/pytanga/viz/_mesh_wire.py`).  The viewer decodes them into
// `{ id, vertexCount, triangleCount, positions, indices, groupIndex, normals }`
// and stores them here until the matching Mesh entity is built; `mesh.js`
// claims the frame via `peekMeshFrame(ent.mesh_meta.frame_id)` (or the JSON
// arrays are used as the fallback when no frame arrives).

const _pendingMeshFrames = new Map();
// frame id → list of one-shot consumers invoked when the frame arrives (the
// Mesh entity was built before its frame — a wire-order race).
const _pendingMeshConsumers = new Map();

export function storeMeshFrame(frame) {
    _pendingMeshFrames.set(frame.id, frame);
    const consumers = _pendingMeshConsumers.get(frame.id);
    if (consumers) {
        _pendingMeshConsumers.delete(frame.id);
        for (const consume of consumers) consume(frame);
    }
}

export function hasMeshFrame(id) {
    return _pendingMeshFrames.has(id);
}

export function peekMeshFrame(id) {
    return _pendingMeshFrames.get(id);
}

export function takeMeshFrame(id) {
    const frame = _pendingMeshFrames.get(id);
    if (frame !== undefined) _pendingMeshFrames.delete(id);
    return frame;
}

export function removeMeshFrame(id) {
    _pendingMeshFrames.delete(id);
    _pendingMeshConsumers.delete(id);
}

// Register a one-shot consumer invoked when the frame with `id` arrives.
export function registerMeshFrameConsumer(id, consume) {
    if (!_pendingMeshConsumers.has(id)) _pendingMeshConsumers.set(id, []);
    _pendingMeshConsumers.get(id).push(consume);
}

const MESH_HEADER_END = 25;

function _copyFloat32(buffer, offset, count) {
    const out = new Float32Array(count);
    const dv = new DataView(buffer, offset, count * 4);
    for (let i = 0; i < count; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
}

function _copyUint32(buffer, offset, count) {
    const out = new Uint32Array(count);
    const dv = new DataView(buffer, offset, count * 4);
    for (let i = 0; i < count; i++) out[i] = dv.getUint32(i * 4, true);
    return out;
}

function _copyUint16(buffer, offset, count) {
    const out = new Uint16Array(count);
    const dv = new DataView(buffer, offset, count * 2);
    for (let i = 0; i < count; i++) out[i] = dv.getUint16(i * 2, true);
    return out;
}

// Little-endian header after the 4-byte magic `"TGM\0"`:
//   version u8, type u8, idLen u8, groupDtype u8, hasNormals u8,
//   vertexCount u32, triangleCount u32, payloadLen u64 — then the id bytes,
//   then the payload (float32 positions, uint32 indices, per-triangle group
//   index, optional float32 normals).  The payload is copied element-wise so
//   an unaligned id length cannot break the typed-array views.
export function decodeMeshFrame(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length < MESH_HEADER_END) throw new Error('mesh frame too short');
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== 'TGM\x00') throw new Error('bad mesh frame magic');
    const dv = new DataView(buffer);
    const version = dv.getUint8(4);
    if (version !== 1) throw new Error('unsupported mesh frame version');
    const type = dv.getUint8(5);
    if (type !== 1) throw new Error('unexpected mesh frame type');
    const idLen = dv.getUint8(6);
    const groupDtype = dv.getUint8(7);
    if (groupDtype !== 2 && groupDtype !== 4) {
        throw new Error('unsupported mesh group index dtype');
    }
    const hasNormals = dv.getUint8(8) === 1;
    const vertexCount = dv.getUint32(9, true);
    const triangleCount = dv.getUint32(13, true);
    const payloadLen = Number(dv.getBigUint64(17, true));
    const id = new TextDecoder().decode(new Uint8Array(buffer, MESH_HEADER_END, idLen));
    const start = MESH_HEADER_END + idLen;
    if (bytes.length - start !== payloadLen) {
        throw new Error('mesh frame payload length mismatch');
    }
    const posBytes = 12 * vertexCount;
    const idxBytes = 12 * triangleCount;
    const grpBytes = groupDtype * triangleCount;
    const positions = _copyFloat32(buffer, start, 3 * vertexCount);
    const indices = _copyUint32(buffer, start + posBytes, 3 * triangleCount);
    const groupIndex = groupDtype === 2
        ? _copyUint16(buffer, start + posBytes + idxBytes, triangleCount)
        : _copyUint32(buffer, start + posBytes + idxBytes, triangleCount);
    const normals = hasNormals
        ? _copyFloat32(buffer, start + posBytes + idxBytes + grpBytes, 3 * vertexCount)
        : null;
    return {
        id,
        vertexCount,
        triangleCount,
        positions,
        indices,
        groupIndex,
        groupDtype,
        normals,
    };
}
