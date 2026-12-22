// Tanga Interaction — Pointer event capture for interactive 3D objects.
//
// Responsibilities:
//   - Track which meshes are interactive (per their entity JSON "interaction" field)
//   - Raycaster on pointermove to detect hover + scroll targets
//   - Throttle events per (object_id, event_type) using config.throttle_ms
//   - Drag with setPointerCapture + OrbitControls conflict resolution
//   - Click / double-click detection (distance + time threshold)
//   - Scroll wheel capture (non-passive, only when hovering interactive object)
//   - Ray-plane intersection for drag: projects mouse ray onto depth plane
//   - Sends camera matrices with drag_start / click / dblclick / scroll events;
//     omits them from drag_move / drag_end (backend caches from drag_start)
//   - Construct JSON messages and send via WebSocket
//
// One `InteractionController` is created per rendered pane (`ThreeJsView`), so
// pointer state (camera, DOM element, controls, websocket, space dim, object
// registry, and drag/click/hover/throttle state) is independent for every pane
// in a split view.

import * as THREE from 'three';
import { screenWorldScale } from '../camera-fit.js';
import {
    matchTriggers,
    orderHitCandidates,
    resolveHitTarget,
    worldNormalForHit,
    resolveHitGroup,
    isHiddenGroupHit,
    isObjectVisible,
    hoverTransition,
    collectHitList,
    nextPickThroughIndex,
} from './hit-resolution.js';

// Double-click timeout (ms)
const DBLCLICK_TIMEOUT = 300;
// Click movement threshold (pixels)
const CLICK_THRESHOLD = 3;

export class InteractionController {
    constructor(camera, rendererDomElement, controls, websocket) {
        this.camera = camera;
        this.rendererDomElement = rendererDomElement;
        this.controls = controls;
        this.ws = websocket;

        // objectId → { mesh, config }
        this.interactiveObjects = new Map();
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.spaceDim = 3;  // set via setSpaceDim() from three-view.js

        // Per-pane interaction surface ({ id, point, normal, interaction }) and
        // a read-only flag that suppresses all interaction (surface + entities).
        this._surface = null;
        this._readOnly = false;

        // Throttling state: "objectId:eventType" → { lastSent, pendingTimer, pendingData }
        this._throttles = new Map();

        // Drag state: { objectId, button, modifiers, startPos, lastPos, pointerId,
        //   depth, viewDir, right, up, lastWorldPos }
        this._activeDrag = null;
        this._dragStarted = false;

        // Click detection state
        this._clickState = new Map();

        // Hover tracking and visual feedback
        this._hoveredObjectId = null;
        this._hoveredGroupId = null;
        this._hoveredKey = null;
        this._hoveredHit = null;
        this._hoverState = new Map();  // objectId → { originalEmissive, originalScale }

        // Pick-through stepping: objectId → last reported hit index.
        this._pickThroughIndex = new Map();

        // Scene-level cursor override (mode switches); null = none.
        this._sceneCursor = null;

        rendererDomElement.addEventListener('pointerdown', (e) => this._onPointerDown(e));
        rendererDomElement.addEventListener('pointermove', (e) => this._onPointerMove(e));
        rendererDomElement.addEventListener('pointerup', (e) => this._onPointerUp(e));
        rendererDomElement.addEventListener('lostpointercapture', () => this._onLostCapture());
        rendererDomElement.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
        rendererDomElement.addEventListener('dblclick', (e) => this._onDblClick(e));
        rendererDomElement.addEventListener('contextmenu', (e) => this._onContextMenu(e));
    }

    setSpaceDim(dim) {
        this.spaceDim = dim;
    }

    setCamera(camera) {
        this.camera = camera;
    }

    setWebSocket(websocket) {
        this.ws = websocket;
    }

    setSceneCursor(cursor) {
        this._sceneCursor = cursor || null;
        this.rendererDomElement.style.cursor = this._sceneCursor || '';
    }

    setSurface(surface) {
        this._surface = surface || null;
    }

    setReadOnly(readOnly) {
        this._readOnly = !!readOnly;
    }

    surfaceClaimsPointer(event) {
        // Does the pane's surface claim this pointer event for a drag?  A
        // surface registers its button/modifier combos via drag triggers; a
        // trigger without `mouse_button` matches any button, and its `modifiers`
        // must match the held modifiers exactly (empty = none).  Everything not
        // claimed here passes through to the pane's navigation (pan/rotate/zoom).
        const s = this._surface;
        if (!s || !s.interaction || !s.interaction.enabled) return false;
        const button = this._mouseButtonFromEvent(event);
        const modifiers = this._getActiveModifiers(event);
        return this._findMatchingTriggers(s.id, 'drag', button, modifiers).length > 0;
    }

    isDragActive() {
        return !!this._activeDrag;
    }

    registerInteractive(objectId, mesh, config) {
        if (!config || !config.enabled) return;
        this.interactiveObjects.set(objectId, { mesh, config });
    }

    unregisterInteractive(objectId) {
        if (this._hoveredObjectId === objectId) {
            // Reset hover before dropping the object so a leaked hover does not
            // leave scaled state stored (and later captured as the "original").
            const obj = this.interactiveObjects.get(objectId);
            if (obj && obj.mesh) this._resetHover(obj.mesh);
            this._hoveredObjectId = null;
            this._hoveredGroupId = null;
            this._hoveredKey = null;
            this._hoveredHit = null;
        }
        this.interactiveObjects.delete(objectId);
        this._pickThroughIndex.delete(objectId);
        for (const key of this._throttles.keys()) {
            if (key.startsWith(objectId + ':')) {
                const entry = this._throttles.get(key);
                if (entry.pendingTimer) clearTimeout(entry.pendingTimer);
                this._throttles.delete(key);
            }
        }
        this._clickState.delete(objectId);
        if (this._activeDrag && this._activeDrag.objectId === objectId) this._cancelDrag();
    }

