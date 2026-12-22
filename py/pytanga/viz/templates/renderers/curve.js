// Curve renderer — draws each path (a list of 3D points) as a fat polyline.
import * as THREE from 'three';
import {
    makeFatLine,
    styleParam,
    parseColor,
    tagEntity,
    applyStyleUpdate,
    contentChanged,
} from './utils.js';
import { applyEntityGroupStyles, groupKeysOf } from './group-style.js';
import { applyDepthBiasAndOrder } from './transparency.js';

function _applyCurveRendering(group, ent) {
    applyDepthBiasAndOrder(group, {
        depthBias: styleParam(ent, 'depth_bias', null),
        renderOrder: styleParam(ent, 'render_order', null),
    });
}

export function createCurve(ent) {
    const color = parseColor(ent, '#44ff44');
    const opacity = styleParam(ent, 'opacity', 0.8);
    const thickness = styleParam(ent, 'thickness', 2.0);
    const group = new THREE.Group();
    const keys = groupKeysOf(ent);
    const paths = ent.paths || [];
    for (let i = 0; i < paths.length; i++) {
        const path = paths[i];
        if (!path || path.length < 2) continue;
        const points = path.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
        const line = makeFatLine(points, color, opacity, thickness);
        // Tag the child with its path key so picking and group styling can
        // address one path (index == path index, matching groupKeys).
        if (keys && keys[i] !== undefined) line.userData.groupKey = keys[i];
        group.add(line);
    }
    if (keys) group.userData.groupKeys = keys;
    tagEntity(group, ent);
    _applyCurveRendering(group, ent);
    if (ent.group_styles) applyEntityGroupStyles(group, ent.group_styles);
    return group;
}

export function updateCurve(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['paths', 'group_keys'])) return false;
    applyStyleUpdate(mesh, ent);
    _applyCurveRendering(mesh, ent);
    return true;
}
