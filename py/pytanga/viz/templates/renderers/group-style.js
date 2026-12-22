// Tanga Viewer — Pure per-group style override state machine (no THREE/DOM).
//
// `applyEntityGroupStyles(root, styles)` applies a `group_style_update` payload
// to an entity that carries `userData.groupKeys`:
//   - Mesh: one material per group (geometry group index == group index);
//     `visible: false` sets the geometry group's count to 0 (hidden and
//     un-raycastable in three.js) and restores the range on `visible: true`.
//   - Curve / PointSet: one child per group (tagged `userData.groupKey`);
//     `visible: false` hides the child.
// A `null` style clears the group's override and restores the base style.

import { opacityFlags } from './transparency.js';

const GROUP_HEX3_RE = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const GROUP_HEX6_RE = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/**
 * Parse a `#rgb` / `#rrggbb` CSS colour into `{r, g, b}` (0..1), or null.
 *
 * @param {unknown} value
 * @returns {{r: number, g: number, b: number}|null}
 */
export function parseGroupHexColor(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    let m = GROUP_HEX6_RE.exec(text);
    if (m) {
        return {
            r: parseInt(m[1], 16) / 255,
            g: parseInt(m[2], 16) / 255,
            b: parseInt(m[3], 16) / 255,
        };
    }
    m = GROUP_HEX3_RE.exec(text);
    if (m) {
        return {
            r: parseInt(m[1], 16) / 15,
            g: parseInt(m[2], 16) / 15,
            b: parseInt(m[3], 16) / 15,
        };
    }
    return null;
}

/**
 * Write a colour value into a THREE.Color-like target.
 *
 * Prefers `target.set(value)` (THREE.Color handles CSS strings and Colors);
 * falls back to assigning `r`/`g`/`b` for plain-object targets in tests.
 *
 * @param {object|null} target
 * @param {unknown} value
 */
export function writeColor(target, value) {
    if (!target) return;
    if (typeof target.set === 'function') {
        target.set(value);
        return;
    }
    if (value && typeof value === 'object' && typeof value.r === 'number') {
        target.r = value.r;
        target.g = value.g;
        target.b = value.b;
        return;
    }
    const rgb = parseGroupHexColor(value);
    if (rgb) {
        target.r = rgb.r;
        target.g = rgb.g;
        target.b = rgb.b;
    }
}

/**
 * Create the override state for one group.
 *
 * @param {{key: string, material: object|null, base: object,
 *          setVisible: (visible: boolean) => void}} spec
 * @returns {object}
 */
export function createGroupStyleState({ key, material, base, setVisible }) {
    return {
        key,
        material: material || null,
        setVisible: typeof setVisible === 'function' ? setVisible : () => {},
        base: {
            color: base ? base.color : null,
            opacity: base && typeof base.opacity === 'number' ? base.opacity : 1,
            emissive: base ? base.emissive : null,
            visible: true,
        },
        override: null,
    };
}

/**
 * Apply *patch* (merged override or null to clear) to a group style state.
 *
 * @param {object} state - State from {@link createGroupStyleState}.
 * @param {object|null} patch - Override fields or null to clear.
 */
export function applyGroupStyle(state, patch) {
    state.override = patch ? { ...patch } : null;
    const effective = { ...state.base, ...(state.override || {}) };
    const material = state.material;
    if (material) {
        if (effective.color != null && material.color) {
            writeColor(material.color, effective.color);
        }
        if (effective.emissive != null && material.emissive) {
            writeColor(material.emissive, effective.emissive);
        }
        if (typeof material.opacity === 'number') {
            const opacity = typeof effective.opacity === 'number'
                ? effective.opacity
                : state.base.opacity;
            const alphaTex = !!(material.userData && material.userData._alphaTexture);
            const flags = opacityFlags(opacity, { alphaTexture: alphaTex });
            material.opacity = opacity;
            material.transparent = flags.transparent;
            material.depthWrite = flags.depthWrite;
            if (material.needsUpdate !== undefined) material.needsUpdate = true;
        }
    }
    state.setVisible(effective.visible !== false);
}

/**
 * Return an entity's per-child group keys in child order, or null when the
 * entity is ungrouped.  Shared by the Curve / PointSet renderers, which tag the
 * child at each index with its key and record the same list on the root.
 *
 * @param {object} ent
 * @returns {string[]|null}
 */
export function groupKeysOf(ent) {
    if (!ent || !Array.isArray(ent.group_keys)) return null;
    return ent.group_keys.slice();
}

/** Merge a patch into the current override (null deletes the entry). */
function mergeOverride(current, patch) {
    if (patch === null || patch === undefined) return null;
    const next = { ...(current || {}) };
    for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined) delete next[key];
        else next[key] = value;
    }
    return Object.keys(next).length ? next : null;
}

/** Read the entity's base style (color/opacity/emissive). */
function baseStyleOf(root) {
    const data = (root.userData && root.userData.data) || {};
    const style = data.style || {};
    const opacity = typeof style.opacity === 'number'
        ? style.opacity
        : (typeof data.opacity === 'number' ? data.opacity : 1);
    return {
        color: style.color ?? data.color ?? null,
        opacity,
        emissive: style.emissive ?? null,
    };
}

/** Resolve the material that renders group *gi* (Mesh) or child *gi*. */
function groupMaterial(root, key, gi) {
    if (Array.isArray(root.material)) return root.material[gi] ?? root.material[0] ?? null;
    if (root.material) return root.material;
    const children = root.children || [];
    const child = children.find((c) => c.userData && c.userData.groupKey === key)
        || children[gi];
    return child ? child.material : null;
}

/** Build the show/hide callback for group *gi* of *root*. */
function groupVisibility(root, key, gi) {
    const isMesh = !!(root.userData && root.userData.kind === 'Mesh');
    if (isMesh) {
        return (visible) => {
            const groups = root.geometry && root.geometry.groups;
            const group = groups && groups[gi];
            if (!group) return;
            const range = (root.userData.groupRanges || [])[gi];
            group.count = visible ? (range ? range.count * 3 : group.count) : 0;
        };
    }
    return (visible) => {
        const children = root.children || [];
        const child = children.find((c) => c.userData && c.userData.groupKey === key)
            || children[gi];
        if (child) child.visible = visible;
    };
}

/**
 * Apply a `group_style_update` payload (`{groupKey: styleObject | null}`) to an
 * entity root and record the merged overrides on `userData.groupStyles`.
 *
 * @param {object} root - Mesh / Curve / PointSet Object3D (or plain fake).
 * @param {object} styles - Group key → override dict (null clears).
 */
export function applyEntityGroupStyles(root, styles) {
    if (!root || !styles) return;
    const userData = root.userData || (root.userData = {});
    const keys = userData.groupKeys || [];
    const overrides = userData.groupStyles || (userData.groupStyles = {});
    const states = userData.groupStyleStates || (userData.groupStyleStates = {});
    const base = baseStyleOf(root);

    for (const [key, patch] of Object.entries(styles)) {
        const gi = keys.indexOf(key);
        if (gi < 0) continue;
        const merged = mergeOverride(overrides[key], patch);
        if (merged === null) delete overrides[key];
        else overrides[key] = merged;
        let state = states[key];
        if (!state) {
            state = createGroupStyleState({
                key,
                material: groupMaterial(root, key, gi),
                base,
                setVisible: groupVisibility(root, key, gi),
            });
            states[key] = state;
        }
        applyGroupStyle(state, merged);
    }
}