    clearAllInteractive() {
        if (this._hoveredObjectId) {
            const obj = this.interactiveObjects.get(this._hoveredObjectId);
            if (obj && obj.mesh) this._resetHover(obj.mesh);
            this._hoveredObjectId = null;
        }
        this._hoveredGroupId = null;
        this._hoveredKey = null;
        this._hoveredHit = null;
        this._pickThroughIndex.clear();
        this.interactiveObjects.clear();
        for (const entry of this._throttles.values()) {
            if (entry.pendingTimer) clearTimeout(entry.pendingTimer);
        }
        this._throttles.clear();
        this._clickState.clear();
        this._cancelDrag();
    }

    setDragAnchor(objectId, worldPosition) {
        if (!this._activeDrag) return;
        if (this._activeDrag.objectId !== objectId) return;
        if (!this._activeDrag.anchorPending) return;

        const anchor = new THREE.Vector3(worldPosition[0], worldPosition[1], worldPosition[2]);
        const { screenDx, screenDy, dist } = this._computeScreenPlaneVectors(anchor);
        const worldDelta = this._pixelToWorldDelta(
            this._activeDrag.pendingPixelDelta.x,
            this._activeDrag.pendingPixelDelta.y,
            screenDx,
            screenDy,
            this._activeDrag.dragMode,
        );

        this._activeDrag.accWorldPos.copy(anchor).add(worldDelta);
        this._activeDrag.screenDx = screenDx;
        this._activeDrag.screenDy = screenDy;
        this._activeDrag.dist = dist;
        this._activeDrag.anchorPending = false;

        // Send one immediate drag_move with the corrected world position,
        // bypassing the throttle (the backend rebases onto this anchor).
        const payload = {
            type: 'interaction:drag_move',
            event_type: 'drag_move',
            object_id: this._activeDrag.objectId,
            mouse_button: this._activeDrag.button,
            modifiers: Array.from(this._activeDrag.modifiers),
            screen_position: this._localPosition(
                this._activeDrag.lastPos.x,
                this._activeDrag.lastPos.y
            ),
            delta_pixels: [
                this._activeDrag.pendingPixelDelta.x,
                this._activeDrag.pendingPixelDelta.y,
            ],
            world_position: [
                this._activeDrag.accWorldPos.x,
                this._activeDrag.accWorldPos.y,
                this._activeDrag.accWorldPos.z,
            ],
            world_delta: [worldDelta.x, worldDelta.y, worldDelta.z],
            drag_mode: this._activeDrag.dragMode,
        };
        if (this.ws) this.ws.send(JSON.stringify(payload));
    }

    // ── Hover effect helpers ───────────────────────────────────────

    _materialState(m) {
        const usesUniformOpacity = !!(m.uniforms && m.uniforms.uOpacity);
        return {
            ref: m,
            // MeshPhong/Standard emissive (hex); null = not applicable.
            emissive: m.emissive ? m.emissive.getHex() : null,
            // SDF proxy ShaderMaterial hover-glow uniform (hex); null = n/a.
            hover: (m.uniforms && m.uniforms.uHover) ? m.uniforms.uHover.value.getHex() : null,
            // Opacity: the SDF ShaderMaterial drives alpha via `uOpacity`; regular
            // materials use `.opacity` (Material always exposes `.opacity`, so check
            // the uniform first).
            opacity: usesUniformOpacity ? m.uniforms.uOpacity.value : m.opacity,
            usesUniformOpacity,
            transparent: m.transparent !== undefined ? m.transparent : null,
            depthWrite: m.depthWrite !== undefined ? m.depthWrite : null,
        };
    }

    _saveMeshState(mesh) {
        const state = { _materials: [] };
        mesh.traverse(child => {
            if (!child.material) return;
            if (Array.isArray(child.material)) {
                for (const m of child.material) state._materials.push(this._materialState(m));
            } else {
                state._materials.push(this._materialState(child.material));
            }
        });
        state._originalScale = mesh.scale.clone();
        return state;
    }

    // Resolve the screen-space leaf (self or a descendant tagged
    // `userData.isScreenSpace`).  Interaction registers the transform wrapper
    // (a Group), but the per-frame screen-space scale is applied to the leaf
    // marker, so hover must target the leaf to share a single scale owner.
    _screenSpaceLeaf(mesh) {
        if (!mesh) return null;
        let found = null;
        mesh.traverse((child) => {
            if (found) return;
            if (child.userData && child.userData.isScreenSpace) found = child;
        });
        return found;
    }

