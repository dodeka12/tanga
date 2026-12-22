// Tanga — unit tests for the pure orthographic 3D camera helpers.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    isOrthographic3dConfig,
    ortho3dFrustum,
} from '../../../py/pytanga/viz/templates/camera-fit.js';

test('ortho3dFrustum builds a height-driven, aspect-scaled frustum', () => {
    assert.deepEqual(ortho3dFrustum(10, 2), {
        left: -10,
        right: 10,
        top: 5,
        bottom: -5,
    });
});

test('ortho3dFrustum falls back for degenerate height/aspect', () => {
    assert.deepEqual(ortho3dFrustum(0, NaN), {
        left: -5,
        right: 5,
        top: 5,
        bottom: -5,
    });
    assert.deepEqual(ortho3dFrustum(-4, 0), {
        left: -5,
        right: 5,
        top: 5,
        bottom: -5,
    });
});

test('isOrthographic3dConfig detects the orthographic 3D projection', () => {
    assert.equal(isOrthographic3dConfig({ type: '3d', projection: 'orthographic' }), true);
    assert.equal(isOrthographic3dConfig({ type: '3d', projection: 'perspective' }), false);
    assert.equal(isOrthographic3dConfig({ type: '3d' }), false);
    assert.equal(isOrthographic3dConfig({ type: '2d', projection: 'orthographic' }), false);
    assert.equal(isOrthographic3dConfig(null), false);
});
