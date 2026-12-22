// Tanga — unit tests for pure interaction hit resolution (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    collectHitList,
    hitPriority,
    hoverTransition,
    isHiddenGroupHit,
    isObjectVisible,
    matchTriggers,
    nextPickThroughIndex,
    normalToWorld,
    orderHitCandidates,
    resolveHitGroup,
    resolveHitTarget,
    worldNormalForHit,
} from '../../../py/pytanga/viz/templates/hit-resolution.js';

const cfg = (triggers) => ({ triggers });

const DRAG_LEFT = { event_type: 'drag', mouse_button: 'left' };
const DRAG_LEFT_CTRL = { event_type: 'drag', mouse_button: 'left', modifiers: ['ctrl'] };

// ── Pick precedence ──────────────────────────────────────────────

const candidatesFor = (entries) =>
    entries.map(([objectId, distance, screenSpace]) => ({
        objectId,
        intersect: { distance },
        screenSpace: !!screenSpace,
    }));

test('hitPriority defaults to 0 for missing or non-numeric configs', () => {
    assert.equal(hitPriority(null), 0);
    assert.equal(hitPriority({}), 0);
    assert.equal(hitPriority({ hit_priority: 'high' }), 0);
    assert.equal(hitPriority({ hit_priority: 10 }), 10);
});

test('orderHitCandidates puts a higher hit_priority first, however far it is', () => {
    const configs = new Map([
        ['body', cfg([DRAG_LEFT])],
        ['handle', { ...cfg([DRAG_LEFT]), hit_priority: 10 }],
    ]);
    const ordered = orderHitCandidates(candidatesFor([['body', 1], ['handle', 9]]), (id) =>
        configs.get(id) ?? null,
    );
    assert.deepEqual(
        ordered.map((c) => c.objectId),
        ['handle', 'body'],
    );
});

test('orderHitCandidates prefers a screen-space marker over a nearer body', () => {
    const configs = new Map([
        ['body', cfg([DRAG_LEFT])],
        ['marker', cfg([DRAG_LEFT])],
    ]);
    const ordered = orderHitCandidates(
        candidatesFor([['body', 1], ['marker', 5, true]]),
        (id) => configs.get(id) ?? null,
    );
    assert.deepEqual(
        ordered.map((c) => c.objectId),
        ['marker', 'body'],
    );
});

test('orderHitCandidates falls back to the nearest hit within the same tier', () => {
    const configs = new Map([
        ['far', cfg([DRAG_LEFT])],
        ['near', cfg([DRAG_LEFT])],
    ]);
    const ordered = orderHitCandidates(candidatesFor([['far', 7], ['near', 2]]), (id) =>
        configs.get(id) ?? null,
    );
    assert.deepEqual(
        ordered.map((c) => c.objectId),
        ['near', 'far'],
    );
});

test('orderHitCandidates keeps the input order for a full tie', () => {
    const configs = new Map([
        ['first', cfg([DRAG_LEFT])],
        ['second', cfg([DRAG_LEFT])],
    ]);
    const ordered = orderHitCandidates(candidatesFor([['first', 3], ['second', 3]]), (id) =>
        configs.get(id) ?? null,
    );
    assert.deepEqual(
        ordered.map((c) => c.objectId),
        ['first', 'second'],
    );
});

test('resolveHitTarget picks the priority-10 handle and falls through for unclaimed modifiers', () => {
    const configs = new Map([
        ['body', { ...cfg([DRAG_LEFT, DRAG_LEFT_CTRL]), hit_priority: 0 }],
        ['handle', { ...cfg([DRAG_LEFT]), hit_priority: 10 }],
    ]);
    const getConfig = (id) => configs.get(id) ?? null;
    const ordered = orderHitCandidates(candidatesFor([['body', 1], ['handle', 1.5]]), getConfig);

    // Plain drag: the handle wins although the body is nearer.
    assert.equal(
        resolveHitTarget(ordered, null, getConfig, 'drag', 'left', new Set()).objectId,
        'handle',
    );
    // ctrl+drag: the handle only declares a plain drag, so the body underneath wins.
    assert.equal(
        resolveHitTarget(ordered, null, getConfig, 'drag', 'left', new Set(['ctrl'])).objectId,
        'body',
    );
});