    _applyHover(mesh, config) {
        const emissiveColor = config.hover_emissive;
        const scale = config.hover_scale;
        const opacity = config.hover_opacity;

        // Save original state
        const state = this._saveMeshState(mesh);
        this._hoverState.set(mesh.uuid, state);

        // Apply emissive glow — MeshPhong/Standard use `.emissive`, the SDF proxy
        // ShaderMaterial uses its `uHover` uniform.
        if (emissiveColor) {
            const c = new THREE.Color(emissiveColor);
            for (const { ref: m } of state._materials) {
                if (m.emissive) m.emissive.copy(c);
                else if (m.uniforms && m.uniforms.uHover) m.uniforms.uHover.value.copy(c);
            }
        }

        // Apply opacity override.
        if (typeof opacity === 'number') {
            const translucent = opacity < 1.0;
            for (const entry of state._materials) {
                const m = entry.ref;
                if (entry.usesUniformOpacity) {
                    m.uniforms.uOpacity.value = opacity;
                    m.transparent = translucent;
                    // keep depthWrite: SDF depth is written for correct occlusion.
                } else if (m.opacity !== undefined) {
                    m.opacity = opacity;
                    const alphaTex = !!(m.userData && m.userData._alphaTexture);
                    m.transparent = translucent || alphaTex;
                    m.depthWrite = !translucent && !alphaTex;
                }
            }
        }

        // Apply scale — `Object3D.scale` is universal, so this already works for
        // SDF proxies too: the shader marches in the mesh's *local* space and the
        // scale is carried to world space through `modelMatrix` / `uModelMatrix`
        // (unlike emissive/opacity, which needed explicit `uHover`/`uOpacity`
        // handling because a `ShaderMaterial` has no `.emissive`/`.opacity`).
        if (scale) {
            const leaf = this._screenSpaceLeaf(mesh);
            if (leaf) {
                // Screen-space markers have their scale rewritten every frame by
                // `_updateScreenSpaceMarkers`, so a direct `multiplyScalar` here
                // is clobbered on the next frame and the clone/restore pair can
                // compound across re-hovers.  Store the factor on the leaf's
                // userData and let the per-frame pass fold it in.
                leaf.userData._hoverScale = scale;
            } else {
                mesh.scale.multiplyScalar(scale);
            }
        }

        if (config.hover_cursor) {
            this.rendererDomElement.style.cursor = config.hover_cursor;
        } else if (!this._sceneCursor) {
            this.rendererDomElement.style.cursor = 'pointer';
        }
    }

    _resetHover(mesh) {
        if (!mesh) return;
        const state = this._hoverState.get(mesh.uuid);
        if (!state) return;

        for (const entry of state._materials) {
            const { ref: m, emissive, hover, opacity, transparent, depthWrite } = entry;
            if (emissive !== null && m.emissive) m.emissive.setHex(emissive);
            if (hover !== null && m.uniforms && m.uniforms.uHover) m.uniforms.uHover.value.setHex(hover);
            if (opacity !== null) {
                if (entry.usesUniformOpacity) {
                    m.uniforms.uOpacity.value = opacity;
                    m.transparent = transparent;
                } else if (m.opacity !== undefined) {
                    m.opacity = opacity;
                    m.transparent = transparent;
                    m.depthWrite = depthWrite;
                }
            }
        }

        // Restore scale.  Screen-space markers keep their per-frame scale and
        // instead drop the hover multiplier stored on the leaf's userData.
        const leaf = this._screenSpaceLeaf(mesh);
        if (leaf) {
            delete leaf.userData._hoverScale;
        } else {
            mesh.scale.copy(state._originalScale);
        }

        this._hoverState.delete(mesh.uuid);
        this.rendererDomElement.style.cursor = this._sceneCursor || '';
    }

    // ── Camera payload helper ───────────────────────────────────────
    //
    // Sends view and projection matrices (and their inverses) plus viewport
    // dimensions.  This allows the Python backend to do full world↔screen
    // projection without any trigonometry.

    _getCameraPayload(worldPos) {
        const view = Array.from(this.camera.matrixWorldInverse.elements);
        const viewInv = Array.from(this.camera.matrixWorld.elements);
        const proj = Array.from(this.camera.projectionMatrix.elements);
        const projInv = Array.from(this.camera.projectionMatrixInverse.elements);
        const dist = worldPos ? this.camera.position.distanceTo(worldPos) : 0;

        return {
            camera: {
                view: view,
                view_inv: viewInv,
                proj: proj,
                proj_inv: projInv,
                viewport_width: this.rendererDomElement.clientWidth,
                viewport_height: this.rendererDomElement.clientHeight,
                space_dim: this.spaceDim,
            },
            camera_distance: dist,
        };
    }

    // ── Screen-plane delta vectors ───────────────────────────────

    _computeScreenPlaneVectors(intersectPoint) {
        // Compute world-space vectors corresponding to +1 pixel in
        // screen X and screen Y.  The pixel→world factor must match the
        // actual camera projection: `screenWorldScale` handles orthographic
        // (frustum height / zoom) and perspective (FOV at the intersection
        // depth), including the off-center pinhole camera whose stale `fov`
        // would otherwise give a zoom-independent scale.
        const viewportHeight = this.rendererDomElement.clientHeight;

        const right = new THREE.Vector3();
        const up = new THREE.Vector3();
        const forward = new THREE.Vector3();
        this.camera.matrixWorld.extractBasis(right, up, forward);
        right.normalize();
        up.normalize();
        // `extractBasis`'s third column is the camera's local +Z (backwards);
        // the view direction is -Z, so negate it for the depth scale.
        const viewDir = forward.clone().negate().normalize();

        const scale = screenWorldScale(this.camera, viewportHeight, intersectPoint, viewDir);

        const screenDx = right.clone().multiplyScalar(scale);
        const screenDy = up.clone().multiplyScalar(-scale);  // screen -Y → world

        const dist = intersectPoint.distanceTo(this.camera.position);
        return { screenDx, screenDy, dist };
    }

