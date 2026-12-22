// Tanga — unit tests for the pure per-group style override helpers (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    applyEntityGroupStyles,
    applyGroupStyle,
    createGroupStyleState,
    groupKeysOf,
    parseGroupHexColor,
    writeColor,
} from '../../../py/pytanga/viz/templates/renderers/group-style.js';

function fakeMaterial(color = '#9fb4cc', opacity = 1) {
    return {
        color: { ...parseGroupHexColor(color) },
        emissive: { r: 0, g: 0, b: 0 },
        opacity,
        transparent: false,
        depthWrite: true,
        needsUpdate: false,
    };
}

function fakeMesh() {
    return {
        userData: {
            kind: 'Mesh',
            groupKeys: ['face:-z', 'face:+z'],
            groupRanges: [
                { key: 'face:-z', start: 0, count: 2, visible: true },
                { key: 'face:+z', start: 2, count: 2, visible: true },
            ],
            data: { style: { color: '#9fb4cc', opacity: 1 } },
        },
        geometry: {
            groups: [
                { start: 0, count: 6, materialIndex: 0 },
                { start: 6, count: 6, materialIndex: 1 },
            ],
        },
        material: [fakeMaterial(), fakeMaterial()],
    };
}

test('parseGroupHexColor handles #rgb and #rrggbb and rejects garbage', () => {
    assert.deepEqual(parseGroupHexColor('#fff'), { r: 1, g: 1, b: 1 });
    const red = parseGroupHexColor('#ff0000');
    assert.equal(red.r, 1);
    assert.equal(red.g, 0);
    assert.equal(parseGroupHexColor('nope'), null);
    assert.equal(parseGroupHexColor(42), null);
});

test('writeColor prefers set() and falls back to r/g/b assignment', () => {
    const setCalls = [];
    const withSet = { set(value) { setCalls.push(value); } };
    writeColor(withSet, '#112233');
    assert.deepEqual(setCalls, ['#112233']);

    const plain = { r: 0, g: 0, b: 0 };
    writeColor(plain, '#00ff00');
    assert.deepEqual(plain, { r: 0, g: 1, b: 0 });
});

test('applyGroupStyle overrides and restores a material', () => {
    const material = fakeMaterial();
    const state = createGroupStyleState({
        key: 'g',
        material,
        base: { color: '#9fb4cc', opacity: 1, emissive: null },
    });
    applyGroupStyle(state, { color: '#ff8844' });
    assert.deepEqual(material.color, parseGroupHexColor('#ff8844'));

    applyGroupStyle(state, null);
    assert.deepEqual(material.color, parseGroupHexColor('#9fb4cc'));
});

test('opacity override follows the transparent/depthWrite contract', () => {
    const material = fakeMaterial();
    const state = createGroupStyleState({
        key: 'g',
        material,
        base: { color: '#9fb4cc', opacity: 1, emissive: null },
    });
    applyGroupStyle(state, { opacity: 0.35 });
    assert.equal(material.opacity, 0.35);
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);

    applyGroupStyle(state, null);
    assert.equal(material.opacity, 1);
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
});

test('emissive override writes the material emissive colour', () => {
    const material = fakeMaterial();
    const state = createGroupStyleState({
        key: 'g',
        material,
        base: { color: '#9fb4cc', opacity: 1, emissive: null },
    });
    applyGroupStyle(state, { emissive: '#ffff00' });
    assert.deepEqual(material.emissive, { r: 1, g: 1, b: 0 });
});

test('applyEntityGroupStyles recolours one group and leaves the rest alone', () => {
    const mesh = fakeMesh();
    applyEntityGroupStyles(mesh, { 'face:+z': { color: '#ff8844' } });
    assert.deepEqual(mesh.material[1].color, parseGroupHexColor('#ff8844'));
    assert.deepEqual(mesh.material[0].color, parseGroupHexColor('#9fb4cc'));
    assert.deepEqual(mesh.userData.groupStyles, {
        'face:+z': { color: '#ff8844' },
    });
});

test('clearing a group override restores the base material', () => {
    const mesh = fakeMesh();
    const patch = { 'face:+z': { color: '#ff8844', opacity: 0.5 } };
    applyEntityGroupStyles(mesh, patch);
    applyEntityGroupStyles(mesh, { 'face:+z': null });
    assert.deepEqual(mesh.material[1].color, parseGroupHexColor('#9fb4cc'));
    assert.equal(mesh.material[1].opacity, 1);
    assert.equal(mesh.material[1].transparent, false);
    assert.deepEqual(mesh.userData.groupStyles, {});
});

test('visible=false empties the geometry group and visible=true restores it', () => {
    const mesh = fakeMesh();
    applyEntityGroupStyles(mesh, { 'face:+z': { visible: false } });
    assert.equal(mesh.geometry.groups[1].count, 0);
    assert.equal(mesh.geometry.groups[0].count, 6);

    applyEntityGroupStyles(mesh, { 'face:+z': { visible: true } });
    assert.equal(mesh.geometry.groups[1].count, 6);
});

test('a null field inside a patch clears only that field', () => {
    const mesh = fakeMesh();
    applyEntityGroupStyles(mesh, { 'face:+z': { color: '#ff8844', opacity: 0.5 } });
    applyEntityGroupStyles(mesh, { 'face:+z': { color: null } });
    assert.deepEqual(mesh.material[1].color, parseGroupHexColor('#9fb4cc'));
    assert.equal(mesh.material[1].opacity, 0.5);
    assert.deepEqual(mesh.userData.groupStyles, { 'face:+z': { opacity: 0.5 } });
});

test('an unknown group key is ignored', () => {
    const mesh = fakeMesh();
    applyEntityGroupStyles(mesh, { 'face:nope': { color: '#ff0000' } });
    assert.deepEqual(mesh.material[0].color, parseGroupHexColor('#9fb4cc'));
    assert.deepEqual(mesh.userData.groupStyles, {});
});

test('curve-like children are addressed by their groupKey', () => {
    const root = {
        userData: {
            kind: 'Curve',
            groupKeys: ['edge:0', 'edge:1'],
            data: { style: { color: '#44ff44', opacity: 0.8 } },
        },
        children: [
            { userData: { groupKey: 'edge:0' }, material: fakeMaterial('#44ff44', 0.8) },
            { userData: { groupKey: 'edge:1' }, material: fakeMaterial('#44ff44', 0.8) },
        ],
    };
    applyEntityGroupStyles(root, { 'edge:1': { color: '#ff0000', visible: false } });
    assert.deepEqual(root.children[1].material.color, parseGroupHexColor('#ff0000'));
    assert.equal(root.children[1].visible, false);
    assert.notEqual(root.children[0].visible, false);

    applyEntityGroupStyles(root, { 'edge:1': null });
    assert.equal(root.children[1].visible, true);
    assert.deepEqual(root.children[1].material.color, parseGroupHexColor('#44ff44'));
});


test('groupKeysOf returns the entity group keys in path/point order', () => {
    assert.deepEqual(groupKeysOf({ group_keys: ['edge:0', 'edge:1'] }), ['edge:0', 'edge:1']);
    assert.equal(groupKeysOf({}), null);
    assert.equal(groupKeysOf({ group_keys: null }), null);
});

test('groupKeysOf returns a copy so renderer tagging cannot mutate the entity', () => {
    const ent = { group_keys: ['edge:0'] };
    const keys = groupKeysOf(ent);
    keys.push('edge:1');
    assert.deepEqual(ent.group_keys, ['edge:0']);
});