// ── Trigger matching and resolution ─────────────────────────────

test('matchTriggers requires an exact modifier match (empty = no modifiers)', () => {
    const config = cfg([DRAG_LEFT, DRAG_LEFT_CTRL]);
    assert.equal(matchTriggers(config, 'drag', 'left', new Set()).length, 1);
    assert.equal(matchTriggers(config, 'drag', 'left', new Set(['ctrl'])).length, 1);
    assert.equal(matchTriggers(config, 'drag', 'right', new Set(['ctrl'])).length, 0);
    assert.equal(matchTriggers(config, 'click', 'left', new Set()).length, 0);
    assert.deepEqual(matchTriggers(null, 'drag', 'left', new Set()), []);
});

test('a trigger without modifiers does not match a ctrl drag', () => {
    const config = cfg([DRAG_LEFT]);
    assert.equal(matchTriggers(config, 'drag', 'left', new Set()).length, 1);
    assert.equal(matchTriggers(config, 'drag', 'left', new Set(['ctrl'])).length, 0);
});

test('resolveHitTarget picks the nearest matching entity', () => {
    const getConfig = (id) => ({
        a: cfg([DRAG_LEFT]),
        b: cfg([DRAG_LEFT]),
        surface: cfg([DRAG_LEFT]),
    })[id];
    const candidates = [{ objectId: 'a', intersect: {} }, { objectId: 'b', intersect: {} }];
    const surface = { objectId: 'surface', intersect: {} };
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set()).objectId, 'a');
});

test('resolveHitTarget falls through to a farther matching entity', () => {
    const getConfig = (id) => ({
        a: cfg([]),
        b: cfg([DRAG_LEFT]),
        surface: cfg([DRAG_LEFT]),
    })[id];
    const candidates = [{ objectId: 'a', intersect: {} }, { objectId: 'b', intersect: {} }];
    const surface = { objectId: 'surface', intersect: {} };
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set()).objectId, 'b');
});

test('resolveHitTarget falls through to the surface when no entity matches', () => {
    const getConfig = (id) => ({ a: cfg([]), surface: cfg([DRAG_LEFT]) })[id];
    const candidates = [{ objectId: 'a', intersect: {} }];
    const surface = { objectId: 'surface', intersect: {} };
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set()).objectId, 'surface');
});

test('resolveHitTarget returns null when neither entity nor surface matches', () => {
    const getConfig = (id) => ({ a: cfg([]), surface: cfg([]) })[id];
    const candidates = [{ objectId: 'a', intersect: {} }];
    const surface = { objectId: 'surface', intersect: {} };
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set()), null);
});

test('resolveHitTarget lets ctrl+drag fall through to the surface when the entity only registers a plain drag', () => {
    const getConfig = (id) => ({ entity: cfg([DRAG_LEFT]), surface: cfg([DRAG_LEFT_CTRL]) })[id];
    const candidates = [{ objectId: 'entity', intersect: {} }];
    const surface = { objectId: 'surface', intersect: {} };
    // ctrl+drag: the entity's plain (no-modifier) drag does not match ctrl → surface wins.
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set(['ctrl'])).objectId, 'surface');
    // plain drag: the nearest entity wins.
    assert.equal(resolveHitTarget(candidates, surface, getConfig, 'drag', 'left', new Set()).objectId, 'entity');
});

// ── Group-aware candidates ───────────────────────────────────────