    _projectToPlane(deltaWorld, dragMode) {
        // Project a world-space delta onto the constraint plane by
        // zeroing the out-of-plane component.  For XY_PLANE, zero Z;
        // for XZ_PLANE, zero Y; for YZ_PLANE, zero X.
        const d = deltaWorld.clone();
        switch (dragMode) {
            case 'xy_plane': d.z = 0; break;
            case 'xz_plane': d.y = 0; break;
            case 'yz_plane': d.x = 0; break;
            // view_plane: no projection needed (screen deltas are
            // already tangent to the plane at the object's depth)
        }
        return d;
    }

    // ── Axis-aligned drag mapping ─────────────────────────────────
    // Maps screen-space pixel deltas to world-axis deltas on a
    // constraint plane.  Screen X movement drives one axis, screen Y
    // the other — simple, predictable, no singularities.

    _axisMappedDelta(dx, dy, screenDx, screenDy, dragMode) {
        const result = new THREE.Vector3();
        switch (dragMode) {
            case 'xy_plane':
                result.set(screenDx.x * dx, screenDy.y * dy, 0);
                break;
            case 'xz_plane':
                result.set(screenDx.x * dx, 0, screenDy.z * dy);
                break;
            case 'yz_plane':
                result.set(0, screenDx.y * dx, screenDy.z * dy);
                break;
            default:
                return null;  // view_plane: use raw delta
        }
        return result;
    }

    // ── Trigger Matching ─────────────────────────────────────────

    _findMatchingTriggers(objectId, eventType, button, modifiers) {
        const config = this._getObjectConfig(objectId);
        return matchTriggers(config, eventType, button, modifiers);
    }

    _getActiveModifiers(event) {
        const mods = new Set();
        if (event.ctrlKey || event.metaKey) mods.add('ctrl');
        if (event.shiftKey) mods.add('shift');
        if (event.altKey) mods.add('alt');
        return mods;
    }

    _mouseButtonFromEvent(event) {
        switch (event.button) {
            case 0: return 'left';
            case 1: return 'middle';
            case 2: return 'right';
            default: return 'left';
        }
    }

    // ── Surface + hit resolution ────────────────────────────────

    _getObjectConfig(objectId) {
        const obj = this.interactiveObjects.get(objectId);
        if (obj) return obj.config;
        if (this._surface && this._surface.id === objectId) return this._surface.interaction;
        return null;
    }

    // Client → canvas-local pixel coordinates (the common frame every payload
    // sends for `screen_position`).
    _localPosition(clientX, clientY) {
        const rect = this.rendererDomElement.getBoundingClientRect();
        return [clientX - rect.left, clientY - rect.top];
    }

