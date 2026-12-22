// Tanga Viewer — Pure transparency / polygon-offset helpers (no THREE/DOM).
//
// `opacityFlags` is the single opacity → `transparent`/`depthWrite` rule shared
// by `applyOpacityUpdate` (utils.js), the group-style overlay (group-style.js)
// and `applyTransparencyStrategy` — so no renderer can drift from the contract
// ("transparent below full opacity, depth write only at full opacity without an
// alpha texture").
//
// `applyTransparencyStrategy` applies the `MeshStyle.transparent_order` policy
// plus the sidedness to a material-like object:
//   - `alpha_hash`    — `alphaHash = true` (three.js order-independent hashed
//                       transparency) with `transparent = true`;
//   - `back_to_front` — `transparent = true`, `depthWrite = false` (relies on
//                       the renderer's back-to-front sorting of transparent
//                       objects);
//   - `render_order`  — explicit `renderOrder` (set from `render_order`); keeps
//                       the ordinary opacity contract;
//   - `null`          — the ordinary opacity contract (opaque meshes unchanged).

/** FrontSide numeric value (matches `THREE.FrontSide`). */
export const SIDE_FRONT = 0;
/** DoubleSide numeric value (matches `THREE.DoubleSide`). */
export const SIDE_DOUBLE = 2;

/**
 * The shared opacity → transparent/depthWrite rule.
 *
 * @param {number} opacity
 * @param {{alphaTexture?: boolean}} [options]
 * @returns {{transparent: boolean, depthWrite: boolean}}
 */
export function opacityFlags(opacity, options = {}) {
    const alphaTex = !!options.alphaTexture;
    return {
        transparent: opacity < 1.0 || alphaTex,
        depthWrite: opacity >= 0.99 && !alphaTex,
    };
}

/**
 * Apply the transparency strategy and sidedness to a material-like object.
 *
 * @param {object|null} material
 * @param {{strategy?: string|null, doubleSided?: boolean, opacity?: number,
 *          sides?: {front: number, double: number}}} [options]
 */
export function applyTransparencyStrategy(material, options = {}) {
    if (!material) return;
    const strategy = options.strategy ?? null;
    const doubleSided = !!options.doubleSided;
    const opacity = typeof options.opacity === 'number' ? options.opacity : 1;
    const sides = options.sides || { front: SIDE_FRONT, double: SIDE_DOUBLE };

    material.side = doubleSided ? sides.double : sides.front;
    const alphaTex = !!(material.userData && material.userData._alphaTexture);
    const flags = opacityFlags(opacity, { alphaTexture: alphaTex });
    material.transparent = flags.transparent;
    material.depthWrite = flags.depthWrite;
    material.alphaHash = strategy === 'alpha_hash';
    if (strategy === 'alpha_hash' || strategy === 'back_to_front') {
        material.transparent = true;
    }
    if (strategy === 'back_to_front') {
        material.depthWrite = false;
    }
    if (material.needsUpdate !== undefined) material.needsUpdate = true;
}

/**
 * Apply (or clear) a polygon offset from the style's `depth_bias` factor.
 *
 * @param {object|null} material
 * @param {number|null|undefined} depthBias
 */
export function applyDepthBias(material, depthBias) {
    if (!material) return;
    if (Array.isArray(material)) {
        for (const entry of material) applyDepthBias(entry, depthBias);
        return;
    }
    if (depthBias === null || depthBias === undefined) {
        material.polygonOffset = false;
        material.polygonOffsetFactor = 0;
        material.polygonOffsetUnits = 0;
    } else {
        material.polygonOffset = true;
        material.polygonOffsetFactor = depthBias;
        material.polygonOffsetUnits = depthBias;
    }
    if (material.needsUpdate !== undefined) material.needsUpdate = true;
}

/**
 * Apply the `depth_bias` and `render_order` style fields to a renderer root.
 *
 * A group with children (e.g. the Curve's per-path fat lines) applies the
 * fields to every child; a leaf object (Mesh) applies them to itself.
 *
 * @param {object|null} root
 * @param {{depthBias?: number|null, renderOrder?: number|null}} [options]
 */
export function applyDepthBiasAndOrder(root, options = {}) {
    if (!root) return;
    const depthBias = options.depthBias ?? null;
    const renderOrder = options.renderOrder ?? null;
    const applyTo = (object) => {
        if (!object) return;
        if (renderOrder !== null) object.renderOrder = renderOrder;
        if (object.material) applyDepthBias(object.material, depthBias);
    };
    const children = root.children || [];
    if (children.length > 0) {
        for (const child of children) applyTo(child);
    } else {
        applyTo(root);
    }
}