test('orderHitCandidates preserves groupId and triangleIndex', () => {
    const configs = new Map([
        ['body', cfg([DRAG_LEFT])],
        ['handle', { ...cfg([DRAG_LEFT]), hit_priority: 10 }],
    ]);
    const candidates = [
        { objectId: 'body', intersect: { distance: 1 }, screenSpace: false, groupId: 'face:+z', triangleIndex: 4 },
        { objectId: 'handle', intersect: { distance: 9 }, screenSpace: false, groupId: 'vertex:3', triangleIndex: null },
    ];
    const ordered = orderHitCandidates(candidates, (id) => configs.get(id) ?? null);
    assert.deepEqual(
        ordered.map((c) => [c.objectId, c.groupId, c.triangleIndex]),
        [
            ['handle', 'vertex:3', null],
            ['body', 'face:+z', 4],
        ],
    );
});

test('resolveHitTarget returns the chosen candidate with its group fields', () => {
    const getConfig = (id) => ({ box: cfg([DRAG_LEFT]) })[id];
    const candidates = [
        { objectId: 'box', intersect: {}, groupId: 'face:-x', triangleIndex: 7 },
    ];
    const hit = resolveHitTarget(candidates, null, getConfig, 'drag', 'left', new Set());
    assert.equal(hit.groupId, 'face:-x');
    assert.equal(hit.triangleIndex, 7);
});

// ── World-space normal, group resolution, hidden groups ──────────

// Column-major 4x4 for a +90 deg rotation about Z (x -> y).
const ROT_Z90 = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

test('normalToWorld rotates a local normal into world space', () => {
    const world = normalToWorld({ x: 1, y: 0, z: 0 }, ROT_Z90);
    assert.ok(Math.abs(world.x) < 1e-9);
    assert.ok(Math.abs(world.y - 1) < 1e-9);
    assert.ok(Math.abs(world.z) < 1e-9);
});

test('worldNormalForHit is world-space under an object rotation', () => {
    const intersect = {
        face: { normal: { x: 1, y: 0, z: 0 } },
        object: { matrixWorld: { elements: ROT_Z90 } },
    };
    const world = worldNormalForHit(intersect);
    assert.ok(Math.abs(world.y - 1) < 1e-9);
});

test('worldNormalForHit returns null for a non-surface hit', () => {
    assert.equal(worldNormalForHit({ face: null, object: {} }), null);
    assert.equal(worldNormalForHit({ object: {} }), null);
    assert.equal(worldNormalForHit(null), null);
});

test('resolveHitGroup reads a keyed child groupKey', () => {
    const root = { userData: { groupKeys: ['edge:0'] } };
    const intersect = {
        object: { userData: { groupKey: 'edge:0' } },
        faceIndex: undefined,
    };
    assert.deepEqual(resolveHitGroup(root, intersect), {
        groupId: 'edge:0',
        triangleIndex: null,
    });
});

test('resolveHitGroup maps a mesh triangle index to its group key', () => {
    const root = {
        userData: {
            groupKeys: ['face:-z', 'face:+z'],
            groupRanges: [
                { key: 'face:-z', start: 0, count: 2, visible: true },
                { key: 'face:+z', start: 2, count: 2, visible: true },
            ],
        },
    };
    const intersect = { object: { userData: {} }, faceIndex: 3 };
    assert.deepEqual(resolveHitGroup(root, intersect), {
        groupId: 'face:+z',
        triangleIndex: 3,
    });
    // A triangle outside every group has no group id.
    assert.deepEqual(resolveHitGroup(root, { object: { userData: {} }, faceIndex: 9 }), {
        groupId: null,
        triangleIndex: 9,
    });
});

