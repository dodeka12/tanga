// Tanga Viewer — Pure mesh-geometry helpers (no THREE / DOM).
//
// Shared by the Mesh renderer (`mesh.js`) and the Node unit tests.  Keeps the
// array layout, the per-group triangle ranges and the in-place-update decision
// testable without a WebGL / three.js runtime.
//
// Wire layout (JSON): `{positions: [[x,y,z]…], indices: [[a,b,c]…],
// groups: [{key, start, count, visible}], normals: [[x,y,z]…] | null}` where
// `start`/`count` are in **triangles** (the renderer converts them to
// index-count units for `BufferGeometry.addGroup`).

/**
 * Flatten an entity's vertex array into a `Float32Array`.
 *
 * @param {number[][]} triples
 * @returns {Float32Array}
 */
function flattenTriples(triples) {
    const out = new Float32Array((triples || []).length * 3);
    let i = 0;
    for (const p of triples || []) {
        out[i++] = p[0];
        out[i++] = p[1];
        out[i++] = p[2];
    }
    return out;
}

/**
 * Flatten an entity's triangle-index array into a `Uint32Array`.
 *
 * @param {number[][]} triples
 * @returns {Uint32Array}
 */
function flattenIndices(triples) {
    const out = new Uint32Array((triples || []).length * 3);
    let i = 0;
    for (const t of triples || []) {
        out[i++] = t[0];
        out[i++] = t[1];
        out[i++] = t[2];
    }
    return out;
}

/**
 * Normalise a wire group dict to a renderer group descriptor.
 *
 * @param {object} g
 * @returns {{key: string, start: number, count: number, visible: boolean}}
 */
function normalizeGroup(g) {
    return {
        key: g.key,
        start: g.start,
        count: g.count,
        visible: g.visible !== false,
    };
}

/**
 * Build the typed arrays and group descriptors for a Mesh entity.
 *
 * @param {object} ent - The entity JSON dict.
 * @returns {{positions: Float32Array, indices: Uint32Array,
 *            normals: Float32Array|null, groups: object[],
 *            vertexCount: number, triangleCount: number}}
 */
export function buildMeshArrays(ent) {
    const positions = flattenTriples(ent.positions);
    const indices = flattenIndices(ent.indices);
    const normals = ent.normals ? flattenTriples(ent.normals) : null;
    const groups = (ent.groups || []).map(normalizeGroup);
    return {
        positions,
        indices,
        normals,
        groups,
        vertexCount: positions.length / 3,
        triangleCount: indices.length / 3,
    };
}

/**
 * Return the group descriptor that contains triangle `triangleIndex`, or null
 * when the triangle is outside every group.
 *
 * @param {object[]} groupRanges
 * @param {number} triangleIndex
 * @returns {object|null}
 */
export function groupRangeForTriangle(groupRanges, triangleIndex) {
    if (!Array.isArray(groupRanges) || !Number.isInteger(triangleIndex)) return null;
    for (const g of groupRanges) {
        if (triangleIndex >= g.start && triangleIndex < g.start + g.count) return g;
    }
    return null;
}

/**
 * Return the vertex/triangle/group counts that define a Mesh's buffer layout.
 *
 * Reads the JSON arrays when present and the `mesh_meta` binary-frame summary
 * otherwise, so the in-place-update decision works for both wire paths.
 *
 * @param {object} ent
 * @returns {{vertexCount: number, triangleCount: number,
 *            groupSignature: string, hasNormals: boolean}}
 */
export function meshLayout(ent) {
    const meta = ent && ent.mesh_meta;
    if (meta) {
        const groups = meta.groups || [];
        return {
            vertexCount: meta.vertex_count || 0,
            triangleCount: meta.index_count || 0,
            groupSignature: JSON.stringify(groups.map((g) => [g.key, g.start, g.count])),
            hasNormals: !!meta.has_normals,
        };
    }
    const groups = (ent && ent.groups) || [];
    return {
        vertexCount: ((ent && ent.positions) || []).length,
        triangleCount: ((ent && ent.indices) || []).length,
        groupSignature: JSON.stringify(groups.map((g) => [g.key, g.start, g.count])),
        hasNormals: !!(ent && ent.normals),
    };
}

/**
 * Resolve the typed arrays for a Mesh entity.
 *
 * When the entity carries `mesh_meta` the arrays come from the decoded binary
 * frame (`frame` — see `mesh-frames.js`); if the frame has not arrived the
 * JSON arrays are used as the fallback, and `null` means neither source is
 * available.  An entity without `mesh_meta` uses its JSON arrays directly.
 *
 * @param {object} ent
 * @param {object|null} frame - A decoded mesh frame (or null).
 * @returns {{positions: Float32Array, indices: Uint32Array,
 *            normals: Float32Array|null, groups: object[],
 *            vertexCount: number, triangleCount: number}|null}
 */
export function resolveMeshArrays(ent, frame) {
    if (ent && ent.mesh_meta) {
        if (frame) {
            return {
                positions: frame.positions,
                indices: frame.indices,
                normals: frame.normals || null,
                groups: (ent.mesh_meta.groups || []).map(normalizeGroup),
                vertexCount: frame.vertexCount,
                triangleCount: frame.triangleCount,
            };
        }
        if (Array.isArray(ent.positions) && Array.isArray(ent.indices)) {
            return buildMeshArrays(ent);
        }
        return null;
    }
    return buildMeshArrays(ent);
}

/**
 * Decide whether `updateMesh` can rewrite the buffers in place.
 *
 * In-place updates are possible only when the vertex count, triangle count,
 * group ranges and normal presence all stayed the same; a mismatch means the
 * caller must rebuild the mesh.
 *
 * @param {object} ent - New entity dict.
 * @param {object|undefined|null} prev - Previously applied entity dict.
 * @returns {boolean}
 */
export function canUpdateMeshInPlace(ent, prev) {
    if (!prev) return false;
    const a = meshLayout(ent);
    const b = meshLayout(prev);
    return (
        a.vertexCount === b.vertexCount &&
        a.triangleCount === b.triangleCount &&
        a.groupSignature === b.groupSignature &&
        a.hasNormals === b.hasNormals
    );
}
