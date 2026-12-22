// Tanga — unit tests for the pure transparency / polygon-offset helpers.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    SIDE_DOUBLE,
    SIDE_FRONT,
    applyDepthBias,
    applyDepthBiasAndOrder,
    applyTransparencyStrategy,
    opacityFlags,
} from '../../../py/pytanga/viz/templates/renderers/transparency.js';

function fakeMaterial() {
    return {
        side: SIDE_FRONT,
        transparent: false,
        depthWrite: true,
        alphaHash: false,
        polygonOffset: false,
        polygonOffsetFactor: 0,
        polygonOffsetUnits: 0,
        needsUpdate: false,
    };
}

test('opacityFlags: full opacity is opaque, any transparency disables depth write', () => {
    assert.deepEqual(opacityFlags(1), { transparent: false, depthWrite: true });
    assert.deepEqual(opacityFlags(0.35), { transparent: true, depthWrite: false });
    assert.deepEqual(opacityFlags(0.5), { transparent: true, depthWrite: false });
});

test('opacityFlags: an alpha texture stays transparent at full opacity', () => {
    assert.deepEqual(opacityFlags(1, { alphaTexture: true }), {
        transparent: true,
        depthWrite: false,
    });
});

test('opaque double_sided mesh keeps the base contract and sets DoubleSide', () => {
    const material = fakeMaterial();
    applyTransparencyStrategy(material, { doubleSided: true, opacity: 1 });
    assert.equal(material.side, SIDE_DOUBLE);
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    assert.equal(material.alphaHash, false);
});

test('back_to_front transparent solid disables depth write', () => {
    const material = fakeMaterial();
    applyTransparencyStrategy(material, {
        strategy: 'back_to_front',
        doubleSided: true,
        opacity: 0.35,
        sides: { front: SIDE_FRONT, double: SIDE_DOUBLE },
    });
    assert.equal(material.side, SIDE_DOUBLE);
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);
    assert.equal(material.alphaHash, false);
});

test('alpha_hash transparent solid enables alphaHash with transparent', () => {
    const material = fakeMaterial();
    applyTransparencyStrategy(material, {
        strategy: 'alpha_hash',
        doubleSided: true,
        opacity: 0.35,
    });
    assert.equal(material.transparent, true);
    assert.equal(material.alphaHash, true);
    assert.equal(material.depthWrite, false);
});

test('render_order strategy keeps the ordinary opacity contract', () => {
    const material = fakeMaterial();
    applyTransparencyStrategy(material, { strategy: 'render_order', opacity: 0.5 });
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);
    assert.equal(material.alphaHash, false);
});

test('clearing the strategy restores the opaque material', () => {
    const material = fakeMaterial();
    applyTransparencyStrategy(material, { strategy: 'alpha_hash', opacity: 0.35 });
    applyTransparencyStrategy(material, { strategy: null, opacity: 1 });
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    assert.equal(material.alphaHash, false);
});

test('applyDepthBias sets polygon offset from the factor and clears it', () => {
    const material = fakeMaterial();
    applyDepthBias(material, -1.5);
    assert.equal(material.polygonOffset, true);
    assert.equal(material.polygonOffsetFactor, -1.5);
    assert.equal(material.polygonOffsetUnits, -1.5);

    applyDepthBias(material, null);
    assert.equal(material.polygonOffset, false);
    assert.equal(material.polygonOffsetFactor, 0);
    assert.equal(material.polygonOffsetUnits, 0);
});

test('a Curve depth_bias sets polygon offset on every path material', () => {
    const group = {
        children: [
            { material: fakeMaterial() },
            { material: fakeMaterial() },
        ],
    };
    applyDepthBiasAndOrder(group, { depthBias: -2, renderOrder: 4 });
    for (const child of group.children) {
        assert.equal(child.material.polygonOffset, true);
        assert.equal(child.material.polygonOffsetFactor, -2);
        assert.equal(child.renderOrder, 4);
    }
});

test('a Mesh honours render_order and depth_bias on itself', () => {
    const mesh = { material: [fakeMaterial(), fakeMaterial()] };
    applyDepthBiasAndOrder(mesh, { depthBias: -1, renderOrder: 2 });
    assert.equal(mesh.renderOrder, 2);
    for (const material of mesh.material) {
        assert.equal(material.polygonOffset, true);
        assert.equal(material.polygonOffsetFactor, -1);
    }
});
