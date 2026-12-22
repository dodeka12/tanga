// Mesh renderer — an indexed triangle BufferGeometry whose named triangle
// groups map onto three.js geometry groups (one material per group).
//
// `mesh.userData.groupKeys` / `groupRanges` (triangle units) are the
// sub-shape addressing the picking/group-style layers rely on.

import * as THREE from 'three';
import { makeMaterial, tagEntity, styleParam } from './utils.js';
import { canUpdateMeshInPlace, resolveMeshArrays } from './mesh-geometry.js';
import { peekMeshFrame, registerMeshFrameConsumer } from '../mesh-frames.js';
import { applyEntityGroupStyles } from './group-style.js';
import { applyDepthBiasAndOrder, applyTransparencyStrategy } from './transparency.js';

function _baseStyle(ent) {
    const color = styleParam(ent, 'color', '#9fb4cc');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const doubleSided = !!styleParam(ent, 'double_sided', false);
    const wireframe = !!styleParam(ent, 'wireframe', false);
    const shading = styleParam(ent, 'shading', 'smooth');
    return { color, opacity, doubleSided, wireframe, shading };
}

function _makeGroupMaterial(base) {
    const material = makeMaterial(base.color, base.opacity, base.doubleSided);
    material.wireframe = base.wireframe;
    material.flatShading = base.shading === 'flat';
    return material;
}

function _makeGroupMaterials(count, ent) {
    const base = _baseStyle(ent);
    const materials = [];
    for (let i = 0; i < count; i++) materials.push(_makeGroupMaterial(base));
    return materials;
}

function _materialsOf(mesh) {
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

// Resolve the entity's arrays from its binary frame (when `mesh_meta` is
// present) or the JSON array fallback.
function _arraysFor(ent) {
    const frameId = ent && ent.mesh_meta ? ent.mesh_meta.frame_id : null;
    const frame = frameId ? peekMeshFrame(frameId) : null;
    return resolveMeshArrays(ent, frame);
}

function _writeGeometry(geometry, arrays) {
    geometry.setAttribute('position', new THREE.BufferAttribute(arrays.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(arrays.indices, 1));
    if (arrays.normals) {
        geometry.setAttribute('normal', new THREE.BufferAttribute(arrays.normals, 3));
    } else {
        if (geometry.attributes.normal) geometry.deleteAttribute('normal');
        geometry.computeVertexNormals();
    }
    geometry.clearGroups();
    for (let gi = 0; gi < arrays.groups.length; gi++) {
        // addGroup takes index counts, the wire groups are in triangles.
        geometry.addGroup(arrays.groups[gi].start * 3, arrays.groups[gi].count * 3, gi);
    }
}

function _applyMaterialStyle(mesh, ent) {
    const base = _baseStyle(ent);
    const strategy = styleParam(ent, 'transparent_order', null);
    const depthBias = styleParam(ent, 'depth_bias', null);
    const renderOrder = styleParam(ent, 'render_order', null);
    for (const material of _materialsOf(mesh)) {
        if (!material) continue;
        if (material.color) material.color.set(base.color);
        material.opacity = base.opacity;
        material.wireframe = base.wireframe;
        material.flatShading = base.shading === 'flat';
        applyTransparencyStrategy(material, {
            strategy,
            doubleSided: base.doubleSided,
            opacity: base.opacity,
            sides: { front: THREE.FrontSide, double: THREE.DoubleSide },
        });
        material.needsUpdate = true;
    }
    applyDepthBiasAndOrder(mesh, { depthBias, renderOrder });
}

export function createMesh(ent) {
    const arrays = _arraysFor(ent);
    const metaGroups = (ent.mesh_meta && ent.mesh_meta.groups) || [];
    const groups = arrays
        ? arrays.groups
        : metaGroups.map((g) => ({
            key: g.key,
            start: g.start,
            count: g.count,
            visible: g.visible !== false,
        }));
    const geometry = new THREE.BufferGeometry();
    if (arrays) _writeGeometry(geometry, arrays);
    const materials = _makeGroupMaterials(Math.max(1, groups.length), ent);
    const mesh = new THREE.Mesh(
        geometry,
        materials.length === 1 ? materials[0] : materials,
    );
    mesh.userData.groupKeys = groups.map((g) => g.key);
    mesh.userData.groupRanges = groups.map((g) => ({ ...g }));
    if (!arrays) {
        // Neither the binary frame nor the JSON arrays were available yet:
        // hydrate when the frame lands (a wire-order race).
        const frameId = ent.mesh_meta && ent.mesh_meta.frame_id;
        if (frameId) {
            registerMeshFrameConsumer(frameId, (frame) => {
                const resolved = resolveMeshArrays(ent, frame);
                if (resolved) _writeGeometry(geometry, resolved);
            });
        }
    }
    tagEntity(mesh, ent);
    mesh.userData.groupStyles = {};
    mesh.userData.groupStyleStates = {};
    _applyMaterialStyle(mesh, ent);
    if (ent.group_styles) applyEntityGroupStyles(mesh, ent.group_styles);
    return mesh;
}

export function updateMesh(mesh, ent, prev) {
    if (!canUpdateMeshInPlace(ent, prev)) return false;
    const arrays = _arraysFor(ent);
    if (!arrays) return false;
    const geometry = mesh.geometry;

    geometry.attributes.position.array.set(arrays.positions);
    geometry.attributes.position.needsUpdate = true;
    geometry.index.array.set(arrays.indices);
    geometry.index.needsUpdate = true;
    if (arrays.normals) {
        if (geometry.attributes.normal) {
            geometry.attributes.normal.array.set(arrays.normals);
            geometry.attributes.normal.needsUpdate = true;
        } else {
            geometry.setAttribute('normal', new THREE.BufferAttribute(arrays.normals, 3));
        }
    } else {
        geometry.computeVertexNormals();
    }

    geometry.clearGroups();
    for (let gi = 0; gi < arrays.groups.length; gi++) {
        geometry.addGroup(arrays.groups[gi].start * 3, arrays.groups[gi].count * 3, gi);
    }
    mesh.userData.groupKeys = arrays.groups.map((g) => g.key);
    mesh.userData.groupRanges = arrays.groups.map((g) => ({ ...g }));

    _applyMaterialStyle(mesh, ent);
    const overrides = mesh.userData.groupStyles;
    if (overrides && Object.keys(overrides).length) {
        applyEntityGroupStyles(mesh, { ...overrides });
    }
    return true;
}