    _getSurfaceHit(event) {
        if (!this._surface) return null;
        if (!this._surface.interaction || !this._surface.interaction.enabled) return null;
        const s = this._surface;
        const rect = this.rendererDomElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
            new THREE.Vector3(s.normal[0], s.normal[1], s.normal[2]),
            new THREE.Vector3(s.point[0], s.point[1], s.point[2]),
        );
        const target = new THREE.Vector3();
        const hitPoint = this.raycaster.ray.intersectPlane(plane, target);
        if (!hitPoint) return null;
        return { objectId: s.id, intersect: { point: hitPoint, face: null } };
    }

    _resolveGestureHit(event, eventType, button, modifiers, step = false) {
        if (this._readOnly) return null;
        const candidates = this._getInteractiveHits(event);
        const surface = this._getSurfaceHit(event);
        const hit = resolveHitTarget(
            candidates,
            surface,
            (id) => this._getObjectConfig(id),
            eventType,
            button,
            modifiers,
        );
        if (!hit || eventType !== 'click') return hit;
        return this._resolvePickThrough(hit, candidates, modifiers, step);
    }

    // Apply select-through for a `pick_through` entity: keep a per-object hit
    // index, step to the next hit behind the current one on a click whose
    // modifiers include `pick_through_modifiers` (an empty list steps on every
    // click), and report `hitIndex` / `hitCount` on the returned candidate.
    _resolvePickThrough(hit, candidates, modifiers, step) {
        const config = this._getObjectConfig(hit.objectId);
        if (!config || !config.pick_through) return hit;
        if (this._surface && this._surface.id === hit.objectId) return hit;
        const list = collectHitList(
            candidates.filter((c) => c.objectId === hit.objectId),
        );
        if (list.length === 0) return hit;
        const required = config.pick_through_modifiers || [];
        const wantsStep = step && required.every((m) => modifiers.has(m));
        const index = wantsStep
            ? nextPickThroughIndex(this._pickThroughIndex.get(hit.objectId), list.length)
            : 0;
        if (wantsStep) this._pickThroughIndex.set(hit.objectId, index);
        return { ...list[index], hitIndex: index, hitCount: list.length };
    }

    // ── Raycasting ───────────────────────────────────────────────

    _getInteractiveHit(event) {
        const hits = this._getInteractiveHits(event);
        return hits.length > 0 ? hits[0] : null;
    }

    _getInteractiveHits(event) {
        const entries = [...this.interactiveObjects.entries()];
        if (entries.length === 0) return [];

        // Raycast background planes last.  An image plane sits at the same
        // z = 0 as the shape bodies drawn over it, so an equal-distance raycast
        // tie would otherwise resolve to the image (first registered) and
        // shadow the shapes.  Sorting it last lets the overlay entities win.
        entries.sort((a, b) => {
            const aIsImage = !!(a[1].mesh && a[1].mesh.userData && a[1].mesh.userData.kind === 'image');
            const bIsImage = !!(b[1].mesh && b[1].mesh.userData && b[1].mesh.userData.kind === 'image');
            return (aIsImage ? 1 : 0) - (bIsImage ? 1 : 0);
        });

        const rect = this.rendererDomElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const viewportHeight = this.rendererDomElement.clientHeight;

        const hits = [];
        for (const [objectId, obj] of entries) {
            const mesh = obj && obj.mesh;
            if (!mesh || mesh.visible === false) continue;
            if (this._entityIsTransparent(mesh)) continue;
            this._setPickThreshold(obj.config, mesh, viewportHeight);
            const intersects = this.raycaster.intersectObject(mesh, true);
            for (const intersect of intersects) {
                // Hidden groups (geometry group count 0) and invisible objects
                // produce no candidate at all.
                if (isHiddenGroupHit(mesh, intersect)) continue;
                if (!isObjectVisible(intersect.object)) continue;
                const { groupId, triangleIndex } = resolveHitGroup(mesh, intersect);
                hits.push({
                    objectId,
                    intersect,
                    screenSpace: !!this._screenSpaceLeaf(intersect.object),
                    groupId,
                    triangleIndex,
                });
            }
        }
        this.raycaster.params.Line.threshold = 0;
        this.raycaster.params.Points.threshold = 0;
        if (this.raycaster.params.Line2) this.raycaster.params.Line2.threshold = 0;
        return orderHitCandidates(hits, (id) => this._getObjectConfig(id));
    }

    // True when the entity is fully transparent (opacity 0) — not pickable.
    _entityIsTransparent(mesh) {
        const data = (mesh.userData && mesh.userData.data) || {};
        const style = data.style || {};
        const opacity = style.opacity !== undefined ? style.opacity : data.opacity;
        return opacity === 0;
    }

    // Widen the raycaster threshold to the entity's screen-space pick radius
    // (in world units at the entity's position).  `pick_radius_px` is applied
    // per entity; the default (absent/0) keeps the raycast threshold at 0.
    _setPickThreshold(config, mesh, viewportHeight) {
        this.raycaster.params.Line.threshold = 0;
        this.raycaster.params.Points.threshold = 0;
        if (!this.raycaster.params.Line2) this.raycaster.params.Line2 = { threshold: 0 };
        this.raycaster.params.Line2.threshold = 0;
        const radiusPx = Number(config && config.pick_radius_px);
        if (!(radiusPx > 0)) return;
        const worldPos = new THREE.Vector3();
        if (mesh.getWorldPosition) mesh.getWorldPosition(worldPos);
        const forward = new THREE.Vector3();
        this.camera.matrixWorld.extractBasis(new THREE.Vector3(), new THREE.Vector3(), forward);
        const viewDir = forward.negate().normalize();
        const scale = screenWorldScale(this.camera, Math.max(1, viewportHeight), worldPos, viewDir);
        const threshold = radiusPx * scale;
        // Fat lines (Line2) read their own threshold parameter; points and
        // plain lines use the shared ones.
        this.raycaster.params.Line.threshold = threshold;
        this.raycaster.params.Points.threshold = threshold;
        this.raycaster.params.Line2.threshold = threshold;
    }

    _objectIdForMesh(mesh) {
        for (const [id, obj] of this.interactiveObjects) {
            if (obj.mesh === mesh || this._isDescendantOf(mesh, obj.mesh)) return id;
        }
        return null;
    }

    _isDescendantOf(child, ancestor) {
        let cur = child;
        while (cur) {
            if (cur === ancestor) return true;
            cur = cur.parent;
        }
        return false;
    }

    // ── Throttling ───────────────────────────────────────────────

    _throttledSend(objectId, eventType, buildPayload) {
        const config = this._getObjectConfig(objectId);
        if (!config || !this.ws) return;
        const throttleMs = config.throttle_ms || 0;
        const key = objectId + ':' + eventType;

        if (throttleMs <= 0) { this.ws.send(JSON.stringify(buildPayload())); return; }

        const now = performance.now();
        const entry = this._throttles.get(key);

        if (entry && entry.lastSent && (now - entry.lastSent) < throttleMs) {
            entry.pendingData = buildPayload;
            if (!entry.pendingTimer) {
                entry.pendingTimer = setTimeout(() => this._flushThrottle(key),
                    throttleMs - (now - entry.lastSent));
            }
        } else {
            if (entry && entry.pendingTimer) {
                clearTimeout(entry.pendingTimer);
                entry.pendingTimer = null;
            }
            this._throttles.set(key, { lastSent: now, pendingTimer: null, pendingData: null });
            this.ws.send(JSON.stringify(buildPayload()));
        }
    }

    _flushThrottle(key) {
        const entry = this._throttles.get(key);
        if (!entry || !entry.pendingData || !this.ws) return;
        this.ws.send(JSON.stringify(entry.pendingData()));
        entry.lastSent = performance.now();
        entry.pendingData = null;
        entry.pendingTimer = null;
    }

    // ── Pointer Event Handlers ───────────────────────────────────

    _onPointerDown(event) {
        const modifiers = this._getActiveModifiers(event);
        const button = this._mouseButtonFromEvent(event);

        const dragHit = this._resolveGestureHit(event, 'drag', button, modifiers);
        if (dragHit) {
            const dragTriggers = this._findMatchingTriggers(dragHit.objectId, 'drag', button, modifiers);
            const worldPos = dragHit.intersect.point;
            const { screenDx, screenDy, dist } = this._computeScreenPlaneVectors(worldPos);
            // Pick the most specific trigger (most modifier requirements wins)
            const trigger = dragTriggers.reduce((best, t) => {
                const bestMods = (best.modifiers || []).length;
                const tMods = (t.modifiers || []).length;
                return tMods > bestMods ? t : best;
            });
            const dragMode = trigger.drag_mode || 'view_plane';

            this._activeDrag = {
                objectId: dragHit.objectId,
                button, modifiers,
                startPos: { x: event.clientX, y: event.clientY },
                lastPos: { x: event.clientX, y: event.clientY },
                pointerId: event.pointerId,
                dragMode, screenDx, screenDy, dist,
                accWorldPos: worldPos.clone(),
                rayOrigin: [
                    this.raycaster.ray.origin.x,
                    this.raycaster.ray.origin.y,
                    this.raycaster.ray.origin.z,
                ],
                rayDirection: [
                    this.raycaster.ray.direction.x,
                    this.raycaster.ray.direction.y,
                    this.raycaster.ray.direction.z,
                ],
                anchorPending: true,
                pendingPixelDelta: new THREE.Vector2(),
                unsentWorldDelta: new THREE.Vector3(),
                unsentPixelDelta: new THREE.Vector2(),
            };
            this._dragStarted = false;
            const hitConfig = this._getObjectConfig(dragHit.objectId);
            if (hitConfig && hitConfig.cursor) {
                this.rendererDomElement.style.cursor = hitConfig.cursor;
            }
            this.rendererDomElement.setPointerCapture(event.pointerId);
            if (this.controls) this.controls.enabled = false;
            event.preventDefault();
            event.stopPropagation();
        }

        const clickHit = this._resolveGestureHit(event, 'click', button, modifiers);
        if (clickHit) {
            this._clickState.set(clickHit.objectId, {
                pointerDownPos: { x: event.clientX, y: event.clientY },
                pointerDownTime: performance.now(),
                button, modifiers,
            });
        }
    }

    _pixelToWorldDelta(dx, dy, screenDx, screenDy, dragMode) {
        const axisDelta = this._axisMappedDelta(dx, dy, screenDx, screenDy, dragMode);
        const delta = axisDelta
            || this._projectToPlane(
                new THREE.Vector3()
                    .addScaledVector(screenDx, dx)
                    .addScaledVector(screenDy, dy),
                dragMode
            );
        // A degenerate screen→world scale (e.g. an unlaid-out canvas) can yield a
        // non-finite world delta; drop it so a click never jumps the endpoint off.
        if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y) || !Number.isFinite(delta.z)) {
            return new THREE.Vector3();
        }
        return delta;
    }

    _onPointerMove(event) {
        if (this._activeDrag) {
            const dx = event.clientX - this._activeDrag.lastPos.x;
            const dy = event.clientY - this._activeDrag.lastPos.y;
            this._activeDrag.lastPos = { x: event.clientX, y: event.clientY };

            const { dragMode, screenDx, screenDy, accWorldPos } = this._activeDrag;

            const eventType = this._dragStarted ? 'drag_move' : 'drag_start';

            if (this._activeDrag.anchorPending) {
                // Buffer raw pixel deltas; convert to world space once the
                // ideal anchor arrives (setDragAnchor).  No drag_move is sent
                // until then — only the first-move drag_start goes out.
                this._activeDrag.pendingPixelDelta.x += dx;
                this._activeDrag.pendingPixelDelta.y += dy;
                if (this._dragStarted) {
                    event.preventDefault();
                    return;
                }
            } else {
                // Compute world-space delta from pixel movement.
                // For axis-aligned constraint planes, use axis mapping so
                // that mouse movement along the apparent world-axis direction
                // on screen produces pure world-axis movement.
                const worldDeltaVec = this._pixelToWorldDelta(dx, dy, screenDx, screenDy, dragMode);
                accWorldPos.add(worldDeltaVec);
                // Accumulate the world delta so throttled drag_moves don't lose
                // intermediate movement: world_delta is the change since the last
                // *sent* event, not since the last pointer-move frame.
                this._activeDrag.unsentWorldDelta.add(worldDeltaVec);
                this._activeDrag.unsentPixelDelta.x += dx;
                this._activeDrag.unsentPixelDelta.y += dy;
            }

            const worldPos = accWorldPos;

            // Build payload: camera is only included for drag_start
            const basePayload = {
                type: 'interaction:drag_move',
                event_type: eventType,
                object_id: this._activeDrag.objectId,
                mouse_button: this._activeDrag.button,
                modifiers: Array.from(this._activeDrag.modifiers),
                screen_position: this._localPosition(event.clientX, event.clientY),
                world_position: [worldPos.x, worldPos.y, worldPos.z],
                drag_mode: dragMode,
            };
            if (eventType === 'drag_start') {
                basePayload.ray_origin = this._activeDrag.rayOrigin;
                basePayload.ray_direction = this._activeDrag.rayDirection;
            }

            const payload = this._dragStarted
                ? () => {
                    // drag_move: no camera.  world_delta / delta_pixels are the
                    // accumulated movement since the last sent event.
                    const ud = this._activeDrag.unsentWorldDelta;
                    const pd = this._activeDrag.unsentPixelDelta;
                    const out = {
                        ...basePayload,
                        delta_pixels: [pd.x, pd.y],
                        world_delta: [ud.x, ud.y, ud.z],
                    };
                    ud.set(0, 0, 0);
                    pd.set(0, 0);
                    return out;
                }
                : {
                    ...basePayload,
                    delta_pixels: [0, 0],
                    world_delta: [0, 0, 0],
                    ...this._getCameraPayload(worldPos),  // drag_start: include camera
                };

            if (this._dragStarted) {
                this._throttledSend(this._activeDrag.objectId, 'drag_move', payload);
            } else {
                if (this.ws) this.ws.send(JSON.stringify(payload));
                this._dragStarted = true;
            }
            event.preventDefault();
            return;
        }

        const hit = this._readOnly ? null : this._getInteractiveHit(event);
        const newHoveredId = hit ? hit.objectId : null;
        const newHoveredGroup = hit ? (hit.groupId ?? null) : null;
        const prevHoveredId = this._hoveredObjectId;
        const prevHoveredGroup = this._hoveredGroupId;

        if (newHoveredId !== this._hoveredObjectId) {
            // Reset previous hover
            if (this._hoveredObjectId) {
                const prevObj = this.interactiveObjects.get(this._hoveredObjectId);
                if (prevObj && prevObj.mesh) this._resetHover(prevObj.mesh);
            }
            // Apply new hover
            if (newHoveredId) {
                const newObj = this.interactiveObjects.get(newHoveredId);
                if (newObj && newObj.mesh && newObj.config) {
                    this._applyHover(newObj.mesh, newObj.config);
                }
            }
            this._hoveredObjectId = newHoveredId;
        }

        // Python hover events: enter/leave on a (object, group) change.
        const transition = hoverTransition(
            { objectId: prevHoveredId, groupId: prevHoveredGroup },
            { objectId: newHoveredId, groupId: newHoveredGroup },
        );
        if (transition.key !== this._hoveredKey) {
            if (transition.leave) {
                this._sendHoverEvent(transition.leave.objectId, transition.leave.groupId, false, event);
            }
            if (transition.enter) {
                this._sendHoverEvent(transition.enter.objectId, transition.enter.groupId, true, event, hit);
            }
            this._hoveredKey = transition.key;
            this._hoveredGroupId = newHoveredGroup;
            this._hoveredHit = hit || null;
        }
    }

    // Send a throttled ``interaction:hover`` message (enter or leave).
    _sendHoverEvent(objectId, groupId, enter, event, hit) {
        if (!objectId || !this.ws) return;
        const config = this._getObjectConfig(objectId);
        if (!config) return;
        const source = (enter && hit) ? hit : this._hoveredHit;
        const payload = () => {
            const intersect = source && source.intersect ? source.intersect : null;
            const wp = intersect && intersect.point ? intersect.point : { x: 0, y: 0, z: 0 };
            const normal = intersect ? worldNormalForHit(intersect) : null;
            return {
                type: 'interaction:hover',
                event_type: 'hover',
                object_id: objectId,
                group_id: groupId ?? null,
                enter: !!enter,
                screen_position: this._localPosition(event.clientX, event.clientY),
                world_position: [wp.x, wp.y, wp.z],
                world_normal: normal ? [normal.x, normal.y, normal.z] : null,
                ray_origin: [
                    this.raycaster.ray.origin.x,
                    this.raycaster.ray.origin.y,
                    this.raycaster.ray.origin.z,
                ],
                ray_direction: [
                    this.raycaster.ray.direction.x,
                    this.raycaster.ray.direction.y,
                    this.raycaster.ray.direction.z,
                ],
                ...this._getCameraPayload(intersect ? intersect.point : null),
            };
        };
        this._throttledSend(objectId, 'hover', payload);
    }

    // ── Pointer up / click / dblclick / wheel / capture ───────────

    _onPointerUp(event) {
        if (this._activeDrag && this._activeDrag.pointerId === event.pointerId) {
            const wasDrag = this._dragStarted;

            if (wasDrag) {
                // Flush any throttled drag_move so the final accumulated delta
                // is applied before the drag_end event.
                this._flushThrottle(this._activeDrag.objectId + ':drag_move');

                const { dragMode, accWorldPos } = this._activeDrag;

                // drag_end: no camera payload (backend cached it from drag_start)
                const payload = {
                    type: 'interaction:drag_end',
                    event_type: 'drag_end',
                    object_id: this._activeDrag.objectId,
                    mouse_button: this._activeDrag.button,
                    modifiers: Array.from(this._activeDrag.modifiers),
                    screen_position: this._localPosition(event.clientX, event.clientY),
                    delta_pixels: [
                        event.clientX - this._activeDrag.startPos.x,
                        event.clientY - this._activeDrag.startPos.y,
                    ],
                    world_position: [accWorldPos.x, accWorldPos.y, accWorldPos.z],
                    world_delta: [0, 0, 0],
                    drag_mode: dragMode,
                };
                if (this.ws) this.ws.send(JSON.stringify(payload));
            }

            this.rendererDomElement.releasePointerCapture(event.pointerId);
            if (this.controls) this.controls.enabled = true;
            this._activeDrag = null;
            this._dragStarted = false;
            this.rendererDomElement.style.cursor = this._sceneCursor || '';

            // A stationary press never started a drag — fall through to click
            // detection below instead of emitting a drag_end that didn't happen.
            if (wasDrag) {
                return;
            }
        }

        const button = this._mouseButtonFromEvent(event);
        const modifiers = this._getActiveModifiers(event);
        const hit = this._resolveGestureHit(event, 'click', button, modifiers, true);
        const objectId = hit ? hit.objectId : null;
        if (objectId) {
            const state = this._clickState.get(objectId);
            if (state) {
                const dist = Math.hypot(
                    event.clientX - state.pointerDownPos.x,
                    event.clientY - state.pointerDownPos.y);
                const elapsed = performance.now() - state.pointerDownTime;

                if (dist < CLICK_THRESHOLD && elapsed < DBLCLICK_TIMEOUT) {
                    const triggers = this._findMatchingTriggers(objectId, 'click', button, modifiers);
                    if (triggers.length > 0 && hit) {
                        const wp = hit.intersect.point;
                        const normal = worldNormalForHit(hit.intersect);
                        const payload = {
                            type: 'interaction:click',
                            event_type: 'click',
                            object_id: objectId,
                            mouse_button: button,
                            modifiers: Array.from(modifiers),
                            screen_position: this._localPosition(event.clientX, event.clientY),
                            world_position: [wp.x, wp.y, wp.z],
                            world_normal: normal ? [normal.x, normal.y, normal.z] : null,
                            group_id: hit.groupId ?? null,
                            triangle_index: hit.triangleIndex ?? null,
                            ...(hit.hitIndex !== undefined
                                ? { hit_index: hit.hitIndex, hit_count: hit.hitCount }
                                : {}),
                            ray_origin: [
                                this.raycaster.ray.origin.x,
                                this.raycaster.ray.origin.y,
                                this.raycaster.ray.origin.z,
                            ],
                            ray_direction: [
                                this.raycaster.ray.direction.x,
                                this.raycaster.ray.direction.y,
                                this.raycaster.ray.direction.z,
                            ],
                            ...this._getCameraPayload(wp),
                        };
                        if (this.ws) this.ws.send(JSON.stringify(payload));
                    }
                }
                this._clickState.delete(objectId);
            }
        }
        if (this._activeDrag) this._cancelDrag();
    }

    // ── Dblclick / wheel / capture / cancel ──────────────────────

    _onDblClick(event) {
        const button = this._mouseButtonFromEvent(event);
        const modifiers = this._getActiveModifiers(event);
        const hit = this._resolveGestureHit(event, 'dblclick', button, modifiers);
        if (!hit) return;
        const triggers = this._findMatchingTriggers(hit.objectId, 'dblclick', button, modifiers);
        if (triggers.length > 0) {
            const wp = hit.intersect.point;
            const normal = worldNormalForHit(hit.intersect);
            const payload = {
                type: 'interaction:dblclick',
                event_type: 'dblclick',
                object_id: hit.objectId,
                mouse_button: button,
                modifiers: Array.from(modifiers),
                screen_position: this._localPosition(event.clientX, event.clientY),
                world_position: [wp.x, wp.y, wp.z],
                world_normal: normal ? [normal.x, normal.y, normal.z] : null,
                group_id: hit.groupId ?? null,
                triangle_index: hit.triangleIndex ?? null,
                ray_origin: [
                    this.raycaster.ray.origin.x,
                    this.raycaster.ray.origin.y,
                    this.raycaster.ray.origin.z,
                ],
                ray_direction: [
                    this.raycaster.ray.direction.x,
                    this.raycaster.ray.direction.y,
                    this.raycaster.ray.direction.z,
                ],
                ...this._getCameraPayload(wp),
            };
            if (this.ws) this.ws.send(JSON.stringify(payload));
        }
    }

    _onContextMenu(event) {
        // The viewer canvas has no native context menu, so suppress it outright.
        // This lets custom right-button actions (e.g. polygon-vertex delete via
        // Ctrl+right-click / Alt+right-click) run without the browser menu.
        event.preventDefault();
    }

    _onWheel(event) {
        const modifiers = this._getActiveModifiers(event);
        const hit = this._resolveGestureHit(event, 'scroll', null, modifiers);
        if (!hit) return;
        const triggers = this._findMatchingTriggers(hit.objectId, 'scroll', null, modifiers);
        if (triggers.length > 0) {
            event.preventDefault();
            const wp = hit.intersect.point;
            const payload = () => ({
                type: 'interaction:scroll',
                event_type: 'scroll',
                object_id: hit.objectId,
                modifiers: Array.from(modifiers),
                screen_position: this._localPosition(event.clientX, event.clientY),
                delta_xy: [event.deltaX, event.deltaY],
                ...this._getCameraPayload(wp),
            });
            this._throttledSend(hit.objectId, 'scroll', payload);
        }
    }

    _onLostCapture() { if (this._activeDrag) this._cancelDrag(); }

    _cancelDrag() {
        if (this._activeDrag) {
            if (this._dragStarted && this.ws) {
                const payload = {
                    type: 'interaction:drag_end',
                    event_type: 'drag_end',
                    object_id: this._activeDrag.objectId,
                    mouse_button: this._activeDrag.button,
                    modifiers: Array.from(this._activeDrag.modifiers),
                    screen_position: this._localPosition(
                        this._activeDrag.lastPos.x,
                        this._activeDrag.lastPos.y
                    ),
                    delta_pixels: [0, 0],
                    world_position: [0, 0, 0],
                    world_delta: [0, 0, 0],
                };
                try { this.ws.send(JSON.stringify(payload)); } catch (e) {}
            }
            if (this.controls) this.controls.enabled = true;
            this._activeDrag = null;
            this._dragStarted = false;
            this.rendererDomElement.style.cursor = this._sceneCursor || '';
        }
    }
}






