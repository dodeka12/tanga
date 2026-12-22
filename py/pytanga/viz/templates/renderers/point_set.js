// Point set renderer — draws each point as a small sphere in a group.
import * as THREE from 'three';
import { createPoint } from './point.js';
import { tagEntity, applyStyleUpdate, contentChanged } from './utils.js';
import { applyEntityGroupStyles, groupKeysOf } from './group-style.js';

export function createPointSet(ent) {
    const group = new THREE.Group();
    const keys = groupKeysOf(ent);
    const points = ent.points || [];
    for (let i = 0; i < points.length; i++) {
        const point = createPoint({
            position: points[i],
            color: ent.color,
            style: ent.style,
        });
        // The point renderer builds the marker at the origin (placement rides on
        // the node transform); a PointSet places each marker at its own point.
        point.position.set(points[i][0], points[i][1], points[i][2]);
        // Tag the marker with its point key (index == point index).
        if (keys && keys[i] !== undefined) point.userData.groupKey = keys[i];
        group.add(point);
    }
    if (keys) group.userData.groupKeys = keys;
    tagEntity(group, ent);
    if (ent.group_styles) applyEntityGroupStyles(group, ent.group_styles);
    return group;
}

export function updatePointSet(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['points', 'group_keys'])) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}