test('isHiddenGroupHit skips a group whose geometry count is 0', () => {
    const root = {
        userData: {
            groupKeys: ['face:-z', 'face:+z'],
            groupRanges: [
                { key: 'face:-z', start: 0, count: 2, visible: true },
                { key: 'face:+z', start: 2, count: 2, visible: true },
            ],
        },
        geometry: {
            groups: [
                { start: 0, count: 6, materialIndex: 0 },
                { start: 6, count: 0, materialIndex: 1 },
            ],
        },
    };
    const hidden = { object: { userData: {}, visible: true }, faceIndex: 2 };
    const visibleHit = { object: { userData: {}, visible: true }, faceIndex: 0 };
    assert.equal(isHiddenGroupHit(root, hidden), true);
    assert.equal(isHiddenGroupHit(root, visibleHit), false);
});

test('isHiddenGroupHit skips an invisible object and its subtree', () => {
    const parent = { visible: false };
    const child = { visible: true, parent, userData: {} };
    assert.equal(isObjectVisible(child), false);
    assert.equal(isHiddenGroupHit({ userData: {} }, { object: child }), true);

    const shown = { visible: true, parent: { visible: true }, userData: {} };
    assert.equal(isObjectVisible(shown), true);
});

test('a keyed path hit reports that path group and a hidden path is skipped', () => {
    const root = { userData: { groupKeys: ['edge:0', 'edge:1'] } };
    const pathHit = {
        object: { userData: { groupKey: 'edge:1' }, visible: true },
    };
    assert.equal(resolveHitGroup(root, pathHit).groupId, 'edge:1');
    assert.equal(isHiddenGroupHit(root, pathHit), false);

    const hiddenPath = {
        object: { userData: { groupKey: 'edge:0' }, visible: false },
    };
    assert.equal(isHiddenGroupHit(root, hiddenPath), true);
});

// ── Hover transitions and select-through ─────────────────────────

test('hoverTransition emits enter once when entering a group', () => {
    const t = hoverTransition(null, { objectId: 'box', groupId: 'face:+z' });
    assert.deepEqual(t.enter, { objectId: 'box', groupId: 'face:+z' });
    assert.equal(t.leave, null);
});

test('hoverTransition is silent while the same group stays hovered', () => {
    const id = { objectId: 'box', groupId: 'face:+z' };
    const t = hoverTransition(id, id);
    assert.equal(t.enter, null);
    assert.equal(t.leave, null);
});

test('hoverTransition emits leave then enter on a group change', () => {
    const t = hoverTransition(
        { objectId: 'box', groupId: 'face:+z' },
        { objectId: 'box', groupId: 'face:-x' },
    );
    assert.deepEqual(t.leave, { objectId: 'box', groupId: 'face:+z' });
    assert.deepEqual(t.enter, { objectId: 'box', groupId: 'face:-x' });
});

test('hoverTransition emits leave only when the pointer leaves', () => {
    const t = hoverTransition({ objectId: 'box', groupId: 'face:+z' }, null);
    assert.deepEqual(t.leave, { objectId: 'box', groupId: 'face:+z' });
    assert.equal(t.enter, null);
    assert.equal(t.key, null);
});

test('collectHitList orders one object hits front-to-back', () => {
    const candidates = [
        { objectId: 'box', intersect: { distance: 5 }, groupId: 'face:-z' },
        { objectId: 'box', intersect: { distance: 1 }, groupId: 'face:+z' },
        { objectId: 'box', intersect: { distance: 3 }, groupId: 'face:+x' },
    ];
    const list = collectHitList(candidates);
    assert.deepEqual(
        list.map((c) => c.groupId),
        ['face:+z', 'face:+x', 'face:-z'],
    );
    // The input array is not mutated.
    assert.equal(candidates[0].groupId, 'face:-z');
});

test('nextPickThroughIndex starts at 0, steps forward and wraps', () => {
    assert.equal(nextPickThroughIndex(undefined, 3), 0);
    assert.equal(nextPickThroughIndex(0, 3), 1);
    assert.equal(nextPickThroughIndex(1, 3), 2);
    assert.equal(nextPickThroughIndex(2, 3), 0);
    assert.equal(nextPickThroughIndex(-1, 3), 0);
    assert.equal(nextPickThroughIndex(1, 0), 0);
});
