import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

window.__tanga_sdf_shaders = {"common": "// SDF shared constants + rotation helpers (inigo quilez reference).\n//\n// Concatenated (never compiled standalone) into the raymarch shader. It must\n// not contain a main(), nor a `#version`/`precision` directive \u2014 the host\n// assembles a single shader and three.js prepends GLSL3 `#version 300 es` and\n// `precision highp float;`.\n\n// Small surface accuracy for the sphere-tracing loop.\nconst float SDF_EPSILON = 0.0005;\n// Fallback hard clip distance for the ray march (the camera far is preferred).\nconst float MAX_DIST = 1000.0;\n\n// \u2500\u2500 IQ rotation helpers \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// Rotate around an arbitrary normalized axis.\nmat3 rotationAxisAngle(vec3 axis, float angle) {\n    float s = sin(angle);\n    float c = cos(angle);\n    float oc = 1.0 - c;\n    return mat3(\n        oc * axis.x * axis.x + c,\n        oc * axis.x * axis.y - axis.z * s,\n        oc * axis.x * axis.z + axis.y * s,\n        oc * axis.x * axis.y + axis.z * s,\n        oc * axis.y * axis.y + c,\n        oc * axis.y * axis.z - axis.x * s,\n        oc * axis.x * axis.z - axis.y * s,\n        oc * axis.y * axis.z + axis.x * s,\n        oc * axis.z * axis.z + c\n    );\n}\n\n// Rotate around the X axis.\nmat3 rotationX(float angle) {\n    float s = sin(angle);\n    float c = cos(angle);\n    return mat3(\n        1.0, 0.0, 0.0,\n        0.0, c, -s,\n        0.0, s, c\n    );\n}\n\n// Rotate around the Y axis.\nmat3 rotationY(float angle) {\n    float s = sin(angle);\n    float c = cos(angle);\n    return mat3(\n        c, 0.0, s,\n        0.0, 1.0, 0.0,\n        -s, 0.0, c\n    );\n}\n\n// Rotate around the Z axis.\nmat3 rotationZ(float angle) {\n    float s = sin(angle);\n    float c = cos(angle);\n    return mat3(\n        c, -s, 0.0,\n        s, c, 0.0,\n        0.0, 0.0, 1.0\n    );\n}", "primitives": "// SDF primitives \u2014 ported from inigo quilez's signed-distance reference.\n//\n// Each primitive takes the point p in the primitive's LOCAL space (the\n// transform is applied by the caller before invoking these functions).\n// This file is concatenated with sdf_common.glsl; it must not contain main(),\n// nor a `#version`/`precision` directive (the host shader supplies them).\n//\n// Axis conventions (IQ reference):\n//   \u00b7 cylinders/cones are aligned with the +Y axis (radius in XZ, height in Y)\n//   \u00b7 a torus lies in the XZ plane (major ring in XZ, tube in Y)\n\n// \u2500\u2500 Spheres \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// p: local point, r: radius\nfloat sdSphere(vec3 p, float r) {\n    return length(p) - r;\n}\n\n// p: local point, r: per-axis half radii\nfloat sdEllipsoid(vec3 p, vec3 r) {\n    float k0 = length(p / r);\n    float k1 = length(p / (r * r));\n    return k0 * (k0 - 1.0) / k1;\n}\n\n// \u2500\u2500 Boxes \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// p: local point, b: axis-aligned half extents\nfloat sdBox(vec3 p, vec3 b) {\n    vec3 q = abs(p) - b;\n    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);\n}\n\n// p: local point, b: axis-aligned half extents, r: corner rounding radius\nfloat sdRoundBox(vec3 p, vec3 b, float r) {\n    vec3 q = abs(p) - b + vec3(r);\n    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;\n}\n\n// \u2500\u2500 Planes / lines \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// Plane with unit normal n. IQ form: distance = dot(p, n) + h, so the plane\n// satisfies dot(p, n) = -h.\nfloat sdPlane(vec3 p, vec3 n, float h) {\n    return dot(p, n) + h;\n}\n\n// Infinite line (zero radius) segment between a and b.\nfloat sdSegment(vec3 p, vec3 a, vec3 b) {\n    vec3 pa = p - a;\n    vec3 ba = b - a;\n    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);\n    return length(pa - ba * h);\n}\n\n// Two-point capsule with hemispherical caps (radii ra, rb).\nfloat sdCapsule(vec3 p, vec3 a, vec3 b, float ra, float rb) {\n    vec3 pa = p - a;\n    vec3 ba = b - a;\n    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);\n    return length(pa - ba * h) - mix(ra, rb, h);\n}\n\n// \u2500\u2500 Cylinders / cones \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// Infinite cylinder along +Y, radius r.\nfloat sdCylinder(vec3 p, float r) {\n    return length(p.xz) - r;\n}\n\n// Capped cylinder along +Y with half-height h and radius r.\nfloat sdCappedCylinder(vec3 p, float h, float r) {\n    vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);\n    return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));\n}\n\n// Infinite cone around +Y with opening angle a (radians), apex at the origin.\nfloat sdCone(vec3 p, float a) {\n    return length(p.xz) - p.y * tan(a);\n}\n\n// Capped cone along +Y: apex radius r1 at the bottom, base radius r2 at the\n// top, and half-height h. IQ canonical form.\nfloat sdCappedCone(vec3 p, float h, float r1, float r2) {\n    vec2 q = vec2(length(p.xz), p.y);\n    vec2 k1 = vec2(r2, h);\n    vec2 k2 = vec2(r2 - r1, 2.0 * h);\n    vec2 ca = vec2(q.x - min(q.x, (q.y < 0.0) ? r1 : r2), abs(q.y) - h);\n    vec2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / dot(k2, k2), 0.0, 1.0);\n    float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;\n    return s * sqrt(min(dot(ca, ca), dot(cb, cb)));\n}\n\n// \u2500\u2500 Torus \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n// Torus in the XZ plane: major radius t.x, minor (tube) radius t.y.\nfloat sdTorus(vec3 p, vec2 t) {\n    vec2 q = vec2(length(p.xz) - t.x, p.y);\n    return length(q) - t.y;\n}\n\n// \u2500\u2500 Partial disk / regular polygon \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\nconst float SDF_PI = 3.141592653589793;\n\n// Capped sector (partial disk): a slab of half-height h and radius r, swept\n// over `angle` radians, symmetric about the local +Z axis in the XZ plane\n// (Y up).  This matches THREE.CylinderGeometry(thetaStart=-angle/2,\n// thetaLength=angle), whose theta=0 vertex sits on +Z.  Use for 0 < angle < 2\u03c0;\n// the full disk (2\u03c0) is a plain capped cylinder.\nfloat sdPartialDisk(vec3 p, float h, float r, float angle) {\n    float a = 0.5 * angle;\n    vec2 c = vec2(sin(a), cos(a));\n    vec2 q = p.xz;                       // q.x = p.x, q.y = p.z (IQ pie on +Y)\n    q.x = abs(q.x);\n    float l = length(q) - r;\n    float m = length(q - c * clamp(dot(q, c), 0.0, r));\n    float pie = max(l, sign(c.y * q.x - c.x * q.y) * m);\n    return max(abs(p.y) - h, pie);\n}\n\n// Regular n-gon slab: a slab of half-height h, circumradius r, n sides, with a\n// vertex on +Z (matching THREE.CylinderGeometry(radialSegments=n)).\nfloat sdRegularPolygon(vec3 p, float h, float r, float n) {\n    float an = SDF_PI / n;\n    vec2 acs = vec2(cos(an), sin(an));\n    // IQ's folding places the vertex on +X; rotate the XZ frame by -90\u00b0 so the\n    // vertex lands on +Z.  Only the vertex axis is reflected (valid for all n).\n    vec2 q = vec2(p.z, -p.x);\n    q.y = abs(q.y);\n    float bn = mod(atan(q.y, q.x), 2.0 * an) - an;\n    q = length(q) * vec2(cos(bn), abs(sin(bn)));\n    q -= r * acs;\n    q.y += clamp(-q.y, 0.0, r * acs.y);\n    float d = length(q) * sign(q.x);\n    return max(abs(p.y) - h, d);\n}", "combinators": "// SDF Boolean/combinator helpers \u2014 ported from inigo quilez's reference.\n//\n// Hard combinators fold two scalar distances with exact sign preservation:\n//   \u00b7 opUnion        \u2192 min(a, b)              (inside either)\n//   \u00b7 opIntersect    \u2192 max(a, b)              (inside both)\n//   \u00b7 opSubtract     \u2192 max(a, -b)             (inside a, not inside b)\n//\n// Smooth combinators return vec2(d, h) where d is the blended distance and h\n// is the blend/material factor IQ uses to drive material-ID mixing.\n//\n// This file is concatenated with sdf_common.glsl; it must not contain main(),\n// nor a `#version`/`precision` directive (the host shader supplies them).\n\n// \u2500\u2500 Hard combinators \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\nfloat opUnion(float d1, float d2) {\n    return min(d1, d2);\n}\n\nfloat opSubtract(float d1, float d2) {\n    return max(d1, -d2);\n}\n\nfloat opIntersect(float d1, float d2) {\n    return max(d1, d2);\n}\n\nfloat opXor(float d1, float d2) {\n    // Symmetric difference: inside exactly one of the two, outside both.\n    return max(min(d1, d2), -max(d1, d2));\n}\n\n// \u2500\u2500 Smooth combinators (vec2: x = distance, y = blend factor) \u2500\u2500\n\nvec2 opSmoothUnion(float d1, float d2, float k) {\n    float h = clamp(0.5 + 0.5 * (d2 - d1) / k, 0.0, 1.0);\n    return vec2(mix(d2, d1, h) - k * h * (1.0 - h), h);\n}\n\nvec2 opSmoothSubtract(float d1, float d2, float k) {\n    float h = clamp(0.5 - 0.5 * (d2 + d1) / k, 0.0, 1.0);\n    return vec2(mix(d2, -d1, h) + k * h * (1.0 - h), h);\n}\n\nvec2 opSmoothIntersect(float d1, float d2, float k) {\n    float h = clamp(0.5 - 0.5 * (d2 - d1) / k, 0.0, 1.0);\n    return vec2(mix(d2, d1, h) + k * h * (1.0 - h), h);\n}", "proxy": "// Per-object SDF proxy fragment body \u2014 the final stage concatenated after\n// `sdf_common`, `primitives`, `combinators`, the light preamble, and the\n// host-injected single-object `float map(vec3 p)`. Marches a ray through the\n// proxy box in local space, shades the surface with the shared directional\n// lighting model, and writes `gl_FragDepth` so the standard depth buffer\n// occludes it against meshes and other SDF proxies.\n//\n// Uses three.js ShaderMaterial GLSL3 conventions: a declared `out vec4`\n// fragment output (no `gl_FragColor`) and no `#version`/`precision` directive\n// (the host shader prepends them). Exactly one `main()`.\n\nuniform vec4 uMaterial[MAX_GROUP_MEMBERS];\nuniform float uOpacity;\nuniform int uMaxSteps;\nuniform float uSoftShadows;\nuniform float uAntialias;\nuniform vec3 uBoundHalf;\nuniform mat4 uModelMatrix;\nuniform mat4 uProjectionMatrix;\nuniform vec3 uHover;\n\nin vec3 vLocalPos;\nflat in vec3 vCameraLocal;\n\nout vec4 fragColor;\n\n// \u2500\u2500 Gradient normal (tetrahedral) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\nvec3 calcNormal(vec3 p) {\n    const float e = 0.001;\n    vec2 k = vec2(1.0, -1.0);\n    return normalize(\n        k.xyy * map(p + k.xyy * e).x +\n        k.yyx * map(p + k.yyx * e).x +\n        k.yxy * map(p + k.yxy * e).x +\n        k.xxx * map(p + k.xxx * e).x\n    );\n}\n\n// \u2500\u2500 Soft self-shadow \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\nfloat softShadow(vec3 ro, vec3 rd) {\n    float res = 1.0;\n    float t = 0.02;\n    for (int i = 0; i < 32; i++) {\n        float h = map(ro + rd * t).x;\n        res = min(res, 8.0 * h / t);\n        t += clamp(h, 0.02, 0.5);\n        if (h < 0.001 || t > 20.0) break;\n    }\n    return clamp(res, 0.0, 1.0);\n}\n\n// \u2500\u2500 IQ-style shading (single object) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\nvec3 shade(vec3 p, vec3 n, vec3 ro, vec4 mat) {\n    vec3 col = mat.rgb * uAmbientColor;\n    for (int i = 0; i < MAX_LIGHTS; i++) {\n        if (i >= uLightCount) break;\n        vec3 L = normalize(uLightDir[i]);\n        float dif = max(dot(n, L), 0.0);\n        float sh = 1.0;\n        if (uSoftShadows > 0.5) {\n            sh = softShadow(p + n * 0.01, L);\n        }\n        col += mat.rgb * uLightColor[i] * dif * sh;\n    }\n    col *= (0.5 + 0.5 * n.y);\n\n    // Fog for depth cueing (matches the fullscreen viewer's look).\n    float dist = length(p - ro);\n    float fog = 1.0 - exp(-0.05 * dist);\n    vec3 bg = vec3(0.10, 0.10, 0.18);\n    col = mix(col, bg, fog);\n\n    // Emissive-style hover glow (black = none), set by the interaction layer.\n    col += uHover;\n\n    return col;\n}\n\nvoid main() {\n    vec3 ro = vCameraLocal;\n    vec3 rd = normalize(vLocalPos - ro);\n\n    // Ray-box intersection with the local-space AABB [-uBoundHalf, +uBoundHalf],\n    // so the march is bounded by the proxy volume (not the whole viewport).\n    vec3 invDir = 1.0 / rd;\n    vec3 t0 = (-uBoundHalf - ro) * invDir;\n    vec3 t1 = (uBoundHalf - ro) * invDir;\n    vec3 tmin = min(t0, t1);\n    vec3 tmax = max(t0, t1);\n    float tNear = max(max(tmin.x, tmin.y), tmin.z);\n    float tFar = min(min(tmax.x, tmax.y), tmax.z);\n    tNear = max(tNear, 0.0);\n    if (tFar <= tNear) discard;\n\n    float t = tNear;\n    float res = tFar;   // closest signed distance the ray passes the surface by\n    float tRes = tNear; // march distance at that closest approach (edge shading)\n    bool hit = false;\n    float m = 0.0;\n    for (int i = 0; i < MAX_STEPS; i++) {\n        if (i >= uMaxSteps) break;\n        vec3 p = ro + rd * t;\n        vec2 dm = map(p);\n        if (dm.x < res) {\n            res = dm.x;\n            tRes = t;\n        }\n        if (dm.x < SDF_EPSILON) {\n            hit = true;\n            m = dm.y;\n            break;\n        }\n        t += dm.x;\n        if (t > tFar) break;\n    }\n    // One-pixel silhouette edge scale: the local-space pixel footprint, taken\n    // from the smooth interpolated proxy-face position `vLocalPos`. Do NOT use\n    // `fwidth`/`dFdx` of the min-distance (`t`/`tRes`): the argmin's position\n    // jumps across feature boundaries, producing spurious diagonal/radial lines.\n    float pixelSize = max(length(dFdx(vLocalPos)), length(dFdy(vLocalPos)));\n    float aa = 1.0 - smoothstep(0.0, max(pixelSize, 1e-6), res);\n    if (!hit) {\n        if (uAntialias < 0.5 || aa < 0.001) discard;\n        // Near-miss: shade the closest-approach point so the faded edge matches\n        // the lit surface (no bright halo), then fade it out over ~1px.\n        vec3 p0 = ro + rd * tRes;\n        vec3 n0 = calcNormal(p0);\n        float m0 = map(p0).y;\n        vec4 mat0 = uMaterial[int(clamp(m0, 0.0, float(MAX_GROUP_MEMBERS - 1)))];\n        vec3 col0 = shade(p0, n0, ro, mat0);\n        fragColor = vec4(col0, mat0.a * uOpacity * aa);\n        gl_FragDepth = 1.0; // far depth: the edge never occludes anything\n        return;\n    }\n\n    vec3 p = ro + rd * t;\n    vec3 n = calcNormal(p);\n    vec4 mat = uMaterial[int(clamp(m, 0.0, float(MAX_GROUP_MEMBERS - 1)))];\n    vec3 col = shade(p, n, ro, mat);\n\n    // Write the hit's clip-space depth so occlusion against meshes and other\n    // SDF proxies is handled by the standard depth buffer. three.js's WebGL2\n    // depth range is [0, 1] (NDC z = clip.z / clip.w remapped).\n    vec4 clip = uProjectionMatrix * viewMatrix * uModelMatrix * vec4(p, 1.0);\n    float ndc = clip.z / clip.w;\n    gl_FragDepth = ndc * 0.5 + 0.5;\n\n    fragColor = vec4(col, mat.a * uOpacity);\n}\n"};

window.__tanga_ray_shaders = {"intersect": "// Analytic ray-intersection entry point for the per-object ray proxy.\n//\n// The host fragment shader (in `ray.js`) calls `intersectRay` to find the\n// nearest hit distance inside the proxy box `[tMin, tMax]` and `normalAt` to\n// compute the surface normal at a hit point.  Phase 7 adds the quadric\n// intersection here; the default is a unit-sphere fallback so the framework\n// renders before that lands.\n\nfloat intersectRay(vec3 ro, vec3 rd, float tMin, float tMax) {\n    float b = dot(ro, rd);\n    float c = dot(ro, ro) - 1.0;\n    float h = b * b - c;\n    if (h < 0.0) return -1.0;\n    float s = sqrt(h);\n    float t1 = -b - s;\n    float t2 = -b + s;\n    if (t1 >= tMin && t1 <= tMax) return t1;\n    if (t2 >= tMin && t2 <= tMax) return t2;\n    return -1.0;\n}\n\nvec3 normalAt(vec3 p) {\n    return normalize(p);\n}\n", "quadric": "// Analytic ray/quadric intersection for the per-object ray proxy.\n//\n// The quadric is `x\u1d40 Q x = 0` with Q a symmetric 4\u00d74 matrix (uniform\n// `uQuadric`).  Substituting the ray `p = ro + t\u00b7rd` (homogeneous `[p, 1]`)\n// yields the quadratic `a t\u00b2 + b t + c = 0`; the nearest root inside the proxy\n// box `[tMin, tMax]` is the hit and the surface normal is `2 A p + 2 b`, where\n// `A` / `b` are the 3\u00d73 quadratic part and the linear part of Q.\n\nuniform mat4 uQuadric;\n\nfloat intersectRay(vec3 ro, vec3 rd, float tMin, float tMax) {\n    mat3 A = mat3(uQuadric);\n    vec3 b = uQuadric[3].xyz;\n    float c0 = uQuadric[3].w;\n\n    float a = dot(rd, A * rd);\n    float bq = 2.0 * (dot(rd, A * ro) + dot(rd, b));\n    float c = dot(ro, A * ro) + 2.0 * dot(b, ro) + c0;\n\n    // Degenerate (tangent / asymptotic) ray: fall back to the linear root.\n    if (abs(a) < 1e-7) {\n        if (abs(bq) < 1e-7) return -1.0;\n        float t = -c / bq;\n        return (t >= tMin && t <= tMax) ? t : -1.0;\n    }\n\n    float disc = bq * bq - 4.0 * a * c;\n    if (disc < 0.0) return -1.0;\n    float s = sqrt(disc);\n    float t1 = (-bq - s) / (2.0 * a);\n    float t2 = (-bq + s) / (2.0 * a);\n    if (t1 > t2) {\n        float tmp = t1;\n        t1 = t2;\n        t2 = tmp;\n    }\n\n    // Return the nearest root inside the proxy box, not the nearest root on the\n    // unbounded ray: the quadric extends outside the \u00b110 cube, so the closest\n    // intersection can lie in front of the box while the visible one is farther\n    // in.  Skipping to the in-range root keeps the clipped surface continuous.\n    if (t1 >= tMin && t1 <= tMax) return t1;\n    if (t2 >= tMin && t2 <= tMax) return t2;\n    return -1.0;\n}\n\nvec3 normalAt(vec3 p) {\n    mat3 A = mat3(uQuadric);\n    vec3 b = uQuadric[3].xyz;\n    return normalize(2.0 * A * p + 2.0 * b);\n}\n"};

function sendLog() {}
function sendEvent() {}
const IMAGE_STATUS_ID = 'image_status';
function sendImageEvent() {}

// Tanga Viewer — Pure style-diff helper (no DOM, no THREE).
// Decides whether a style change requires rebuilding an entity's mesh rather
// than updating it in place.  Only `color` and `opacity` are cheaply
// applicable in place; any other style field change requires a rebuild so the
// per-kind renderer re-reads every style parameter.

const CHEAP_STYLE_FIELDS = new Set(['color', 'opacity']);

/**
 * Return true when the style of *ent* differs from *prev* in any field other
 * than the cheap, in-place-updatable fields (`color`, `opacity`).
 *
 * `ent.style` and `prev.style` are the resolved style dicts emitted by the
 * serializer; values may be nested objects (e.g. dash patterns, texture
 * labels), so the comparison is a deep JSON equality.
 *
 * @param {object|undefined|null} ent   Merged entity dict (with `.style`).
 * @param {object|undefined|null} prev  Previously applied entity dict.
 * @returns {boolean}
 */
function styleNeedsRebuild(ent, prev) {
    if (!ent || !prev) return false;
    const newStyle = ent.style || {};
    const oldStyle = prev.style || {};
    const keys = new Set([...Object.keys(newStyle), ...Object.keys(oldStyle)]);
    for (const key of keys) {
        if (CHEAP_STYLE_FIELDS.has(key)) continue;
        const a = JSON.stringify(newStyle[key] ?? null);
        const b = JSON.stringify(oldStyle[key] ?? null);
        if (a !== b) return true;
    }
    return false;
}

// Tanga Viewer — Pure fat-line update helper (no DOM, no THREE).

/**
 * Rewrite a fat-line geometry's positions and keep its instance draw bound in
 * sync.
 *
 * three.js r168/r170 cache the draw bound in `geometry._maxInstanceCount` on
 * first render and clear it only on dispose.  `setPositions` replaces the
 * attribute buffers but not that cached bound, so growing a path in place would
 * keep drawing only the original segment count.  Dispose before the rewrite
 * when the count grows; pin `instanceCount` because r168 leaves it at Infinity
 * after `setPositions` (r169+ sets it itself).
 *
 * @param {object} geometry - LineSegmentsGeometry/LineGeometry
 * @param {number[]|Float32Array} positions - flat start/end vertex pairs
 */
function rewriteFatLinePositions(geometry, positions) {
    const count = Math.floor(positions.length / 6);
    const oldCount = geometry.attributes?.instanceStart?.count ?? 0;

    if (count > oldCount) geometry.dispose();

    geometry.setPositions(positions);
    geometry.instanceCount = count;
}

// Shared utilities for Tanga entity/operator renderers.
// Phase 5: Used by per-entity modules and the factory dispatcher.

/**
 * Create a MeshPhongMaterial with sensible defaults for Tanga entities.
 *
 * Critical: depthWrite is disabled for translucent materials (opacity < 0.99)
 * to prevent depth-sorting artifacts.
 */
function makeMaterial(color, opacity = 1.0, doubleSided = false) {
    const c = typeof color === 'string' ? new THREE.Color(color) : color;
    return new THREE.MeshPhongMaterial({
        color: c,
        opacity,
        transparent: opacity < 1.0,
        depthWrite: opacity >= 0.99,
        side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
}

// ── Fat lines (screen-space width) ──────────────────────────
//
// THREE.Line + LineBasicMaterial cannot vary their width: WebGL caps line
// width at 1px on most platforms.  For axes/grid overlays we instead use
// three.js `Line2` fat lines, whose `linewidth` is expressed in
// screen-space pixels (worldUnits: false) and therefore stays constant
// on screen regardless of zoom.

function _lineResolution() {
    const pr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const w = (typeof window !== 'undefined' ? window.innerWidth : 1) * pr;
    const h = (typeof window !== 'undefined' ? window.innerHeight : 1) * pr;
    return new THREE.Vector2(Math.max(1, w), Math.max(1, h));
}

/**
 * Create a LineMaterial for a three.js `Line2` fat line.
 *
 * @param {string|THREE.Color} color
 * @param {number} opacity - 0..1
 * @param {number} lineWidth - line width in screen-space pixels
 * @returns {THREE.ShaderMaterial}
 */
const _lineMaterials = new Set();

function makeLineMaterial(color, opacity = 1.0, lineWidth = 1.0, options = {}) {
    const c = typeof color === 'string' ? new THREE.Color(color) : color;
    const material = new LineMaterial({
        color: c,
        linewidth: Math.max(0.1, lineWidth),
        worldUnits: false,
        transparent: opacity < 1.0,
        opacity,
        depthWrite: opacity >= 0.99,
        resolution: _lineResolution(),
        vertexColors: !!options.vertexColors,
    });
    if (options.dashed) {
        material.dashed = true;
        material.dashSize = options.dashSize ?? 4;
        material.gapSize = options.gapSize ?? 2;
        material.dashScale = options.dashScale ?? 1;
    }
    _lineMaterials.add(material);
    return material;
}

/**
 * Recompute the screen resolution for every registered LineMaterial.
 * Called on window resize / screenshot capture so screen-space line widths
 * stay correct when the drawing buffer size changes.
 */
function updateLineResolutions() {
    const res = _lineResolution();
    for (const m of _lineMaterials) {
        m.resolution.copy(res);
    }
}

function _flattenPoints(points) {
    const out = [];
    for (const p of points) out.push(p.x, p.y, p.z);
    return out;
}

function _flattenSegments(segments) {
    const out = [];
    for (const [a, b] of segments) out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    return out;
}

/**
 * Create a `Line2` fat line through the given points.
 *
 * @param {THREE.Vector3[]} points
 * @param {string|THREE.Color} color
 * @param {number} opacity
 * @param {number} lineWidth - screen-space pixel width
 * @returns {Line2}
 */
function makeFatLine(points, color, opacity = 1.0, lineWidth = 1.0) {
    const material = makeLineMaterial(color, opacity, lineWidth);
    const geometry = new LineGeometry();
    geometry.setPositions(_flattenPoints(points));
    return new Line2(geometry, material);
}

/**
 * Create a `Line2` fat line reusing an existing LineMaterial.
 *
 * @param {THREE.Vector3[]} points
 * @param {THREE.ShaderMaterial} material - a LineMaterial
 * @returns {Line2}
 */
function makeFatLineWithMaterial(points, material) {
    const geometry = new LineGeometry();
    geometry.setPositions(_flattenPoints(points));
    return new Line2(geometry, material);
}

/**
 * Create a `LineSegments2` fat line from independent start/end segment pairs.
 *
 * @param {[THREE.Vector3, THREE.Vector3][]} segments
 * @param {string|THREE.Color} color
 * @param {number} opacity
 * @param {number} lineWidth - screen-space pixel width
 * @returns {LineSegments2}
 */
function _finalizeSegmentsLine(geometry, material) {
    const line = new LineSegments2(geometry, material);
    if (material.dashed) line.computeLineDistances();
    return line;
}

function makeFatSegments(segments, color, opacity = 1.0, lineWidth = 1.0) {
    const material = makeLineMaterial(color, opacity, lineWidth);
    return makeFatSegmentsWithMaterial(segments, material);
}

/**
 * Create a `LineSegments2` fat line reusing an existing LineMaterial.
 *
 * @param {[THREE.Vector3, THREE.Vector3][]} segments
 * @param {THREE.ShaderMaterial} material - a LineMaterial
 * @returns {LineSegments2}
 */
function makeFatSegmentsWithMaterial(segments, material) {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(_flattenSegments(segments));
    return _finalizeSegmentsLine(geometry, material);
}

/**
 * Create a `LineSegments2` fat line from flat [x,y,z, x,y,z, ...] pair data.
 *
 * @param {number[]|Float32Array} flatPositions - consecutive start/end pairs
 * @param {string|THREE.Color} color
 * @param {number} opacity
 * @param {number} lineWidth - screen-space pixel width
 * @returns {LineSegments2}
 */
function makeFatSegmentsFromFlat(flatPositions, color, opacity = 1.0, lineWidth = 1.0) {
    const material = makeLineMaterial(color, opacity, lineWidth);
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(flatPositions);
    return _finalizeSegmentsLine(geometry, material);
}

/**
 * Create a `LineSegments2` fat line from flat positions reusing a material.
 *
 * @param {number[]|Float32Array} flatPositions - consecutive start/end pairs
 * @param {THREE.ShaderMaterial} material - a LineMaterial
 * @returns {LineSegments2}
 */
function makeFatSegmentsFromFlatWithMaterial(flatPositions, material) {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(flatPositions);
    return _finalizeSegmentsLine(geometry, material);
}

/**
 * Create a `LineSegments2` fat line with per-segment start/end colors.
 *
 * @param {number[]|Float32Array} flatPositions - consecutive start/end pairs
 * @param {number[]|Float32Array} flatColors - flat [r,g,b, r,g,b, ...] per vertex
 * @param {number} opacity
 * @param {number} lineWidth - screen-space pixel width
 * @returns {LineSegments2}
 */
function makeFatSegmentsColored(flatPositions, flatColors, opacity = 1.0, lineWidth = 1.0) {
    const material = makeLineMaterial('#ffffff', opacity, lineWidth, { vertexColors: true });
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(flatPositions);
    geometry.setColors(flatColors);
    return _finalizeSegmentsLine(geometry, material);
}

/**
 * Create a quaternion that rotates the Y-axis to point along the given direction.
 * Used to orient cylinders (lines), cones (direction arrows), and planes.
 */
function rotationFromDirection(dx, dy, dz) {
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    return new THREE.Quaternion().setFromUnitVectors(up, dir);
}

/**
 * Create a quaternion that rotates the Z-axis to point along the given normal.
 * Used to orient toruses (circles) and planes.
 */
function rotationFromNormal(nx, ny, nz) {
    const normal = new THREE.Vector3(nx, ny, nz).normalize();
    return new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1), normal
    );
}

/**
 * Tag a mesh with entity metadata for click detection and debugging.
 */
function tagEntity(mesh, ent) {
    // Preserve any renderer-specific userData (e.g. an SDF proxy's `sdfKind`)
    // while tagging the standard entity id/kind/data.
    const prev = mesh.userData || {};
    mesh.userData = { ...prev, entityId: ent.id, kind: ent.kind, data: ent };
}

/**
 * Mark a screen-space marker and (for flat overlay markers) apply its layering.
 *
 * Screen-space point markers keep the entity's exact world position (no z-lift)
 * and are resized every frame by `_updateScreenSpaceMarkers`, which owns their
 * `scale`.  Flat markers (`circle`/`icon`) that sit over coplanar bodies or over
 * a standard point additionally get `renderOrder` + `polygonOffset` so they draw
 * above without a world-space offset (which would introduce zoom-dependent
 * parallax under a perspective camera).  3D markers (`square`/`crosshair`) keep
 * the defaults.
 *
 * @param {import('three').Object3D} mesh
 * @param {boolean} screenSpace
 * @param {{ layered?: boolean }} [opts]
 */
function tagScreenSpaceMarker(mesh, screenSpace, { layered = false } = {}) {
    if (!screenSpace) return;
    mesh.userData.isScreenSpace = true;
    if (layered) {
        mesh.renderOrder = 1;
        if (mesh.material) {
            mesh.material.polygonOffset = true;
            mesh.material.polygonOffsetFactor = -1;
            mesh.material.polygonOffsetUnits = -1;
        }
    }
}

/**
 * Parse a color from an entity dict, using the style object if available.
 * Falls back to flat ent.color, then the provided fallback.
 */
function parseColor(ent, fallback = '#ffffff') {
    if (ent.color) return ent.color;
    return fallback;
}

/**
 * Read a rendering parameter, preferring ent.style.* (Phase 4c) over flat ent.*.
 *
 * @param {object} ent - The entity JSON dict.
 * @param {string} key - The camelCase key (e.g. "size", "tubeRadius").
 * @param {*} fallback - Default value if neither source has the key.
 * @returns {*}
 */
function styleParam(ent, key, fallback) {
    if (ent.style && ent.style[key] !== undefined) return ent.style[key];
    if (ent[key] !== undefined) return ent[key];
    return fallback;
}

/**
 * Numeric equality within a small absolute tolerance.
 */
function approxEqual(a, b, eps = 1e-9) {
    return Math.abs(a - b) < eps;
}

/**
 * Return true when any of the listed content keys changed between *ent* and
 * *prev*.  Numbers compare with ``approxEqual``; arrays/objects compare with
 * deep JSON equality.  Used by the per-kind ``update*`` functions to decide
 * whether the mesh must be rebuilt.
 *
 * @param {object} ent   Merged entity dict.
 * @param {object} prev  Previously applied entity dict.
 * @param {string[]} keys Content-field names owned by this kind.
 * @returns {boolean}
 */
function contentChanged(ent, prev, keys) {
    if (!prev) return false;
    for (const key of keys) {
        const a = ent[key];
        const b = prev[key];
        if (a === undefined && b === undefined) continue;
        if (typeof a === 'number' && typeof b === 'number') {
            if (!approxEqual(a, b)) return true;
        } else if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
            return true;
        }
    }
    return false;
}

/**
 * Apply only the opacity / fill-opacity style fields to a mesh and its
 * children.  Safe for meshes whose colour comes from vertex attributes: a
 * `LineMaterial` colour would multiply the vertex colours, so the colour block
 * must not run there.  Opacity is colour-agnostic and always safe.
 */
function applyOpacityUpdate(mesh, ent) {
    const opacity = styleParam(ent, 'opacity', undefined);
    const fillOpacity = styleParam(ent, 'fill_opacity', undefined);
    if (opacity !== undefined || fillOpacity !== undefined) {
        mesh.traverse((child) => {
            const material = child.material;
            if (!material) return;
            // Surface ShaderMaterials drive alpha via `u_opacity` (and may keep
            // an alpha texture that stays transparent at full opacity).
            if (material.uniforms && material.uniforms.uOpacity) {
                const target = opacity;
                if (target !== undefined) {
                    const alphaTex = !!(material.userData && material.userData._alphaTexture);
                    const flags = opacityFlags(target, { alphaTexture: alphaTex });
                    material.uniforms.uOpacity.value = target;
                    material.transparent = flags.transparent;
                    material.depthWrite = flags.depthWrite;
                    material.needsUpdate = true;
                }
                return;
            }
            if (material.opacity !== undefined) {
                // A fill quad (Rectangle2D) has its own opacity key: the
                // top-level `opacity` drives the outline only.
                const isFill = !!(child.userData && child.userData.isFillQuad);
                if (isFill && fillOpacity === undefined) return;
                const target = isFill ? fillOpacity : opacity;
                if (target !== undefined) {
                    const alphaTex = !!(material.userData && material.userData._alphaTexture);
                    const flags = opacityFlags(target, { alphaTexture: alphaTex });
                    material.opacity = target;
                    material.transparent = flags.transparent;
                    material.depthWrite = flags.depthWrite;
                    material.needsUpdate = true;
                }
            }
        });
    }
}

/**
 * Apply the common, non-structural style fields (opacity, color, scale) to a
 * mesh and its children.  Used by the shared update dispatcher and by
 * per-entity updaters so the mutations are defined in one place.
 */
function applyStyleUpdate(mesh, ent) {
    applyOpacityUpdate(mesh, ent);

    const color = styleParam(ent, 'color', null);
    if (color) {
        const c = new THREE.Color(color);
        mesh.traverse((child) => {
            // A material with vertexColors ignores its base color tint; writing
            // it would clobber per-vertex/per-segment colors on colored paths.
            if (child.material && child.material.color && !child.material.vertexColors) {
                child.material.color.copy(c);
            }
        });
    }

    if (ent.scale) {
        mesh.scale.set(ent.scale[0], ent.scale[1], ent.scale[2]);
    }
}

/**
 * Empty a group for an in-place refill, leaving the group object (and
 * therefore its ``userData``, parents, transforms and registry entry) intact.
 *
 * Detaches nested CSS2D label DOM first — ``Object3D.remove()`` only
 * dispatches ``removed`` on the object itself, not its CSS2D descendants, so
 * without this the labels would linger as ghosts.  ``disposeMaterials: false``
 * is for callers that keep a shared material across the refill (a grid uses
 * one material for every segment line).
 *
 * @param {THREE.Group} group
 * @param {{ disposeMaterials?: boolean }} [opts]
 */
function clearGroupChildren(group, { disposeMaterials = true } = {}) {
    for (const child of [...group.children]) {
        child.traverse((c) => {
            if (c.isCSS2DObject && c.element && c.element.parentNode) {
                c.element.parentNode.removeChild(c.element);
            }
        });
        group.remove(child);
        child.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
            if (c.material && disposeMaterials) {
                if (Array.isArray(c.material)) {
                    c.material.forEach((m) => m.dispose());
                } else {
                    c.material.dispose();
                }
            }
        });
    }
}

/**
 * Return true when an entity whose geometry derives directly from its fields
 * must be rebuilt rather than updated in place.
 *
 * ``prev`` is the previously applied merged entity dict (may be undefined for
 * a brand-new entity; callers invoking this on an in-place path always have it).
 */
function entityRequiresRebuild(ent, prev) {
    // SDF proxies: only structural changes (tree/sdfKind) rebuild the shader;
    // member-transform changes (an SdfGroup) and style-only changes are applied
    // in place by updateSdfProxy (which also resizes the proxy box).
    if (ent.kind === 'sdf') {
        if (!prev) return false;
        if (ent.sdfKind !== prev.sdfKind) return true;
        if (JSON.stringify(ent.tree) !== JSON.stringify(prev.tree)) return true;
        return false;
    }
    // Axis / Axes2D / Axes3D / Grid own their in-place decision in their
    // co-located updaters (updateAxis / updateAxes2D / updateAxes3D /
    // updateGrid); they no longer short-circuit to a rebuild here.
    if (ent.radius !== undefined && (!prev || !approxEqual(ent.radius, prev.radius))) return true;
    if (ent.alignCenter !== undefined && (!prev || !approxEqual(ent.alignCenter, prev.alignCenter))) return true;
    if (ent.extent !== undefined && (!prev || !approxEqual(ent.extent, prev.extent))) return true;
    if (ent.length !== undefined && (!prev || !approxEqual(ent.length, prev.length))) return true;
    if (ent.angle !== undefined && (!prev || !approxEqual(ent.angle, prev.angle))) return true;
    if (ent.span_u !== undefined || ent.span_v !== undefined) {
        const a = JSON.stringify([ent.span_u ?? null, ent.span_v ?? null]);
        const b = JSON.stringify([prev?.span_u ?? null, prev?.span_v ?? null]);
        if (!prev || a !== b) return true;
    }
    if (ent.arrow !== undefined) {
        const a = JSON.stringify(ent.arrow ?? null);
        const b = JSON.stringify(prev?.arrow ?? null);
        if (!prev || a !== b) return true;
    }
    // ── Creation-only geometry fields ──────────────────────────────────────
    // These are read only by the per-kind create*() renderers and are never
    // re-applied by the generic in-place update path, so a change must rebuild
    // the mesh. (`rotation` is intentionally absent: it is applied in place by
    // updateEntityMesh for meshes that carry a top-level Euler triple, keeping
    // rotation-only animation updates rebuild-free.)
    for (const key of ['size', 'radii', 'normal', 'axis', 'startDirection', 'point', 'pointA', 'pointB', 'origin', 'matrix', 'coeffs', 'bound']) {
        if (ent[key] !== undefined &&
            (!prev || JSON.stringify(ent[key]) !== JSON.stringify(prev[key]))) {
            return true;
        }
    }
    for (const key of ['sides', 'discRadius', 'ringCount', 'maxRadius', 'pointSize']) {
        if (ent[key] !== undefined && (!prev || !approxEqual(ent[key], prev[key]))) {
            return true;
        }
    }
    // Motor nests its rotor/translator parameters; compare them structurally.
    if (ent.rotor !== undefined || ent.translator !== undefined) {
        if (!prev ||
            JSON.stringify(ent.rotor ?? null) !== JSON.stringify(prev.rotor ?? null) ||
            JSON.stringify(ent.translator ?? null) !== JSON.stringify(prev.translator ?? null)) {
            return true;
        }
    }
    if (ent.kind !== undefined && ent.kind !== prev?.kind) return true;
    // Any style field other than color/opacity must rebuild, so the per-kind
    // renderer re-reads every style parameter (size, thickness, wireframe,
    // dash patterns, texture labels, double-sided, …).
    if (styleNeedsRebuild(ent, prev)) return true;
    return false;
}

/**
 * Create a 3D arrow group (cylinder shaft + cone head) oriented along a direction.
 *
 * @param {THREE.Color|string} color
 * @param {number} opacity
 * @param {number[]} vec - Direction vector [x, y, z].
 * @param {number} length - Total arrow length.
 * @param {number[]} origin - Start point [x, y, z].
 * @returns {THREE.Group}
 */
function createArrow(color, opacity, vec, length, origin) {
    const g = new THREE.Group();
    const sl = length * 0.75, sr = 0.06;
    const hl = length * 0.25, hr = 0.15;
    const col = typeof color === 'string' ? new THREE.Color(color) : color;
    const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(sr, sr, sl, 8, 1),
        makeMaterial(col, opacity)
    );
    shaft.position.y = sl / 2;
    g.add(shaft);
    const head = new THREE.Mesh(
        new THREE.ConeGeometry(hr, hl, 8, 1),
        makeMaterial(col, opacity)
    );
    head.position.y = sl + hl / 2;
    g.add(head);
    const d = new THREE.Vector3(vec[0], vec[1], vec[2]).normalize();
    g.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
    );
    g.position.set(origin[0], origin[1], origin[2]);
    return g;
}

/**
 * Build the shared rotor visualization (disc arc, outer torus, and axis line)
 * in local coordinates with the rotation axis along local +Z. Callers rotate
 * and position the returned group.
 */
function buildRotorVisual(color, opacity, lineWidth, angle, discRadius) {
    const col = typeof color === 'string' ? new THREE.Color(color) : color;
    const dr = discRadius;
    const absA = Math.abs(angle);
    const segs = Math.max(8, Math.ceil(absA / (Math.PI / 32)));
    const g = new THREE.Group();

    // Disc arc swept by the rotation angle
    g.add(
        new THREE.Mesh(
            new THREE.RingGeometry(dr * 0.15, dr, segs, 1, 0, absA),
            new THREE.MeshBasicMaterial({
                color: col,
                opacity: opacity * 0.8,
                transparent: true,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        )
    );

    // Outer torus (full circle)
    g.add(
        new THREE.Mesh(
            new THREE.TorusGeometry(dr, 0.03, 16, 64),
            makeMaterial(col, opacity * 0.5)
        )
    );

    // Axis line
    const al = dr * 1.6;
    g.add(
        makeFatLine(
            [new THREE.Vector3(0, 0, -al), new THREE.Vector3(0, 0, al)],
            col,
            opacity,
            lineWidth
        )
    );

    return g;
}

/**
 * Add a wireframe overlay to a parent mesh/group using ``WireframeGeometry``
 * and ``LineSegments`` (solid or dashed).
 *
 * @param {THREE.Mesh|THREE.Group} parent - The parent to attach the overlay to.
 * @param {THREE.BufferGeometry} geometry - The geometry whose edges to render.
 * @param {THREE.Color|string} color - Wireframe color.
 * @param {object|null} dashPattern - Dash config dict with ``dash_size``,
 *     ``gap_size``, ``scale``, or ``null`` for solid lines.
 */
function addWireframeOverlay(parent, geometry, color, dashPattern, opacity = 1.0) {
    const wireGeo = new THREE.WireframeGeometry(geometry);
    const flatPositions = wireGeo.attributes.position.array;
    const useDash = dashPattern && dashPattern.dash_size > 0;
    const material = makeLineMaterial(
        color,
        opacity,
        1.0,
        useDash
            ? {
                dashed: true,
                dashSize: dashPattern.dash_size,
                gapSize: dashPattern.gap_size,
                dashScale: dashPattern.scale || 1.0,
            }
            : {}
    );
    const lines = makeFatSegmentsFromFlatWithMaterial(flatPositions, material);
    parent.add(lines);
}

/**
 * Create a group of concentric expanding rings (for Dilator types).
 *
 * @param {THREE.Color|string} color
 * @param {number} opacity
 * @param {number} count - Number of rings.
 * @param {number} maxR - Max ring radius.
 * @param {number[]} origin - Center position [x, y, z].
 * @returns {THREE.Group}
 */
function createDilatorRings(color, opacity, count, maxR, origin) {
    const g = new THREE.Group();
    const minR = 0.3;
    const col = typeof color === 'string' ? new THREE.Color(color) : color;
    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const r = minR + t * (maxR - minR);
        const torus = new THREE.Mesh(
            new THREE.TorusGeometry(r, 0.02, 8, 64),
            makeMaterial(col, opacity * (0.4 + 0.6 * t))
        );
        torus.rotation.x = i % 2 === 0 ? 0 : Math.PI / 2;
        g.add(torus);
    }
    g.position.set(origin[0], origin[1], origin[2]);
    return g;
}

// ── Texture Label Utilities ──────────────────────────────────

/**
 * Check whether a string contains $...$ (inline) or $$...$$ (display)
 * math delimiters.  Used to decide between plain-text and mixed
 * rendering modes.
 *
 * A single unpaired ``$`` is treated as plain text (no mixed mode).
 *
 * @param {string} text
 * @returns {boolean}
 */
function hasMathDelimiters(text) {
    // Must have at least one pair of $$ or $
    return /\$\$/.test(text) || /\$[^$]+\$/.test(text);
}

/**
 * Render text (plain or with ``$...$`` / ``$$...$$`` KaTeX delimiters)
 * onto a canvas via a DOM element + ``html2canvas`` capture.
 *
 * @param {CanvasRenderingContext2D} ctx - Target canvas 2D context.
 * @param {string} text - Text with optional ``$`` / ``$$`` KaTeX delimiters.
 * @param {number} width - Target canvas width.
 * @param {number} height - Target canvas height.
 * @param {number} fontSize - Font size in px for plain text portions.
 * @param {string} color - CSS text color.
 * @returns {Promise<void>}
 */
async function renderToCanvas(ctx, text, width, height, fontSize, color) {
    if (typeof html2canvas === 'undefined') {
        throw new Error('html2canvas not available');
    }

    const div = document.createElement('div');
    div.style.position = 'absolute';
    div.style.left = '0px';
    div.style.top = '0px';
    div.style.width = width + 'px';
    div.style.height = height + 'px';
    div.style.display = 'flex';
    div.style.flexDirection = 'column';
    div.style.alignItems = 'center';
    div.style.justifyContent = 'center';
    div.style.color = color;
    div.style.fontFamily = 'sans-serif';
    div.style.fontSize = fontSize + 'px';
    div.style.lineHeight = '1.5';
    div.style.padding = '20px';
    div.style.boxSizing = 'border-box';
    div.style.background = 'transparent';
    div.style.overflow = 'hidden';
    div.innerHTML = text;

    document.body.appendChild(div);

    try {
        if (typeof renderMathInElement !== 'undefined') {
            renderMathInElement(div, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '$', right: '$', display: false },
                ],
                throwOnError: false,
            });
        }

        const capture = await html2canvas(div, {
            backgroundColor: null,
            scale: 1,
            width: width,
            height: height,
        });
        ctx.drawImage(capture, 0, 0);
    } finally {
        document.body.removeChild(div);
    }
}

/**
 * Render plain text centered on the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} width
 * @param {number} height
 * @param {number} fontSize
 * @param {string} color
 */
function drawPlainText(ctx, text, width, height, fontSize, color) {
    ctx.fillStyle = color;
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2);
}

/**
 * Create a THREE.CanvasTexture from a label string and texture label style.
 *
 * Two modes:
 * - Text contains ``$...$`` / ``$$...$$`` delimiters: rendered via DOM +
 *   ``renderMathInElement`` + ``html2canvas`` capture.
 * - Plain text: drawn directly on canvas with ``ctx.fillText()``.
 *
 * Returns ``null`` if text is falsy or rendering fails.
 *
 * @param {string|null|undefined} text - The label content.
 * @param {object} style - TextureLabelStyle dict from the entity's style.
 *        Expected keys: repeat_u, repeat_v, offset_u, offset_v,
 *        background, resolution, color, font_size.
 * @returns {Promise<THREE.CanvasTexture|null>}
 */
async function createTextureLabel(text, style) {
    if (!text) return null;

    const color = style.color || '#000000';
    const s = style.scale || 1.0;
    const a = style.aspect || 1.0;
    const repeatU = style.repeat_u || 1;
    const repeatV = style.repeat_v || 1;

    // Cell size: each tile gets contentW×contentH pixels.
    // Larger resolution = sharper, larger scale = larger text.
    const baseW = style.resolution || 512;
    const contentW = Math.floor(baseW / repeatU);
    const contentH = Math.floor(baseW / repeatV / 2);

    // Scale/aspect applied to font size, not canvas size.
    // scale=2 → text is 2× larger, aspect=0.5 → half as tall.
    const scaledFontSize = Math.round((style.font_size || 48) * s);

    const canvas = document.createElement('canvas');
    canvas.width = contentW;
    canvas.height = contentH;
    const ctx = canvas.getContext('2d');

    // Background fill
    const bg = (style.background && style.background !== 'transparent')
        ? style.background
        : '#ffffff';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, contentW, contentH);

    // Apply aspect as vertical canvas scale so content is compressed
    // taller or shorter relative to the cell height.
    ctx.save();
    if (a !== 1.0) {
        ctx.translate(0, contentH * (1 - a) / 2);
        ctx.scale(1, a);
    }

    try {
        if (hasMathDelimiters(text)) {
            if (typeof html2canvas === 'undefined') {
                // Math delimiters are present but html2canvas (which rasterizes
                // the KaTeX DOM into the canvas) is unavailable.  Fall back to
                // drawing the raw source text so the label is not silently
                // dropped — plain text renders without html2canvas.
                drawPlainText(ctx, text, contentW, contentH, scaledFontSize, color);
            } else {
                await renderToCanvas(ctx, text, contentW, contentH, scaledFontSize, color);
            }
        } else {
            drawPlainText(ctx, text, contentW, contentH, scaledFontSize, color);
        }
    } catch (err) {
        console.warn('createTextureLabel: rendering failed', err);
        sendLog('warn', 'createTextureLabel: rendering failed', { source: 'utils.js', data: { error: String(err) } });
        ctx.restore();
        return null;
    }
    ctx.restore();

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    if (repeatU > 1 || repeatV > 1) {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeatU, repeatV);
    }

    const offsetU = style.offset_u;
    const offsetV = style.offset_v;
    if (offsetU || offsetV) {
        texture.offset.set(offsetU || 0, offsetV || 0);
    }

    return texture;
}

// Point / HPoint renderer — renders as a small sphere.
// Phase 5: Per-entity module, reads from ent.style.* via styleParam().

function createPoint(ent) {
    const color = parseColor(ent, '#ff4444');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = styleParam(ent, 'size', 0.08);

    // Canonical: a point marker at the origin; placement rides on the node
    // transform (position = the point).
    const geometry = new THREE.SphereGeometry(size, 16, 16);
    const material = makeMaterial(color, opacity);
    const mesh = new THREE.Mesh(geometry, material);
    tagEntity(mesh, ent);
    return mesh;
}

// CrossHairPointStyle renderer — renders a 3D crosshair (three orthogonal cylinders)
// instead of a sphere.  Phase 8b: extended style example.

function createCrossHairPoint(ent) {
    const color = parseColor(ent, '#ff4444');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = styleParam(ent, 'size', 0.3);
    const armThickness = styleParam(ent, 'arm_thickness', size * 0.15);
    const pos = ent.position || [0, 0, 0];

    const group = new THREE.Group();
    const material = makeMaterial(color, opacity);

    // Three orthogonal arms (X, Y, Z)
    const directions = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ];

    for (const [dx, dy, dz] of directions) {
        // Cylinder centered at origin, extending ±size along direction
        const cylGeo = new THREE.CylinderGeometry(armThickness, armThickness, size * 2, 6, 1);
        const cyl = new THREE.Mesh(cylGeo, material);

        // Orient cylinder along direction
        const dir = new THREE.Vector3(dx, dy, dz).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0), dir
        );
        cyl.setRotationFromQuaternion(quat);

        group.add(cyl);
    }

    group.position.set(pos[0], pos[1], pos[2]);
    tagEntity(group, ent);
    tagScreenSpaceMarker(group, styleParam(ent, 'screen_space', false));
    return group;
}

// SquarePointStyle renderer — renders a flat square marker instead of a sphere.
// Phase: interactive rectangles (square ActPoint handles).

function createSquarePoint(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = styleParam(ent, 'size', 0.08);
    const thickness = styleParam(ent, 'thickness', Math.max(size * 0.2, 0.001));
    const pos = ent.position || [0, 0, 0];

    // A thin square slab facing +z: a square in the xy-plane (visible in a 2D
    // top-down view and on the xy-plane in 3D), with a small depth so it is
    // pickable from shallow 3D angles.
    const geometry = new THREE.BoxGeometry(size * 2, size * 2, thickness);
    const mesh = new THREE.Mesh(geometry, makeMaterial(color, opacity));
    mesh.position.set(pos[0], pos[1], pos[2]);
    tagEntity(mesh, ent);
    tagScreenSpaceMarker(mesh, styleParam(ent, 'screen_space', false));
    return mesh;
}

// CirclePointStyle renderer — a flat circle marker (filled disc or outline
// ring) instead of a sphere.

const CIRCLE_POINT_SEGMENTS = 64;

function createCirclePoint(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = styleParam(ent, 'size', 0.08); // circle radius (world units)
    const screenSpace = styleParam(ent, 'screen_space', false);
    const thickness = styleParam(ent, 'thickness', Math.max(size * 0.2, 0.001));
    const filled = styleParam(ent, 'filled', true);
    const pos = ent.position || [0, 0, 0];

    let mesh;
    if (filled) {
        // Filled disc; its opacity is `fill_opacity` (defaulting to `opacity`).
        const fillOpacity = styleParam(ent, 'fill_opacity', opacity);
        mesh = new THREE.Mesh(
            new THREE.CircleGeometry(size, CIRCLE_POINT_SEGMENTS),
            makeMaterial(color, fillOpacity, true)
        );
        mesh.userData.isFillQuad = true;
    } else {
        // Outline ring: a flat annulus whose radial width is `thickness`.
        const inner = Math.max(size - thickness, 0.0005);
        mesh = new THREE.Mesh(
            new THREE.RingGeometry(inner, size, CIRCLE_POINT_SEGMENTS),
            makeMaterial(color, opacity, true)
        );
    }

    // Lift the flat marker slightly above the xy-plane so it renders and
    // raycasts above coplanar bodies at z = 0 (e.g. an image or a rectangle
    // fill) instead of z-fighting with them.  `size` is in world units for
    // world-space markers, but in screen PIXELS for screen-space markers
    // (rescaled later by `_updateScreenSpaceMarkers`).  Screen-space markers
    // must keep the entity's exact z so a perspective camera introduces no
    // zoom-dependent parallax; they are layered above coplanar bodies via
    // `polygonOffset` + `renderOrder` instead of a world-space lift.
    const lift = screenSpace ? 0 : size * 0.1;
    mesh.position.set(pos[0], pos[1], pos[2] + lift);
    tagEntity(mesh, ent);
    tagScreenSpaceMarker(mesh, screenSpace, { layered: true });
    return mesh;
}

// IconPointStyle renderer — a flat quad textured with an icon glyph (Material
// Symbols ligature or a unicode symbol) instead of a sphere.

function _iconParts(icon) {
    const i = icon.indexOf(':');
    if (i === -1) return { family: 'material', name: icon };
    return { family: icon.slice(0, i) || 'material', name: icon.slice(i + 1) };
}

const _iconFontLinks = {
    material: 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200',
};

function _ensureIconFont(family, onReady) {
    const href = _iconFontLinks[family];
    if (!href) return;
    const id = 'tanga-icon-font-' + family;
    if (document.getElementById(id)) {
        if (onReady) onReady();
        return;
    }
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    if (onReady) link.onload = onReady;
    document.head.appendChild(link);
}

function _makeIconTexture(icon) {
    // Draw the glyph in white; the mesh material color tints it, so a color
    // change is applied in place (without re-rendering the canvas).
    const { family, name } = _iconParts(icon);
    const font = family === 'uc'
        ? '48px sans-serif'
        : '48px "Material Symbols Outlined"';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const texture = new THREE.CanvasTexture(canvas);

    const draw = () => {
        ctx.clearRect(0, 0, 64, 64);
        ctx.fillStyle = '#ffffff';
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, 32, 32);
        texture.needsUpdate = true;
    };
    draw();

    if (family === 'material') {
        // The ligature font loads asynchronously; the first draw above may
        // have rendered the raw ligature name with a fallback font.  Redraw
        // once the font is available so the icon shows as a glyph, not text.
        const redraw = () => {
            if (document.fonts && document.fonts.load) {
                document.fonts.load(font).then(draw).catch(() => {});
            }
        };
        _ensureIconFont(family, redraw);
    }
    return texture;
}

function createIconPoint(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = styleParam(ent, 'size', 0.1); // half-extent (world units)
    const screenSpace = styleParam(ent, 'screen_space', false);
    const icon = styleParam(ent, 'icon', '');
    const pos = ent.position || [0, 0, 0];

    const material = makeMaterial(color, opacity, true);
    if (icon) {
        const texture = _makeIconTexture(icon);
        if (texture) {
            material.map = texture;
            material.transparent = true;
            material.depthWrite = false;
            // This material's alpha comes from the glyph texture, not from
            // `material.opacity`; tag it so opacity writers keep `transparent`
            // set and `depthWrite` off (see `applyOpacityUpdate`).
            material.userData = { ...(material.userData || {}), _alphaTexture: true };
        }
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), material);
    // Lift the flat quad slightly above the xy-plane so it renders and
    // raycasts above coplanar bodies at z = 0 (e.g. a rectangle fill)
    // instead of being occluded by them.  `size` is in world units for
    // world-space markers, but in screen PIXELS for screen-space markers
    // (rescaled later by `_updateScreenSpaceMarkers`).  Screen-space markers
    // must keep the entity's exact z so a perspective camera introduces no
    // zoom-dependent parallax; they are layered above coplanar bodies via
    // `polygonOffset` + `renderOrder` instead of a world-space lift.
    const lift = screenSpace ? 0 : size * 0.1;
    mesh.position.set(pos[0], pos[1], pos[2] + lift);
    tagEntity(mesh, ent);
    tagScreenSpaceMarker(mesh, screenSpace, { layered: true });
    return mesh;
}

// Direction renderer — rendered as a 3D arrow (cylinder shaft + cone head).
// Phase 5: Per-entity module.

function createDirection(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const length = styleParam(ent, 'length', 2.0);

    // Canonical: an arrow along +Y from the origin; placement (the direction
    // vector) rides on the node transform.
    const group = new THREE.Group();

    // Arrow shaft
    const shaftLength = length * 0.75;
    const shaftRadius = 0.04;
    const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLength, 8, 1);
    const shaftMat = makeMaterial(color, opacity);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.y = shaftLength / 2;
    group.add(shaft);

    // Arrow head
    const headLength = length * 0.25;
    const headRadius = 0.10;
    const headGeo = new THREE.ConeGeometry(headRadius, headLength, 8, 1);
    const headMat = makeMaterial(color, opacity);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = shaftLength + headLength / 2;
    group.add(head);

    tagEntity(group, ent);
    return group;
}

function updateDirection(mesh, ent, prev) {
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);

    if (ent.length !== undefined && prev && !approxEqual(ent.length, prev.length)) return false;
    return true;
}

// Line renderer — draws a canonical straight segment along +Y from the origin
// to `+Y * length`.  Placement (origin + direction) rides on the node transform.
//
// `length` is a content field: `0` means "infinite line → use the style's
// default length".  Rendering dispatches on the style type:
//   - `LineStyle` (default) → three.js `Line2` fat line; `thickness` is a
//     screen-space pixel width.
//   - `CylinderLineStyle`   → solid `CylinderGeometry`; `thickness` is the
//     cylinder radius in world units.
// Phase 5: Per-entity module.

function isCylinderStyle(ent) {
    return !!(ent.style && ent.style.style_type === 'CylinderLineStyle');
}

function resolveLineLength(ent) {
    // `0` is the "infinite line" sentinel → fall back to the style default.
    return ent.length ? ent.length : styleParam(ent, 'length', 20.0);
}

function createLine(ent) {
    const color = parseColor(ent, '#44ff44');
    const opacity = styleParam(ent, 'opacity', 0.8);
    const length = resolveLineLength(ent);

    const start = new THREE.Vector3(0, 0, 0);
    const end = new THREE.Vector3(0, length, 0);

    if (isCylinderStyle(ent)) {
        const thickness = styleParam(ent, 'thickness', 0.03);
        const geometry = new THREE.CylinderGeometry(thickness, thickness, length, 8, 1);
        const mesh = new THREE.Mesh(geometry, makeMaterial(color, opacity));
        mesh.position.set(0, length / 2, 0);
        tagEntity(mesh, ent);
        return mesh;
    }

    const thickness = styleParam(ent, 'thickness', 1.0);
    const line = makeFatLine([start, end], color, opacity, thickness);
    tagEntity(line, ent);
    return line;
}

function updateLine(mesh, ent, prev) {
    // Switching between fat-line and cylinder rendering requires a rebuild.
    if (prev && isCylinderStyle(ent) !== isCylinderStyle(prev)) return false;
    if (styleNeedsRebuild(ent, prev)) return false;

    const length = resolveLineLength(ent);
    // A length change alters the segment geometry; cheaper to rebuild.
    if (prev && !approxEqual(length, resolveLineLength(prev))) return false;

    if (isCylinderStyle(ent)) {
        mesh.position.set(0, length / 2, 0);
    } else {
        mesh.geometry.setPositions([0, 0, 0, 0, length, 0]);
        const thickness = styleParam(ent, 'thickness', 1.0);
        if (mesh.material && mesh.material.linewidth !== undefined) {
            mesh.material.linewidth = Math.max(0.1, thickness);
        }
    }
    applyStyleUpdate(mesh, ent);
    return true;
}

// Plane renderer — rendered as a double-sided translucent quad
// with optional wireframe overlay.
// Phase 5: Per-entity module.

/**
 * Build the quad geometry for a plane entity.
 *
 * When ``ent.span_u`` / ``ent.span_v`` are present, returns a parallelogram
 * quad (two triangles) whose corners are ``±span_u/2 ± span_v/2`` around the
 * origin (the span vectors are world-space edge vectors; the node transform
 * positions the quad).  Otherwise returns ``null`` and the caller falls back to
 * the default square of half-side ``extent`` centred at the origin (the
 * canonical XY plane).
 */
function _planeGeometry(ent) {
    const spanU = ent.span_u;
    const spanV = ent.span_v;
    if (!Array.isArray(spanU) || !Array.isArray(spanV)) {
        return null;
    }
    const u = new THREE.Vector3(...spanU);
    const v = new THREE.Vector3(...spanV);
    const a = u.clone().multiplyScalar(-0.5).addScaledVector(v, -0.5);
    const b = a.clone().add(u);
    const c = a.clone().add(u).add(v);
    const d = a.clone().add(v);
    const positions = new Float32Array([
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return geometry;
}

async function createPlane(ent) {
    const color = parseColor(ent, '#4488ff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const extent = ent.extent ?? styleParam(ent, 'extent', 10.0);

    const spanGeometry = _planeGeometry(ent);
    const geometry = spanGeometry || new THREE.PlaneGeometry(extent * 2, extent * 2);
    const fallback = makeMaterial(color, opacity, true);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: fallback });
    const mesh = new THREE.Mesh(geometry, material);

    // ── Texture label ──
    const texLabel = ent.style?.texture_label;
    if (texLabel && texLabel.text) {
        // Plane defaults: no offset
        if (texLabel.offset_v === undefined) texLabel.offset_v = 0.0;
        // Default background to entity color so the label blends in
        if (!texLabel.background || texLabel.background === 'transparent') {
            texLabel.background = color;
        }

        const texture = await createTextureLabel(texLabel.text, texLabel);
        if (texture) {
            // Apply align mode
            const align = texLabel.align || 'stretch';
            switch (align) {
                case 'fit':
                    texture.wrapS = THREE.ClampToEdgeWrapping;
                    texture.wrapT = THREE.ClampToEdgeWrapping;
                    texture.repeat.set(1, 1);
                    break;
                case 'repeat':
                    texture.wrapS = THREE.RepeatWrapping;
                    texture.wrapT = THREE.RepeatWrapping;
                    texture.repeat.set(
                        texLabel.repeat_u || 1,
                        texLabel.repeat_v || 1
                    );
                    break;
                case 'stretch':
                default:
                    texture.wrapS = THREE.ClampToEdgeWrapping;
                    texture.wrapT = THREE.ClampToEdgeWrapping;
                    texture.repeat.set(1, 1);
                    break;
            }
            fallback.map = texture;
            fallback.color.set(0xffffff);
            fallback.needsUpdate = true;
        }
    }

    // Wireframe overlay
    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            spanGeometry || new THREE.PlaneGeometry(extent * 2, extent * 2),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// Arc renderer — renders an arcing cylinder (partial torus) in the canonical
// XY plane (normal +Z), starting at +X and sweeping `angle` radians.  Placement
// (origin + axis + startDirection) rides on the node transform.  When
// `ent.arrow` is set (and the arc is not a full turn), a cone arrow tip is
// drawn at the arc's end.
// Phase 5: Per-entity module.

const TWO_PI = 2 * Math.PI;

function resolveArcRadius(ent) {
    return Math.max(ent.radius || 1.0, 0.001);
}

function resolveTubeRadius(ent) {
    return Math.max(ent.tubeRadius || 0.05, 0.001);
}

function resolveAngle(ent) {
    return THREE.MathUtils.clamp(ent.angle ?? TWO_PI, 0, TWO_PI);
}

function createArc(ent) {
    const color = parseColor(ent, '#ffcc44');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const radius = resolveArcRadius(ent);
    const tubeRadius = resolveTubeRadius(ent);
    const angle = resolveAngle(ent);

    const group = new THREE.Group();
    const torus = new THREE.Mesh(
        new THREE.TorusGeometry(radius, tubeRadius, 16, 64, angle),
        makeMaterial(color, opacity)
    );
    group.add(torus);

    // Wireframe overlay
    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            group,
            new THREE.TorusGeometry(radius * 1.005, tubeRadius, 16, 64, angle),
            wfColor,
            dash,
            wfOpacity
        );
    }

    // Arrow tip (cone) at the arc's end — only for a genuine partial arc.
    const arrow = ent.arrow;
    if (arrow && angle < TWO_PI) {
        // Local torus coordinates: arc starts at +X, sweeps CCW in the XY
        // plane; the end point and forward tangent follow from the angle.
        const endPoint = new THREE.Vector3(
            radius * Math.cos(angle),
            radius * Math.sin(angle),
            0
        );
        const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(arrow.radius, arrow.length, 16, 1),
            makeMaterial(color, opacity)
        );
        cone.setRotationFromQuaternion(rotationFromDirection(tangent.x, tangent.y, tangent.z));
        cone.position.copy(endPoint).addScaledVector(tangent, arrow.length / 2);
        group.add(cone);
    }

    tagEntity(group, ent);
    return group;
}

function updateArc(mesh, ent, prev) {
    // Any structural change alters the swept geometry; cheaper to rebuild.
    if (prev && !approxEqual(resolveArcRadius(ent), resolveArcRadius(prev))) return false;
    if (prev && !approxEqual(resolveTubeRadius(ent), resolveTubeRadius(prev))) return false;
    if (prev && !approxEqual(resolveAngle(ent), resolveAngle(prev))) return false;
    if (styleNeedsRebuild(ent, prev)) return false;

    const a = ent.arrow || null;
    const b = prev?.arrow || null;
    if (!!a !== !!b) return false;
    if (
        a && b &&
        (!approxEqual(a.length, b.length) || !approxEqual(a.radius, b.radius))
    ) return false;

    applyStyleUpdate(mesh, ent);
    return true;
}

// Circle renderer — a torus (tube) by default, or a thick screen-space line
// when styled with `CircleStyle`. Phase 5: Per-entity module.

const CIRCLE_SEGMENTS = 96;

function isLineStyle(ent) {
    return !!(ent.style && ent.style.style_type === 'CircleStyle');
}

function createLineCircle(ent) {
    const color = parseColor(ent, '#ff44ff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const radius = Math.max(ent.radius || 1.0, 0.001);

    const group = new THREE.Group();

    // Optional semi-transparent fill disc under the outline.
    if (styleParam(ent, 'fill', false)) {
        const fillOpacity = styleParam(ent, 'fill_opacity', 0.2);
        const fillGeo = new THREE.CircleGeometry(radius, CIRCLE_SEGMENTS);
        const fill = new THREE.Mesh(fillGeo, makeMaterial(color, fillOpacity, true));
        fill.userData.isFillQuad = true;
        group.add(fill);
    }

    // Canonical: a circle in the XY plane centered at the origin.
    const points = [];
    for (let i = 0; i <= CIRCLE_SEGMENTS; i++) {
        const t = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
        points.push(new THREE.Vector3(radius * Math.cos(t), radius * Math.sin(t), 0));
    }

    group.add(makeFatLine(points, color, opacity, thickness));
    tagEntity(group, ent);
    return group;
}

function createCircle(ent) {
    if (isLineStyle(ent)) {
        return createLineCircle(ent);
    }

    const color = parseColor(ent, '#ff44ff');
    const opacity = styleParam(ent, 'opacity', 0.7);
    const radius = Math.max(ent.radius || 1.0, 0.001);
    const tubeRadius = styleParam(ent, 'tubeRadius', 0.03);
    const wireframe = styleParam(ent, 'wireframe', false);

    const wireframeOnly = wireframe && opacity === 0;

    // Canonical: a torus (circle) in the XY plane (normal +Z) at the origin.
    const geometry = new THREE.TorusGeometry(radius, tubeRadius, 16, 64);
    const mesh = wireframeOnly
        ? new THREE.Group()
        : new THREE.Mesh(geometry, makeMaterial(color, opacity));

    // Wireframe overlay
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.TorusGeometry(radius * 1.005, tubeRadius, 16, 64),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

function updateCircle(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['radius', 'tubeRadius'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    // Switching between the tube and thick-line style requires a rebuild.
    const curLine = isLineStyle(ent);
    const prevLine = prev ? isLineStyle(prev) : false;
    if (curLine !== prevLine) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Cone renderer — a double cone (two open cone halves) along the canonical +Y
// axis with its apex at the origin.  Placement (vertex + axis) rides on the
// node transform.
// Phase 6: Per-entity module.

function resolveHeight(ent) {
    return Math.max(styleParam(ent, 'extent', 2.0), 0.001);
}

function createCone(ent) {
    const color = parseColor(ent, '#ffaa00');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const halfAngle = Math.max(ent.halfAngle || 0.3, 0.01);
    const height = resolveHeight(ent);
    const radius = height * Math.tan(halfAngle);
    const wireframe = styleParam(ent, 'wireframe', false);

    const group = new THREE.Group();
    const material = createSurfaceMaterial(ent, { fallbackMaterial: makeMaterial(color, opacity) });

    for (const sign of [1, -1]) {
        const d = new THREE.Vector3(0, sign, 0);
        const mesh = new THREE.Mesh(
            new THREE.ConeGeometry(radius, height, 48, 1, true),
            material
        );
        // ConeGeometry apex is at +height/2 along +y; orient +y along `d` and
        // place the apex at the origin.
        mesh.setRotationFromQuaternion(rotationFromDirection(d.x, d.y, d.z));
        mesh.position.set(
            -d.x * height / 2,
            -d.y * height / 2,
            -d.z * height / 2,
        );
        group.add(mesh);

        if (wireframe) {
            const wfColor = styleParam(ent, 'wireframe_color', null) || color;
            const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
            const dash = styleParam(ent, 'wireframe_dash', null);
            addWireframeOverlay(
                mesh,
                new THREE.ConeGeometry(radius * 1.005, height, 24, 1, true),
                wfColor,
                dash,
                wfOpacity
            );
        }
    }

    tagEntity(group, ent);
    return group;
}

function updateCone(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['halfAngle'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Cylinder renderer — renders a solid cylinder along the canonical +Y axis,
// spanning `length` with cross-section `radius`.  Placement (origin + axis +
// `alignCenter` offset) rides on the node transform.
// Phase 4: Per-entity module.

function resolveCylinderLength(ent) {
    return Math.max(ent.length || 1.0, 0.001);
}

function resolveCylinderRadius(ent) {
    return Math.max(ent.radius || 0.1, 0.001);
}

function createCylinder(ent) {
    const color = parseColor(ent, '#44aaff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const radius = resolveCylinderRadius(ent);
    const length = resolveCylinderLength(ent);

    // CylinderGeometry is centered at its own origin along +Y.
    const geometry = new THREE.CylinderGeometry(radius, radius, length, 24, 1);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: makeMaterial(color, opacity) });
    const mesh = new THREE.Mesh(geometry, material);

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, length, 24, 1),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

function updateCylinder(mesh, ent, prev) {
    // A radius/length change alters the geometry; cheaper to rebuild.
    if (prev && !approxEqual(resolveCylinderLength(ent), resolveCylinderLength(prev))) return false;
    if (prev && !approxEqual(resolveCylinderRadius(ent), resolveCylinderRadius(prev))) return false;
    if (styleNeedsRebuild(ent, prev)) return false;

    applyStyleUpdate(mesh, ent);
    return true;
}

// Box renderer — a solid box, optionally rotated via an Euler triple.
// Phase 4: Per-entity module.

function createBox(ent) {
    const color = parseColor(ent, '#88ccff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = ent.size || [1, 1, 1];

    // Canonical: an axis-aligned box centered at the origin; placement (center
    // + rotation quaternion) rides on the node transform.
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: makeMaterial(color, opacity) });
    const mesh = new THREE.Mesh(geometry, material);

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.BoxGeometry(size[0] * 1.005, size[1] * 1.005, size[2] * 1.005),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// Disk renderer — a flat, circular slab oriented along `normal`.
// Phase 4: Per-entity module.

function createDisk(ent) {
    const color = parseColor(ent, '#ff8844');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const radius = Math.max(ent.radius || 1.0, 0.001);
    const thickness = Math.max(styleParam(ent, 'thickness', 0.02), 0.001);
    // Canonical plane is XY (normal +Z): the disk slab's cylinder axis (+Y) is
    // rotated to +Z once.  Placement rides on the node transform.
    const normal = [0, 0, 1];

    const geometry = new THREE.CylinderGeometry(radius, radius, thickness, 48, 1);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: makeMaterial(color, opacity) });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.setRotationFromQuaternion(
        rotationFromDirection(normal[0], normal[1], normal[2])
    );

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, thickness, 48, 1),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// Ellipse renderer — a 2D ellipse drawn as a screen-space fat line, plus an
// optional semi-transparent fill disc under the outline (so the body is easy
// to click/select, like a filled Rectangle2D).
// Phase 4: Per-entity module.

const ELLIPSE_SEGMENTS = 128;

function createEllipse(ent) {
    const color = parseColor(ent, '#ff44ff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const radiusU = Math.max(ent.radiusU ?? 1.0, 0.001);
    const radiusV = Math.max(ent.radiusV ?? 0.5, 0.001);
    const angle = ent.angle || 0.0;

    const group = new THREE.Group();

    // Optional semi-transparent fill disc under the outline.
    if (styleParam(ent, 'fill', false)) {
        const fillOpacity = styleParam(ent, 'fill_opacity', 0.2);
        const fillGeo = new THREE.CircleGeometry(1, ELLIPSE_SEGMENTS);
        const fill = new THREE.Mesh(fillGeo, makeMaterial(color, fillOpacity, true));
        // A unit disc scaled to the ellipse radii, in the canonical XY plane.
        fill.scale.set(radiusU, radiusV, 1);
        // Mark the fill so style updates apply `fill_opacity` (not the
        // top-level outline `opacity`) to it.
        fill.userData.isFillQuad = true;
        group.add(fill);
    }

    // Canonical: an ellipse in the XY plane at the origin, `radiusU` along +X
    // and `radiusV` along +Y.  Placement (center + normal + dirU/dirV) rides on
    // the node transform.
    const points = [];
    for (let i = 0; i <= ELLIPSE_SEGMENTS; i++) {
        const t = (2 * Math.PI * i) / ELLIPSE_SEGMENTS;
        points.push(new THREE.Vector3(radiusU * Math.cos(t), radiusV * Math.sin(t), 0));
    }

    group.add(makeFatLine(points, color, opacity, thickness));

    // In-plane rotation about the plane normal (canonical +Z), applied on top of
    // the node transform that places dir_u/dir_v + normal.
    if (angle) {
        group.rotateZ(angle);
    }

    tagEntity(group, ent);
    return group;
}

function updateEllipse(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['radiusU', 'radiusV', 'angle'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Ellipsoid renderer — a unit sphere scaled by per-axis radii.
// Phase 4: Per-entity module.

function createEllipsoid(ent) {
    const color = parseColor(ent, '#ffaa00');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const radii = ent.radii || [1, 1, 1];

    // Canonical: a unit sphere scaled by per-axis radii at the origin;
    // placement (center + rotation quaternion) rides on the node transform.
    const geometry = new THREE.SphereGeometry(1, 32, 32);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: makeMaterial(color, opacity) });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(radii[0], radii[1], radii[2]);

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        const wfGeo = new THREE.SphereGeometry(1.005, 24, 24);
        wfGeo.scale(radii[0], radii[1], radii[2]);
        addWireframeOverlay(mesh, wfGeo, wfColor, dash, wfOpacity);
    }

    tagEntity(mesh, ent);
    return mesh;
}

// PartialDisk renderer — a flat, pie-shaped slab oriented along `normal`.
// Phase 4: Per-entity module.

/**
 * Build a quaternion that maps local +Y to `normal` and local +Z to
 * `inPlane`. `inPlane` is assumed perpendicular to `normal`.
 */
function rotationFromAxes(normal, inPlane) {
    const y = new THREE.Vector3(...normal).normalize();
    const z = new THREE.Vector3(...inPlane).normalize();
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    const zOrtho = new THREE.Vector3().crossVectors(x, y).normalize();
    const m = new THREE.Matrix4().makeBasis(x, y, zOrtho);
    return new THREE.Quaternion().setFromRotationMatrix(m);
}

function createPartialDisk(ent) {
    const color = parseColor(ent, '#ffcc44');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const radius = Math.max(ent.radius || 1.0, 0.001);
    const thickness = Math.max(styleParam(ent, 'thickness', 0.02), 0.001);
    // Canonical plane is XY (normal +Z), sector start is +X; placement rides on
    // the node transform.
    const normal = [0, 0, 1];
    const startDirection = [1, 0, 0];
    const angle = Math.min(Math.max(ent.angle ?? 2 * Math.PI, 0.0), 2 * Math.PI);

    // The sector is symmetric about its bisector (matching the SDF primitive,
    // which is symmetric about local +Z). The bisector is `startDirection`
    // rotated by half the sweep about `normal`.
    const n = new THREE.Vector3(...normal).normalize();
    const s = new THREE.Vector3(...startDirection).normalize();
    const bisector = s.clone().multiplyScalar(Math.cos(angle / 2)).add(
        new THREE.Vector3().crossVectors(n, s).multiplyScalar(Math.sin(angle / 2))
    );

    const geometry = new THREE.CylinderGeometry(
        radius, radius, thickness, 48, 1, false, -angle / 2, angle
    );
    const mesh = new THREE.Mesh(geometry, makeMaterial(color, opacity));
    mesh.setRotationFromQuaternion(rotationFromAxes(normal, bisector));

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.CylinderGeometry(
                radius * 1.005, radius * 1.005, thickness, 48, 1, false,
                -angle / 2, angle
            ),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// RegularPolygon renderer — a flat, regular n-gon prism oriented along `normal`.
// Phase 4: Per-entity module.

function createRegularPolygon(ent) {
    const color = parseColor(ent, '#44ffaa');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const radius = Math.max(ent.radius || 1.0, 0.001);
    const sides = Math.max(Math.floor(ent.sides || 6), 3);
    const thickness = Math.max(styleParam(ent, 'thickness', 0.02), 0.001);
    // Canonical plane is XY (normal +Z); the in-plane `angle` rotates about the
    // cylinder axis (+Y, now mapped to +Z).  Placement rides on the node transform.
    const normal = [0, 0, 1];
    const angle = ent.angle || 0.0;

    // CylinderGeometry with `radialSegments = sides` yields a regular n-gon.
    const geometry = new THREE.CylinderGeometry(radius, radius, thickness, sides, 1);
    const mesh = new THREE.Mesh(geometry, makeMaterial(color, opacity));
    mesh.setRotationFromQuaternion(
        rotationFromDirection(normal[0], normal[1], normal[2])
    );
    if (angle) {
        mesh.rotateY(angle);
    }

    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, thickness, sides, 1),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// Rectangle2D renderer — a flat rectangle: outline (fat line) + optional fill.
// Phase: interactive rectangles.

function createRectangle2D(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const size = ent.size || [1, 1];
    // Canonical plane is XY (normal +Z); placement rides on the node transform.
    const angle = ent.angle || 0.0;

    const group = new THREE.Group();

    // Optional semi-transparent fill under the outline.
    if (styleParam(ent, 'fill', false)) {
        const fillOpacity = styleParam(ent, 'fill_opacity', 0.2);
        const fillGeo = new THREE.PlaneGeometry(size[0], size[1]);
        const fill = new THREE.Mesh(fillGeo, makeMaterial(color, fillOpacity, true));
        // Mark the fill so style updates apply `fill_opacity` (not the
        // top-level outline `opacity`) to it.
        fill.userData.isFillQuad = true;
        group.add(fill);
    }

    // Outline: a fat-line rectangle loop (4 segments) in the local xy-plane.
    const hw = size[0] / 2;
    const hh = size[1] / 2;
    const thickness = styleParam(ent, 'thickness', 2.0);
    const outline = makeFatSegmentsFromFlat([
        -hw, -hh, 0,  hw, -hh, 0,
         hw, -hh, 0,  hw,  hh, 0,
         hw,  hh, 0, -hw,  hh, 0,
        -hw,  hh, 0, -hw, -hh, 0,
    ], color, opacity, thickness);
    group.add(outline);

    if (angle) {
        group.rotateZ(angle);
    }

    tagEntity(group, ent);
    return group;
}

// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Frustum renderer — four corner lines from the near end (or apex) to the far
// end, end-plane outlines, and optional translucent faces.

function _quadGeometry(a, b, c, d) {
    const positions = new Float32Array([
        a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
        a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2],
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
}

function _fillFace(group, a, b, c, d, color, opacity) {
    const mesh = new THREE.Mesh(_quadGeometry(a, b, c, d), makeMaterial(color, opacity, true));
    mesh.userData.isFillQuad = true;
    group.add(mesh);
}

function _corners(y, hw, hh) {
    return [
        [-hw, y, -hh],
        [hw, y, -hh],
        [hw, y, hh],
        [-hw, y, hh],
    ];
}

function createFrustum(ent) {
    const color = parseColor(ent, '#88ccff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const near = ent.near ?? 0.0;
    const far = Math.max(ent.far ?? 1.0, 0.001);
    const halfWidth = Math.max(ent.halfWidth ?? 1.0, 0.001);
    const halfHeight = Math.max(ent.halfHeight ?? 1.0, 0.001);
    const apex = near <= 0.0;

    // Canonical: apex at the origin (or the near plane at +Y `near`), the far
    // plane at +Y `far`, half-extents along +X / +Z.  The near half-extents
    // follow by similar triangles.  Placement rides on the node transform.
    const farCorners = _corners(far, halfWidth, halfHeight);
    const nearHalfWidth = halfWidth * (near / far);
    const nearHalfHeight = halfHeight * (near / far);
    const nearCorners = apex
        ? [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
        : _corners(near, nearHalfWidth, nearHalfHeight);

    const group = new THREE.Group();

    // Corner lines: near[i] -> far[i] (from the apex when collapsed).
    const cornerLines = [];
    for (let i = 0; i < 4; i++) {
        cornerLines.push(...nearCorners[i], ...farCorners[i]);
    }
    group.add(makeFatSegmentsFromFlat(cornerLines, color, opacity, thickness));

    // End-plane outlines.
    const nearLoop = [];
    const farLoop = [];
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (!apex) nearLoop.push(...nearCorners[i], ...nearCorners[j]);
        farLoop.push(...farCorners[i], ...farCorners[j]);
    }
    if (!apex) group.add(makeFatSegmentsFromFlat(nearLoop, color, opacity, thickness));
    group.add(makeFatSegmentsFromFlat(farLoop, color, opacity, thickness));

    // Optional translucent faces.
    if (styleParam(ent, 'fill', false)) {
        const fillOpacity = styleParam(ent, 'fill_opacity', 0.2);
        _fillFace(group, farCorners[0], farCorners[1], farCorners[2], farCorners[3], color, fillOpacity);
        if (!apex) {
            _fillFace(group, nearCorners[0], nearCorners[1], nearCorners[2], nearCorners[3], color, fillOpacity);
            for (let i = 0; i < 4; i++) {
                const j = (i + 1) % 4;
                _fillFace(group, nearCorners[i], nearCorners[j], farCorners[j], farCorners[i], color, fillOpacity);
            }
        } else {
            for (let i = 0; i < 4; i++) {
                const j = (i + 1) % 4;
                _fillFace(group, nearCorners[0], farCorners[i], farCorners[j], nearCorners[0], color, fillOpacity);
            }
        }
    }

    tagEntity(group, ent);
    return group;
}

// Hyperbola renderer — samples both branches as a fat-line curve, in the
// canonical XY plane (transverse dir1 → +X, conjugate dir2 → +Y).

function createHyperbola(ent) {
    const color = parseColor(ent, '#ff44ff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const a = Math.max(ent.a || 1.0, 0.001);
    const b = Math.max(ent.b || 1.0, 0.001);
    // `extent` is a spatial half-size; stop sampling once a branch leaves it.
    const extent = Math.max(styleParam(ent, 'extent', 5.0), 0.001);
    const segments = 128;

    // Bound the parameter so both branches stay within the extent box.
    // acosh needs its argument >= 1; asinh needs it >= 0.
    const tMax = Math.min(
        Math.acosh(Math.max(1.0, extent / a)),
        Math.asinh(Math.max(0.0, extent / b)),
    );

    const group = new THREE.Group();
    for (const sign of [1, -1]) {
        const points = [];
        for (let i = 0; i <= segments; i++) {
            const t = -tMax + (2 * tMax * i) / segments;
            points.push(
                new THREE.Vector3(sign * a * Math.cosh(t), b * Math.sinh(t), 0),
            );
        }
        group.add(makeFatLine(points, color, opacity, thickness));
    }

    tagEntity(group, ent);
    return group;
}

function updateHyperbola(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['a', 'b'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Parabola renderer — samples the curve as a fat-line polyline, in the
// canonical frame (opens along +Y, transverse along +X, vertex at the origin).

function createParabola(ent) {
    const color = parseColor(ent, '#ff44ff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const p = Math.max(ent.p || 1.0, 0.001);
    // `extent` is a spatial half-size; bound the parameter so the curve stays
    // within the extent box along both the axis and the transverse direction.
    const extent = Math.max(styleParam(ent, 'extent', 5.0), 0.001);
    const tMax = Math.min(extent, Math.sqrt(2 * p * extent));
    const segments = 128;

    const points = [];
    for (let i = 0; i <= segments; i++) {
        const t = -tMax + (2 * tMax * i) / segments;
        const s = (t * t) / (2 * p);
        points.push(new THREE.Vector3(t, s, 0));
    }

    const line = makeFatLine(points, color, opacity, thickness);
    tagEntity(line, ent);
    return line;
}

function updateParabola(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['p'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Line pair renderer — draws the two member lines (world-space, baked) as a
// group.  Member lines carry their own origin/direction, so they are rendered
// inline rather than through the canonical `createLine`.

function _bakedLine(wire, ent) {
    const color = parseColor(ent, '#44ff44');
    const opacity = styleParam(ent, 'opacity', 0.8);
    const thickness = styleParam(ent, 'thickness', 1.0);
    const origin = new THREE.Vector3(...(wire.origin || [0, 0, 0]));
    const dir = new THREE.Vector3(...(wire.direction || [1, 0, 0])).normalize();
    const length = wire.length ?? styleParam(ent, 'length', 20.0);
    const end = origin.clone().addScaledVector(dir, length);
    return makeFatLine([origin, end], color, opacity, thickness);
}

function createLinePair(ent) {
    const group = new THREE.Group();
    for (const wire of [ent.line1, ent.line2]) {
        if (!wire) continue;
        group.add(_bakedLine(wire, ent));
    }
    tagEntity(group, ent);
    return group;
}

function updateLinePair(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['line1', 'line2'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Plane pair renderer — draws the two member planes (world-space, baked) as a
// group.  Member planes carry their own point/normal, so they are rendered
// inline rather than through the canonical `createPlane`.

function _bakedPlane(wire, ent) {
    const color = parseColor(ent, '#4488ff');
    const opacity = styleParam(ent, 'opacity', 0.3);
    const extent = wire.extent ?? styleParam(ent, 'extent', 10.0);
    const geometry = new THREE.PlaneGeometry(extent * 2, extent * 2);
    const mesh = new THREE.Mesh(geometry, makeMaterial(color, opacity, true));
    const point = wire.point || [0, 0, 0];
    const normal = wire.normal || [0, 0, 1];
    mesh.position.set(point[0], point[1], point[2]);
    mesh.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(...normal).normalize(),
        ),
    );
    return mesh;
}

async function createPlanePair(ent) {
    const group = new THREE.Group();
    for (const wire of [ent.plane1, ent.plane2]) {
        if (!wire) continue;
        group.add(_bakedPlane(wire, ent));
    }
    tagEntity(group, ent);
    return group;
}

function updatePlanePair(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['plane1', 'plane2'])) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

// Curve renderer — draws each path (a list of 3D points) as a fat polyline.

function _applyCurveRendering(group, ent) {
    applyDepthBiasAndOrder(group, {
        depthBias: styleParam(ent, 'depth_bias', null),
        renderOrder: styleParam(ent, 'render_order', null),
    });
}

function createCurve(ent) {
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

function updateCurve(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['paths', 'group_keys'])) return false;
    applyStyleUpdate(mesh, ent);
    _applyCurveRendering(mesh, ent);
    return true;
}

// Point set renderer — draws each point as a small sphere in a group.

function createPointSet(ent) {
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

function updatePointSet(mesh, ent, prev) {
    if (contentChanged(ent, prev, ['points', 'group_keys'])) return false;
    applyStyleUpdate(mesh, ent);
    return true;
}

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
const SIDE_FRONT = 0;
/** DoubleSide numeric value (matches `THREE.DoubleSide`). */
const SIDE_DOUBLE = 2;

/**
 * The shared opacity → transparent/depthWrite rule.
 *
 * @param {number} opacity
 * @param {{alphaTexture?: boolean}} [options]
 * @returns {{transparent: boolean, depthWrite: boolean}}
 */
function opacityFlags(opacity, options = {}) {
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
function applyTransparencyStrategy(material, options = {}) {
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
function applyDepthBias(material, depthBias) {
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
function applyDepthBiasAndOrder(root, options = {}) {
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

const GROUP_HEX3_RE = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const GROUP_HEX6_RE = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/**
 * Parse a `#rgb` / `#rrggbb` CSS colour into `{r, g, b}` (0..1), or null.
 *
 * @param {unknown} value
 * @returns {{r: number, g: number, b: number}|null}
 */
function parseGroupHexColor(value) {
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
function writeColor(target, value) {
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
function createGroupStyleState({ key, material, base, setVisible }) {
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
function applyGroupStyle(state, patch) {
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
function groupKeysOf(ent) {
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
function applyEntityGroupStyles(root, styles) {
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

// Tanga Viewer — Pure mesh-geometry helpers (no THREE / DOM).
//
// Shared by the Mesh renderer (`mesh.js`) and the Node unit tests.  Keeps the
// array layout, the per-group triangle ranges and the in-place-update decision
// testable without a WebGL / three.js runtime.
//
// Wire layout (JSON): `{positions: [[x,y,z]…], indices: [[a,b,c]…],
// groups: [{key, start, count, visible}], normals: [[x,y,z]…] | null}` where
// `start`/`count` are in **triangles** (the renderer converts them to
// index-count units for `BufferGeometry.addGroup`).

/**
 * Flatten an entity's vertex array into a `Float32Array`.
 *
 * @param {number[][]} triples
 * @returns {Float32Array}
 */
function flattenTriples(triples) {
    const out = new Float32Array((triples || []).length * 3);
    let i = 0;
    for (const p of triples || []) {
        out[i++] = p[0];
        out[i++] = p[1];
        out[i++] = p[2];
    }
    return out;
}

/**
 * Flatten an entity's triangle-index array into a `Uint32Array`.
 *
 * @param {number[][]} triples
 * @returns {Uint32Array}
 */
function flattenIndices(triples) {
    const out = new Uint32Array((triples || []).length * 3);
    let i = 0;
    for (const t of triples || []) {
        out[i++] = t[0];
        out[i++] = t[1];
        out[i++] = t[2];
    }
    return out;
}

/**
 * Normalise a wire group dict to a renderer group descriptor.
 *
 * @param {object} g
 * @returns {{key: string, start: number, count: number, visible: boolean}}
 */
function normalizeGroup(g) {
    return {
        key: g.key,
        start: g.start,
        count: g.count,
        visible: g.visible !== false,
    };
}

/**
 * Build the typed arrays and group descriptors for a Mesh entity.
 *
 * @param {object} ent - The entity JSON dict.
 * @returns {{positions: Float32Array, indices: Uint32Array,
 *            normals: Float32Array|null, groups: object[],
 *            vertexCount: number, triangleCount: number}}
 */
function buildMeshArrays(ent) {
    const positions = flattenTriples(ent.positions);
    const indices = flattenIndices(ent.indices);
    const normals = ent.normals ? flattenTriples(ent.normals) : null;
    const groups = (ent.groups || []).map(normalizeGroup);
    return {
        positions,
        indices,
        normals,
        groups,
        vertexCount: positions.length / 3,
        triangleCount: indices.length / 3,
    };
}

/**
 * Return the group descriptor that contains triangle `triangleIndex`, or null
 * when the triangle is outside every group.
 *
 * @param {object[]} groupRanges
 * @param {number} triangleIndex
 * @returns {object|null}
 */
function groupRangeForTriangle(groupRanges, triangleIndex) {
    if (!Array.isArray(groupRanges) || !Number.isInteger(triangleIndex)) return null;
    for (const g of groupRanges) {
        if (triangleIndex >= g.start && triangleIndex < g.start + g.count) return g;
    }
    return null;
}

/**
 * Return the vertex/triangle/group counts that define a Mesh's buffer layout.
 *
 * Reads the JSON arrays when present and the `mesh_meta` binary-frame summary
 * otherwise, so the in-place-update decision works for both wire paths.
 *
 * @param {object} ent
 * @returns {{vertexCount: number, triangleCount: number,
 *            groupSignature: string, hasNormals: boolean}}
 */
function meshLayout(ent) {
    const meta = ent && ent.mesh_meta;
    if (meta) {
        const groups = meta.groups || [];
        return {
            vertexCount: meta.vertex_count || 0,
            triangleCount: meta.index_count || 0,
            groupSignature: JSON.stringify(groups.map((g) => [g.key, g.start, g.count])),
            hasNormals: !!meta.has_normals,
        };
    }
    const groups = (ent && ent.groups) || [];
    return {
        vertexCount: ((ent && ent.positions) || []).length,
        triangleCount: ((ent && ent.indices) || []).length,
        groupSignature: JSON.stringify(groups.map((g) => [g.key, g.start, g.count])),
        hasNormals: !!(ent && ent.normals),
    };
}

/**
 * Resolve the typed arrays for a Mesh entity.
 *
 * When the entity carries `mesh_meta` the arrays come from the decoded binary
 * frame (`frame` — see `mesh-frames.js`); if the frame has not arrived the
 * JSON arrays are used as the fallback, and `null` means neither source is
 * available.  An entity without `mesh_meta` uses its JSON arrays directly.
 *
 * @param {object} ent
 * @param {object|null} frame - A decoded mesh frame (or null).
 * @returns {{positions: Float32Array, indices: Uint32Array,
 *            normals: Float32Array|null, groups: object[],
 *            vertexCount: number, triangleCount: number}|null}
 */
function resolveMeshArrays(ent, frame) {
    if (ent && ent.mesh_meta) {
        if (frame) {
            return {
                positions: frame.positions,
                indices: frame.indices,
                normals: frame.normals || null,
                groups: (ent.mesh_meta.groups || []).map(normalizeGroup),
                vertexCount: frame.vertexCount,
                triangleCount: frame.triangleCount,
            };
        }
        if (Array.isArray(ent.positions) && Array.isArray(ent.indices)) {
            return buildMeshArrays(ent);
        }
        return null;
    }
    return buildMeshArrays(ent);
}

/**
 * Decide whether `updateMesh` can rewrite the buffers in place.
 *
 * In-place updates are possible only when the vertex count, triangle count,
 * group ranges and normal presence all stayed the same; a mismatch means the
 * caller must rebuild the mesh.
 *
 * @param {object} ent - New entity dict.
 * @param {object|undefined|null} prev - Previously applied entity dict.
 * @returns {boolean}
 */
function canUpdateMeshInPlace(ent, prev) {
    if (!prev) return false;
    const a = meshLayout(ent);
    const b = meshLayout(prev);
    return (
        a.vertexCount === b.vertexCount &&
        a.triangleCount === b.triangleCount &&
        a.groupSignature === b.groupSignature &&
        a.hasNormals === b.hasNormals
    );
}

// Mesh renderer — an indexed triangle BufferGeometry whose named triangle
// groups map onto three.js geometry groups (one material per group).
//
// `mesh.userData.groupKeys` / `groupRanges` (triangle units) are the
// sub-shape addressing the picking/group-style layers rely on.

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

function createMesh(ent) {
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

function updateMesh(mesh, ent, prev) {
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

// Sphere renderer — rendered as a sphere with optional wireframe overlay.
// Phase 5: Per-entity module.

async function createSphere(ent) {
    const color = parseColor(ent, '#ffaa00');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const radius = Math.max(ent.radius || 1.0, 0.001);

    // Canonical: a sphere at the origin; placement rides on the node transform.
    const geometry = new THREE.SphereGeometry(radius, 32, 32);
    const doubleSided = styleParam(ent, 'double_sided', false);
    const fallback = makeMaterial(color, opacity, doubleSided);
    const material = createSurfaceMaterial(ent, { fallbackMaterial: fallback });
    const mesh = new THREE.Mesh(geometry, material);

    // ── Texture label ──
    const texLabel = ent.style?.texture_label;
    if (texLabel && texLabel.text) {
        // Default background to entity color so the label blends in
        if (!texLabel.background || texLabel.background === 'transparent') {
            texLabel.background = color;
        }
        const texture = await createTextureLabel(texLabel.text, texLabel);
        if (texture) {
            fallback.map = texture;
            // Set material color to white so the texture's own colors
            // pass through unmodified (MeshPhongMaterial multiplies
            // material.color * texture pixel values).
            fallback.color.set(0xffffff);
            fallback.needsUpdate = true;
        }
    }

    // Wireframe overlay
    const wireframe = styleParam(ent, 'wireframe', false);
    if (wireframe) {
        const wfColor = styleParam(ent, 'wireframe_color', null) || color;
        const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
        const dash = styleParam(ent, 'wireframe_dash', null);
        addWireframeOverlay(
            mesh,
            new THREE.SphereGeometry(radius * 1.005, 24, 24),
            wfColor,
            dash,
            wfOpacity
        );
    }

    tagEntity(mesh, ent);
    return mesh;
}

// Space renderer — rendered as box edges bounding the visible space.
// Phase 5: Per-entity module.

function createSpace(ent) {
    const color = parseColor(ent, '#888888');
    const opacity = styleParam(ent, 'opacity', 0.15);
    const extent = ent.extent ?? styleParam(ent, 'extent', 10.0);

    const geometry = new THREE.BoxGeometry(extent * 2, extent * 2, extent * 2);
    const edges = new THREE.EdgesGeometry(geometry);
    const flatPositions = edges.attributes.position.array;

    const box = makeFatSegmentsFromFlat(flatPositions, color, opacity, 1.0);

    tagEntity(box, ent);
    return box;
}

// PointPair renderer — two spheres connected by a line.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createPointPair(ent) {
    const color = parseColor(ent, '#44ff44');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const col = new THREE.Color(color);
    const g = new THREE.Group();

    // Place the group at the midpoint so that child positions are relative
    // to the midpoint (consistent with all other entity renderers).
    const pa = ent.pointA || [0, 0, 0];
    const pb = ent.pointB || [0, 0, 0];
    const mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
    g.position.set(mid[0], mid[1], mid[2]);

    const sz = ent.pointSize || 0.06;
    const wireframe = styleParam(ent, 'wireframe', false);
    const wfColor = styleParam(ent, 'wireframe_color', null);
    const wfOpacity = styleParam(ent, 'wireframe_opacity', 1.0);
    const dash = wireframe ? styleParam(ent, 'wireframe_dash', null) : null;

    for (const pt of [pa, pb]) {
        const gm = new THREE.Mesh(
            new THREE.SphereGeometry(sz, 16, 16),
            makeMaterial(col, opacity)
        );
        // Positions relative to midpoint
        gm.position.set(pt[0] - mid[0], pt[1] - mid[1], pt[2] - mid[2]);

        // Wireframe overlay on each point sphere
        if (wireframe) {
            addWireframeOverlay(
                gm,
                new THREE.SphereGeometry(sz * 1.005, 16, 16),
                wfColor || col,
                dash,
                wfOpacity
            );
        }

        g.add(gm);
    }

    const lineThickness = styleParam(ent, 'line_thickness', 1);
    const start = new THREE.Vector3(
        pa[0] - mid[0], pa[1] - mid[1], pa[2] - mid[2]
    );
    const end = new THREE.Vector3(
        pb[0] - mid[0], pb[1] - mid[1], pb[2] - mid[2]
    );
    g.add(makeFatLine([start, end], col, opacity, lineThickness));
    return g;
}

// Inversion renderer — wireframe sphere at the inversion center.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createInversion(ent) {
    const color = parseColor(ent, '#cc88ff');
    const opacity = styleParam(ent, 'opacity', 0.4);
    const o = ent.center || [0, 0, 0];
    const r = ent.radius || 2.0;
    const col = new THREE.Color(color);
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 32, 32),
        new THREE.MeshBasicMaterial({
            color: col,
            wireframe: true,
            opacity,
            transparent: true,
        })
    );
    mesh.position.set(o[0], o[1], o[2]);
    return mesh;
}

// Rotor renderer — disc arc, outer torus, and axis line.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createRotor(ent) {
    const color = parseColor(ent, '#ff8844');
    const opacity = styleParam(ent, 'opacity', 0.7);
    const lineWidth = styleParam(ent, 'line_thickness', 1);
    const axis = ent.axis || [0, 0, 1];
    const angle = ent.angle ?? 0;
    const dr = ent.discRadius || 1.5;

    const g = buildRotorVisual(color, opacity, lineWidth, angle, dr);
    g.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(axis[0], axis[1], axis[2]).normalize()
        )
    );
    return g;
}

// Translator renderer — arrow (cylinder shaft + cone head).
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createTranslator(ent) {
    const color = parseColor(ent, '#44aaff');
    const opacity = styleParam(ent, 'opacity', 0.9);
    const vec = ent.vector || [1, 0, 0];
    const len = ent.length || 3.0;
    return createArrow(color, opacity, vec, len, ent.origin || [0, 0, 0]);
}

// Dilator renderer — concentric expanding rings.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createDilator(ent) {
    return createDilatorRings(
        parseColor(ent, '#ffcc44'),
        styleParam(ent, 'opacity', 0.6),
        ent.ringCount || 4,
        ent.maxRadius || 3.0,
        ent.origin || [0, 0, 0]
    );
}

// Motor renderer — general rotor (displaced axis) + translation arrow along it.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createMotor(ent) {
    const color = parseColor(ent, '#ff66cc');
    const opacity = styleParam(ent, 'opacity', 0.7);
    const lineWidth = styleParam(ent, 'line_thickness', 1);
    const r = ent.rotor || {};
    const t = ent.translator || {};
    const axis = r.axis || [0, 0, 1];
    const angle = r.angle ?? 0;
    const origin = r.origin || [0, 0, 0];
    const tv = t.vector || [0, 0, 0];
    const tm = Math.sqrt(tv[0] ** 2 + tv[1] ** 2 + tv[2] ** 2);
    const dr = ent.discRadius || 1.5;

    const g = new THREE.Group();

    // General rotor: rotor visualization displaced to its axis origin.
    const rotorG = buildRotorVisual(color, opacity, lineWidth, angle, dr);
    rotorG.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(axis[0], axis[1], axis[2]).normalize()
        )
    );
    rotorG.position.set(origin[0], origin[1], origin[2]);
    g.add(rotorG);

    // Translation arrow along the axis (screw pitch).
    if (tm > 0) {
        g.add(createArrow(color, opacity, tv, tm, origin));
    }

    return g;
}

// GeneralRotor renderer — a rotor displaced from the origin.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createGeneralRotor(ent) {
    const color = parseColor(ent, '#ff9966');
    const opacity = styleParam(ent, 'opacity', 0.6);
    const lineWidth = styleParam(ent, 'line_thickness', 1);
    const axis = ent.axis || [0, 0, 1];
    const angle = ent.angle ?? 0;
    const dr = ent.discRadius || 1.5;
    const origin = ent.origin || [0, 0, 0];

    const g = buildRotorVisual(color, opacity, lineWidth, angle, dr);
    g.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(axis[0], axis[1], axis[2]).normalize()
        )
    );
    g.position.set(origin[0], origin[1], origin[2]);
    return g;
}

// ReflectionLine renderer — cylinder oriented along the reflection direction.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createReflectionLine(ent) {
    const color = parseColor(ent, '#aaccff');
    const opacity = styleParam(ent, 'opacity', 0.6);
    const dir = ent.direction || [0, 0, 1];
    const len = ent.length || 5.0;
    const thick = ent.thickness || 0.04;
    const col = new THREE.Color(color);
    const g = new THREE.Group();
    const cg = new THREE.CylinderGeometry(thick, thick, len, 8, 1);
    g.add(new THREE.Mesh(cg, makeMaterial(col, opacity)));
    const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    g.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
    );
    return g;
}

// ReflectionPlane renderer — mirror plane with normal arrow.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createReflectionPlane(ent) {
    const color = parseColor(ent, '#88ccff');
    const opacity = styleParam(ent, 'opacity', 0.35);
    const col = new THREE.Color(color);
    const n = ent.normal || [0, 0, 1];
    const ext = ent.extent ?? 5;
    const g = new THREE.Group();
    const pg = new THREE.PlaneGeometry(ext * 2, ext * 2);
    const pm = new THREE.MeshPhongMaterial({
        color: col,
        opacity,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        emissive: col,
        emissiveIntensity: 0.15,
    });
    g.add(new THREE.Mesh(pg, pm));
    const al = ext * 0.3;
    const arrowG = createArrow(color, 0.8, n, al, [0, 0, 0]);
    g.add(arrowG);
    g.setRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(n[0], n[1], n[2]).normalize()
        )
    );
    return g;
}

// ReflectionPoint renderer — wireframe sphere at the reflection point.
// Phase 6: Moved from inline factory.js to dedicated operator module.

function createReflectionPoint(ent) {
    const color = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 0.5);
    const o = ent.center || [0, 0, 0];
    const r = ent.radius || 1.0;
    const col = new THREE.Color(color);
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 32, 32),
        new THREE.MeshBasicMaterial({
            color: col,
            wireframe: true,
            opacity,
            transparent: true,
        })
    );
    mesh.position.set(o[0], o[1], o[2]);
    return mesh;
}

// Tanga Viewer — pure per-path color helpers (no THREE import).
// Decides when a PointPath has explicit per-point or per-segment colors, and
// whether a style-only color change must rewrite the vertex color attribute.

/** True when `ent.colors` or `ent.segmentColors` has a real (non-null) entry. */
function hasExplicitPathColors(ent) {
    return (ent.colors || []).some((c) => c !== null && c !== undefined)
        || (ent.segmentColors || []).some((c) => c !== null && c !== undefined);
}

/**
 * True when a colored path's vertex-color attribute must be rewritten in place
 * instead of going through the generic material-color path: the uniform
 * fallback color changed, or the explicit color arrays changed while both
 * entities stayed colored.
 */
function pathColorChangeNeedsColorUpdate(ent, prev) {
    if (!ent || !prev) return false;
    if (!hasExplicitPathColors(ent) || !hasExplicitPathColors(prev)) return false;
    const newColor = ent.style ? ent.style.color : undefined;
    const oldColor = prev.style ? prev.style.color : undefined;
    if (newColor !== oldColor) return true;
    if (JSON.stringify(ent.colors || []) !== JSON.stringify(prev.colors || [])) return true;
    if (JSON.stringify(ent.segmentColors || []) !== JSON.stringify(prev.segmentColors || [])) return true;
    return false;
}

/**
 * Merge a content update into the previous entity dict.
 *
 * A `PointPath` whose update omits `segmentColors` is uniform again: the list is
 * reset to `[]` so the stale, previously-coloured list is not inherited through
 * the `{ ...prev, ...content }` merge.
 */
function mergeEntityContent(prev, content) {
    const merged = { ...prev, ...content };
    if (merged.kind === 'PointPath' && content.segmentColors == null) {
        merged.segmentColors = [];
    }
    return merged;
}

// PointPath renderer — renders connected line segments from an ordered
// list of 3D points with optional per-vertex colors.
// Uses three.js Line2 (LineSegments2) fat lines so `line_thickness` is
// honored as a screen-space pixel width.

/**
 * Return true when any entry of ``ent.colors`` or ``ent.segmentColors`` is a
 * real colour (non-null).  A path with no real color is drawn uniform-coloured.
 */
function hasVertexColors(ent) {
    return hasExplicitPathColors(ent);
}

/**
 * Flatten an ordered list of points into fat-line segment data.
 *
 * Each consecutive pair of points forms one segment, so ``n`` points produce
 * ``2 * (n - 1)`` vertex positions.  Returns ``{ positions, vertexColors }``
 * where ``vertexColors`` is null unless ``hasVertexColors`` was true; null
 * per-point colours fall back to ``uniformColor``.
 */
function flattenPath(points, perPointColors, uniformColor, segmentColors = []) {
    const hasAnyVertexColor = hasExplicitPathColors({
        colors: perPointColors,
        segmentColors,
    });

    const n = points.length;
    const numVertices = Math.max(0, (n - 1) * 2);
    const positions = new Float32Array(numVertices * 3);
    let vertexColors = null;
    if (hasAnyVertexColor) {
        vertexColors = new Float32Array(numVertices * 3);
    }

    for (let i = 0; i < n - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const vi = i * 2;

        // Vertex i*2
        positions[vi * 3] = p0[0];
        positions[vi * 3 + 1] = p0[1];
        positions[vi * 3 + 2] = p0[2];

        // Vertex i*2 + 1
        positions[(vi + 1) * 3] = p1[0];
        positions[(vi + 1) * 3 + 1] = p1[1];
        positions[(vi + 1) * 3 + 2] = p1[2];

        if (hasAnyVertexColor) {
            const segColor = segmentColors[i];
            if (segColor !== null && segColor !== undefined) {
                const c = new THREE.Color(segColor);
                vertexColors[vi * 3] = c.r;
                vertexColors[vi * 3 + 1] = c.g;
                vertexColors[vi * 3 + 2] = c.b;
                vertexColors[(vi + 1) * 3] = c.r;
                vertexColors[(vi + 1) * 3 + 1] = c.g;
                vertexColors[(vi + 1) * 3 + 2] = c.b;
            } else {
                const c0 = _resolveColor(perPointColors[i], uniformColor);
                const c1 = _resolveColor(perPointColors[i + 1], uniformColor);
                vertexColors[vi * 3] = c0.r;
                vertexColors[vi * 3 + 1] = c0.g;
                vertexColors[vi * 3 + 2] = c0.b;
                vertexColors[(vi + 1) * 3] = c1.r;
                vertexColors[(vi + 1) * 3 + 1] = c1.g;
                vertexColors[(vi + 1) * 3 + 2] = c1.b;
            }
        }
    }

    return { positions, vertexColors };
}

/**
 * Create a fat line for a PointPath entity JSON dict.
 *
 * ent.points: [[x,y,z], ...]
 * ent.colors: ["#ff0000", null, "#00ff00", ...]  — null = use uniform fallback
 * ent.color: "#ffffff"  — uniform fallback color
 * ent.opacity: 1.0
 * ent.line_thickness: 2  — screen-space pixel width
 */
function createPointPath(ent) {
    const points = ent.points || [];
    if (points.length < 2) {
        // Need at least 2 points for a line segment
        return new THREE.Group();
    }

    const perPointColors = ent.colors || [];
    const uniformColor = parseColor(ent, '#ffffff');
    const opacity = styleParam(ent, 'opacity', 1.0);
    const lineWidth = styleParam(ent, 'line_thickness', 2);

    const hasAnyVertexColor = hasVertexColors(ent);
    const { positions, vertexColors } = flattenPath(
        points,
        perPointColors,
        uniformColor,
        ent.segmentColors || []
    );

    const line = hasAnyVertexColor
        ? makeFatSegmentsColored(positions, vertexColors, opacity, lineWidth)
        : makeFatSegmentsFromFlat(positions, uniformColor, opacity, lineWidth);
    tagEntity(line, ent);
    return line;
}

function updatePointPath(mesh, ent, prev) {
    if (!prev) return false;
    // Coloured ↔ uniform switches the material (vertexColors flag) → recreate.
    if (hasVertexColors(ent) !== hasVertexColors(prev)) return false;
    // Non-cheap style fields (line_thickness, …) are create-time inputs.
    if (styleNeedsRebuild(ent, prev)) return false;
    const points = ent.points || [];
    if (points.length < 2) return false; // degenerate → recreate
    if (!mesh.geometry || typeof mesh.geometry.setPositions !== 'function') return false;

    const colored = hasVertexColors(ent);
    const { positions, vertexColors } = flattenPath(
        points,
        ent.colors || [],
        parseColor(ent, '#ffffff'),
        ent.segmentColors || []
    );
    rewriteFatLinePositions(mesh.geometry, positions);
    if (colored && vertexColors) mesh.geometry.setColors(vertexColors);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    if (colored) {
        // Vertex colours come from the attributes; the colour block would
        // tint the white base colour, so apply opacity only.
        applyOpacityUpdate(mesh, ent);
    } else {
        applyStyleUpdate(mesh, ent);
    }
    if (mesh.material && mesh.material.dashed) mesh.computeLineDistances();
    return true;
}

/**
 * Resolve a per-point color to an {r, g, b} object (0-1 range).
 * If the color is null/undefined, returns the parsed uniform color.
 */
function _resolveColor(colorHex, uniformColor) {
    // `uniformColor` is a CSS string (from parseColor), so wrap it too — the
    // caller reads `.r`/`.g`/`.b`, which are undefined on a bare string.
    if (colorHex === null || colorHex === undefined) {
        return new THREE.Color(uniformColor);
    }
    return new THREE.Color(colorHex);
}

// Axis renderer — a coordinate axis line with optional value labels and a
// name label placed along the axis.  No tick marks are drawn.

/**
 * Parse a Python-style float format specifier (e.g. ".2f") into a number of
 * decimal places.  Returns 1 for unrecognised formats.
 */
function _parseDecimals(fmt) {
    const m = /^\.(\d+)f$/.exec(fmt);
    return m ? parseInt(m[1], 10) : 1;
}

/**
 * Compute a normalized vector perpendicular to `v`.
 * The result is deterministic (no randomness).
 */
function perpendicularTo(v) {
    const x = Math.abs(v.x), y = Math.abs(v.y), z = Math.abs(v.z);
    if (x <= y && x <= z) {
        return new THREE.Vector3(0, -v.z, v.y).normalize();
    }
    if (y <= x && y <= z) {
        return new THREE.Vector3(-v.z, 0, v.x).normalize();
    }
    return new THREE.Vector3(-v.y, v.x, 0).normalize();
}

/**
 * Draw a single coordinate axis into `group`.
 *
 * `axis` is a JSON dict with the same shape as a standalone Axis entity:
 * `start`, `end`, `majorInterval`, `showValueLabels`, `valueFormat`,
 * `valueStart`, `valueStep`, `label`, and a resolved `style` (plus optional
 * flat `color`/`opacity`).
 *
 * The value labels are controlled by ``axis.style.value_style`` (a
 * ``LabelStyle`` dict with ``font_size``, ``color``, ``align``,
 * ``offset_2d`` and ``offset_local``) and ``axis.showValueLabels``.
 * The name label is controlled by ``axis.style.label_style`` (a
 * ``LabelStyle`` dict with ``along``, ``align``, ``offset_2d``,
 * ``font_size``, ``color`` and ``rotation``).
 * These are shared by `createAxis`, `createAxes2D`, and `createAxes3D` so
 * every axis is drawn identically.  `offset_local` is applied in the axis
 * local frame: x = along the axis, y = perpendicular (label separation),
 * z = binormal (``cross(dir, perp)``).
 */
function addAxis(group, axis) {
    const start = new THREE.Vector3(...(axis.start || [0, 0, 0]));
    const end = new THREE.Vector3(...(axis.end || [1, 0, 0]));
    const dir = end.clone().sub(start);
    const length = dir.length();
    if (length < 1e-9) return;
    dir.normalize();

    const color = parseColor(axis, '#888888');
    const colorHex = typeof color === 'string' ? color : '#' + color.getHexString();
    const opacity = styleParam(axis, 'opacity', 0.9);
    const lineWidth = styleParam(axis, 'line_thickness', 1);
    const major = Math.abs(axis.majorInterval || 1.0);

    // Value-label style (LabelStyle dict embedded in the resolved Axis style).
    const valueStyle = (axis.style && axis.style.value_style) || {};
    const showValueLabels = axis.showValueLabels !== false;

    const valueFormat = axis.valueFormat || '.1f';
    const decimals = _parseDecimals(valueFormat);
    const valueLabelSize = valueStyle.font_size ?? 12;
    const valueLabelColor = valueStyle.color ?? colorHex;
    const valueStart = axis.valueStart != null ? axis.valueStart : 0.0;
    const valueStep = axis.valueStep != null ? axis.valueStep : 1.0;

    const perp = perpendicularTo(dir);
    const binormal = new THREE.Vector3().crossVectors(dir, perp).normalize();

    // Baseline perpendicular separation between the axis line and its value
    // labels.  Zero so that with no explicit offset the label centre lies
    // exactly on the axis; use LabelStyle.offset_local to move it further.
    const valueLabelOffset = 0.0;

    // 3D label offset in the axis local frame:
    //   [0] along the axis, [1] perpendicular separation, [2] binormal.
    const offLocal = valueStyle.offset_local || [0, 0, 0];

    function addSegment(a, b) {
        const line = makeFatLine([a, b], color, opacity, lineWidth);
        group.add(line);
        return line;
    }

    function formatValue(value) {
        if (Number.isInteger(value)) return String(value);
        return value.toFixed(decimals);
    }

    function makeLabel(text, opts = {}) {
        const {
            bold = false,
            fontSize = 12,
            fontColor = colorHex,
            align = null,
            offset = null,
            rotation = 0,
        } = opts;

        const content = document.createElement('div');
        content.textContent = text;
        content.style.color = fontColor;
        content.style.fontSize = Math.round(fontSize * (bold ? 1.15 : 1.0)) + 'px';
        content.style.fontFamily = 'sans-serif';
        if (bold) content.style.fontWeight = 'bold';
        content.style.textShadow = '0 0 4px rgba(0,0,0,0.8)';
        content.style.pointerEvents = 'none';
        content.style.whiteSpace = 'nowrap';

        const ax = align ? align[0] : 0.5;
        const ay = align ? align[1] : 0.5;
        const ox = offset ? offset[0] : 0;
        const oy = offset ? offset[1] : 0;
        const tx = (0.5 - ax) * 100;
        const ty = (0.5 - ay) * 100;
        content.style.transformOrigin = `${ax * 100}% ${ay * 100}%`;
        content.style.transform = `translate(${ox}px, ${oy}px) translate(${tx}%, ${ty}%) rotate(${rotation}deg)`;

        // CSS2DRenderer repositions the element it wraps each frame, so the
        // styled content must be nested inside an outer element.  Otherwise
        // the align/offset transform on `content` would be overwritten.
        const wrapper = document.createElement('div');
        wrapper.style.pointerEvents = 'none';
        wrapper.appendChild(content);
        return new CSS2DObject(wrapper);
    }

    // Axis line
    addSegment(start, end);

    function placeValueLabel(p, text) {
        const labelPos = p.clone()
            .addScaledVector(dir, offLocal[0] || 0)
            .addScaledVector(perp, (offLocal[1] || 0) + valueLabelOffset)
            .addScaledVector(binormal, offLocal[2] || 0);
        const label = makeLabel(text, {
            fontSize: valueLabelSize,
            fontColor: valueLabelColor,
            align: valueStyle.align || null,
            offset: valueStyle.offset_2d || null,
            rotation: valueStyle.rotation || 0,
        });
        label.position.copy(labelPos);
        group.add(label);
    }

    // Value labels: an explicit tick list (position, label) takes precedence
    // over the uniform `majorInterval` spacing, enabling non-uniform scales.
    const ticks = axis.ticks;
    if (showValueLabels && Array.isArray(ticks) && ticks.length > 0) {
        for (const tick of ticks) {
            const t = tick[0];
            const text = tick[1] != null ? String(tick[1]) : '';
            placeValueLabel(start.clone().addScaledVector(dir, t), text);
        }
    } else if (showValueLabels && major > 0) {
        const count = Math.floor(length / major);
        for (let i = 1; i <= count; i++) {
            const t = i * major;
            const value = valueStart + i * major * valueStep;
            placeValueLabel(start.clone().addScaledVector(dir, t), formatValue(value));
        }
    }

    // Axis name label, anchored along the axis via `along` (default 0.5, the
    // midpoint) and hanging below it by default.
    if (axis.label) {
        const nameStyle = (axis.style && axis.style.label_style) || {};
        const along = nameStyle.along != null ? nameStyle.along : 0.5;
        const anchor = start.clone().addScaledVector(dir, length * along);
        const label = makeLabel(axis.label, {
            bold: true,
            fontSize: nameStyle.font_size ?? 12,
            fontColor: nameStyle.color ?? colorHex,
            align: nameStyle.align || [0.5, 0.0],
            offset: nameStyle.offset_2d || [0, 10],
            rotation: nameStyle.rotation || 0,
        });
        label.position.copy(anchor);
        group.add(label);
    }
}

/**
 * Create a standalone Axis entity (one line with its own style).
 */
function createAxis(ent) {
    const group = new THREE.Group();
    addAxis(group, ent);
    return group;
}

/**
 * Update a standalone Axis in place.
 *
 * Refilling keeps the group (and its parent/transform/registry entry) intact,
 * so only the axis' own lines and labels are recreated — and a pure
 * ``color``/``opacity`` change recreates nothing at all.  A change to a
 * create-time label style (``value_style`` / ``label_style`` fonts, offsets,
 * alignment) is not applied in place and returns ``false`` to rebuild.
 */
function updateAxis(mesh, ent, prev) {
    if (!prev) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    if (contentChanged(ent, prev, [
        'start', 'end', 'majorInterval', 'ticks', 'showValueLabels',
        'valueFormat', 'valueStart', 'valueStep', 'label', 'showTicks',
    ])) {
        clearGroupChildren(mesh);
        addAxis(mesh, ent);
    }
    applyStyleUpdate(mesh, ent);
    return true;
}

// Axes2D renderer — a group of coordinate axes in a 2D plane.
// Each axis half is drawn via the shared `addAxis` base so all axes
// render identically.

function createAxes2D(ent) {
    const group = new THREE.Group();
    for (const axis of ent.axes || []) {
        addAxis(group, axis);
    }
    tagEntity(group, ent);
    return group;
}

function updateAxes2D(mesh, ent, prev) {
    if (!prev) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    if (contentChanged(ent, prev, ['axes'])) {
        clearGroupChildren(mesh);
        for (const axis of ent.axes || []) {
            addAxis(mesh, axis);
        }
    }
    applyStyleUpdate(mesh, ent);
    return true;
}

// Axes3D renderer — a group of coordinate axes in 3D space.
// Each axis half is drawn via the shared `addAxis` base so all axes
// render identically.

function createAxes3D(ent) {
    const group = new THREE.Group();
    for (const axis of ent.axes || []) {
        addAxis(group, axis);
    }
    tagEntity(group, ent);
    return group;
}

function updateAxes3D(mesh, ent, prev) {
    if (!prev) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    if (contentChanged(ent, prev, ['axes'])) {
        clearGroupChildren(mesh);
        for (const axis of ent.axes || []) {
            addAxis(mesh, axis);
        }
    }
    applyStyleUpdate(mesh, ent);
    return true;
}

// Grid renderer — a coordinate grid in a UV plane.
// Draws lines parallel to dir_u and dir_v across the given ranges.
// range_u / range_v are [min, max] pairs relative to `origin`.

function _gridMaterial(ent) {
    const color = parseColor(ent, '#555555');
    const opacity = styleParam(ent, 'opacity', 0.5);
    const lineWidth = styleParam(ent, 'line_thickness', 1);
    return makeLineMaterial(color, opacity, lineWidth);
}

/**
 * Return the ordered `[a, b]` segment endpoint pairs for a grid, in the order
 * `createGrid` draws them (lines parallel to dir_u first, then dir_v).
 */
function _gridSegments(ent) {
    const origin = new THREE.Vector3(...(ent.origin || [0, 0, 0]));
    const dirU = new THREE.Vector3(...(ent.dir_u || [1, 0, 0])).normalize();
    const dirV = new THREE.Vector3(...(ent.dir_v || [0, 1, 0])).normalize();

    const rangeU = ent.range_u || [0, 5];
    const rangeV = ent.range_v || [0, 5];
    const minU = Math.min(rangeU[0], rangeU[1]);
    const maxU = Math.max(rangeU[0], rangeU[1]);
    const minV = Math.min(rangeV[0], rangeV[1]);
    const maxV = Math.max(rangeV[0], rangeV[1]);
    const extentU = maxU - minU;
    const extentV = maxV - minV;

    const intervalU = Math.abs(ent.interval_u ?? 1.0);
    const intervalV = Math.abs(ent.interval_v ?? 1.0);

    // Corner of the grid rectangle in UV space.
    const corner = origin.clone()
        .addScaledVector(dirU, minU)
        .addScaledVector(dirV, minV);

    const segments = [];

    // Lines parallel to dir_u (positioned along dir_v).
    if (Array.isArray(ent.line_positions_v)) {
        for (const vp of ent.line_positions_v) {
            const a = origin.clone()
                .addScaledVector(dirU, minU)
                .addScaledVector(dirV, vp);
            segments.push([a, a.clone().addScaledVector(dirU, extentU)]);
        }
    } else {
        const vSteps = Math.floor(extentV / intervalV);
        for (let i = 0; i <= vSteps; i++) {
            const t = i * intervalV;
            const a = corner.clone().addScaledVector(dirV, t);
            segments.push([a, a.clone().addScaledVector(dirU, extentU)]);
        }
    }

    // Lines parallel to dir_v (positioned along dir_u).
    if (Array.isArray(ent.line_positions_u)) {
        for (const up of ent.line_positions_u) {
            const a = origin.clone()
                .addScaledVector(dirU, up)
                .addScaledVector(dirV, minV);
            segments.push([a, a.clone().addScaledVector(dirV, extentV)]);
        }
    } else {
        const uSteps = Math.floor(extentU / intervalU);
        for (let i = 0; i <= uSteps; i++) {
            const t = i * intervalU;
            const a = corner.clone().addScaledVector(dirU, t);
            segments.push([a, a.clone().addScaledVector(dirV, extentV)]);
        }
    }

    return segments;
}

function createGrid(ent) {
    const group = new THREE.Group();
    const material = _gridMaterial(ent);
    for (const [a, b] of _gridSegments(ent)) {
        group.add(makeFatLineWithMaterial([a, b], material));
    }
    tagEntity(group, ent);
    return group;
}

/**
 * Update a grid in place.
 *
 * When the segment count is unchanged, each line's positions are rewritten and
 * the shared material is reused; otherwise the group is refilled with the
 * (kept) shared material.  A change to a non-cheap style field (e.g. dash
 * patterns) is not applied in place and returns ``false`` to rebuild.
 */
function updateGrid(mesh, ent, prev) {
    if (!prev) return false;
    if (styleNeedsRebuild(ent, prev)) return false;
    const segs = _gridSegments(ent);
    const lines = mesh.children.filter(
        (c) => c.geometry && typeof c.geometry.setPositions === 'function'
    );
    if (lines.length === segs.length && lines.length === mesh.children.length) {
        // Same segment count → rewrite each line's positions, reuse material.
        for (let i = 0; i < segs.length; i++) {
            const [a, b] = segs[i];
            lines[i].geometry.setPositions([a.x, a.y, a.z, b.x, b.y, b.z]);
            lines[i].geometry.computeBoundingSphere();
        }
    } else {
        const material = lines.length ? lines[0].material : _gridMaterial(ent);
        clearGroupChildren(mesh, { disposeMaterials: false });
        for (const [a, b] of segs) {
            mesh.add(makeFatLineWithMaterial([a, b], material));
        }
    }
    applyStyleUpdate(mesh, ent);
    return true;
}

// VizGroup renderer — an empty THREE.Group container (no geometry).
// Scene-graph group nodes carry only a transform + parent/child structure.

function createVizGroup(ent) {
    const group = new THREE.Group();
    tagEntity(group, ent);
    return group;
}

// Image shader — standard vertex/fragment shaders for the image plane.
// Pure GLSL string building (Node-testable).

function buildImageVertex() {
    return /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
}

// Shared color-processing GLSL: channel-mode mapping → value-range normalize →
// brightness/contrast → clamp.  Declares the standard color uniforms and a
// `tangaSampleColor(vec4)` helper used by both the image plane and the
// background quad.
function buildImageColorPipeline() {
    return /* glsl */ `
uniform float u_value_min;
uniform float u_value_max;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_midpoint;
uniform int u_mode;

vec3 tangaSampleColor(vec4 tex) {
    vec3 color;
    if (u_mode == 0) {
        color = vec3(tex.r);            // channel 1 as grayscale
    } else if (u_mode == 2) {
        color = vec3(length(tex.rgb));  // magnitude of channels 1-3
    } else if (u_mode == 3) {
        color = vec3(tex.a);            // channel 4 as grayscale
    } else {
        color = tex.rgb;                // RGB
    }

    vec3 n = (color - u_value_min) / max(u_value_max - u_value_min, 1e-6);
    return clamp((n - u_midpoint) * u_contrast + u_midpoint + u_brightness, 0.0, 1.0);
}`;
}

// Built-in per-layer color maps (selectable via u_layer{i}_colormap), mirroring
// the depth colormap math in depth-shader.js.
function buildImageColormap() {
    return /* glsl */ `
vec3 _imageViridis(float t) {
    const vec3 c0 = vec3(0.2777273272234177, 0.005407344544966578, 0.3340998053353061);
    const vec3 c1 = vec3(0.1050930431085774, 1.404613529898575, 1.384590162594685);
    const vec3 c2 = vec3(-0.3308618287255563, 0.214847559468213, 0.09509516302823659);
    const vec3 c3 = vec3(-4.634230498983486, -5.799100973351585, -19.33244095627987);
    const vec3 c4 = vec3(6.228269936347081, 14.17993336680509, 56.69055260068105);
    const vec3 c5 = vec3(4.776384997670288, -13.74514537774601, -65.35303263337234);
    const vec3 c6 = vec3(-5.435455855934631, 4.645852612178535, 26.3124352495832);
    return c0 + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * (c5 + t * c6)))));
}

vec3 _imageTurbo(float x) {
    const vec4 kRedVec4 = vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234);
    const vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);
    const vec4 kBlueVec4 = vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771);
    const vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);
    const vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);
    const vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);
    vec4 v4 = vec4(1.0, x, x * x, x * x * x);
    vec2 v2 = v4.zw * v4.z;
    return vec3(
        dot(v4, kRedVec4) + dot(v2, kRedVec2),
        dot(v4, kGreenVec4) + dot(v2, kGreenVec2),
        dot(v4, kBlueVec4) + dot(v2, kBlueVec2)
    );
}

vec3 imageColormap(float t, int m) {
    if (m == 1) return _imageViridis(t);
    if (m == 2) return _imageTurbo(t);
    return vec3(t);
}`;
}

// Per-layer compositing pipeline shared by the image plane and the background
// quad.  It declares the four texture samplers, the per-layer uniforms, the
// shared brightness/contrast/midpoint uniforms, and the helpers that sample a
// layer (`tangaSampleLayer`), blend one layer over another (`tangaBlend`), and
// composite every enabled layer bottom-up (`tangaComposite`).
function buildImageLayerPipeline(layerCount = 8) {
    const samplers = [];
    const decls = [];
    const steps = [];
    for (let i = 0; i < layerCount; i++) {
        samplers.push(`uniform sampler2D uImage${i};`);
        decls.push(layerUniformDecl(i));
        steps.push(layerComposite(i));
    }
    return /* glsl */ `
${samplers.join('\n')}
${decls.join('')}
uniform float u_brightness;
uniform float u_contrast;
uniform float u_midpoint;

${buildImageColormap()}

vec4 tangaSampleLayer(vec4 tex, int chmode, int colormap, float vmin, float vmax) {
    vec3 color;
    float alpha = 1.0;
    bool scalar = (chmode == 0 || chmode == 2 || chmode == 3);
    if (chmode == 0) {
        color = vec3(tex.r);            // channel 1 as grayscale
    } else if (chmode == 2) {
        color = vec3(length(tex.rgb));  // magnitude of channels 1-3
    } else if (chmode == 3) {
        color = vec3(tex.a);            // channel 4 as grayscale
    } else {
        color = tex.rgb;                // RGB
        alpha = tex.a;                  // 4-channel alpha is respected
    }

    vec3 n;
    if (scalar) {
        float t = (color.r - vmin) / max(vmax - vmin, 1e-6);
        n = imageColormap(clamp(t, 0.0, 1.0), colormap);
    } else {
        n = (color - vmin) / max(vmax - vmin, 1e-6);
    }
    return vec4(clamp((n - u_midpoint) * u_contrast + u_midpoint + u_brightness, 0.0, 1.0), alpha);
}

vec3 tangaBlend(vec3 dst, vec3 src, float alpha, int mode) {
    if (mode == 1) {
        return dst + src * alpha;                        // add
    } else if (mode == 2) {
        return mix(dst, dst * src, alpha);               // multiply
    } else if (mode == 3) {
        return mix(dst, 1.0 - (1.0 - dst) * (1.0 - src), alpha);  // screen
    }
    return mix(dst, src, alpha);                         // normal (source-over)
}

void tangaComposite(vec2 uv, out vec3 color, out float alpha) {
    vec3 acc = vec3(0.0);
    float accA = 0.0;
${steps.join('')}
    color = acc;
    alpha = accA;
}`;
}

function layerUniformDecl(i) {
    return `
uniform int u_layer${i}_enabled;
uniform float u_layer${i}_opacity;
uniform int u_layer${i}_blend;
uniform int u_layer${i}_mode;
uniform int u_layer${i}_colormap;
uniform float u_layer${i}_value_min;
uniform float u_layer${i}_value_max;`;
}

function layerComposite(i) {
    const sample = `tangaSampleLayer(texture2D(uImage${i}, uv), `
        + `u_layer${i}_mode, u_layer${i}_colormap, u_layer${i}_value_min, u_layer${i}_value_max)`;
    if (i === 0) {
        return `
    if (u_layer${i}_enabled == 1) {
        vec4 s${i} = ${sample};
        acc = s${i}.rgb;
        accA = u_layer${i}_opacity * s${i}.a;
    }`;
    }
    return `
    if (u_layer${i}_enabled == 1) {
        vec4 s${i} = ${sample};
        vec3 c${i} = s${i}.rgb;
        float a${i} = u_layer${i}_opacity * s${i}.a;
        acc = accA > 0.0 ? tangaBlend(acc, c${i}, a${i}, u_layer${i}_blend) : c${i};
        accA = accA > 0.0 ? max(accA, a${i}) : a${i};
    }`;
}

function buildImageFragment(layerCount = 8) {
    return /* glsl */ `
precision highp float;
varying vec2 vUv;
${buildImageLayerPipeline(layerCount)}

void main() {
    // Hardware sampling: mipmapped textures + linear minification give smooth
    // downscaling, and NearestFilter magnification keeps hard 1:1 pixels.
    vec3 color;
    float alpha;
    tangaComposite(vUv, color, alpha);
    gl_FragColor = vec4(color, alpha);
}`;
}

// Image renderer — a plane drawn by the image shader.
//
// The `image` entity carries `images[]` (metadata), `shader{}`, and
// `uniforms{}`; pixel bytes arrive separately as binary frames (see
// `../image-frames.js`).  A `source:"url"` image is loaded at runtime.

// dtype code → THREE texture type + element width (see py/pytanga/viz/image.py).
const DTYPE_TYPES = {
    0: { type: THREE.UnsignedByteType, bytesPerElement: 1 },   // uint8
    1: { type: THREE.FloatType, bytesPerElement: 2 },          // uint16 (widened to float32)
    2: { type: THREE.FloatType, bytesPerElement: 4 },          // float32
};

// View the raw frame bytes as the dtype's element type.
function typedArrayFor(dtype, bytes) {
    if (dtype === 1) return new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    if (dtype === 2) return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

// Expand a 1/3-channel buffer to 4-channel RGBA.  uint8 stays 8-bit (the only
// normalized 8-bit color format three.js r170 uploads to WebGL2 —
// RGBFormat/LuminanceFormat were removed).  uint16 is widened to float32 because
// three.js `UnsignedShortType` maps to an *integer* texture (RGBA16UI) that a
// float `sampler2D` cannot sample; float32 is already the right width.  Both
// non-8-bit paths are lossless for the full 0..65535 range.
function toRgba(arr, channels) {
    const n = arr.length / channels;
    const useFloat = arr instanceof Float32Array || arr instanceof Uint16Array;
    const rgba = useFloat ? new Float32Array(n * 4) : new Uint8Array(n * 4);
    const alpha = useFloat ? 1.0 : 0xFF;
    if (channels === 1) {
        for (let i = 0; i < n; i++) {
            const v = arr[i];
            rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = alpha;
        }
    } else if (channels === 3) {
        for (let i = 0; i < n; i++) {
            rgba[i * 4] = arr[i * 3];
            rgba[i * 4 + 1] = arr[i * 3 + 1];
            rgba[i * 4 + 2] = arr[i * 3 + 2];
            rgba[i * 4 + 3] = alpha;
        }
    } else {
        rgba.set(arr);
    }
    return rgba;
}

function emptyTypedArray(dtype, length) {
    if (dtype === 2) return new Float32Array(length);
    if (dtype === 1) return new Uint16Array(length);
    return new Uint8Array(length);
}

function makeDataTexture(img, bytes, frame) {
    // The decoded frame is authoritative for size/format (its header carries
    // the real width/height/channels/dtype), whereas `img` metadata can be
    // stale (e.g. a consumer registered from an older message whose placeholder
    // dimensions differ from the frame that eventually arrived).  Fall back to
    // `img` only when no frame is available.
    const { width, height, channels, dtype } = resolveFrameFormat(img, frame);
    const spec = DTYPE_TYPES[dtype] ?? DTYPE_TYPES[0];

    const frameBytes = bytes ?? (frame ? frame.bytes : null) ?? (hasImageFrame(img.id) ? takeImageFrame(img.id).bytes : null);
    const raw = frameBytes
        ? typedArrayFor(dtype, frameBytes)
        : emptyTypedArray(dtype, width * height * channels);
    const data = toRgba(raw, channels);

    const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, spec.type);
    texture.magFilter = THREE.NearestFilter;
    // 8-bit data gets mipmaps + trilinear minification; float (uint16/float32)
    // data uses bilinear minification (float mipmap generation isn't universal).
    if (dtype === 0) {
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
    } else {
        texture.minFilter = THREE.LinearFilter;
    }
    // `DataTexture` defaults to `flipY = false` (raw bytes, row 0 -> bottom
    // texel), but the image plane samples with the image's row 0 at the *top*
    // of the pane (matching the JPEG / URL / tiled / stream paths, whose
    // textures default to `flipY = true`).  Flip so every codec lines up.
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
}

// Decode a frame into a texture, dispatching on the frame's `codec`:
//   'jpeg' → createImageBitmap (GPU decode, RGBA, off-main-thread)
//   'zlib' → DecompressionStream, then the raw DataTexture path
//   'raw'  → the raw DataTexture path
async function makeEncodedTexture(img, frame) {
    if (frame && frame.codec === 'jpeg') {
        const blob = new Blob([frame.bytes], { type: 'image/jpeg' });
        const bitmap = await createImageBitmap(blob);
        // Draw through a 2D canvas so the JPEG path shares the orientation and
        // filtering contract of the tiled/stream/data paths.  `ImageBitmap`
        // uploads don't honor `flipY` the way raw pixel data does, so a plain
        // `THREE.Texture(bitmap)` renders vertically flipped.
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const texture = new THREE.CanvasTexture(canvas);
        texture.flipY = true;
        texture.magFilter = THREE.NearestFilter;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.needsUpdate = true;
        return texture;
    }

    let bytes = frame ? frame.bytes : null;
    if (frame && frame.codec === 'zlib') {
        const stream = new Blob([frame.bytes]).stream()
            .pipeThrough(new DecompressionStream('deflate'));
        bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    }

    return makeDataTexture(img, bytes, frame);
}

// Bounded concurrency for tile fetches.  A huge image at level 0 has hundreds
// of tiles; fetching them all at once floods the browser's connection pool and
// the server, so requests get aborted (`status: 0`) and the level never loads.
// Fetching in small batches keeps the in-flight count low enough to complete.
const _TILE_FETCH_CONCURRENCY = 8;

// Run `forTile(x, y)` for every tile of a `cols × rows` grid, with at most
// `_TILE_FETCH_CONCURRENCY` tiles in flight at once.  Each tile's work is
// disjoint (order-independent), so the batches only limit concurrency.
async function _fetchTilesInBatches(cols, rows, forTile) {
    const total = cols * rows;
    for (let start = 0; start < total; start += _TILE_FETCH_CONCURRENCY) {
        const end = Math.min(total, start + _TILE_FETCH_CONCURRENCY);
        const batch = [];
        for (let k = start; k < end; k++) {
            batch.push(forTile(k % cols, Math.floor(k / cols)));
        }
        await Promise.all(batch);
    }
}

// Compose a tiled float32/uint16 image at `level` into one float DataTexture by
// fetching that level's tiles as zlib-compressed raw pixels, inflating them,
// expanding to RGBA, and placing them edge-clipped into a single buffer.
async function makeTiledDataTexture(img, level) {
    const tileSize = img.tile_size || 256;
    const levelW = Math.ceil(img.width / (2 ** level));
    const levelH = Math.ceil(img.height / (2 ** level));
    const cols = Math.ceil(levelW / tileSize);
    const rows = Math.ceil(levelH / tileSize);
    const channels = img.channels || 1;
    const dtype = img.dtype ?? 0;

    const data = new Float32Array(levelW * levelH * 4);

    await _fetchTilesInBatches(cols, rows, (x, y) => (async () => {
        const resp = await fetch(`/image/${img.id}/${img.tile_version ?? 0}/${level}/${x}/${y}?format=zlib`);
        if (!resp.ok) return;
        const compressed = new Uint8Array(await resp.arrayBuffer());
        const stream = new Blob([compressed]).stream()
            .pipeThrough(new DecompressionStream('deflate'));
        const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        const rgba = toRgba(typedArrayFor(dtype, bytes), channels);
        const tileW = Math.min(tileSize, levelW - x * tileSize);
        const tileH = Math.min(tileSize, levelH - y * tileSize);
        for (let ty = 0; ty < tileH; ty++) {
            const src = ty * tileW * 4;
            const dst = ((y * tileSize + ty) * levelW + x * tileSize) * 4;
            data.set(rgba.subarray(src, src + tileW * 4), dst);
        }
    })());

    const texture = new THREE.DataTexture(data, levelW, levelH, THREE.RGBAFormat, THREE.FloatType);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearFilter; // no float mipmaps (matches makeDataTexture)
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
}

// Compose a tiled uint8 image at `level` into one canvas texture by fetching
// that level's JPEG/PNG tiles and drawing them edge-clipped into a canvas.
// The `source === "tiled"` metadata is `{id, width, height, tile_size, levels,
// dtype, channels}` (see `ImagePyramid.meta`).
async function makeTiledCanvasTexture(img, level) {
    const tileSize = img.tile_size || 256;
    const scale = 2 ** level;
    const levelW = Math.ceil(img.width / scale);
    const levelH = Math.ceil(img.height / scale);
    const cols = Math.ceil(levelW / tileSize);
    const rows = Math.ceil(levelH / tileSize);

    const canvas = document.createElement('canvas');
    canvas.width = levelW;
    canvas.height = levelH;
    const ctx = canvas.getContext('2d');
    const format = (img.dtype === 0 && (img.channels === 1 || img.channels === 3)) ? 'jpeg' : 'png';

    await _fetchTilesInBatches(cols, rows, (x, y) => (async () => {
        const resp = await fetch(`/image/${img.id}/${img.tile_version ?? 0}/${level}/${x}/${y}?format=${format}`);
        if (!resp.ok) return;
        const bitmap = await createImageBitmap(await resp.blob());
        ctx.drawImage(bitmap, x * tileSize, y * tileSize);
        bitmap.close();
    })());

    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
}

// Build a tiled image at `level`, dispatching uint8 to the canvas path and
// float32/uint16 to the float DataTexture path.
function buildTiledTextureAtLevel(img, level) {
    return (img.dtype === 1 || img.dtype === 2)
        ? makeTiledDataTexture(img, level)
        : makeTiledCanvasTexture(img, level);
}

// Compose a tiled image into one texture at the level matching the on-screen
// resolution `maxDim` (device pixels on the image's long side, already
// including the device-pixel ratio and current zoom).
async function makeTiledTexture(img, maxDim) {
    // 2048 is the fallback budget for callers without a live viewport (e.g. a
    // `background_image`); the image entity passes the real on-screen size.
    return buildTiledTextureAtLevel(img, levelForScreen(img, maxDim ?? 2048));
}

// Stream an MJPEG camera feed (`/stream/{id}`) into a texture via a hidden
// `<img>` (browsers decode multipart/x-mixed-replace natively) redrawn to a
// canvas each animation frame.
function makeStreamTexture(img) {
    const el = document.createElement('img');
    el.src = img.url;
    el.style.display = 'none';
    document.body.appendChild(el);

    const canvas = document.createElement('canvas');
    canvas.width = img.width || 1;
    canvas.height = img.height || 1;
    const ctx = canvas.getContext('2d');

    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.NearestFilter;

    const update = () => {
        if (el.naturalWidth > 0) {
            if (canvas.width !== el.naturalWidth || canvas.height !== el.naturalHeight) {
                canvas.width = el.naturalWidth;
                canvas.height = el.naturalHeight;
            }
            ctx.drawImage(el, 0, 0);
            texture.needsUpdate = true;
        }
        requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
    return texture;
}

// Standard color-processing uniform defaults shared by the image plane and the
// background quad (value-range → brightness/contrast → clamp).  Any value the
// caller supplied in `u` overrides the default.
function buildColorUniforms(u) {
    const s = u || {};
    return {
        u_value_min: { value: s.u_value_min ?? 0.0 },
        u_value_max: { value: s.u_value_max ?? 1.0 },
        u_brightness: { value: s.u_brightness ?? 0.0 },
        u_contrast: { value: s.u_contrast ?? 1.0 },
        u_midpoint: { value: s.u_midpoint ?? 0.5 },
        u_mode: { value: s.u_mode ?? 1 },
    };
}

// Per-layer compositing uniform defaults (enabled / opacity / blend / channel
// mode / value range).  The serialized `uniforms` carry the seeded values; the
// fallbacks here only apply to a hand-built entity missing them.
function buildLayerUniforms(u, layerCount = 8) {
    const s = u || {};
    const out = {};
    for (let i = 0; i < layerCount; i++) {
        // `enabled` must default to 0: a layer with no serialized uniforms has
        // no image (its `uImage{i}` is null), and enabling it would composite a
        // black texture over the real layers.  Existing layers always serialize
        // `u_layer{i}_enabled`, so the fallback only fires for missing layers.
        out[`u_layer${i}_enabled`] = { value: s[`u_layer${i}_enabled`] ?? 0 };
        out[`u_layer${i}_opacity`] = { value: s[`u_layer${i}_opacity`] ?? 1.0 };
        out[`u_layer${i}_blend`] = { value: s[`u_layer${i}_blend`] ?? 0 };
        out[`u_layer${i}_mode`] = { value: s[`u_layer${i}_mode`] ?? 1 };
        out[`u_layer${i}_colormap`] = { value: s[`u_layer${i}_colormap`] ?? 0 };
        out[`u_layer${i}_value_min`] = { value: s[`u_layer${i}_value_min`] ?? 0.0 };
        out[`u_layer${i}_value_max`] = { value: s[`u_layer${i}_value_max`] ?? 1.0 };
    }
    return out;
}

// Add any custom uniforms (keys beyond the standard set, e.g. a custom shader's
// `u_angle`).  `image_update` / `view_background_uniforms` patches reuse the
// same keys via `applyImageUniforms`.
function addCustomUniforms(uniforms, u) {
    for (const [name, value] of Object.entries(u || {})) {
        if (!(name in uniforms)) {
            uniforms[name] = { value };
        }
    }
    return uniforms;
}

function buildUniforms(ent) {
    const u = ent.uniforms || {};
    const images = ent.images || [];
    const primary = images[0] || {};
    const layerCount = ent.max_layers ?? 8;
    const uniforms = {
        uImageSize: { value: new THREE.Vector2(primary.width || 1, primary.height || 1) },
        ...buildColorUniforms(u),
        ...buildLayerUniforms(u, layerCount),
    };
    for (let i = 0; i < layerCount; i++) {
        uniforms[`uImage${i}`] = { value: null };
    }
    addCustomUniforms(uniforms, u);
    return uniforms;
}

async function createImage(ent, opts) {
    const frame = ent.frame || {};
    const width = frame.width || 1;
    const height = frame.height || 1;
    const layerCount = ent.max_layers ?? 8;

    const geometry = new THREE.PlaneGeometry(width, height);
    const uniforms = buildUniforms(ent);

    const fragment = ent.shader?.fragment || buildImageFragment(layerCount);
    const vertex = ent.shader?.vertex || buildImageVertex();

    const material = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms,
        // The image plane is a background: never write depth, so overlay
        // geometry (points, lines, polygons) drawn at the same z=0 renders on
        // top instead of z-fighting with the image.
        depthWrite: false,
    });
    // Tiled layers re-resolve their pyramid level when the view zooms; keep the
    // per-layer state on the material so `updateImageLod` can swap them.
    material.userData._tiledLayers = [];

    const mesh = new THREE.Mesh(geometry, material);
    // Centre the plane on the pixel extent [−0.5, W−0.5] × [−0.5, H−0.5].
    mesh.position.set(width / 2 - 0.5, height / 2 - 0.5, 0);

    const maxDim = opts?.maxDim;
    const images = ent.images || [];
    for (let i = 0; i < images.length && i < layerCount; i++) {
        const img = images[i];
        const key = `uImage${i}`;
        if (img.source === 'url') {
            if (typeof img.url === 'string' && img.url.includes('/stream/')) {
                uniforms[key].value = makeStreamTexture(img);
            } else {
                uniforms[key].value = await new Promise((resolve) => {
                    new THREE.TextureLoader().load(
                        img.url,
                        (t) => {
                            t.minFilter = THREE.NearestFilter;
                            t.magFilter = THREE.NearestFilter;
                            sendImageEvent('image_loaded', {
                                image_id: img.id, source: 'url', width: img.width, height: img.height,
                            });
                            resolve(t);
                        },
                        undefined,
                        () => resolve(null)
                    );
                });
            }
        } else if (img.source === 'tiled') {
            // `maxDim` can be non-finite while the ortho frustum is still being
            // initialized; guard it so `levelForScreen` does not fall back to
            // level 0 (full resolution) at startup.
            const budget = Number.isFinite(maxDim) && maxDim > 0 ? maxDim : 2048;
            const level = levelForScreen(img, budget);
            sendImageEvent('image_tile_load', {
                image_id: img.id, source: 'tiled', width: img.width, height: img.height,
                level, tile_version: img.tile_version,
            });
            uniforms[key].value = await buildTiledTextureAtLevel(img, level);
            material.userData._tiledLayers.push({ img, index: i, level });
            sendImageEvent('image_tile_loaded', {
                image_id: img.id, source: 'tiled', width: img.width, height: img.height,
                level, tile_version: img.tile_version,
            });
            sendImageEvent('image_loaded', {
                image_id: img.id, source: 'tiled', width: img.width, height: img.height,
            });
        } else if (hasImageFrame(img.id)) {
            uniforms[key].value = await makeEncodedTexture(img, takeImageFrame(img.id));
            sendImageEvent('image_loaded', {
                image_id: img.id, source: 'data', width: img.width, height: img.height,
            });
        } else {
            // The pixel frame hasn't arrived yet (it races the entity JSON over
            // the wire); upload the texture once it lands instead of leaving
            // `uImage0` null (which renders black).
            registerImageFrameConsumer(img.id, (frame) => {
                makeEncodedTexture(img, frame).then((tex) => {
                    uniforms[key].value = tex;
                    sendImageEvent('image_loaded', {
                        image_id: img.id, source: 'data', width: img.width, height: img.height,
                    });
                });
            });
        }
    }

    tagEntity(mesh, ent);
    return mesh;
}

// How long the on-screen resolution (`maxDim`) must stay (approximately) stable
// before a pyramid level change is considered.  Debounces the per-frame
// re-resolution so a viewport/zoom jitter — or a brief rebuild that resets the
// layer state — cannot thrash between two levels.
const _LOD_SETTLE_MS = 200;

// Relative change that restarts the settle window.  Anything below this is
// treated as numeric noise and keeps the current settle window.
const _SETTLE_EPS = 1e-3;

// Monotonic clock (milliseconds), guarded for the offline/export bundle where
// `performance` may be absent.
const _now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// Re-resolve tiled image layers for a new on-screen resolution `maxDim`
// (device pixels on the image's long side).  Re-resolution is debounced: the
// level is only re-derived once `maxDim` has been stable for `_LOD_SETTLE_MS`.
// When a layer's target level changes, fetch that level's tiles and swap the
// texture in place (disposing the previous one).  Returns true when at least
// one layer was swapped.
async function updateImageLod(mesh, maxDim) {
    const material = mesh && mesh.material;
    const layers = material && material.userData && material.userData._tiledLayers;
    if (!layers || layers.length === 0) return false;
    // A non-finite/zero `maxDim` means the viewport/crop isn't ready yet (e.g.
    // an ortho frustum or background crop that has not been initialized).  Skip
    // instead of letting `levelForScreen` fall back to level 0 — that would
    // fetch the full-resolution level at startup, and the settle tracking below
    // would then latch onto the non-finite value (NaN comparisons are false) and
    // stay stuck on level 0.
    if (!(Number.isFinite(maxDim) && maxDim > 0)) return false;
    const now = _now();
    let changed = false;
    for (const layer of layers) {
        // Debounce: restart the settle window when `maxDim` moves beyond the
        // relative epsilon, and skip re-resolution until it has been stable.
        if (
            layer.stableMaxDim == null
            || Math.abs(maxDim - layer.stableMaxDim) > Math.max(1e-6, layer.stableMaxDim * _SETTLE_EPS)
        ) {
            layer.stableMaxDim = maxDim;
            layer.stableSince = now;
        }
        if (layer.stableSince == null || now - layer.stableSince < _LOD_SETTLE_MS) continue;

        const level = levelForScreen(layer.img, layer.stableMaxDim, layer.level);
        if (level === layer.level) {
            // Already showing the right level; cancel any in-flight fetch for a
            // now-outdated level so it cannot overwrite the correct texture.
            if (layer.pendingLevel != null) {
                layer.pendingLevel = null;
                layer.generation = (layer.generation || 0) + 1;
            }
            continue;
        }
        if (level === layer.pendingLevel) continue;
        layer.pendingLevel = level;
        const generation = (layer.generation || 0) + 1;
        layer.generation = generation;
        sendImageEvent('image_tile_load', {
            image_id: layer.img.id, source: 'tiled', width: layer.img.width, height: layer.img.height,
            level, tile_version: layer.img.tile_version,
        });
        const tex = await buildTiledTextureAtLevel(layer.img, level);
        if (layer.generation !== generation) {
            // A newer zoom request superseded (or cancelled) this fetch.
            if (tex.dispose) tex.dispose();
            continue;
        }
        layer.pendingLevel = null;
        const key = `uImage${layer.index}`;
        const old = material.uniforms[key].value;
        material.uniforms[key].value = tex;
        layer.level = level;
        if (old && old.dispose) old.dispose();
        sendImageEvent('image_tile_loaded', {
            image_id: layer.img.id, source: 'tiled', width: layer.img.width, height: layer.img.height,
            level, tile_version: layer.img.tile_version,
        });
        changed = true;
    }
    return changed;
}

function updateImage(mesh, ent, prev) {
    const material = mesh.material;
    if (!material || !material.uniforms) return false;
    const uniforms = ent.uniforms || {};
    const layerCount = ent.max_layers ?? prev?.max_layers ?? 8;
    if (material.uniforms.u_value_min) material.uniforms.u_value_min.value = uniforms.u_value_min ?? 0.0;
    if (material.uniforms.u_value_max) material.uniforms.u_value_max.value = uniforms.u_value_max ?? 1.0;
    if (material.uniforms.u_brightness) material.uniforms.u_brightness.value = uniforms.u_brightness ?? 0.0;
    if (material.uniforms.u_contrast) material.uniforms.u_contrast.value = uniforms.u_contrast ?? 1.0;
    if (material.uniforms.u_midpoint) material.uniforms.u_midpoint.value = uniforms.u_midpoint ?? 0.5;
    if (material.uniforms.u_mode) material.uniforms.u_mode.value = uniforms.u_mode ?? 1;
    // Apply per-layer compositing uniforms (enabled / opacity / blend / channel
    // mode / value range).  The serialized `uniforms` always carry them; guard
    // on presence so an older entity without them leaves the current values.
    for (let i = 0; i < layerCount; i++) {
        for (const key of ['enabled', 'opacity', 'blend', 'mode', 'colormap', 'value_min', 'value_max']) {
            const name = `u_layer${i}_${key}`;
            if (material.uniforms[name] && name in uniforms) {
                material.uniforms[name].value = uniforms[name];
            }
        }
    }
    return true;
}

// Merge a partial `{ uniforms: {...} }` patch (the `image_update` message).
function applyImageUniforms(mesh, patch) {
    const material = mesh?.material;
    if (!material || !material.uniforms) return false;
    for (const [name, value] of Object.entries(patch || {})) {
        if (material.uniforms[name]) material.uniforms[name].value = value;
    }
    return true;
}

// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Image background renderer — a full-viewport NDC quad drawn *behind* the 3D
// scene.  The vertex shader writes clip-space coordinates directly (so the quad
// ignores the scene camera and always fills the pane), and the fragment shader
// samples the image texture.  Used by `ThreeJsView` for a
// `SceneView.background_image`.

const _BG_VERTEX = /* glsl */ `
varying vec2 vNdc;
void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.999999, 1.0);
}`;

function _buildBackgroundFragment(layerCount) {
    return /* glsl */ `
precision highp float;
varying vec2 vNdc;
uniform float uImageAspect;   // image width / height
uniform float uPaneAspect;    // pane width / height
uniform float uFit;           // 0.0 = letterbox (fit), 1.0 = stretch (fill)
uniform vec4 uCrop;           // (u0, v0, u1, v1) normalized image coords
uniform float uHx;            // explicit zoom-scaled letterbox half-extent (NDC)
uniform float uHy;            // explicit zoom-scaled letterbox half-extent (NDC)
${buildImageLayerPipeline(layerCount)}

void main() {
    float hx = uHx > 0.0 ? uHx : (uFit > 0.5 ? 1.0 : min(1.0, uImageAspect / uPaneAspect));
    float hy = uHy > 0.0 ? uHy : (uFit > 0.5 ? 1.0 : min(1.0, uPaneAspect / uImageAspect));
    vec2 q = vNdc / vec2(hx, hy);
    if (abs(q.x) > 1.0 || abs(q.y) > 1.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    } else {
        vec2 p = q * 0.5 + 0.5;
        vec2 uv;
        uv.x = uCrop.x + p.x * (uCrop.z - uCrop.x);
        uv.y = 1.0 - uCrop.w + p.y * (uCrop.w - uCrop.y);
        vec3 color;
        float alpha;
        tangaComposite(uv, color, alpha);
        gl_FragColor = vec4(color, 1.0);
    }
}`;
}

/** Build the shared full-viewport background shader material. */
function _buildMaterial(imageMeta) {
    const img = imageMeta || {};
    const width = Number(img.width) || 1;
    const height = Number(img.height) || 1;
    const layerCount = Number(img.max_layers) || 8;
    const uniforms = {
        uImageAspect: { value: width / height },
        uPaneAspect: { value: 1.0 },
        uFit: { value: 0.0 },
        uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
        uHx: { value: 0.0 },
        uHy: { value: 0.0 },
        ...buildColorUniforms(img.uniforms),
        ...buildLayerUniforms(img.uniforms, layerCount),
    };
    for (let i = 0; i < layerCount; i++) {
        uniforms[`uImage${i}`] = { value: null };
    }
    addCustomUniforms(uniforms, img.uniforms);
    return new THREE.ShaderMaterial({
        vertexShader: img.shader?.vertex || _BG_VERTEX,
        fragmentShader: img.shader?.fragment || _buildBackgroundFragment(layerCount),
        uniforms,
        depthTest: false,
        depthWrite: false,
    });
}

/**
 * Resolve the texture for a background image, dispatching on its `source`.
 * Returns a `Promise<THREE.Texture|null>`; `null` means the image could not be
 * loaded and the previous texture (if any) should remain visible.
 */
function _backgroundTexture(img) {
    if (img.source === 'url' && img.url) {
        if (img.url.includes('/stream/')) {
            return Promise.resolve(makeStreamTexture(img));
        }
        return new Promise((resolve) => {
            new THREE.TextureLoader().load(
                img.url,
                (tex) => {
                    tex.minFilter = THREE.NearestFilter;
                    tex.magFilter = THREE.NearestFilter;
                    sendImageEvent('image_loaded', {
                        image_id: img.id, source: 'url', width: img.width, height: img.height,
                    });
                    resolve(tex);
                },
                undefined,
                () => resolve(null),
            );
        });
    }
    const frame = hasImageFrame(img.id) ? takeImageFrame(img.id) : null;
    if (!frame) return Promise.resolve(null);   // no pixel frame yet — caller decides
    // `makeEncodedTexture` applies the correct per-codec orientation itself
    // (JPEG canvas texture and data texture both render row 0 at the top), so
    // no extra flip is needed here.
    return makeEncodedTexture(img, frame);
}

// The layer list to render.  `_image_view_meta` always emits `images[]`; fall
// back to the flat primary metadata for an older single-image background.
function _layersOf(imageMeta) {
    const img = imageMeta || {};
    if (Array.isArray(img.images) && img.images.length) return img.images;
    return img.source ? [img] : [];
}

// Bind layer `i`'s texture to `uImage{i}`.  When the pixel frame has not arrived
// yet (it races the metadata over the wire), register a consumer so the texture
// is uploaded once the frame lands (mirrors renderers/image.js).
function _bindLayerTexture(material, img, i, prev, maxDim) {
    const key = `uImage${i}`;
    if (!img) {
        // A cleared (stable-index) layer slot: disable its sampler.
        material.uniforms[key].value = null;
        return;
    }
    if (img.source === 'tiled') {
        // Preserve the resolved level across a re-bind of the same-sized image
        // so the pyramid does not reset and bounce back to the correct level a
        // frame later.  For a fresh bind, pick the level from the live viewport
        // (`maxDim`), not a hardcoded 2048 budget — a 2048 budget selects level 0
        // (full resolution) for images whose long side is in 2048..4096, which is
        // much finer than a fit-to-pane view actually needs.
        const sameSize = prev && prev.img && prev.img.width === img.width && prev.img.height === img.height;
        const budget = Number.isFinite(maxDim) && maxDim > 0 ? maxDim : 2048;
        const level = prev && prev.level != null && sameSize ? prev.level : levelForScreen(img, budget);
        sendImageEvent('image_tile_load', {
            image_id: img.id, source: 'tiled', width: img.width, height: img.height,
            level, tile_version: img.tile_version,
        });
        buildTiledTextureAtLevel(img, level).then((tex) => {
            material.uniforms[key].value = tex;
            sendImageEvent('image_tile_loaded', {
                image_id: img.id, source: 'tiled', width: img.width, height: img.height,
                level, tile_version: img.tile_version,
            });
            sendImageEvent('image_loaded', {
                image_id: img.id, source: 'tiled', width: img.width, height: img.height,
            });
        });
        material.userData._tiledLayers.push({
            img, index: i, level,
            stableMaxDim: prev ? prev.stableMaxDim : undefined,
            stableSince: prev ? prev.stableSince : undefined,
        });
        return;
    }
    _backgroundTexture(img).then((tex) => {
        if (tex) {
            material.uniforms[key].value = tex;
            if (img.source !== 'url') {
                sendImageEvent('image_loaded', {
                    image_id: img.id, source: 'data', width: img.width, height: img.height,
                });
            }
        } else {
            registerImageFrameConsumer(img.id, (frame) => {
                makeEncodedTexture(img, frame).then((t) => {
                    if (t) {
                        material.uniforms[key].value = t;
                        sendImageEvent('image_loaded', {
                            image_id: img.id, source: 'data', width: img.width, height: img.height,
                        });
                    }
                });
            });
        }
    });
}

// Identity of a layer for change detection.  A layer's `version` (a uuid
// bumped by `ImageData.update()` and by every fresh `ImageData`) is stable per
// content; fall back to `id` for hand-built metadata that omits it.
function _layerTag(img) {
    if (!img) return null;
    return `${img.source || 'data'}:${img.version ?? img.id}`;
}

// Bind every layer described by `imageMeta`, re-binding only the layers whose
// `version` changed (plus all tiled layers).  Without this, each
// `view_background_image` re-binds *unchanged* layers whose pixel frames were
// already consumed, registering one-shot consumers bound to stale placeholder
// metadata — which then decode a later, differently-sized frame with the wrong
// dimensions (the layer-texture race).
function _bindLayers(material, imageMeta, prevLayers, maxDim) {
    const img = imageMeta || {};
    const layers = _layersOf(img);
    const layerCount = Number(img.max_layers) || 8;
    const bound = material.userData._layerVersions || (material.userData._layerVersions = new Map());
    for (let i = 0; i < layers.length && i < layerCount; i++) {
        const layer = layers[i];
        const key = `uImage${i}`;
        if (!layer) {
            // A cleared (stable-index) slot: null the sampler once.
            if (bound.get(key) !== null) {
                material.uniforms[key].value = null;
                bound.set(key, null);
            }
            continue;
        }
        const tag = _layerTag(layer);
        const prev = prevLayers && prevLayers.get(layer.id);
        if (bound.get(key) === tag) {
            // Unchanged tiled layer: keep its existing texture + resolved level
            // instead of re-fetching, so a same-image `view_background_image`
            // re-push does not reset the pyramid level or re-emit tile events.
            if (layer.source === 'tiled' && prev) {
                material.userData._tiledLayers.push(prev);
            }
            continue;
        }
        bound.set(key, tag);
        _bindLayerTexture(material, layer, i, prev, maxDim);
    }
}

/**
 * Build a screen-space image background quad.
 *
 * @param {object} imageMeta  the serialized `background_image` metadata dict
 * @param {number} [maxDim]  on-screen long side in device pixels (level budget)
 * @returns {THREE.Mesh}
 */
function createImageBackground(imageMeta, maxDim) {
    const img = imageMeta || {};
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = _buildMaterial(img);
    // Tiled layers re-resolve their pyramid level when the view zooms; keep the
    // per-layer state on the material so `updateImageLod` can swap them.
    material.userData._tiledLayers = [];
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    // Remember which shader sources built this material so the pane can detect a
    // shader change (which requires a rebuild) versus a texture-only update.
    mesh.userData._backgroundShader = {
        fragment: img.shader?.fragment ?? null,
        vertex: img.shader?.vertex ?? null,
    };

    _bindLayers(material, img, undefined, maxDim);

    return mesh;
}

/**
 * Swap the texture of an existing background quad to a new image, keeping the
 * previous texture visible until the new one decodes (no black flash), and
 * leaving the crop (`uCrop`) untouched so a same-size swap preserves zoom/pan.
 *
 * @param {THREE.Mesh} mesh
 * @param {object} imageMeta  the serialized `background_image` metadata dict
 * @param {number} [maxDim]  on-screen long side in device pixels (level budget)
 */
function updateImageBackground(mesh, imageMeta, maxDim) {
    const mat = mesh && mesh.material;
    if (!mat || !mat.uniforms) return;
    const img = imageMeta || {};
    const width = Number(img.width) || 1;
    const height = Number(img.height) || 1;
    mat.uniforms.uImageAspect.value = width / height;
    // Re-apply color-processing + custom uniforms from the new metadata.
    applyImageUniforms(mesh, img.uniforms);
    // Capture the previous per-layer LOD state so an unchanged tiled layer keeps
    // its resolved level (and texture) across the re-bind, then re-bind only the
    // layers whose content actually changed (see `_bindLayers`).
    const prevLayers = new Map();
    for (const layer of mat.userData._tiledLayers || []) {
        prevLayers.set(layer.img.id, layer);
    }
    mat.userData._tiledLayers = [];
    _bindLayers(mat, img, prevLayers, maxDim);
}

/**
 * Update a background quad's pane aspect (call on resize).
 *
 * @param {THREE.Mesh} mesh
 * @param {number} paneAspect  pane width / height
 */
function setBackgroundAspect(mesh, paneAspect) {
    const mat = mesh && mesh.material;
    if (mat && mat.uniforms && mat.uniforms.uPaneAspect) {
        mat.uniforms.uPaneAspect.value = Number(paneAspect) || 1.0;
    }
}

/**
 * Set the explicit zoom-scaled letterbox half-extents (NDC) for a background
 * quad.  These override the aspect-fit letterbox derived from `uImageAspect` /
 * `uPaneAspect`; pass `0` for either axis to fall back to the aspect-fit value.
 *
 * @param {THREE.Mesh} mesh
 * @param {number} hx  display half-extent along x (NDC)
 * @param {number} hy  display half-extent along y (NDC)
 */
function setBackgroundLetterbox(mesh, hx, hy) {
    const mat = mesh && mesh.material;
    if (mat && mat.uniforms) {
        if (mat.uniforms.uHx) mat.uniforms.uHx.value = Number(hx) || 0;
        if (mat.uniforms.uHy) mat.uniforms.uHy.value = Number(hy) || 0;
    }
}

/**
 * Update a background quad's crop window `{u0, v0, u1, v1}` (normalized image
 * coordinates, v=0 at the top).  Pass `null`/`undefined` to reset to the full
 * image.
 */
function setBackgroundCrop(mesh, crop) {
    const mat = mesh && mesh.material;
    if (mat && mat.uniforms && mat.uniforms.uCrop) {
        const c = crop || { u0: 0, v0: 0, u1: 1, v1: 1 };
        mat.uniforms.uCrop.value.set(
            c.u0 !== undefined ? c.u0 : 0,
            c.v0 !== undefined ? c.v0 : 0,
            c.u1 !== undefined ? c.u1 : 1,
            c.v1 !== undefined ? c.v1 : 1,
        );
    }
}

// Tanga Viewer — image-pyramid tile math (pure, Node-testable).
//
// These helpers compute the tiles of a level that intersect a normalized
// viewport.  No browser or three.js imports, so `js/dev/tests` can unit-test
// them directly.

// Grid dimensions of a pyramid level, matching `ImagePyramid.dimensions` /
// `ImagePyramid.grid` on the backend (double ceil: level dims, then tiles).
function pyramidGrid(pyramid, level) {
    const scale = 2 ** level;
    const levelW = Math.ceil(pyramid.width / scale);
    const levelH = Math.ceil(pyramid.height / scale);
    return {
        cols: Math.ceil(levelW / pyramid.tile_size),
        rows: Math.ceil(levelH / pyramid.tile_size),
        width: levelW,
        height: levelH,
    };
}

// Relative dead-band around a level boundary: a level change is only reported
// once the screen crosses the boundary by this margin, so per-frame jitter at
// the boundary does not oscillate between two levels.
const _HYSTERESIS = 0.05;

// Long side (device pixels) of a pyramid level, matching the `max(nextW, nextH)`
// bound `levelForScreen` compares against the on-screen resolution.
function _levelResolution(pyramid, level) {
    return Math.max(
        Math.ceil(pyramid.width / (2 ** level)),
        Math.ceil(pyramid.height / (2 ** level)),
    );
}

// Pick the pyramid level whose long side best matches a target on-screen
// resolution `screenLongSide` (device pixels on the image's long side, already
// including the device-pixel ratio and the current zoom).  Returns the coarsest
// level whose long side is still >= `screenLongSide`, so the texture is never
// upscaled on screen.  Level 0 is full resolution; each level halves the
// dimensions (ceil).  Falls back to level 0 when `screenLongSide` is not a
// positive number, and clamps to [0, levels-1].
//
// When the optional integer `currentLevel` is given, the result is clamped by a
// ±5% dead-band around the level boundary: a level change is only reported once
// the screen clearly crosses the boundary, which keeps per-frame
// re-resolution from oscillating between two levels at a power-of-two zoom
// boundary (see `updateImageLod`).
function levelForScreen(pyramid, screenLongSide, currentLevel) {
    const levels = pyramid.levels || 1;
    if (!(Number.isFinite(screenLongSide) && screenLongSide > 0)) return 0;
    // Ideal level (no hysteresis): coarsest level whose long side >= screen size.
    let ideal = 0;
    while (ideal + 1 < levels) {
        if (_levelResolution(pyramid, ideal + 1) < screenLongSide) break;
        ideal++;
    }
    if (!Number.isInteger(currentLevel)) return ideal;
    if (ideal === currentLevel) return ideal;
    if (ideal < currentLevel) {
        // Finer: only once the screen clearly exceeds the current level's resolution.
        const bound = _levelResolution(pyramid, currentLevel) * (1 + _HYSTERESIS);
        return screenLongSide > bound ? ideal : currentLevel;
    }
    // Coarser: only once the screen clearly falls below the new level's resolution.
    const bound = _levelResolution(pyramid, ideal) * (1 - _HYSTERESIS);
    return screenLongSide < bound ? ideal : currentLevel;
}

// Tiles of `level` intersecting a normalized viewport `{u0, v0, u1, v1}`
// (0..1 image coords, v=0 at the top), expanded by `border` tiles and clamped
// to the level's grid.  Returns a sorted array of `{ level, x, y }`.
function visibleTiles(viewport, pyramid, level, border = 0) {
    const grid = pyramidGrid(pyramid, level);
    const x0 = Math.max(0, viewport.u0 * grid.width);
    const y0 = Math.max(0, viewport.v0 * grid.height);
    const x1 = Math.min(grid.width, viewport.u1 * grid.width);
    const y1 = Math.min(grid.height, viewport.v1 * grid.height);

    const minX = Math.max(0, Math.floor(x0 / pyramid.tile_size) - border);
    const maxX = Math.min(grid.cols - 1, Math.floor((x1 - 1) / pyramid.tile_size) + border);
    const minY = Math.max(0, Math.floor(y0 / pyramid.tile_size) - border);
    const maxY = Math.min(grid.rows - 1, Math.floor((y1 - 1) / pyramid.tile_size) + border);

    const tiles = [];
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            tiles.push({ level, x, y });
        }
    }
    return tiles;
}

// Pixel rect (within a level) of one tile, clipped to the level's edge —
// matching `ImagePyramid._extract_tile` on the backend (edge tiles are
// clipped to `min(tile_size, level_dim − coord·tile_size)`).
function tileRect(pyramid, level, x, y) {
    const grid = pyramidGrid(pyramid, level);
    const x0 = x * pyramid.tile_size;
    const y0 = y * pyramid.tile_size;
    return {
        x0,
        y0,
        w: Math.min(pyramid.tile_size, grid.width - x0),
        h: Math.min(pyramid.tile_size, grid.height - y0),
    };
}

// Shared scene lighting model (ambient + directional lights) consumed by the
// standard viewer, the SDF renderer (fullscreen + per-object proxies), and the
// depth-image surface, so all renderers share one source of truth for the
// light preamble, wire parsing, and uniform uploads.
//
// Pure module (no three.js / DOM): the light preamble is a GLSL string and the
// uniform setters operate on whatever uniform objects the caller supplies.

const MAX_LIGHTS = 8;

// Defaults mirror the Python `DEFAULT_SCENE_LIGHTING` (which in turn mirrors
// the historical hardcoded three.js lights): a white 0.5 ambient plus two
// white directional lights — normalize((10,20,10)) @ 0.8 and
// normalize((-5,-2,-8)) @ 0.3.  Directions are pre-normalized unit vectors
// pointing *toward* the light.
const DEFAULT_LIGHTING = {
    ambient: { color: '#ffffff', intensity: 0.5 },
    lights: [
        {
            direction: [0.408248290463863, 0.816496580927726, 0.408248290463863],
            color: '#ffffff',
            intensity: 0.8,
        },
        {
            direction: [
                -0.5184758473652127,
                -0.20739033894608505,
                -0.8295613557843402,
            ],
            color: '#ffffff',
            intensity: 0.3,
        },
    ],
};

// Declared as a JS template so `MAX_LIGHTS` has a single source of truth, then
// injected into the assembled fragment before the raymarch body.
const lightPreamble = `
const int MAX_LIGHTS = ${MAX_LIGHTS};
uniform int uLightCount;
uniform vec3 uLightDir[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];
uniform vec3 uAmbientColor;
`;

function parseHexColor(hex, fallback = [0.7, 0.6, 0.5]) {
    if (typeof hex !== 'string') return fallback;
    const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [
        ((n >> 16) & 255) / 255,
        ((n >> 8) & 255) / 255,
        (n & 255) / 255,
    ];
}

function parseAmbient(a) {
    const [r, g, b] = parseHexColor(a && a.color);
    const i = a && typeof a.intensity === 'number' ? a.intensity : 1.0;
    return [r * i, g * i, b * i];
}

function parseLight(l) {
    const [r, g, b] = parseHexColor(l && l.color);
    const i = l && typeof l.intensity === 'number' ? l.intensity : 1.0;
    let d = (l && l.direction) || [0, 0, 1];
    const len = Math.hypot(d[0], d[1], d[2]);
    d = len > 1e-9 ? [d[0] / len, d[1] / len, d[2] / len] : [0, 0, 1];
    return { direction: d, color: [r * i, g * i, b * i] };
}

function parseLighting(wire) {
    return {
        ambient: parseAmbient((wire && wire.ambient) || DEFAULT_LIGHTING.ambient),
        lights: ((wire && wire.lights) || DEFAULT_LIGHTING.lights).map(parseLight),
    };
}

function setLightUniforms(u, lighting) {
    if (!u) return;
    u.uLightCount.value = lighting.lights.length;
    for (let i = 0; i < MAX_LIGHTS; i++) {
        const l = lighting.lights[i];
        if (l) {
            u.uLightDir.value[i].set(l.direction[0], l.direction[1], l.direction[2]);
            u.uLightColor.value[i].set(l.color[0], l.color[1], l.color[2]);
        } else {
            u.uLightDir.value[i].set(0, 0, 0);
            u.uLightColor.value[i].set(0, 0, 0);
        }
    }
    u.uAmbientColor.value.set(lighting.ambient[0], lighting.ambient[1], lighting.ambient[2]);
}

// Shader compile/link error reporting — shared between the live viewer and the
// standalone SDF viewer.
//
// three.js reports shader failures through `renderer.debug.onShaderError` when a
// program first compiles/links.  `installShaderErrorHook` formats the driver
// info log with source context and forwards it to `onError` (which the main
// viewer routes through `sendLog` to the backend `on_shader_error` handler).

function formatShaderError(gl, shader, type) {
    const log = gl.getShaderInfoLog(shader).trim();
    const source = gl.getShaderSource(shader);
    const m = /ERROR: 0:(\d+)/.exec(log);
    if (!m) return `${type}\n\n${log}`;
    const errLine = parseInt(m[1], 10);
    const lines = source.split('\n');
    const from = Math.max(errLine - 6, 0);
    const to = Math.min(errLine + 6, lines.length);
    const ctx = [];
    for (let i = from; i < to; i++) {
        ctx.push(`${i + 1 === errLine ? '>' : ' '} ${i + 1}: ${lines[i]}`);
    }
    return `${type}\n\n${log}\n\n${ctx.join('\n')}`;
}

function installShaderErrorHook(renderer, onError) {
    if (!renderer || !renderer.debug) return () => {};
    const prev = renderer.debug.onShaderError;
    renderer.debug.onShaderError = (gl, program, glVertexShader, glFragmentShader) => {
        const parts = [
            'THREE.WebGLProgram: Shader Error',
            'VALIDATE_STATUS ' + gl.getProgramParameter(program, gl.VALIDATE_STATUS),
            'Program Info Log: ' + gl.getProgramInfoLog(program).trim(),
            formatShaderError(gl, glVertexShader, 'VERTEX'),
            formatShaderError(gl, glFragmentShader, 'FRAGMENT'),
        ];
        onError(parts.join('\n\n'));
    };
    return () => {
        renderer.debug.onShaderError = prev;
    };
}

// Surface shader — vertex/fragment GLSL assembly for textured and custom-shaded
// solid surfaces.  Pure GLSL string building (Node-testable, mirrors
// image-shader.js / depth-shader.js).
//
// Custom fragment contract (documented for users):
//   - The host declares the varyings `vUv`, `vNormal`, `vWorldPosition`,
//     `vLocalPos`, the uniforms `u_color` / `u_opacity`, the texture samplers
//     listed in `textureSamplers`, and the scene-lighting preamble
//     (`MAX_LIGHTS`, `uLightCount`, `uLightDir[]`, `uLightColor[]`,
//     `uAmbientColor`) plus a `tangaLight(albedo, n, p)` helper.
//   - The fragment must define
//     `vec3 surfaceColor(vec3 baseColor, vec3 n, vec3 p)`, which the host
//     `main()` calls.  `baseColor` is `u_color` for a custom shader, or the
//     sampled first texture for the standard texture map.
//   - `u_opacity` is the entity's resolved opacity.  The standard texture map
//     outputs `u_opacity * textureAlpha`; a custom shader decides how to use
//     `u_opacity` (the host still applies it as the fragment alpha).

function buildSurfaceVertex() {
    return `
out vec3 vLocalPos;
out vec3 vNormal;
out vec3 vWorldPosition;
out vec2 vUv;

void main() {
    vUv = uv;
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`;
}

// The standard texture-map surface color: light the sampled albedo with the
// scene's global ambient + directional lights (shared with custom shaders).
function buildStandardTextureSurfaceColor() {
    return `
vec3 surfaceColor(vec3 baseColor, vec3 n, vec3 p) {
    return tangaLight(baseColor, n, p);
}`;
}

function buildSurfaceFragment({
    userFragment = null,
    textureSamplers = [],
    sampleTexture = null,
} = {}) {
    const samplerDecls = textureSamplers
        .map((name) => `uniform sampler2D ${name};`)
        .join('\n');
    const baseColorExpr = sampleTexture
        ? `texture2D(${sampleTexture}, vUv).rgb`
        : 'u_color';
    const alphaExpr = sampleTexture
        ? `u_opacity * texture2D(${sampleTexture}, vUv).a`
        : 'u_opacity';
    const surfaceColorBody = userFragment || buildStandardTextureSurfaceColor();

    return `
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vWorldPosition;
in vec2 vUv;

out vec4 fragColor;

${lightPreamble}

uniform vec3 u_color;
uniform float u_opacity;

${samplerDecls}

vec3 tangaLight(vec3 albedo, vec3 n, vec3 p) {
    vec3 col = albedo * uAmbientColor;
    for (int i = 0; i < MAX_LIGHTS; i++) {
        if (i >= uLightCount) break;
        vec3 L = normalize(uLightDir[i]);
        float dif = max(dot(n, L), 0.0);
        col += albedo * uLightColor[i] * dif;
    }
    return col;
}

${surfaceColorBody}

void main() {
    vec3 baseColor = ${baseColorExpr};
    vec3 n = normalize(vNormal);
    vec3 p = vWorldPosition;
    fragColor = vec4(surfaceColor(baseColor, n, p), ${alphaExpr});
}`;
}

// Surface material factory — turns `ent.style.surface` into a THREE material.
//
// Semantics (mirror py/pytanga/viz/surface):
//   - no surface            → the caller's `fallbackMaterial`
//   - textures only (≥1)    → a ShaderMaterial sampling the FIRST texture with
//                              the standard texture-map surface color (lit by
//                              the shared scene lighting)
//   - shader                → a ShaderMaterial running the custom GLSL program
//   - shader + textures     → the same, with every texture bound to its
//                              declared `uniform` sampler

const WRAP_MODES = {
    repeat: THREE.RepeatWrapping,
    clamp: THREE.ClampToEdgeWrapping,
    mirror: THREE.MirroredRepeatWrapping,
};

function _wrapMode(value) {
    return WRAP_MODES[value] ?? THREE.RepeatWrapping;
}

function _applyTextureWrapping(texture, tex) {
    texture.wrapS = _wrapMode(tex.wrap_s);
    texture.wrapT = _wrapMode(tex.wrap_t);
    texture.repeat.set(tex.repeat_u ?? 1, tex.repeat_v ?? 1);
    texture.offset.set(tex.offset_u ?? 0, tex.offset_v ?? 0);
    texture.needsUpdate = true;
}

function _uniformValue(value) {
    if (Array.isArray(value) && value.length === 2) return new THREE.Vector2(value[0], value[1]);
    if (Array.isArray(value) && value.length === 3) return new THREE.Vector3(value[0], value[1], value[2]);
    if (Array.isArray(value) && value.length === 4) return new THREE.Vector4(value[0], value[1], value[2], value[3]);
    return value;
}

function _seedUniforms(uniforms, values) {
    for (const [name, value] of Object.entries(values || {})) {
        uniforms[name] = { value: _uniformValue(value) };
    }
}

function _lightUniforms() {
    return {
        uLightCount: { value: 0 },
        uLightDir: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uAmbientColor: { value: new THREE.Vector3() },
    };
}

function _fallbackTexture() {
    const tex = new THREE.DataTexture(
        new Uint8Array([255, 255, 255, 255]),
        1,
        1,
        THREE.RGBAFormat,
        THREE.UnsignedByteType
    );
    tex.needsUpdate = true;
    return tex;
}

function _textureSlots(textures) {
    const slots = {};
    for (const tex of textures || []) {
        slots[tex.uniform] = { value: _fallbackTexture() };
    }
    return slots;
}

function _bindTexture(slot, tex) {
    if (!slot || !tex || tex.source === 'url' || tex.source === 'tiled') return;
    const apply = (texture) => {
        slot.value = texture;
        _applyTextureWrapping(texture, tex);
    };
    // Peek (not take) so the same texture id can be shared across several
    // surface entities without the first consumer removing it.
    const frame = peekImageFrame(tex.id);
    if (frame) {
        makeEncodedTexture(tex, frame)
            .then(apply)
            .catch((e) => console.error('[surface-material] texture failed', tex.id, e));
    } else {
        registerImageFrameConsumer(tex.id, (late) => {
            makeEncodedTexture(tex, late)
                .then(apply)
                .catch((e) => console.error('[surface-material] texture failed (late)', tex.id, e));
        });
    }
}

function bindSurfaceTextures(material, textures) {
    if (!material || !material.uniforms) return;
    for (const tex of textures || []) {
        const slot = material.uniforms[tex.uniform];
        if (slot) _bindTexture(slot, tex);
    }
}

function applySurfaceMaterialLighting(material, wireLighting) {
    if (!material || !material.uniforms || !material.uniforms.uAmbientColor) return false;
    setLightUniforms(material.uniforms, parseLighting(wireLighting));
    return true;
}

// Merge a partial `{ name: value }` patch into a surface ShaderMaterial's
// uniforms in place (the `surface_update` message), so shader parameters change
// without rebuilding the mesh.  Array values are re-wrapped as vector types.
function applySurfaceMaterialUniforms(mesh, patch) {
    if (!mesh || !patch) return false;
    let changed = false;
    mesh.traverse((child) => {
        const material = child && child.material;
        if (!material || !material.uniforms) return;
        for (const [name, value] of Object.entries(patch)) {
            if (!material.uniforms[name]) continue;
            material.uniforms[name].value = _uniformValue(value);
            changed = true;
        }
    });
    return changed;
}

function createSurfaceMaterial(ent, { fallbackMaterial } = {}) {
    const surface = ent.style && ent.style.surface;
    if (!surface) return fallbackMaterial;

    // The surface material honors the entity's resolved opacity: the standard
    // texture map multiplies it by the texture alpha channel, and a custom
    // shader receives it as `u_opacity`.
    const opacity = styleParam(ent, 'opacity', 1.0);
    const [r, g, b] = parseHexColor(ent.color, [1, 1, 1]);

    const hasShader = !!(surface.shader && surface.shader.fragment);
    const textures = surface.textures || [];

    if (hasShader) {
        const hasAlphaTexture = textures.some((t) => t && t.channels === 4);
        const uniforms = {
            u_color: { value: new THREE.Vector3(r, g, b) },
            u_opacity: { value: opacity },
            ..._lightUniforms(),
            ..._textureSlots(textures),
        };
        _seedUniforms(uniforms, surface.shader.uniforms);
        setLightUniforms(uniforms, parseLighting(DEFAULT_LIGHTING));

        const material = new THREE.ShaderMaterial({
            vertexShader: surface.shader.vertex || buildSurfaceVertex(),
            fragmentShader: buildSurfaceFragment({
                userFragment: surface.shader.fragment,
                textureSamplers: textures.map((t) => t.uniform),
                sampleTexture: null,
            }),
            uniforms,
            glslVersion: THREE.GLSL3,
            transparent: opacity < 1.0 || hasAlphaTexture,
            depthWrite: opacity >= 0.99 && !hasAlphaTexture,
            depthTest: true,
            side: THREE.DoubleSide,
        });
        material.userData._alphaTexture = hasAlphaTexture;
        bindSurfaceTextures(material, textures);
        return material;
    }

    if (textures.length) {
        const hasAlphaTexture = !!(textures[0] && textures[0].channels === 4);
        const uniforms = {
            u_color: { value: new THREE.Vector3(r, g, b) },
            u_opacity: { value: opacity },
            ..._lightUniforms(),
            uTexture: { value: _fallbackTexture() },
        };
        setLightUniforms(uniforms, parseLighting(DEFAULT_LIGHTING));

        const material = new THREE.ShaderMaterial({
            vertexShader: buildSurfaceVertex(),
            fragmentShader: buildSurfaceFragment({
                userFragment: null,
                textureSamplers: ['uTexture'],
                sampleTexture: 'uTexture',
            }),
            uniforms,
            glslVersion: THREE.GLSL3,
            transparent: opacity < 1.0 || hasAlphaTexture,
            depthWrite: opacity >= 0.99 && !hasAlphaTexture,
            depthTest: true,
            side: THREE.DoubleSide,
        });
        material.userData._alphaTexture = hasAlphaTexture;
        // Only the first texture drives the standard texture map.
        _bindTexture(uniforms.uTexture, textures[0]);
        return material;
    }

    return fallbackMaterial;
}

// Depth image shader — vertex/fragment shaders for the 2.5D depth surface.
// Pure GLSL string building (Node-testable, mirrors image-shader.js).

function buildDepthVertex() {
    return /* glsl */ `
precision highp float;
varying vec2 vUv;
varying float vDepth;
varying float vValid;
varying vec3 vNormal;
varying vec3 vWorldPosition;
varying float vStretch;        // max apparent depth slope (tan grazing angle) over neighbours

uniform sampler2D uDepth;
uniform vec2 uDepthSize;
uniform vec2 uWorldStep;     // object-space distance between depth samples
uniform float u_depth_scale;  // world units per depth unit (may be negative)
uniform float u_depth_offset; // subtracted from depth before scaling
uniform float u_missing_depth; // sentinel for non-finite depth
uniform float u_depth_min;    // clamp lower bound (also the missing-depth height)
uniform float u_depth_max;    // clamp upper bound
uniform float u_depth_kind;   // 0 = orthographic, 1 = pinhole axial, 2 = pinhole radial, 3 = pinhole inverse
uniform float u_fx;           // pinhole intrinsics (pixels of the reference frame)
uniform float u_fy;
uniform float u_cx;
uniform float u_cy;
uniform vec2 u_frame_size;    // reference (full-resolution) frame

// Raw depth sample → axial depth Z (camera frame, world units), per depth_kind.
float axialDepthZ(vec2 uvSample, float dSample) {
    float metric = (dSample - u_depth_offset) * u_depth_scale;
    if (u_depth_kind > 2.5) {
        // Inverse depth: d = 1/Z.
        return (abs(metric) > 1e-9) ? (1.0 / metric) : u_depth_max;
    }
    if (u_depth_kind > 1.5) {
        // Radial depth: d = Euclidean distance along the projection ray.
        // uv.y runs bottom→top (v=1 is the top row), but the OpenCV row index
        // runs top→bottom, so invert v before mapping to the camera frame.
        vec2 pixel = vec2(uvSample.x, 1.0 - uvSample.y) * u_frame_size;
        float xn = (pixel.x - u_cx) / u_fx;
        float yn = (pixel.y - u_cy) / u_fy;
        return metric / sqrt(xn * xn + yn * yn + 1.0);
    }
    // Axial depth: d = distance along the optical axis.
    return metric;
}

// Camera-frame vertex (x right, y down, z forward) from axial depth Z.
// The depth/image textures upload with flipY=true, so uv.y = 1 samples the top
// image row.  The OpenCV row index counts down from the top, hence the
// 1.0 - uvSample.y inversion — without it the surface is mirrored vertically
// against the texture it was measured from.
vec3 pinholeVertex(vec2 uvSample, float z) {
    vec2 pixel = vec2(uvSample.x, 1.0 - uvSample.y) * u_frame_size;
    return vec3((pixel.x - u_cx) / u_fx * z, (pixel.y - u_cy) / u_fy * z, z);
}

void main() {
    vUv = uv;
    // Nearest tap at the pixel centre (depth is a nearest-filtered texture).
    vec2 snap = (floor(uv * uDepthSize) + 0.5) / max(uDepthSize, vec2(1.0));
    float d = texture2D(uDepth, snap).r;
    bool missing = (d == u_missing_depth);
    vValid = missing ? 0.0 : 1.0;

    vec2 du = vec2(1.0 / max(uDepthSize.x, 1.0), 0.0);
    vec2 dv = vec2(0.0, 1.0 / max(uDepthSize.y, 1.0));
    float dU = texture2D(uDepth, snap + du).r;
    float dV = texture2D(uDepth, snap + dv).r;
    float dL = texture2D(uDepth, snap - du).r;
    float dD = texture2D(uDepth, snap - dv).r;
    bool missingU = (dU == u_missing_depth);
    bool missingV = (dV == u_missing_depth);
    bool missingL = (dL == u_missing_depth);
    bool missingD = (dD == u_missing_depth);

    vec3 p;
    vec3 n;
    vStretch = 0.0;
    if (u_depth_kind > 0.5) {
        // Pinhole: depth_min/depth_max are axial depth (Z) in world units, so
        // convert the raw sample to Z first, then clamp.
        float zC  = missing  ? u_depth_min : clamp(axialDepthZ(snap, d), u_depth_min, u_depth_max);
        float zCU = missingU ? u_depth_min : clamp(axialDepthZ(snap + du, dU), u_depth_min, u_depth_max);
        float zCV = missingV ? u_depth_min : clamp(axialDepthZ(snap + dv, dV), u_depth_min, u_depth_max);
        float zCL = missingL ? u_depth_min : clamp(axialDepthZ(snap - du, dL), u_depth_min, u_depth_max);
        float zCD = missingD ? u_depth_min : clamp(axialDepthZ(snap - dv, dD), u_depth_min, u_depth_max);
        vDepth = zC;

        vec3 pc = pinholeVertex(snap, zC);
        vec3 pcU = pinholeVertex(snap + du, zCU);
        vec3 pcV = pinholeVertex(snap + dv, zCV);
        vec3 nCam = normalize(cross(pcU - pc, pcV - pc));
        p = pc;
        n = nCam;

        // Depth-jump / stretch filter: apparent slope (tan of the grazing angle)
        // against the viewing ray, per neighbour pair.  One reference-frame pixel
        // at axial depth z subtends z/f laterally; adjacent mesh samples are
        // u_frame_size/uDepthSize reference pixels apart, so
        // slope = |Δz| · f · uDepthSize / (z · u_frame_size).  Missing endpoints
        // contribute 0 (handled by vValid).
        float invZ = 1.0 / max(zC, 1e-6);
        float sx = u_fx * uDepthSize.x / max(u_frame_size.x, 1.0);
        float sy = u_fy * uDepthSize.y / max(u_frame_size.y, 1.0);
        if (!missing && !missingU) vStretch = max(vStretch, abs(zCU - zC) * sx * invZ);
        if (!missing && !missingL) vStretch = max(vStretch, abs(zCL - zC) * sx * invZ);
        if (!missing && !missingV) vStretch = max(vStretch, abs(zCV - zC) * sy * invZ);
        if (!missing && !missingD) vStretch = max(vStretch, abs(zCD - zC) * sy * invZ);
    } else {
        // Orthographic: clamp the raw depth value (legacy heightfield), then
        // apply depth_scale/depth_offset.
        float zC  = missing  ? u_depth_min : clamp(d, u_depth_min, u_depth_max);
        float zCU = missingU ? u_depth_min : clamp(dU, u_depth_min, u_depth_max);
        float zCV = missingV ? u_depth_min : clamp(dV, u_depth_min, u_depth_max);
        float zCL = missingL ? u_depth_min : clamp(dL, u_depth_min, u_depth_max);
        float zCD = missingD ? u_depth_min : clamp(dD, u_depth_min, u_depth_max);
        vDepth = zC;

        p = position;
        p.z += (zC - u_depth_offset) * u_depth_scale;
        float hC = (zC - u_depth_offset) * u_depth_scale;
        vec3 tX = vec3(uWorldStep.x, 0.0, (zCU - u_depth_offset) * u_depth_scale - hC);
        vec3 tY = vec3(0.0, uWorldStep.y, (zCV - u_depth_offset) * u_depth_scale - hC);
        n = normalize(cross(tX, tY));

        // Orthographic slope (tan of the grazing angle): world-unit height step
        // vs the object-space sample spacing.  Missing endpoints contribute 0.
        float invSx = 1.0 / max(uWorldStep.x, 1e-6);
        float invSy = 1.0 / max(uWorldStep.y, 1e-6);
        float absScale = abs(u_depth_scale);
        if (!missing && !missingU) vStretch = max(vStretch, abs(zCU - zC) * absScale * invSx);
        if (!missing && !missingL) vStretch = max(vStretch, abs(zCL - zC) * absScale * invSx);
        if (!missing && !missingV) vStretch = max(vStretch, abs(zCV - zC) * absScale * invSy);
        if (!missing && !missingD) vStretch = max(vStretch, abs(zCD - zC) * absScale * invSy);
    }

    vNormal = normalize(mat3(modelMatrix) * n);
    vWorldPosition = (modelMatrix * vec4(p, 1.0)).xyz;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
}

// Built-in depth color maps (selectable via u_colormap).
function buildDepthColormap() {
    return /* glsl */ `
vec3 _depthViridis(float t) {
    const vec3 c0 = vec3(0.2777273272234177, 0.005407344544966578, 0.3340998053353061);
    const vec3 c1 = vec3(0.1050930431085774, 1.404613529898575, 1.384590162594685);
    const vec3 c2 = vec3(-0.3308618287255563, 0.214847559468213, 0.09509516302823659);
    const vec3 c3 = vec3(-4.634230498983486, -5.799100973351585, -19.33244095627987);
    const vec3 c4 = vec3(6.228269936347081, 14.17993336680509, 56.69055260068105);
    const vec3 c5 = vec3(4.776384997670288, -13.74514537774601, -65.35303263337234);
    const vec3 c6 = vec3(-5.435455855934631, 4.645852612178535, 26.3124352495832);
    return c0 + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * (c5 + t * c6)))));
}

vec3 _depthTurbo(float x) {
    const vec4 kRedVec4 = vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234);
    const vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);
    const vec4 kBlueVec4 = vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771);
    const vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);
    const vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);
    const vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);
    vec4 v4 = vec4(1.0, x, x * x, x * x * x);
    vec2 v2 = v4.zw * v4.z;
    return vec3(
        dot(v4, kRedVec4) + dot(v2, kRedVec2),
        dot(v4, kGreenVec4) + dot(v2, kGreenVec2),
        dot(v4, kBlueVec4) + dot(v2, kBlueVec2)
    );
}

vec3 depthColormap(float t, int m) {
    if (m == 0) return _depthViridis(t);
    if (m == 2) return vec3(t);
    return _depthTurbo(t);
}`;
}

function buildDepthFragment() {
    return /* glsl */ `
precision highp float;
varying vec2 vUv;
varying float vDepth;
varying float vValid;
varying vec3 vNormal;
varying vec3 vWorldPosition;
varying float vStretch;         // max apparent depth slope (tan grazing angle) over neighbours

uniform sampler2D uDepth;
uniform sampler2D uSegMask;
uniform sampler2D uImage0;
uniform vec2 uDepthSize;
uniform vec2 uSegSize;
uniform vec2 uImageSize;
uniform float u_missing_depth;
uniform float u_depth_min;
uniform float u_depth_max;
uniform int u_render_mode;       // 0 = depth colormap, 1 = image, 2 = plain
uniform int u_colormap;          // 0 = viridis, 1 = turbo, 2 = gray
uniform vec3 u_color;
uniform float u_opacity;
uniform int u_discard_missing;
uniform float u_max_stretch;     // discard fragments steeper than this slope (0 = off)
uniform int u_seg_enabled;
uniform int u_num_selected;
uniform float u_seg_scale;        // 255.0 for uint8, 1.0 for float/uint16
uniform int u_selected_segments[16];
uniform float u_shininess;        // Blinn-Phong specular exponent (plain mode)
uniform vec3 u_specular;          // Blinn-Phong specular color (plain mode)

${lightPreamble}

${buildDepthColormap()}

bool tangaSegmentSelected(vec2 uv) {
    if (u_seg_enabled == 0) return true;
    vec2 snap = (floor(uv * uSegSize) + 0.5) / max(uSegSize, vec2(1.0));
    int id = int(texture2D(uSegMask, snap).r * u_seg_scale + 0.5);
    for (int i = 0; i < 16; i++) {
        if (i >= u_num_selected) break;
        if (u_selected_segments[i] == id) return true;
    }
    return false;
}

void main() {
    // Missing depth -> discard (no color, no depth write).
    if (u_discard_missing == 1 && vValid < 0.5) discard;
    // Depth-jump / stretch filter -> discard stretched (edge-on) triangles.
    if (u_max_stretch > 0.0 && vStretch > u_max_stretch) discard;
    // Segmentation filter -> discard non-selected segments (no depth write).
    if (!tangaSegmentSelected(vUv)) discard;

    if (u_render_mode == 1) {
        vec2 snap = (floor(vUv * uImageSize) + 0.5) / max(uImageSize, vec2(1.0));
        vec3 rgb = texture2D(uImage0, snap).rgb;
        gl_FragColor = vec4(rgb, u_opacity);
    } else if (u_render_mode == 2) {
        // Blinn-Phong (ambient + directional diffuse + specular), world space.
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPosition);
        vec3 ambient = uAmbientColor * u_color;
        vec3 diffuse = vec3(0.0);
        vec3 specular = vec3(0.0);
        for (int i = 0; i < MAX_LIGHTS; i++) {
            if (i >= uLightCount) break;
            float ndl = max(dot(N, uLightDir[i]), 0.0);
            diffuse += uLightColor[i] * u_color * ndl;
            vec3 H = normalize(uLightDir[i] + V);
            specular += uLightColor[i] * u_specular * pow(max(dot(N, H), 0.0), u_shininess);
        }
        gl_FragColor = vec4(ambient + diffuse + specular, u_opacity);
    } else {
        float t = clamp((vDepth - u_depth_min) / max(u_depth_max - u_depth_min, 1e-6), 0.0, 1.0);
        gl_FragColor = vec4(depthColormap(t, u_colormap), u_opacity);
    }
}`;
}

// Depth image renderer — a decimated grid displaced by the depth texture.
//
// The `depth_image` entity carries `frame`, `depth`, `image`, `segmentation`,
// `shader`, `mesh`, and `uniforms` metadata; pixel bytes arrive as id-keyed
// binary frames (reusing the image-frame store).  Depth and segmentation are
// nearest-filtered single-channel textures; the color image uses the standard
// mipmapped path from image.js.

const MAX_SELECTED_SEGMENTS = 16;

// A nearest-filtered scalar texture (depth / segmentation): reuse the shared
// decode path, then disable mipmaps and set nearest minification so the
// sentinel and integer labels are sampled exactly.
function makeScalarTexture(meta, frame) {
    return makeEncodedTexture(meta, frame).then((tex) => {
        tex.generateMipmaps = false;
        tex.minFilter = THREE.NearestFilter;
        tex.magFilter = THREE.NearestFilter;
        tex.needsUpdate = true;
        return tex;
    });
}

function fallbackTexture() {
    const tex = new THREE.DataTexture(
        new Uint8Array([255, 255, 255, 255]),
        1,
        1,
        THREE.RGBAFormat,
        THREE.UnsignedByteType
    );
    tex.needsUpdate = true;
    return tex;
}

function buildDepthUniforms(ent) {
    const u = ent.uniforms || {};
    const depth = ent.depth || {};
    const image = ent.image || {};
    const seg = ent.segmentation || {};
    // Object-space distance between adjacent depth samples (for the vertex
    // finite-difference normal): the depth grid spans the full world extent.
    const worldScale = (ent.mesh && ent.mesh.world_scale) ?? 1.0;
    const frameW = (ent.frame && ent.frame.width) || 1;
    const frameH = (ent.frame && ent.frame.height) || 1;
    const worldStep = new THREE.Vector2(
        (frameW * worldScale) / Math.max(1, (depth.width || 2) - 1),
        (frameH * worldScale) / Math.max(1, (depth.height || 2) - 1)
    );
    const cam = (ent.mesh && ent.mesh.camera) || null;
    const _DEPTH_KIND_CODES = { axial: 1, radial: 2, inverse: 3 };
    const depthKind = cam ? (_DEPTH_KIND_CODES[cam.depth_kind] ?? 1) : 0;
    const uniforms = {
        uDepth: { value: fallbackTexture() },
        uSegMask: { value: fallbackTexture() },
        uImage0: { value: fallbackTexture() },
        uDepthSize: { value: new THREE.Vector2(depth.width || 1, depth.height || 1) },
        uSegSize: { value: new THREE.Vector2(seg.width || 1, seg.height || 1) },
        uImageSize: { value: new THREE.Vector2(image.width || 1, image.height || 1) },
        u_render_mode: { value: u.u_render_mode ?? 0 },
        u_colormap: { value: u.u_colormap ?? 1 },
        u_depth_scale: { value: u.u_depth_scale ?? 1.0 },
        u_depth_offset: { value: u.u_depth_offset ?? 0.0 },
        u_depth_min: { value: u.u_depth_min ?? 0.0 },
        u_depth_max: { value: u.u_depth_max ?? 1.0 },
        u_depth_kind: { value: depthKind },
        u_fx: { value: cam ? cam.fx : 1.0 },
        u_fy: { value: cam ? cam.fy : 1.0 },
        u_cx: { value: cam ? cam.cx : 0.0 },
        u_cy: { value: cam ? cam.cy : 0.0 },
        u_frame_size: { value: new THREE.Vector2(frameW, frameH) },
        u_missing_depth: { value: u.u_missing_depth ?? -3.402823466e38 },
        u_discard_missing: { value: u.u_discard_missing ?? 1 },
        u_max_stretch: { value: u.u_max_stretch ?? 0.0 },
        u_seg_enabled: { value: u.u_seg_enabled ?? 0 },
        u_num_selected: { value: u.u_num_selected ?? 0 },
        // uint8 masks are normalized to 0..1 on upload, so the shader rescales
        // by 255 to recover the integer label; float/uint16 need no rescale.
        u_seg_scale: { value: (seg.dtype === 0) ? 255.0 : 1.0 },
        u_selected_segments: {
            value: (u.u_selected_segments ?? new Array(MAX_SELECTED_SEGMENTS).fill(0)).slice(0, MAX_SELECTED_SEGMENTS),
        },
        u_color: { value: new THREE.Vector3(...(u.u_color ?? [1, 1, 1])) },
        u_opacity: { value: u.u_opacity ?? 1.0 },
        u_shininess: { value: u.u_shininess ?? 32.0 },
        u_specular: { value: new THREE.Vector3(...(u.u_specular ?? [1, 1, 1])) },
        uWorldStep: { value: worldStep },
        uLightCount: { value: 0 },
        uLightDir: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uAmbientColor: { value: new THREE.Vector3() },
    };
    // Any custom uniform key (e.g. a custom shader's `u_angle`) rides along.
    for (const [name, value] of Object.entries(u)) {
        if (!(name in uniforms)) uniforms[name] = { value };
    }
    return uniforms;
}

// Bind a frame-backed texture (or leave the fallback in place when absent).
function bindFrameTexture(mesh, key, meta, nearest) {
    if (!meta) {
        console.log('[depth-image] bindFrameTexture skip (no meta)', key);
        return;
    }
    const make = nearest ? makeScalarTexture : makeEncodedTexture;
    const uniforms = mesh.material.uniforms;
    // Peek (not take) so the same depth/image/segmentation frames can be shared
    // across several SceneViews that render the same depth image.  Taking the
    // frame here would leave every later view with the 1×1 white fallback.
    const frame = peekImageFrame(meta.id);
    console.log('[depth-image] bindFrameTexture', key, meta.id, 'hasFrame=', !!frame, 'nearest=', nearest);
    const bind = (tex) => {
        uniforms[key].value = tex;
        console.log('[depth-image] bound texture', key, meta.id, tex.image?.width, tex.image?.height);
    };
    try {
        if (frame) {
            make(meta, frame)
                .then(bind)
                .catch((e) => console.error('[depth-image] texture failed', key, meta.id, e));
        } else {
            registerImageFrameConsumer(meta.id, (late) => {
                make(meta, late)
                    .then(bind)
                    .catch((e) => console.error('[depth-image] texture failed (late)', key, meta.id, e));
            });
        }
    } catch (e) {
        console.error('[depth-image] bindFrameTexture threw', key, meta.id, e);
    }
}

async function createDepthImage(ent, _opts) {
    try {
        console.log(
            '[depth-image] createDepthImage',
            ent.id,
            JSON.stringify({
                frame: ent.frame,
                mesh: ent.mesh,
                depth: ent.depth,
                image: ent.image,
                segmentation: ent.segmentation,
                customFragment: !!ent.shader?.fragment,
                customVertex: !!ent.shader?.vertex,
            })
        );

        const frame = ent.frame || {};
        const mesh = ent.mesh || {};
        const u = ent.uniforms || {};
        const worldScale = mesh.world_scale ?? 1.0;
        const cam = mesh.camera || null;
        let width;
        let height;
        if (cam) {
            // Pinhole mode: size the plane to the camera-frame footprint at the
            // clamp upper bound so the scene bounds match the rendered surface
            // (the shader derives the true positions from UV + intrinsics).
            const depthScale = u.u_depth_scale ?? 1.0;
            const depthOffset = u.u_depth_offset ?? 0.0;
            const depthMax = Math.abs(u.u_depth_max ?? 1.0) || 1.0;
            const zRef = Math.max(Math.abs((depthMax - depthOffset) * depthScale), 1e-6);
            width = (frame.width || 1) / (cam.fx || 1.0) * zRef;
            height = (frame.height || 1) / (cam.fy || 1.0) * zRef;
        } else {
            width = (frame.width || 1) * worldScale;
            height = (frame.height || 1) * worldScale;
        }
        const segU = Math.max(1, Math.round(mesh.segments_u || 1));
        const segV = Math.max(1, Math.round(mesh.segments_v || 1));

        const geometry = new THREE.PlaneGeometry(width, height, segU, segV);
        // Depth samples live at pixel centers.  Remap the plane's UVs so each
        // vertex sits on its pixel center: the rasterizer then interpolates
        // smoothly between adjacent depth samples instead of flat, nearest
        // blocks.
        {
            const pos = geometry.attributes.position;
            const uv = geometry.attributes.uv;
            const depthW = segU + 1;
            const depthH = segV + 1;
            for (let i = 0; i < uv.count; i++) {
                const gi = Math.round((pos.getX(i) / width + 0.5) * segU);
                const gj = Math.round((pos.getY(i) / height + 0.5) * segV);
                uv.setXY(i, (gi + 0.5) / depthW, (gj + 0.5) / depthH);
            }
            uv.needsUpdate = true;
        }
        const material = new THREE.ShaderMaterial({
            vertexShader: ent.shader?.vertex || buildDepthVertex(),
            fragmentShader: ent.shader?.fragment || buildDepthFragment(),
            uniforms: buildDepthUniforms(ent),
            depthWrite: true,
            side: THREE.DoubleSide,
        });
        // Light the plain surface with the shared scene-lighting default for now
        // (per-scene config plumbing is optional; this makes the plain mode lit).
        setLightUniforms(material.uniforms, parseLighting(DEFAULT_LIGHTING));
        const meshObj = new THREE.Mesh(geometry, material);

        bindFrameTexture(meshObj, 'uDepth', ent.depth, true);
        bindFrameTexture(meshObj, 'uSegMask', ent.segmentation, true);
        bindFrameTexture(meshObj, 'uImage0', ent.image, false);

        tagEntity(meshObj, ent);
        console.log(
            '[depth-image] createDepthImage done',
            ent.id,
            'geometry',
            JSON.stringify(geometry.parameters)
        );
        return meshObj;
    } catch (e) {
        console.error('[depth-image] createDepthImage threw', ent.id, e);
        throw e;
    }
}

// Structural changes (mesh resolution, texture metadata, shader source) rebuild.
function updateDepthImage(_mesh, _ent, _prev) {
    return false;
}

// Merge a partial `{ uniforms: {...} }` patch (the `depth_image_update` message).
function applyDepthImageUniforms(mesh, patch) {
    const material = mesh && mesh.material;
    if (!material || !material.uniforms) return false;
    for (const [name, value] of Object.entries(patch || {})) {
        const uniform = material.uniforms[name];
        if (!uniform) continue;
        if (name === 'u_color' && Array.isArray(value)) {
            uniform.value.fromArray(value);
        } else if (name === 'u_selected_segments' && Array.isArray(value)) {
            uniform.value = value.slice(0, MAX_SELECTED_SEGMENTS);
        } else {
            uniform.value = value;
        }
    }
    return true;
}

// Re-light an existing depth surface from the scene config's lighting wire block
// (falls back to the shared default when absent). Used by `three-view.js` when
// `scene_config` re-pushes.
function applyDepthImageLighting(mesh, wireLighting) {
    const mat = mesh && mesh.material;
    if (!mat || !mat.uniforms) return false;
    setLightUniforms(mat.uniforms, parseLighting(wireLighting));
    return true;
}

// Entity renderer factory — thin dispatcher importing from per-entity
// and per-operator modules.  Phase 5+6 refactoring complete.

/**
 * Create a Three.js Object3D for a given entity JSON dict.
 * Dispatches to the appropriate per-entity renderer.
 */
async function createEntityMesh(ent, opts) {
    let mesh;

    switch (ent.kind) {
        // ── Per-entity renderers (Phase 5) ──
        case 'Point':
        case 'HPoint':
            if (ent.style?.style_type === 'CrossHairPointStyle') {
                mesh = createCrossHairPoint(ent);
            } else if (ent.style?.style_type === 'SquarePointStyle') {
                mesh = createSquarePoint(ent);
            } else if (ent.style?.style_type === 'CirclePointStyle') {
                mesh = createCirclePoint(ent);
            } else if (ent.style?.style_type === 'IconPointStyle') {
                mesh = createIconPoint(ent);
            } else {
                mesh = createPoint(ent);
            }
            break;
        case 'Direction':
            mesh = createDirection(ent);
            break;
        case 'Line':
            mesh = createLine(ent);
            break;
        case 'Plane':
            mesh = await createPlane(ent);
            break;
        case 'Circle':
            mesh = createCircle(ent);
            break;
        case 'Arc':
            mesh = createArc(ent);
            break;
        case 'Sphere':
            mesh = await createSphere(ent);
            break;
        case 'Cylinder':
            mesh = createCylinder(ent);
            break;
        case 'Cone':
            mesh = createCone(ent);
            break;
        case 'Disk':
            mesh = createDisk(ent);
            break;
        case 'PartialDisk':
            mesh = createPartialDisk(ent);
            break;
        case 'Box':
            mesh = createBox(ent);
            break;
        case 'Ellipsoid':
            mesh = createEllipsoid(ent);
            break;
        case 'Ellipse':
            mesh = createEllipse(ent);
            break;
        case 'RegularPolygon':
            mesh = createRegularPolygon(ent);
            break;
        case 'Rectangle2D':
            mesh = createRectangle2D(ent);
            break;

        case 'Frustum':
            mesh = createFrustum(ent);
            break;
        case 'Space':
            mesh = createSpace(ent);
            break;

        // ── Operators (inline until Phase 6 refactoring) ──
        case 'PointPair':
            mesh = createPointPair(ent);
            break;
        case 'Inversion':
            mesh = createInversion(ent);
            break;
        case 'Rotor':
            mesh = createRotor(ent);
            break;
        case 'Translator':
            mesh = createTranslator(ent);
            break;
        case 'Dilator':
            mesh = createDilator(ent);
            break;
        case 'Motor':
            mesh = createMotor(ent);
            break;
        case 'GeneralRotor':
            mesh = createGeneralRotor(ent);
            break;
        case 'ReflectionLine':
            mesh = createReflectionLine(ent);
            break;
        case 'ReflectionPlane':
            mesh = createReflectionPlane(ent);
            break;
        case 'ReflectionPoint':
            mesh = createReflectionPoint(ent);
            break;

        case 'PointPath':
            mesh = createPointPath(ent);
            break;

        case 'Axis':
            mesh = createAxis(ent);
            break;
        case 'Axes2D':
            mesh = createAxes2D(ent);
            break;
        case 'Axes3D':
            mesh = createAxes3D(ent);
            break;
        case 'Grid':
            mesh = createGrid(ent);
            break;

        case 'VizGroup':
            mesh = createVizGroup(ent);
            break;

        case 'sdf':
            mesh = await createSdfProxy(ent);
            break;

        case 'ray':
            mesh = await createRayProxy(ent);
            break;

        case 'image':
            mesh = await createImage(ent, opts);
            break;

        case 'depth_image':
            mesh = await createDepthImage(ent, opts);
            break;

        case 'Hyperbola':
            mesh = createHyperbola(ent);
            break;

        case 'Parabola':
            mesh = createParabola(ent);
            break;

        case 'LinePair':
        case 'ParallelLinePair':
            mesh = createLinePair(ent);
            break;

        case 'PlanePair':
        case 'ParallelPlanePair':
            mesh = await createPlanePair(ent);
            break;

        case 'PlaneConic':
        case 'PlaneConicPair':
        case 'Curve':
            mesh = createCurve(ent);
            break;

        case 'PointSet':
            mesh = createPointSet(ent);
            break;

        case 'Mesh':
            mesh = createMesh(ent);
            break;

        default:
            console.warn(`Unknown entity kind: ${ent.kind}`);
            sendLog('warn', `Unknown entity kind: ${ent.kind}`, { source: 'factory.js' });
            return null;
    }

    if (mesh) {
        tagEntity(mesh, ent);
    }
    return mesh;
}

function updateEntityMesh(mesh, ent, prev) {
    // Route to the co-located, kind-specific updater when one exists; these
    // handle bespoke placement (e.g. Line's segment midpoint) and return false
    // when the geometry must be rebuilt instead of updated in place.
    switch (ent.kind) {
        case 'sdf':
            // Structural (tree/bound/sdfKind) changes rebuild the shader;
            // transform/style changes are applied in place by updateSdfProxy.
            if (entityRequiresRebuild(ent, prev)) return false;
            return updateSdfProxy(mesh, ent, prev);
        case 'ray':
            if (entityRequiresRebuild(ent, prev)) return false;
            return updateRayProxy(mesh, ent);
        case 'image':
            return updateImage(mesh, ent, prev);
        case 'depth_image':
            return updateDepthImage(mesh, ent, prev);
        case 'Line':
            return updateLine(mesh, ent, prev);
        case 'PointPath':
            return updatePointPath(mesh, ent, prev);
        case 'Axis':
            return updateAxis(mesh, ent, prev);
        case 'Axes2D':
            return updateAxes2D(mesh, ent, prev);
        case 'Axes3D':
            return updateAxes3D(mesh, ent, prev);
        case 'Grid':
            return updateGrid(mesh, ent, prev);
        case 'Direction':
            return updateDirection(mesh, ent, prev);
        case 'Arc':
            return updateArc(mesh, ent, prev);
        case 'Cylinder':
            return updateCylinder(mesh, ent, prev);
        case 'Hyperbola':
            return updateHyperbola(mesh, ent, prev);
        case 'Parabola':
            return updateParabola(mesh, ent, prev);
        case 'Ellipse':
            return updateEllipse(mesh, ent, prev);
        case 'Circle':
            return updateCircle(mesh, ent, prev);
        case 'LinePair':
        case 'ParallelLinePair':
            return updateLinePair(mesh, ent, prev);
        case 'PlanePair':
        case 'ParallelPlanePair':
            return updatePlanePair(mesh, ent, prev);
        case 'PlaneConic':
        case 'PlaneConicPair':
        case 'Curve':
            return updateCurve(mesh, ent, prev);
        case 'PointSet':
            return updatePointSet(mesh, ent, prev);
        case 'Mesh':
            return updateMesh(mesh, ent, prev);
        case 'Cone':
            return updateCone(mesh, ent, prev);
        case 'Frustum':
            // Corners/apex are structural; always rebuild (a one-shot entity).
            return false;
        default:
            break;
    }

    // Placement now rides on the node transform (the `transform` aspect), so the
    // generic in-place path only applies the cheap style fields; anything
    // structural (content fields, non-color/opacity style) triggers a rebuild.
    applyStyleUpdate(mesh, ent);

    return !entityRequiresRebuild(ent, prev);
}

function removeEntityMesh(mesh) {
    if (!mesh) return;
    // Detach nested CSS2D label elements before removing from the scene so
    // they don't linger as ghost labels. Object3D.remove() only dispatches
    // 'removed' on the object itself, not its CSS2D descendants.
    mesh.traverse((c) => {
        if (c.isCSS2DObject && c.element && c.element.parentNode) {
            c.element.parentNode.removeChild(c.element);
        }
    });
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
            if (Array.isArray(c.material))
                c.material.forEach((m) => m.dispose());
            else c.material.dispose();
        }
    });
}

// Pure GLSL assembly for the per-object SDF proxy shader (no three.js / DOM).
//
// The proxy marches a *single* object's local-space SDF inside a bounding-box
// proxy mesh. `map()` returns `vec2(distance, materialIndex)` so grouped
// objects can shade each member with its own material; single objects use
// material slot 0 (index is always 0.0).

// Compile-time march cap. `uMaxSteps` clamps the loop at runtime so lowering
// the budget does not require a shader recompile.
const MAX_STEPS = 256;

// Compile-time cap on the number of members in an `SdfGroup`. The fold is
// unrolled per group, so this only sizes the uniform array (padded slots are
// identity and never read).
const MAX_GROUP_MEMBERS = 16;

// Smooth-blend radius default for the `smooth_*` fold modes (matches
// `sdf/composer.js`). A member with no explicit `smoothness` uses this.
const GROUP_SMOOTHNESS_DEFAULT = 0.1;

function _groupSmoothness(child) {
    const k = Number(
        child.smoothness != null ? child.smoothness : GROUP_SMOOTHNESS_DEFAULT,
    );
    return Number.isFinite(k) ? k : GROUP_SMOOTHNESS_DEFAULT;
}

function buildProxyVertex() {
    return `
out vec3 vLocalPos;
flat out vec3 vCameraLocal;

void main() {
    vLocalPos = position;
    // Camera position in the mesh's local space (same for every vertex).
    vCameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
}

// Fold an `SdfGroup`'s members into a single `float map(vec3 p)`. Each member
// is wrapped as `float memberI(vec3 p)` (its local-space tree) and folded with
// its combine mode; the member's runtime transform is applied via the
// `uMemberInvTransform[i]` uniform (inverse transform: point → member local).
function buildGroupMap(ent) {
    const children = (ent.tree && ent.tree.children) || [];
    const hasTransforms = !!ent.members;
    const lines = [];
    children.forEach((child, i) => {
        lines.push(`float member${i}(vec3 p) {`);
        lines.push(`    return ${emitTree(child)};`);
        lines.push('}');
    });
    lines.push('vec2 map(vec3 p) {');
    lines.push('    float d = MAX_DIST;');
    lines.push('    float m = 0.0;');
    children.forEach((child, i) => {
        const combine = (child.combine || 'union').toLowerCase();
        const k = _groupSmoothness(child);
        const local = hasTransforms
            ? `(uMemberInvTransform[${i}] * vec4(p, 1.0)).xyz`
            : 'p';
        lines.push(`    float d${i} = member${i}(${local});`);
        if (combine === 'subtract') {
            // The cut contributes no material; the material stays with `d`.
            lines.push(`    d = opSubtract(d, d${i});`);
        } else if (combine === 'intersection') {
            lines.push(`    if (d${i} > d) m = ${i}.0;`);
            lines.push(`    d = opIntersect(d, d${i});`);
        } else if (combine === 'xor') {
            lines.push(`    if (d${i} < d) m = ${i}.0;`);
            lines.push(`    d = opXor(d, d${i});`);
        } else if (combine === 'smooth_subtract') {
            // The cut contributes no material; the material stays with `d`.
            lines.push(`    vec2 sm${i} = opSmoothSubtract(d, d${i}, ${k});`);
            lines.push(`    d = sm${i}.x;`);
        } else if (combine === 'smooth_intersection') {
            lines.push(`    vec2 sm${i} = opSmoothIntersect(d, d${i}, ${k});`);
            lines.push(`    d = sm${i}.x;`);
            lines.push(`    m = mix(${i}.0, m, sm${i}.y);`);
        } else if (combine === 'smooth_union') {
            lines.push(`    vec2 sm${i} = opSmoothUnion(d, d${i}, ${k});`);
            lines.push(`    d = sm${i}.x;`);
            lines.push(`    m = mix(${i}.0, m, sm${i}.y);`);
        } else {
            lines.push(`    if (d${i} < d) m = ${i}.0;`);
            lines.push(`    d = opUnion(d, d${i});`);
        }
    });
    lines.push('    return vec2(d, m);');
    lines.push('}');
    return lines.join('\n');
}

// Assemble the proxy fragment from the fetched shader parts + the entity's
// single-object tree. `shaderParts` = { common, primitives, combinators, proxy }.
function buildProxyFragment(ent, shaderParts) {
    const { common, primitives, combinators, proxy } = shaderParts;
    const isGroup = !!(ent.tree && ent.tree.kind === 'group');

    const mapSrc = isGroup
        ? buildGroupMap(ent)
        : `vec2 map(vec3 p) {
    return vec2(${emitTree(ent.tree)}, 0.0);
}`;

    // `MAX_GROUP_MEMBERS` is sized once here; the `uMaterial` uniform itself is
    // declared in `proxy.glsl` (single source, no redefinition).
    const materialPreamble = `const int MAX_GROUP_MEMBERS = ${MAX_GROUP_MEMBERS};`;

    const transformPreamble = isGroup
        ? `uniform mat4 uMemberInvTransform[MAX_GROUP_MEMBERS];`
        : '';

    const parts = [
        common,
        primitives,
        combinators,
        lightPreamble,
        `const int MAX_STEPS = ${MAX_STEPS};`,
        materialPreamble,
        transformPreamble,
        mapSrc,
        proxy,
    ];
    return parts.filter((s) => s !== '').join('\n');
}

// Per-object SDF renderer for the standard viewer (Phase 3).
//
// Builds a bounding-volume proxy mesh: a BoxGeometry sized to the object's
// local-space AABB `bound` plus a ShaderMaterial whose fragment shader
// ray-marches that one object's distance field in local space and writes
// `gl_FragDepth`, so the standard depth buffer occludes it against meshes and
// other SDF proxies. Reuses the SDF viewer's `emitTree`, GLSL library, and
// directional-light uniform model (shared via `shader-lighting.js`).

let _shaderParts = null;

async function _loadShaderParts() {
    if (_shaderParts) return _shaderParts;
    // Standalone HTML exports inline the GLSL as a global (there is no server
    // to fetch the .glsl files from); the live viewer fetches them instead.
    if (typeof window !== 'undefined' && window.__tanga_sdf_shaders) {
        _shaderParts = window.__tanga_sdf_shaders;
        return _shaderParts;
    }
    const base = new URL('./', import.meta.url);
    const [common, primitives, combinators, proxy] = await Promise.all([
        fetch(new URL('../sdf/shaders/sdf_common.glsl', base)).then((r) => r.text()),
        fetch(new URL('../sdf/shaders/primitives.glsl', base)).then((r) => r.text()),
        fetch(new URL('../sdf/shaders/combinators.glsl', base)).then((r) => r.text()),
        fetch(new URL('./sdf/proxy.glsl', base)).then((r) => r.text()),
    ]);
    _shaderParts = { common, primitives, combinators, proxy };
    return _shaderParts;
}

function _maxSteps(ent) {
    const v = ent.style && ent.style.max_steps;
    return typeof v === 'number' ? v : MAX_STEPS;
}

function _softShadows(ent) {
    return !ent.style || ent.style.soft_shadows !== false;
}

// Analytic edge AA is disabled by default (the silhouette fade still shows
// artifacts; revisit later). Opt back in with `SdfStyle(antialias=True)`.
function _antialias(ent) {
    return !!ent.style && ent.style.antialias === true;
}

function _anyTransparent(materials) {
    return materials.some((m) => m.w < 0.99);
}

// Compose a member's position/rotation (Euler XYZ)/scale into a world matrix,
// and return its INVERSE (the shader transforms points into the member's local
// space before evaluating its SDF).
function _memberInvTransform(member) {
    const t = member.transform || {};
    const pos = t.position || [0, 0, 0];
    const rot = t.rotation || [0, 0, 0];
    const scale = t.scale || [1, 1, 1];
    const m = new THREE.Matrix4().compose(
        new THREE.Vector3(pos[0], pos[1], pos[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')),
        new THREE.Vector3(scale[0], scale[1], scale[2]),
    );
    return m.invert();
}

// Build the per-member material table (uniform `uMaterial`, one `vec4(color,
// opacity)` per member). Single-material objects use slot 0; grouped objects
// fill one slot per member, resolving `null` color/opacity to the object's own.
function _buildMaterials(ent) {
    const [br, bg, bb] = parseHexColor(ent.color);
    const baseOpacity = typeof ent.opacity === 'number' ? ent.opacity : 1.0;
    const arr = Array.from({ length: MAX_GROUP_MEMBERS }, () => new THREE.Vector4(0, 0, 0, 1));
    const set = (i, hex, opacity) => {
        const [r, g, b] = parseHexColor(hex, [br, bg, bb]);
        arr[i].set(r, g, b, typeof opacity === 'number' ? opacity : baseOpacity);
    };
    if (ent.materials && ent.materials.length) {
        ent.materials.forEach((mat, i) => {
            if (i < MAX_GROUP_MEMBERS) set(i, mat.color, mat.opacity);
        });
    } else {
        set(0, ent.color, ent.opacity);
    }
    return arr;
}

function _buildUniforms(ent) {
    const uniforms = {
        uMaterial: { value: _buildMaterials(ent) },
        // Global opacity multiplier (1.0 normally; the interaction layer sets
        // it to `hover_opacity` on hover).
        uOpacity: { value: 1.0 },
        uMaxSteps: { value: _maxSteps(ent) },
        uSoftShadows: { value: _softShadows(ent) ? 1.0 : 0.0 },
        uAntialias: { value: _antialias(ent) ? 1.0 : 0.0 },
        uBoundHalf: { value: new THREE.Vector3() },
        uModelMatrix: { value: new THREE.Matrix4() },
        uProjectionMatrix: { value: new THREE.Matrix4() },
        uHover: { value: new THREE.Color(0x000000) },
        uLightCount: { value: 0 },
        uLightDir: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uAmbientColor: { value: new THREE.Vector3() },
    };
    setLightUniforms(uniforms, parseLighting(DEFAULT_LIGHTING));

    if (ent.members) {
        // The shader declares the full array, so pad unused slots with identity.
        const invs = ent.members.map(_memberInvTransform);
        while (invs.length < MAX_GROUP_MEMBERS) invs.push(new THREE.Matrix4());
        uniforms.uMemberInvTransform = { value: invs };
    }

    return uniforms;
}

async function createSdfProxy(ent) {
    const parts = await _loadShaderParts();

    const bound = ent.bound || { min: [-1, -1, -1], max: [1, 1, 1] };
    const half = [
        (bound.max[0] - bound.min[0]) / 2,
        (bound.max[1] - bound.min[1]) / 2,
        (bound.max[2] - bound.min[2]) / 2,
    ];
    const center = [
        (bound.min[0] + bound.max[0]) / 2,
        (bound.min[1] + bound.max[1]) / 2,
        (bound.min[2] + bound.max[2]) / 2,
    ];

    const uniforms = _buildUniforms(ent);
    uniforms.uBoundHalf.value.set(half[0], half[1], half[2]);

    const material = new THREE.ShaderMaterial({
        vertexShader: buildProxyVertex(),
        fragmentShader: buildProxyFragment(ent, parts),
        uniforms,
        // Transparent when edge AA is enabled (to blend the silhouette fade) or
        // when any material is semi-transparent; opaque otherwise (the original
        // behaviour). Edge AA is disabled by default.
        transparent: _antialias(ent) || _anyTransparent(uniforms.uMaterial.value),
        depthWrite: true,
        depthTest: true,
        glslVersion: THREE.GLSL3,
        side: THREE.FrontSide,
    });

    const geometry = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2);
    const mesh = new THREE.Mesh(geometry, material);
    // The bound is centred at the object origin, so the box centre is [0,0,0];
    // keep the computation for hand-crafted (non-centred) bounds.
    mesh.position.set(center[0], center[1], center[2]);
    mesh.frustumCulled = true;

    // The depth write needs the live model/projection matrices in the fragment
    // shader (three.js only auto-provides them to the vertex shader).
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
        material.uniforms.uModelMatrix.value.copy(mesh.matrixWorld);
        material.uniforms.uProjectionMatrix.value.copy(camera.projectionMatrix);
    };

    mesh.userData.sdfKind = ent.sdfKind || null;
    return mesh;
}

// Resize the proxy box + march bounds to a (possibly updated) `bound`. Used by
// `updateSdfProxy` so an SdfGroup can resize its proxy as members move without
// recompiling the shader.
function _resizeProxyBox(mesh, ent) {
    const bound = ent.bound || { min: [-1, -1, -1], max: [1, 1, 1] };
    const half = [
        (bound.max[0] - bound.min[0]) / 2,
        (bound.max[1] - bound.min[1]) / 2,
        (bound.max[2] - bound.min[2]) / 2,
    ];
    const center = [
        (bound.min[0] + bound.max[0]) / 2,
        (bound.min[1] + bound.max[1]) / 2,
        (bound.min[2] + bound.max[2]) / 2,
    ];
    const oldGeometry = mesh.geometry;
    mesh.geometry = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2);
    if (oldGeometry) oldGeometry.dispose();
    mesh.position.set(center[0], center[1], center[2]);
    mesh.material.uniforms.uBoundHalf.value.set(half[0], half[1], half[2]);
}

function updateSdfProxy(mesh, ent) {
    const mat = mesh.material;
    if (!mat || !mat.uniforms) return true;
    mat.uniforms.uMaterial.value = _buildMaterials(ent);
    mat.uniforms.uMaxSteps.value = _maxSteps(ent);
    mat.uniforms.uSoftShadows.value = _softShadows(ent) ? 1.0 : 0.0;
    mat.uniforms.uAntialias.value = _antialias(ent) ? 1.0 : 0.0;
    mat.transparent = _antialias(ent) || _anyTransparent(mat.uniforms.uMaterial.value);

    if (ent.members && mat.uniforms.uMemberInvTransform) {
        // Update each member's inverse transform uniform in place, then resize
        // the proxy box to the (recomputed) union AABB.
        const invs = mat.uniforms.uMemberInvTransform.value;
        ent.members.forEach((m, i) => {
            if (invs[i]) invs[i].copy(_memberInvTransform(m));
        });
        _resizeProxyBox(mesh, ent);
    }

    return true;
}

function disposeSdfProxy(mesh) {
    if (!mesh) return;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) mesh.material.dispose();
}

// Re-light an existing SDF proxy from the scene config's lighting wire block
// (falls back to the shared default when absent). Used by `three-view.js` when
// `scene_config` re-pushes.
function applySdfProxyLighting(mesh, wireLighting) {
    const mat = mesh && mesh.material;
    if (!mat || !mat.uniforms) return false;
    setLightUniforms(mat.uniforms, parseLighting(wireLighting));
    return true;
}

// Per-object analytic ray renderer for the standard viewer.
//
// Builds a bounding-box proxy mesh (BoxGeometry) with a ShaderMaterial whose
// fragment shader analytically intersects the view ray with the object's
// implicit surface and writes `gl_FragDepth`, so ray objects depth-composite
// with meshes and SDF proxies in one scene.  The per-object analytic
// `intersectRay` / `normalAt` functions live in `ray/intersect.glsl`.
//
// The proxy is rasterized with `side: THREE.BackSide` so its far faces cover
// the volume whether the camera is inside or outside the box (unbounded
// quadrics fall back to a large ±10 cube, so the camera is often inside it).
// Shading is two-sided (the diffuse term uses |n·L|), so open quadrics
// (cone, paraboloid, hyperboloid) stay lit from every viewpoint instead of
// flipping to a dark "back" side when the camera looks at their interior.

let _rayShaderParts = null;

async function _loadRayShaderParts() {
    if (_rayShaderParts) return _rayShaderParts;
    // Standalone HTML exports inline the GLSL as a global (there is no server
    // to fetch the .glsl files from); the live viewer fetches them instead.
    if (typeof window !== 'undefined' && window.__tanga_ray_shaders) {
        _rayShaderParts = window.__tanga_ray_shaders;
        return _rayShaderParts;
    }
    const base = new URL('./', import.meta.url);
    const intersect = await fetch(new URL('./ray/intersect.glsl', base)).then((r) => r.text());
    const quadric = await fetch(new URL('./ray/quadric.glsl', base)).then((r) => r.text());
    _rayShaderParts = { intersect, quadric };
    return _rayShaderParts;
}

const _VERTEX = `
out vec3 vLocalPos;
flat out vec3 vCameraLocal;

void main() {
    vLocalPos = position;
    // Camera position in the mesh's local space (same for every vertex).
    vCameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const _FRAGMENT = `
uniform vec3 uBoundHalf;
uniform vec3 uColor;
uniform float uOpacity;
uniform mat4 uModelMatrix;
uniform mat4 uProjectionMatrix;

in vec3 vLocalPos;
flat in vec3 vCameraLocal;

out vec4 fragColor;

${lightPreamble}

// Per-object analytic intersection (injected from ray/intersect.glsl).
__INTERSECT__

vec3 shade(vec3 p, vec3 n, vec3 ro) {
    vec3 col = uColor * uAmbientColor;
    for (int i = 0; i < MAX_LIGHTS; i++) {
        if (i >= uLightCount) break;
        vec3 L = normalize(uLightDir[i]);
        // Two-sided diffuse: implicit surfaces have no face culling, so an open
        // quadric (cone, paraboloid, hyperboloid) shows its "back" side from many
        // viewpoints.  |n·L| lights both sides symmetrically instead of flipping
        // the normal toward the camera, which avoided a hard one-sided switch.
        float dif = abs(dot(n, L));
        col += uColor * uLightColor[i] * dif;
    }
    // Two-sided hemisphere ambient for depth cueing: |n.y| keeps the upper and
    // lower branches of an open quadric (hyperboloid, paraboloid) equally lit
    // — using n.y directly would darken the branch whose normals point down.
    col *= 0.5 + 0.5 * abs(n.y);
    float dist = length(p - ro);
    float fog = 1.0 - exp(-0.01 * dist);
    vec3 bg = vec3(0.10, 0.10, 0.18);
    return mix(col, bg, fog);
}

void main() {
    vec3 ro = vCameraLocal;
    vec3 rd = normalize(vLocalPos - ro);

    // Ray-box intersection with the local-space AABB [-uBoundHalf, +uBoundHalf],
    // so the analytic surface is only evaluated inside the proxy volume.
    vec3 invDir = 1.0 / rd;
    vec3 t0 = (-uBoundHalf - ro) * invDir;
    vec3 t1 = (uBoundHalf - ro) * invDir;
    vec3 tmin = min(t0, t1);
    vec3 tmax = max(t0, t1);
    float tNear = max(max(tmin.x, tmin.y), tmin.z);
    float tFar = min(min(tmax.x, tmax.y), tmax.z);
    tNear = max(tNear, 0.0);
    if (tFar <= tNear) discard;

    float t = intersectRay(ro, rd, tNear, tFar);
    if (t < 0.0) discard;

    vec3 p = ro + rd * t;
    vec3 n = normalAt(p);
    vec3 col = shade(p, n, ro);

    // Write the hit's clip-space depth so occlusion against meshes and other
    // proxies is handled by the standard depth buffer.
    vec4 clip = uProjectionMatrix * viewMatrix * uModelMatrix * vec4(p, 1.0);
    float ndc = clip.z / clip.w;
    gl_FragDepth = ndc * 0.5 + 0.5;

    fragColor = vec4(col, uOpacity);
}
`;

function _bound(ent) {
    const b = ent.bound || { min: [-1, -1, -1], max: [1, 1, 1] };
    const half = [
        (b.max[0] - b.min[0]) / 2,
        (b.max[1] - b.min[1]) / 2,
        (b.max[2] - b.min[2]) / 2,
    ];
    const center = [
        (b.min[0] + b.max[0]) / 2,
        (b.min[1] + b.max[1]) / 2,
        (b.min[2] + b.max[2]) / 2,
    ];
    return { half, center };
}

async function createRayProxy(ent) {
    const parts = await _loadRayShaderParts();
    const { half, center } = _bound(ent);
    const [r, g, b] = parseHexColor(ent.color);
    const opacity = typeof ent.opacity === 'number' ? ent.opacity : 1.0;
    const lighting = parseLighting(ent.lighting);
    const isQuadric = ent.rayKind === 'Quadric3D';
    const intersectSrc = isQuadric ? parts.quadric : parts.intersect;

    const uniforms = {
        uBoundHalf: { value: new THREE.Vector3(half[0], half[1], half[2]) },
        uColor: { value: new THREE.Vector3(r, g, b) },
        uOpacity: { value: opacity },
        uModelMatrix: { value: new THREE.Matrix4() },
        uProjectionMatrix: { value: new THREE.Matrix4() },
        uLightCount: { value: 0 },
        uLightDir: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
        uAmbientColor: { value: new THREE.Vector3() },
    };
    if (isQuadric) {
        const m = ent.matrix && ent.matrix.length === 16
            ? ent.matrix
            : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1];
        uniforms.uQuadric = { value: new THREE.Matrix4().set(...m) };
    }
    setLightUniforms(uniforms, lighting);

    const material = new THREE.ShaderMaterial({
        vertexShader: _VERTEX,
        fragmentShader: _FRAGMENT.replace('__INTERSECT__', intersectSrc),
        uniforms,
        transparent: opacity < 0.99,
        depthWrite: true,
        depthTest: true,
        glslVersion: THREE.GLSL3,
        side: THREE.BackSide,
    });

    const geometry = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(center[0], center[1], center[2]);
    mesh.frustumCulled = true;

    mesh.onBeforeRender = (_renderer, _scene, camera) => {
        material.uniforms.uModelMatrix.value.copy(mesh.matrixWorld);
        material.uniforms.uProjectionMatrix.value.copy(camera.projectionMatrix);
    };

    mesh.userData.rayKind = ent.rayKind || null;
    return mesh;
}

function updateRayProxy(mesh, ent) {
    const mat = mesh.material;
    if (!mat || !mat.uniforms) return true;
    const [r, g, b] = parseHexColor(ent.color);
    mat.uniforms.uColor.value.set(r, g, b);
    const opacity = typeof ent.opacity === 'number' ? ent.opacity : 1.0;
    mat.uniforms.uOpacity.value = opacity;
    mat.transparent = opacity < 0.99;
    return true;
}

function disposeRayProxy(mesh) {
    if (!mesh) return;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) mesh.material.dispose();
}

// Tanga Viewer — nice tick computation (port of py/pytanga/viz/_scale.py).
// Pure ES module: no `three`/DOM dependencies, so it is Node-testable and is
// shared by the live viewer and the HTML-export bundle.

const DEFAULT_TICK_FORMAT = '.4g';

/**
 * Format a number using a Python-style format specifier (`.Nf` or `.Ng`).
 * Matches Python's `format(value, fmt)` for the common tick-label cases
 * (integers, simple decimals, and powers of 10).
 *
 * @param {string} fmt  e.g. ".4g" or ".2f"
 * @param {number} value
 * @returns {string}
 */
function formatValue(fmt, value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return String(value);
    const m = /^\.(\d+)([fFgG])$/.exec(fmt || '');
    if (!m) return String(v);
    const digits = parseInt(m[1], 10);
    const kind = m[2].toLowerCase();
    if (kind === 'f') return v.toFixed(digits);
    return _pyFormatG(v, digits);
}

/**
 * Python `format(v, '.Ng')` — significant digits, fixed vs scientific per the
 * same `-4 <= exp < precision` threshold Python's 'g' uses.
 */
function _pyFormatG(value, precision) {
    if (value === 0) return '0';
    const exp = Math.floor(Math.log10(Math.abs(value)));
    if (exp >= -4 && exp < precision) {
        const decimals = Math.max(0, precision - 1 - exp);
        const s = value.toFixed(decimals);
        if (s.indexOf('.') === -1) return s;
        return s.replace(/\.?0+$/, '');
    }
    const [mantissa, e] = value.toExponential(precision - 1).split('e');
    const ei = Number(e);
    const sign = ei < 0 ? '-' : '+';
    const trimmed = mantissa.replace(/\.?0+$/, '');
    return `${trimmed}e${sign}${String(Math.abs(ei)).padStart(2, '0')}`;
}

/**
 * Normalize an explicit interval list to sorted, positive, de-duplicated
 * values.  Returns `null` for empty/`null` input so callers fall back to the
 * auto-generated 1/2/5 steps.
 *
 * @param {Array<number>|null|undefined} intervals
 * @returns {Array<number>|null}
 */
function normalizeIntervals(intervals) {
    if (!Array.isArray(intervals) || intervals.length === 0) return null;
    const vals = [...new Set(
        intervals.map(Number).filter((v) => Number.isFinite(v) && v > 0)
    )];
    vals.sort((a, b) => a - b);
    return vals.length ? vals : null;
}

/**
 * Return nice ticks covering `[lo, hi]` (port of `nice_linear_ticks`).
 *
 * Picks the smallest allowed step that is at least `span / maxTicks`.  When
 * `intervals` is given it is the list of allowed absolute step values; when
 * omitted it falls back to the classic 1/2/5 × 10^k steps.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} [maxTicks=8]
 * @param {string} [fmt=DEFAULT_TICK_FORMAT]
 * @param {Array<number>|null} [intervals=null]
 * @returns {Array<[number, string]>}
 */
function niceLinearTicks(lo, hi, maxTicks = 8, fmt = DEFAULT_TICK_FORMAT, intervals = null) {
    let a = Number(lo);
    let b = Number(hi);
    if (a > b) [a, b] = [b, a];
    if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
    const span = b - a;
    if (span === 0) return [[a, formatValue(fmt, a)]];
    if (span < 0) return [];

    const rawStep = span / Math.max(1, Math.floor(Number(maxTicks) || 1));
    const steps = normalizeIntervals(intervals);
    let step;
    if (steps) {
        step = steps.find((s) => s >= rawStep);
        if (step === undefined) step = steps[steps.length - 1];
    } else {
        const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
        step = 10 * magnitude;
        for (const candidate of [1, 2, 5, 10]) {
            if (candidate * magnitude >= rawStep) {
                step = candidate * magnitude;
                break;
            }
        }
    }

    const ticks = [];
    const start = Math.ceil(a / step);
    const epsilon = step * 1e-9;
    let i = 0;
    let value = start * step;
    while (value <= b + epsilon && ticks.length < 1000) {
        // Multiply by an integer index each step (rather than accumulating
        // `t += step`) so the tick at zero lands on exactly 0 instead of a
        // tiny float residue like 3.4e-18.
        ticks.push([value, formatValue(fmt, value)]);
        i += 1;
        value = (start + i) * step;
    }
    return ticks;
}

/**
 * Return integer-power-of-`base` ticks covering `[lo, hi]` (port of
 * `log_ticks`). The range must be strictly positive.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} [base=10]
 * @param {string} [fmt=DEFAULT_TICK_FORMAT]
 * @returns {Array<[number, string]>}
 */
function logTicks(lo, hi, base = 10, fmt = DEFAULT_TICK_FORMAT) {
    let a = Number(lo);
    let b = Number(hi);
    if (a > b) [a, b] = [b, a];
    if (a <= 0) throw new Error(`log scale range must be strictly positive, got ${a}`);
    const bse = Number(base);
    if (!(bse > 1)) throw new Error(`log scale base must be > 1, got ${bse}`);

    const eps = 1e-12;
    const kStart = Math.ceil(Math.log(a) / Math.log(bse) - eps);
    const kEnd = Math.floor(Math.log(b) / Math.log(bse) + eps);

    const ticks = [];
    for (let k = kStart; k <= kEnd; k++) {
        const value = Math.pow(bse, k);
        ticks.push([value, formatValue(fmt, value)]);
    }
    return ticks;
}

// Tanga Viewer — pure math for the screen-space coordinate frame (axes overlay
// + grid underlay).  No `three`/DOM dependency; Node-testable.  The camera is
// passed as a plain `{left, right, top, bottom, zoom, x, y}` object.

/**
 * Compute the visible world rectangle of a 2D orthographic camera.
 *
 * @param {{left:number, right:number, top:number, bottom:number,
 *          zoom:number, x:number, y:number}} camera
 * @returns {{xmin:number, xmax:number, ymin:number, ymax:number}}
 */
function visibleWorldRect(camera) {
    const zoom = Number(camera.zoom) || 1;
    const halfW = (Number(camera.right) - Number(camera.left)) / 2 / zoom;
    const halfH = (Number(camera.top) - Number(camera.bottom)) / 2 / zoom;
    const cx = Number(camera.x) || 0;
    const cy = Number(camera.y) || 0;
    return {
        xmin: cx - halfW,
        xmax: cx + halfW,
        ymin: cy - halfH,
        ymax: cy + halfH,
    };
}

function _worldToData(value, scale, base) {
    return scale === 'log' ? Math.pow(Number(base), value) : value;
}

function _dataToWorld(value, scale, base) {
    return scale === 'log' ? Math.log(value) / Math.log(Number(base)) : value;
}

/**
 * Convert a visible world rect to data bounds via the axis scales.
 *
 * @param {{xmin:number, xmax:number, ymin:number, ymax:number}} rect
 * @param {{xscale:string, yscale:string, base:number}} spec
 * @returns {{xlo:number, xhi:number, ylo:number, yhi:number}}
 */
function worldToData(rect, spec) {
    return {
        xlo: _worldToData(rect.xmin, spec.xscale, spec.base),
        xhi: _worldToData(rect.xmax, spec.xscale, spec.base),
        ylo: _worldToData(rect.ymin, spec.yscale, spec.base),
        yhi: _worldToData(rect.ymax, spec.yscale, spec.base),
    };
}

function _axisTicks(lo, hi, scale, base, fmt, intervals, maxTicks) {
    return scale === 'log'
        ? logTicks(lo, hi, base, fmt)
        : niceLinearTicks(lo, hi, maxTicks, fmt, intervals);
}

/**
 * Map a world point to full-viewport screen pixels (top-down y).  This is the
 * same affine mapping the orthographic WebGL camera applies, so data, grid, and
 * frame stay aligned at every pan/zoom level.
 *
 * @param {{xmin:number, xmax:number, ymin:number, ymax:number}} rect
 * @param {number} wx  world x
 * @param {number} wy  world y
 * @param {number} width  viewport width in px
 * @param {number} height viewport height in px
 * @returns {{x:number, y:number}}
 */
function worldToScreen(rect, wx, wy, width, height) {
    const w = Number(width) || 0;
    const h = Number(height) || 0;
    const xSpan = rect.xmax - rect.xmin;
    const ySpan = rect.ymax - rect.ymin;
    const x = xSpan === 0 ? w / 2 : ((wx - rect.xmin) / xSpan) * w;
    const y = ySpan === 0 ? h / 2 : ((rect.ymax - wy) / ySpan) * h;
    return { x, y };
}

/**
 * Compute the tick values + labels + full-viewport screen px for both axes.
 *
 * The per-axis tick count is derived from the live viewport: the number of
 * `min_tick_spacing_px`-wide slots that fit in the axis' content extent.  So
 * resizing or zooming re-densifies the grid.
 *
 * @param {{xmin:number, xmax:number, ymin:number, ymax:number}} rect
 * @param {{xscale:string, yscale:string, base:number, value_format:string,
 *          border_px:number, min_tick_spacing_px:number,
 *          intervals_x:Array<number>, intervals_y:Array<number>}} spec
 * @param {{width:number, height:number}} sizePx  full viewport size in px
 * @returns {{xTicks:Array<[number,string,number]>, yTicks:Array<[number,string,number]>}}
 */
function ticksAndGrid(rect, spec, sizePx) {
    const data = worldToData(rect, spec);

    const width = Number(sizePx.width) || 0;
    const height = Number(sizePx.height) || 0;
    const border = Number(spec.border_px) || 0;
    const spacing = Math.max(1, Number(spec.min_tick_spacing_px) || 60);
    const maxTicksX = Math.max(2, Math.floor(Math.max(1, width - 2 * border) / spacing));
    const maxTicksY = Math.max(2, Math.floor(Math.max(1, height - 2 * border) / spacing));

    const xTicks = _axisTicks(data.xlo, data.xhi, spec.xscale, spec.base, spec.value_format, spec.intervals_x, maxTicksX);
    const yTicks = _axisTicks(data.ylo, data.yhi, spec.yscale, spec.base, spec.value_format, spec.intervals_y, maxTicksY);

    return {
        xTicks: xTicks.map(([value, label]) => {
            const world = _dataToWorld(value, spec.xscale, spec.base);
            return [value, label, worldToScreen(rect, world, 0, width, height).x];
        }),
        yTicks: yTicks.map(([value, label]) => {
            const world = _dataToWorld(value, spec.yscale, spec.base);
            return [value, label, worldToScreen(rect, 0, world, width, height).y];
        }),
    };
}

// Tanga Viewer — screen-space coordinate axes frame renderer (overlay layer).
// Draws the plot rectangle, tick marks, value labels, and axis name labels as
// SVG into the per-pane overlay region.  DOM + the shared pure math; no `three`.

const SVG_NS = 'http://www.w3.org/2000/svg';

function _num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function _color(style, fallback) {
    return style && style.color ? style.color : fallback;
}

function _off2d(style, fallback) {
    const o = style && style.offset_2d;
    return [o ? _num(o[0], 0) : fallback[0], o ? _num(o[1], 0) : fallback[1]];
}

class AxesOverlay {
    constructor(spec) {
        this.spec = spec || {};
        this.svg = null;
        this._root = null;
    }

    mount(container) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'tanga-axes-overlay');
        svg.style.position = 'absolute';
        svg.style.top = '0';
        svg.style.left = '0';
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.pointerEvents = 'none';
        svg.style.zIndex = '6';
        container.appendChild(svg);
        this.svg = svg;
        this._root = document.createElementNS(SVG_NS, 'g');
        svg.appendChild(this._root);
    }

    setSpec(spec) {
        this.spec = spec || {};
        this._clear();
    }

    dispose() {
        if (this.svg && this.svg.parentNode) this.svg.parentNode.removeChild(this.svg);
        this.svg = null;
        this._root = null;
    }

    _clear() {
        if (this._root) {
            while (this._root.firstChild) this._root.removeChild(this._root.firstChild);
        }
    }

    /**
     * @param {{left:number,right:number,top:number,bottom:number,zoom:number,x:number,y:number}} cameraParams
     * @param {number} width  pane CSS width
     * @param {number} height pane CSS height
     * @param {number} [bottomInset=0]  reserved space at the pane bottom (e.g. annotation)
     */
    update(cameraParams, width, height, bottomInset) {
        if (!this.svg || !this._root) return;
        const spec = this.spec;
        const border = _num(spec.border_px, 0);
        const w = _num(width, 0);
        const h = _num(height, 0);
        const plotH = Math.max(0, h - _num(bottomInset, 0));
        const left = border;
        const top = border;
        const right = w - border;
        const bottom = plotH - border;
        const frameW = Math.max(0, right - left);
        const frameH = Math.max(0, bottom - top);

        this._clear();

        const rect = visibleWorldRect(cameraParams);
        const layout = ticksAndGrid(rect, spec, { width: w, height: plotH });

        const axis = spec.axis || {};
        const xAxis = axis.x || {};
        const yAxis = axis.y || {};
        const xColor = _color(xAxis, '#cccccc');
        const yColor = _color(yAxis, '#cccccc');

        const frameEl = document.createElementNS(SVG_NS, 'rect');
        frameEl.setAttribute('x', left);
        frameEl.setAttribute('y', top);
        frameEl.setAttribute('width', frameW);
        frameEl.setAttribute('height', frameH);
        frameEl.setAttribute('fill', 'none');
        frameEl.setAttribute('stroke', xColor);
        frameEl.setAttribute('stroke-opacity', _num(xAxis.opacity, 0.9));
        frameEl.setAttribute('stroke-width', _num(xAxis.line_thickness, 1));
        this._root.appendChild(frameEl);

        const xValue = xAxis.value_style || {};
        const xOff = _off2d(xValue, [0, 6]);
        for (const [, label, px] of layout.xTicks) {
            this._line(px, bottom, px, bottom + 4, xColor, _num(xAxis.line_thickness, 1));
            this._text(
                label, px + xOff[0], bottom + xOff[1],
                _num(xValue.font_size, 12), _color(xValue, xColor),
                'middle', 'hanging', _num(xValue.rotation, 0),
            );
        }

        const yValue = yAxis.value_style || {};
        const yOff = _off2d(yValue, [-8, 0]);
        for (const [, label, py] of layout.yTicks) {
            this._line(left, py, left - 4, py, yColor, _num(yAxis.line_thickness, 1));
            this._text(
                label, left + yOff[0], py + yOff[1],
                _num(yValue.font_size, 12), _color(yValue, yColor),
                'end', 'middle', _num(yValue.rotation, 0),
            );
        }

        const xLabel = xAxis.label_style || {};
        const yLabel = yAxis.label_style || {};
        const labels = spec.labels || [];
        if (labels[0]) {
            const off = _off2d(xLabel, [0, 28]);
            this._text(
                labels[0], left + frameW / 2 + off[0], bottom + off[1],
                _num(xLabel.font_size, 12), _color(xLabel, xColor),
                'middle', 'hanging', _num(xLabel.rotation, 0), true,
            );
        }
        if (labels[1]) {
            const off = _off2d(yLabel, [-50, 0]);
            this._text(
                labels[1], left + off[0], top + frameH / 2 + off[1],
                _num(yLabel.font_size, 12), _color(yLabel, yColor),
                'middle', 'middle', _num(yLabel.rotation, -90), true,
            );
        }
    }

    _line(x1, y1, x2, y2, color, width) {
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-width', width);
        this._root.appendChild(line);
    }

    _text(text, x, y, size, color, anchor, baseline, rotation, bold) {
        const t = document.createElementNS(SVG_NS, 'text');
        t.setAttribute('x', x);
        t.setAttribute('y', y);
        t.setAttribute('font-size', size);
        t.setAttribute('fill', color);
        t.setAttribute('text-anchor', anchor);
        t.setAttribute('dominant-baseline', baseline);
        if (bold) t.setAttribute('font-weight', 'bold');
        if (rotation) t.setAttribute('transform', `rotate(${rotation} ${x} ${y})`);
        t.textContent = text;
        this._root.appendChild(t);
    }
}

// Tanga Viewer — screen-space coordinate grid renderer (underlay layer).
// Draws grid lines behind the (transparent) scene, filled with the theme
// background colour.  DOM + the shared pure math; no `three`.

const UNDERLAY_NS = 'http://www.w3.org/2000/svg';

function _underlayNum(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

class GridUnderlay {
    constructor(spec) {
        this.spec = spec || {};
        this.svg = null;
        this._root = null;
    }

    mount(container) {
        const svg = document.createElementNS(UNDERLAY_NS, 'svg');
        svg.setAttribute('class', 'tanga-grid-underlay');
        svg.style.position = 'absolute';
        svg.style.top = '0';
        svg.style.left = '0';
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.pointerEvents = 'none';
        svg.style.zIndex = '0';
        container.appendChild(svg);
        this.svg = svg;
        this._root = document.createElementNS(UNDERLAY_NS, 'g');
        svg.appendChild(this._root);
    }

    setSpec(spec) {
        this.spec = spec || {};
        this._clear();
    }

    dispose() {
        if (this.svg && this.svg.parentNode) this.svg.parentNode.removeChild(this.svg);
        this.svg = null;
        this._root = null;
    }

    _clear() {
        if (this._root) {
            while (this._root.firstChild) this._root.removeChild(this._root.firstChild);
        }
    }

    /**
     * @param {{left:number,right:number,top:number,bottom:number,zoom:number,x:number,y:number}} cameraParams
     * @param {number} width  pane CSS width
     * @param {number} height pane CSS height
     * @param {number} [bottomInset=0]  reserved space at the pane bottom (e.g. annotation)
     */
    update(cameraParams, width, height, bottomInset) {
        if (!this.svg || !this._root) return;
        const spec = this.spec;
        const grid = spec.grid || {};
        const w = _underlayNum(width, 0);
        const h = _underlayNum(height, 0);
        const plotH = Math.max(0, h - _underlayNum(bottomInset, 0));

        this._clear();

        const bg = getComputedStyle(document.documentElement)
            .getPropertyValue('--tanga-bg').trim() || 'rgba(0,0,0,0)';
        const bgRect = document.createElementNS(UNDERLAY_NS, 'rect');
        bgRect.setAttribute('x', 0);
        bgRect.setAttribute('y', 0);
        bgRect.setAttribute('width', w);
        bgRect.setAttribute('height', h);
        bgRect.setAttribute('fill', bg);
        this._root.appendChild(bgRect);

        const rect = visibleWorldRect(cameraParams);
        const border = _underlayNum(spec.border_px, 0);
        const left = border;
        const top = border;
        const right = w - border;
        const bottom = plotH - border;

        const layout = ticksAndGrid(rect, spec, { width: w, height: plotH });

        const color = grid.color || '#555555';
        const opacity = _underlayNum(grid.opacity, 0.5);
        const thickness = _underlayNum(grid.line_thickness, 1);

        for (const [, , px] of layout.xTicks) {
            this._line(px, top, px, bottom, color, opacity, thickness);
        }
        for (const [, , py] of layout.yTicks) {
            this._line(left, py, right, py, color, opacity, thickness);
        }
    }

    _line(x1, y1, x2, y2, color, opacity, width) {
        const line = document.createElementNS(UNDERLAY_NS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-opacity', opacity);
        line.setAttribute('stroke-width', width);
        this._root.appendChild(line);
    }
}

// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Shared camera-fit math used by the live viewer, the HTML export bootstrap,
// and (because it has no `three`/DOM dependency) the Node unit tests.  This is
// the single source of truth for the 2D ortho frustum and the finite-aspect
// computation — `view_mode.js`, `fit_camera.js`, and `js_apply_camera`
// (export) all call these, so the three can never drift apart.  Everything
// here is `three`/DOM-free; `applyOrthoFrustum` additionally mutates a camera
// object (`left`/`right`/`top`/`bottom`) but remains dependency-free.

/**
 * Return a finite aspect ratio (width / height), or NaN when the size is not
 * usable (zero, negative, or non-finite).  Callers must never write NaN into a
 * camera frustum, so they guard on this result.
 *
 * @param {number} width
 * @param {number} height
 * @returns {number}
 */
function finiteAspect(width, height) {
    const w = Number(width);
    const h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        return NaN;
    }
    return w / h;
}

/**
 * Compute the orthographic left/right/top/bottom for a 2D camera.
 *
 * @param {number} xmin
 * @param {number} xmax
 * @param {number} ymin
 * @param {number} ymax
 * @param {string} stretch  "fit" (letterbox) | "fill" | "fill_x" | "fill_y"
 * @param {number} borderPx  pixel margin (all modes)
 * @param {number} width     viewport width in CSS pixels
 * @param {number} height    viewport height in CSS pixels
 * @returns {{left:number, right:number, top:number, bottom:number}}
 */
function orthoFrustum(xmin, xmax, ymin, ymax, stretch, borderPx, width, height) {
    const extX = Math.abs(xmax - xmin) || 10;
    const extY = Math.abs(ymax - ymin) || 10;
    const w = Number(width);
    const h = Number(height);
    const bp = borderPx || 0;
    const cw = w - 2 * bp;
    const ch = h - 2 * bp;
    const mode = stretch || 'fit';

    if (mode === 'fill') {
        // Stretch-to-fill: the rectangle's width/height each fill the content
        // area (viewport inset by border_px), scaling X and Y independently
        // (non-uniform).  The camera is centered on the rectangle, so use
        // symmetric half-extents expanded back to the full viewport.
        const fX = cw > 0 ? w / cw : 1;
        const fY = ch > 0 ? h / ch : 1;
        return {
            left: -(extX / 2) * fX,
            right: (extX / 2) * fX,
            top: (extY / 2) * fY,
            bottom: -(extY / 2) * fY,
        };
    }

    // fill_x / fill_y: one axis fills the content area at a uniform scale;
    // the other keeps the aspect ratio and may over- or under-fill.
    if (mode === 'fill_x' && cw > 0 && ch > 0) {
        const fullW = extX * w / cw;
        const fullH = extX * h / cw;
        return {
            left: -fullW / 2,
            right: fullW / 2,
            top: fullH / 2,
            bottom: -fullH / 2,
        };
    }
    if (mode === 'fill_y' && cw > 0 && ch > 0) {
        const fullW = extY * w / ch;
        const fullH = extY * h / ch;
        return {
            left: -fullW / 2,
            right: fullW / 2,
            top: fullH / 2,
            bottom: -fullH / 2,
        };
    }

    // Undistorted letterboxing (fit, the default): a single
    // world-units-per-pixel scale so the full requested rectangle is
    // contained.  An optional pixel border shrinks the effective content area
    // before the fit.
    const aspect = finiteAspect(w, h);
    const safeAspect = Number.isFinite(aspect) ? aspect : 1;
    const aspectContent = (cw > 0 && ch > 0) ? (cw / ch) : safeAspect;
    const fit = Math.max(extX / aspectContent, extY);
    // Expand the fitted content frustum back to the full viewport so the
    // border appears as extra margin (still uniform scale).
    const fitFull = (bp > 0 && cw > 0 && ch > 0) ? (fit * h / ch) : fit;

    return {
        left: -fitFull * safeAspect / 2,
        right: fitFull * safeAspect / 2,
        top: fitFull / 2,
        bottom: -fitFull / 2,
    };
}

/**
 * Recompute an orthographic camera's `left`/`right`/`top`/`bottom` for the
 * given viewport size.  Recomputed from the stored fit
 * (``camera.userData._view2d``) when available; otherwise the current full
 * height is preserved.  Never writes NaN/Infinity — a corrupt frustum is
 * reset to a sane default box.
 *
 * @param {object} camera
 * @param {number} width   viewport width in CSS pixels
 * @param {number} height  viewport height in CSS pixels
 */
function applyOrthoFrustum(camera, width, height) {
    const aspect = finiteAspect(width, height);
    const v2d = camera.userData?._view2d;
    const finiteRect = v2d
        && Number.isFinite(v2d.xmin) && Number.isFinite(v2d.xmax)
        && Number.isFinite(v2d.ymin) && Number.isFinite(v2d.ymax);

    if (finiteRect) {
        const f = orthoFrustum(
            v2d.xmin, v2d.xmax, v2d.ymin, v2d.ymax,
            v2d.stretch || 'fit', v2d.border_px || 0, width, height
        );
        camera.left = f.left;
        camera.right = f.right;
        camera.top = f.top;
        camera.bottom = f.bottom;
        return;
    }

    // Fall back to preserving the current full height, but never propagate a
    // non-finite/corrupt frustum (Math.max(NaN, …) === NaN).
    const extX = Math.abs(camera.right - camera.left);
    const extY = Math.abs(camera.top - camera.bottom);
    if (!Number.isFinite(extX) || !Number.isFinite(extY) || extX <= 0 || extY <= 0) {
        const height = 10;  // sane default full height
        camera.left = -height * aspect / 2;
        camera.right = height * aspect / 2;
        camera.top = height / 2;
        camera.bottom = -height / 2;
        return;
    }

    const fit = Math.max(extX / aspect, extY);
    camera.left = -fit * aspect / 2;
    camera.right = fit * aspect / 2;
    camera.top = fit / 2;
    camera.bottom = -fit / 2;
}

/**
 * Clamp an interactive 2D ortho camera to the pan/zoom limits stored in
 * ``camera.userData._view2d``.  Pan bounds default to the data rectangle
 * (``xmin``/``xmax``/``ymin``/``ymax``) when the ``pan_*`` fields are absent;
 * zoom is clamped to ``[min_zoom, max_zoom]``.
 *
 * When ``min_zoom`` is absent it is derived so the full data rectangle stays
 * contained (never below ``1.0``): for ``fill_x``/``fill_y`` this lets you zoom
 * out until an overflowing axis is fully visible.
 *
 * No `three`/DOM dependency — operates on the passed camera/controls objects.
 *
 * @param {{position:{x:number,y:number}, zoom:number, left:number, right:number,
 *          top:number, bottom:number, userData:{_view2d:object},
 *          updateProjectionMatrix:Function}} camera
 * @param {{target:{x:number,y:number}}|null} controls
 */
function clampOrthoView(camera, controls) {
    const v2d = camera.userData && camera.userData._view2d;
    if (!v2d) return;

    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const finiteOr = (v, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
    };

    const pxmin = finiteOr(v2d.pan_xmin, v2d.xmin);
    const pxmax = finiteOr(v2d.pan_xmax, v2d.xmax);
    if (Number.isFinite(pxmin) && Number.isFinite(pxmax) && pxmin < pxmax) {
        const cx = clamp(camera.position.x, pxmin, pxmax);
        camera.position.x = cx;
        if (controls && controls.target) controls.target.x = cx;
    }

    const pymin = finiteOr(v2d.pan_ymin, v2d.ymin);
    const pymax = finiteOr(v2d.pan_ymax, v2d.ymax);
    if (Number.isFinite(pymin) && Number.isFinite(pymax) && pymin < pymax) {
        const cy = clamp(camera.position.y, pymin, pymax);
        camera.position.y = cy;
        if (controls && controls.target) controls.target.y = cy;
    }

    const minZoom = Number.isFinite(Number(v2d.min_zoom))
        ? Number(v2d.min_zoom)
        : _containMinZoom(camera, v2d);
    const maxZoom = finiteOr(v2d.max_zoom, Infinity);
    camera.zoom = clamp(Number(camera.zoom) || 1, minZoom, maxZoom);
    if (typeof camera.updateProjectionMatrix === 'function') {
        camera.updateProjectionMatrix();
    }
}

/**
 * Derive the default max zoom-out: the zoom at which the full data rectangle
 * just fits the base frustum, capped at ``1.0`` (the initial view).  Returns
 * ``1.0`` for degenerate data/frustum spans.
 */
function _containMinZoom(camera, v2d) {
    const extX = Number(v2d.xmax) - Number(v2d.xmin);
    const extY = Number(v2d.ymax) - Number(v2d.ymin);
    const spanX = Number(camera.right) - Number(camera.left);
    const spanY = Number(camera.top) - Number(camera.bottom);
    if (!(extX > 0) || !(extY > 0) || !(spanX > 0) || !(spanY > 0)) return 1.0;
    return Math.min(1.0, Math.min(spanX / extX, spanY / extY));
}

/**
 * Compute the frustum of an orthographic **3D** camera from its view height.
 *
 * The visible world span is `height` vertically; horizontally it scales with
 * the viewport aspect so the projection stays undistorted.
 *
 * @param {number} height  visible world span (view-vertical); falls back to 10
 * @param {number} aspect  width / height; non-finite/non-positive falls back to 1
 * @returns {{left:number, right:number, top:number, bottom:number}}
 */
function ortho3dFrustum(height, aspect) {
    const h = Number(height) > 0 ? Number(height) : 10;
    const a = Number.isFinite(Number(aspect)) && Number(aspect) > 0 ? Number(aspect) : 1;
    return {
        left: -h * a / 2,
        right: h * a / 2,
        top: h / 2,
        bottom: -h / 2,
    };
}

/**
 * Return true when a camera config asks for an orthographic 3D camera.
 *
 * @param {object|null|undefined} config
 * @returns {boolean}
 */
function isOrthographic3dConfig(config) {
    return !!config && config.type === '3d' && config.projection === 'orthographic';
}

/**
 * World-units-per-CSS-pixel at `worldPos` — the scale factor to apply to a
 * screen-space marker mesh so its geometry (built with `size` in world units
 * standing for the target CSS-pixel size) renders at that many CSS pixels.
 *
 * - ortho: `(top - bottom) / (viewportPx · zoom)` (uniform across the frustum).
 * - perspective: `2 · depth · tan(fov / 2) / viewportPx` (depth along the view axis; falls back to Euclidean distance when `forward` is omitted).
 *
 * @param {object} camera  { isOrthographicCamera, top, bottom, zoom, fov,
 *                           position: {x, y, z} }
 * @param {number} viewportPx  viewport height in CSS pixels.
 * @param {object} worldPos  {x, y, z} world position of the marker.
 * @param {object} [forward]  {x, y, z} camera view direction (unit length).
 * @returns {number}  positive world-units-per-CSS-pixel scale (1 for degenerate).
 */
function screenWorldScale(camera, viewportPx, worldPos, forward) {
    const vp = Math.max(1, Number(viewportPx) || 1);
    if (camera && camera.isOrthographicCamera) {
        const span = Number(camera.top) - Number(camera.bottom);
        const zoom = Number(camera.zoom) || 1;
        if (!(span > 0)) return 1;
        return span / (vp * zoom);
    }
    const p = worldPos || {};
    const c = (camera && camera.position) || {};
    const dx = Number(p.x || 0) - Number(c.x || 0);
    const dy = Number(p.y || 0) - Number(c.y || 0);
    const dz = Number(p.z || 0) - Number(c.z || 0);
    // The perspective scale depends on the distance *along the view axis*, not
    // the straight-line distance from the camera.  Use the projected depth when
    // the caller supplies the view direction, and fall back to Euclidean
    // distance (e.g. pure-math callers with no orientation) otherwise.
    let depth = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (forward) {
        const fx = Number(forward.x) || 0;
        const fy = Number(forward.y) || 0;
        const fz = Number(forward.z) || 0;
        const fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
        if (fl > 0) {
            depth = Math.abs((fx * dx + fy * dy + fz * dz) / fl);
        }
    }
    if (!(depth > 0)) return 1;
    // Off-center pinhole: `camera.fov` is stale (the off-center `makePerspective`
    // never updates it), so use the retained frustum span when available.
    const frustum = camera && camera.userData && camera.userData._pinholeFrustum;
    if (frustum && Number(frustum.near) > 0) {
        const span = Number(frustum.top) - Number(frustum.bottom);
        const worldHeight = (span / Number(frustum.near)) * depth;
        return worldHeight / vp;
    }
    const fov = Number(camera && camera.fov) || 50;
    const worldHeight = 2 * depth * Math.tan((fov * Math.PI) / 360);
    return worldHeight / vp;
}

// Tanga 3D Viewer — Shared scene-graph construction (live viewer + HTML export).
// Entity node construction (transform wrap + `parent_id` parenting) and
// overlay/label creation, shared by `viewer.js` and the export bootstrap so a
// render-pipeline change is made once.

function isIdentityTransform(transform) {
    if (!transform) return true;
    const p = transform.position || [0, 0, 0];
    const r = transform.rotation || [0, 0, 0, 1];
    const s = transform.scale || [1, 1, 1];
    return p[0] === 0 && p[1] === 0 && p[2] === 0
        && r[0] === 0 && r[1] === 0 && r[2] === 0 && r[3] === 1
        && s[0] === 1 && s[1] === 1 && s[2] === 1;
}

function applyTransformToObject(obj, transform) {
    if (!transform) return;
    if (transform.position) obj.position.set(transform.position[0], transform.position[1], transform.position[2]);
    if (transform.rotation) obj.quaternion.set(transform.rotation[0], transform.rotation[1], transform.rotation[2], transform.rotation[3]);
    if (transform.scale) obj.scale.set(transform.scale[0], transform.scale[1], transform.scale[2]);
}

function wrapWithNodeTransform(mesh, transform) {
    if (isIdentityTransform(transform)) return mesh;
    const node = new THREE.Group();
    node.add(mesh);
    applyTransformToObject(node, transform);
    return node;
}

// Build a scene-layer object: mesh → node transform wrap → parent under
// `parent_id` (or the scene) → register.  Returns the registry entry or null.
async function buildSceneObject(obj, scene, registry, view) {
    const mesh = await createEntityMesh(obj, view);
    if (!mesh) return null;

    const node = wrapWithNodeTransform(mesh, obj.transform);
    node.visible = (obj.visible !== false);
    const parent = obj.parent_id ? registry.get(obj.parent_id) : null;
    if (parent && parent.obj) {
        parent.obj.add(node);
    } else {
        scene.add(node);
    }
    node.userData.parentId = obj.parent_id || null;

    const entry = { obj: node, mesh, data: { ...obj }, layer: 'scene' };
    registry.set(obj.id, entry);
    return entry;
}

// Build a label overlay as a CSS2DObject, parented under `attach_to` (or the
// legacy `parentId`) with the offset/align transform applied.  Annotation and
// title overlays are host-specific and intentionally not handled here.
function buildOverlay(obj, scene, registry) {
    if (obj.kind !== 'label') return null;
    if (!obj.text) return null;

    const div = document.createElement('div');
    div.textContent = obj.text;
    const s = obj.style || {};
    div.style.fontFamily = s.font_family || 'sans-serif';
    div.style.fontSize = (s.font_size || 14) + 'px';
    div.style.color = s.color || '#ffffff';
    div.style.backgroundColor = s.background || 'rgba(0, 0, 0, 0.6)';
    div.style.padding = '2px 6px';
    div.style.borderRadius = '3px';
    div.style.userSelect = 'none';
    div.style.whiteSpace = 'nowrap';
    if (typeof renderMathInElement !== 'undefined') {
        try {
            renderMathInElement(div, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '$', right: '$', display: false },
                ],
                throwOnError: false,
            });
        } catch (e) {
            console.warn('KaTeX label rendering error:', e);
            sendLog('warn', 'KaTeX label rendering error', { source: 'scene-builder.js', data: { error: String(e) } });
        }
    }

    const container = document.createElement('div');
    container.appendChild(div);
    const css2d = new CSS2DObject(container);

    const attachId = obj.attach_to ?? obj.parentId;
    if (attachId) {
        const pos = obj.position || [0, 0, 0];
        css2d.position.set(pos[0], pos[1], pos[2]);
        // CSS2DRenderer centers the container; counter that on the inner div
        // plus apply the pixel offset:
        const off2d = s.offset_2d || [0, 0];
        const align = s.align || [0.5, 0.5];
        const rotation = s.rotation || 0;
        const tx = (0.5 - align[0]) * 100;
        const ty = (0.5 - align[1]) * 100;
        div.style.transformOrigin = `${align[0] * 100}% ${align[1] * 100}%`;
        div.style.transform = `translate(${off2d[0]}px, ${off2d[1]}px) translate(${tx}%, ${ty}%) rotate(${rotation}deg)`;

        const parent = registry.get(attachId);
        if (parent && parent.obj) {
            parent.obj.add(css2d);
            parent.obj.userData._labels = parent.obj.userData._labels || [];
            parent.obj.userData._labels.push(obj.id);
            css2d.userData._parentId = attachId;
        } else {
            scene.add(css2d);
        }
    } else {
        const pos = obj.position || [0, 0, 0];
        css2d.position.set(pos[0], pos[1], pos[2]);
        scene.add(css2d);
    }

    const entry = { obj: css2d, mesh: null, data: { ...obj }, el: div, layer: 'overlay' };
    registry.set(obj.id, entry);
    return entry;
}

// Dispose and unregister: scene objects via `removeEntityMesh`; overlays via
// parent detachment + DOM removal.
function removeObject(id, registry) {
    const entry = registry.get(id);
    if (!entry) return false;

    if (entry.layer === 'scene') {
        if (entry.obj) removeEntityMesh(entry.obj);
    } else {
        if (entry.obj && entry.obj.removeFromParent) entry.obj.removeFromParent();
        if (entry.obj && entry.obj.element) entry.obj.element.remove();
        if (entry.el) entry.el.remove();
    }
    registry.delete(id);
    return true;
}

// SPDX-License-Identifier: Apache-2.0
// Copyright 2021 Christian Perwass
//
// Shared camera auto-fit used by both the live viewer and the HTML export
// bootstrap.  The live viewer reaches this through `view_mode.js` (which
// re-exports it); the export pipeline concatenates this file directly (imports
// and `export` keywords are stripped), so both paths run the exact same
// function.

const _REFERENCE_KINDS = new Set(['Axes3D', 'Axes2D', 'Axis', 'Grid']);

/**
 * Auto-fit the camera to the scene contents.
 *
 * @param {Map<string,{obj:THREE.Object3D|null,layer:string,data?:object}>} sceneObjects
 * @param {THREE.Camera} camera
 * @param {THREE.OrbitControls} controls
 * @param {number} spaceDim  2 or 3
 * @param {number|null} width   viewport width in CSS px (falls back to window)
 * @param {number|null} height  viewport height in CSS px (falls back to window)
 */
function fitCamera(sceneObjects, camera, controls, spaceDim, width, height) {
    // ── 2D orthographic fit (top-down; contain the content box) ──
    if (spaceDim === 2) {
        const box = new THREE.Box3();
        sceneObjects.forEach(entry => {
            if (entry && entry.layer === 'scene' && entry.obj) box.expandByObject(entry.obj);
        });
        if (box.isEmpty()) return;

        const center = new THREE.Vector3();
        box.getCenter(center);
        const size = new THREE.Vector3();
        box.getSize(size);

        // Expand the content box by a small margin (10% of the max extent,
        // matching the historical 1.2 factor) and let `orthoFrustum` letterbox
        // it to the actual viewport aspect.
        const margin = Math.max(size.x, size.y, 1) * 0.1;
        const xmin = center.x - size.x / 2 - margin;
        const xmax = center.x + size.x / 2 + margin;
        const ymin = center.y - size.y / 2 - margin;
        const ymax = center.y + size.y / 2 + margin;

        const f = orthoFrustum(xmin, xmax, ymin, ymax, 'fit', 0,
            width ?? window.innerWidth, height ?? window.innerHeight);
        camera.left = f.left;
        camera.right = f.right;
        camera.top = f.top;
        camera.bottom = f.bottom;
        camera.position.set(center.x, center.y, 20);
        camera.lookAt(center.x, center.y, 0);
        camera.updateProjectionMatrix();
        controls.target.set(center.x, center.y, 0);
        controls.update();
        // Persist the fitted rectangle so resize recomputes from the original
        // fit (letterbox) rather than the current, possibly-corrupt frustum.
        camera.userData._view2d = { xmin, xmax, ymin, ymax, stretch: 'fit', border_px: 0 };
        return;
    }

    // ── 3D perspective fit ──
    // Exclude reference-frame objects (axes/grid) so the fit frames the actual
    // content; always include the origin so the view stays anchored on it.
    const content = [];
    const reference = [];
    sceneObjects.forEach(entry => {
        if (!entry || entry.layer !== 'scene' || !entry.obj) return;
        const kind = entry.data && entry.data.kind;
        if (_REFERENCE_KINDS.has(kind)) reference.push(entry.obj);
        else content.push(entry.obj);
    });

    const box = new THREE.Box3();
    if (content.length === 0 && reference.length === 0) {
        // Completely empty scene → default 10-unit cube centred at the origin.
        box.set(new THREE.Vector3(-5, -5, -5), new THREE.Vector3(5, 5, 5));
    } else {
        box.expandByPoint(new THREE.Vector3(0, 0, 0));
        const sources = content.length > 0 ? content : reference;
        for (const obj of sources) box.expandByObject(obj);
    }

    const center = new THREE.Vector3();
    box.getCenter(center);
    const size = new THREE.Vector3();
    box.getSize(size);

    // Fit the box's bounding sphere within the vertical FOV (with a small
    // margin), looking at the world origin so orbit always rotates around it.
    const radius = Math.max(0.5, 0.5 * size.length());
    const fov = ((camera && camera.fov) || 50) * Math.PI / 180;
    const distance = (radius / Math.sin(fov / 2)) * 1.1;
    const dir = new THREE.Vector3(0.6, 0.5, 0.7).normalize();

    controls.target.set(0, 0, 0);
    camera.position.set(
        center.x + dir.x * distance,
        center.y + dir.y * distance,
        center.z + dir.z * distance,
    );
    camera.lookAt(controls.target);
    camera.near = Math.max(0.01, distance * 0.001);
    camera.far = distance * 10;
    camera.updateProjectionMatrix();
    controls.update();
}

// Tanga Viewer — pending binary image-frame store.
//
// Images arrive as raw binary WebSocket frames (see
// `py/pytanga/viz/_image_wire.py`).  The viewer decodes them into
// `{ id, width, height, channels, dtype, bytes }` and stores them here until
// the matching `image` entity is built, at which point the image renderer
// claims the frame (`takeImageFrame`) and uploads the texture.

const _pending = new Map();
// image id → list of one-shot consumers invoked when the frame arrives (the
// image entity was built before its pixel frame — a wire-order race).
const _pendingConsumers = new Map();

function storeImageFrame(frame) {
    _pending.set(frame.id, frame);
    const consumers = _pendingConsumers.get(frame.id);
    if (consumers) {
        _pendingConsumers.delete(frame.id);
        for (const consume of consumers) consume(frame);
    }
}

function hasImageFrame(id) {
    return _pending.has(id);
}

function takeImageFrame(id) {
    const frame = _pending.get(id);
    if (frame !== undefined) _pending.delete(id);
    return frame;
}

// Return the frame with `id` without removing it (for textures shared across
// several consumers, e.g. one surface texture applied to multiple entities).
function peekImageFrame(id) {
    return _pending.get(id);
}

// Remove a frame (and any pending one-shot consumers) from the store.  Used
// when an entity that shared its frames via `peekImageFrame` is removed, so the
// store does not grow across add/remove cycles.
function removeImageFrame(id) {
    _pending.delete(id);
    _pendingConsumers.delete(id);
}

// Resolve the authoritative pixel layout for a data texture.  The decoded
// frame's own header (width/height/channels/dtype) wins when a frame is
// present, falling back to `img` metadata only when it is not.  `img` can be
// stale (a one-shot consumer registered from an older message), whereas the
// frame is self-describing — trusting it prevents e.g. decoding a 2048×1535
// frame into a 1×1 placeholder-sized texture.
function resolveFrameFormat(img, frame) {
    const meta = img || {};
    return {
        width: (frame && frame.width) || meta.width,
        height: (frame && frame.height) || meta.height,
        channels: (frame && frame.channels) || meta.channels || 1,
        dtype: (frame && frame.dtype) ?? meta.dtype ?? 0,
    };
}

// Register a one-shot consumer to be invoked when the frame with `id` arrives.
function registerImageFrameConsumer(id, consume) {
    if (!_pendingConsumers.has(id)) _pendingConsumers.set(id, []);
    _pendingConsumers.get(id).push(consume);
}

// Little-endian header after the 4-byte magic `"TGI\0"`:
//   version u8, type u8, idLen u8, [v2: codec u8], width u32, height u32,
//   channels u8, dtype u8, dataLen u64  — then id bytes, then the payload
//   (raw pixels, JPEG bytes, or zlib-compressed pixels).
function decodeImageFrame(buffer) {
    const dv = new DataView(buffer);
    const magic = String.fromCharCode(
        dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)
    );
    if (magic !== 'TGI\x00') throw new Error('bad image frame magic');

    const version = dv.getUint8(4);
    const type = dv.getUint8(5);
    const idLen = dv.getUint8(6);
    if (type !== 1) throw new Error('unexpected image frame type');

    let codec = 'raw';
    let width, height, channels, dtype, dataLen, idStart;
    if (version === 1) {
        width = dv.getUint32(7, true);
        height = dv.getUint32(11, true);
        channels = dv.getUint8(15);
        dtype = dv.getUint8(16);
        dataLen = Number(dv.getBigUint64(17, true));
        idStart = 25;
    } else if (version === 2) {
        const code = dv.getUint8(7);
        codec = code === 1 ? 'jpeg' : code === 2 ? 'zlib' : 'raw';
        width = dv.getUint32(8, true);
        height = dv.getUint32(12, true);
        channels = dv.getUint8(16);
        dtype = dv.getUint8(17);
        dataLen = Number(dv.getBigUint64(18, true));
        idStart = 26;
    } else {
        throw new Error('unsupported image frame version');
    }

    const id = new TextDecoder().decode(new Uint8Array(buffer, idStart, idLen));
    const dataStart = idStart + idLen;

    return {
        id,
        width,
        height,
        channels,
        dtype,
        codec,
        bytes: new Uint8Array(buffer, dataStart, dataLen),
    };
}

// Tanga Viewer — pending binary mesh-frame store.
//
// Large Meshes arrive as raw binary WebSocket frames (see
// `py/pytanga/viz/_mesh_wire.py`).  The viewer decodes them into
// `{ id, vertexCount, triangleCount, positions, indices, groupIndex, normals }`
// and stores them here until the matching Mesh entity is built; `mesh.js`
// claims the frame via `peekMeshFrame(ent.mesh_meta.frame_id)` (or the JSON
// arrays are used as the fallback when no frame arrives).

const _pendingMeshFrames = new Map();
// frame id → list of one-shot consumers invoked when the frame arrives (the
// Mesh entity was built before its frame — a wire-order race).
const _pendingMeshConsumers = new Map();

function storeMeshFrame(frame) {
    _pendingMeshFrames.set(frame.id, frame);
    const consumers = _pendingMeshConsumers.get(frame.id);
    if (consumers) {
        _pendingMeshConsumers.delete(frame.id);
        for (const consume of consumers) consume(frame);
    }
}

function hasMeshFrame(id) {
    return _pendingMeshFrames.has(id);
}

function peekMeshFrame(id) {
    return _pendingMeshFrames.get(id);
}

function takeMeshFrame(id) {
    const frame = _pendingMeshFrames.get(id);
    if (frame !== undefined) _pendingMeshFrames.delete(id);
    return frame;
}

function removeMeshFrame(id) {
    _pendingMeshFrames.delete(id);
    _pendingMeshConsumers.delete(id);
}

// Register a one-shot consumer invoked when the frame with `id` arrives.
function registerMeshFrameConsumer(id, consume) {
    if (!_pendingMeshConsumers.has(id)) _pendingMeshConsumers.set(id, []);
    _pendingMeshConsumers.get(id).push(consume);
}

const MESH_HEADER_END = 25;

function _copyFloat32(buffer, offset, count) {
    const out = new Float32Array(count);
    const dv = new DataView(buffer, offset, count * 4);
    for (let i = 0; i < count; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
}

function _copyUint32(buffer, offset, count) {
    const out = new Uint32Array(count);
    const dv = new DataView(buffer, offset, count * 4);
    for (let i = 0; i < count; i++) out[i] = dv.getUint32(i * 4, true);
    return out;
}

function _copyUint16(buffer, offset, count) {
    const out = new Uint16Array(count);
    const dv = new DataView(buffer, offset, count * 2);
    for (let i = 0; i < count; i++) out[i] = dv.getUint16(i * 2, true);
    return out;
}

// Little-endian header after the 4-byte magic `"TGM\0"`:
//   version u8, type u8, idLen u8, groupDtype u8, hasNormals u8,
//   vertexCount u32, triangleCount u32, payloadLen u64 — then the id bytes,
//   then the payload (float32 positions, uint32 indices, per-triangle group
//   index, optional float32 normals).  The payload is copied element-wise so
//   an unaligned id length cannot break the typed-array views.
function decodeMeshFrame(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length < MESH_HEADER_END) throw new Error('mesh frame too short');
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== 'TGM\x00') throw new Error('bad mesh frame magic');
    const dv = new DataView(buffer);
    const version = dv.getUint8(4);
    if (version !== 1) throw new Error('unsupported mesh frame version');
    const type = dv.getUint8(5);
    if (type !== 1) throw new Error('unexpected mesh frame type');
    const idLen = dv.getUint8(6);
    const groupDtype = dv.getUint8(7);
    if (groupDtype !== 2 && groupDtype !== 4) {
        throw new Error('unsupported mesh group index dtype');
    }
    const hasNormals = dv.getUint8(8) === 1;
    const vertexCount = dv.getUint32(9, true);
    const triangleCount = dv.getUint32(13, true);
    const payloadLen = Number(dv.getBigUint64(17, true));
    const id = new TextDecoder().decode(new Uint8Array(buffer, MESH_HEADER_END, idLen));
    const start = MESH_HEADER_END + idLen;
    if (bytes.length - start !== payloadLen) {
        throw new Error('mesh frame payload length mismatch');
    }
    const posBytes = 12 * vertexCount;
    const idxBytes = 12 * triangleCount;
    const grpBytes = groupDtype * triangleCount;
    const positions = _copyFloat32(buffer, start, 3 * vertexCount);
    const indices = _copyUint32(buffer, start + posBytes, 3 * triangleCount);
    const groupIndex = groupDtype === 2
        ? _copyUint16(buffer, start + posBytes + idxBytes, triangleCount)
        : _copyUint32(buffer, start + posBytes + idxBytes, triangleCount);
    const normals = hasNormals
        ? _copyFloat32(buffer, start + posBytes + idxBytes + grpBytes, 3 * vertexCount)
        : null;
    return {
        id,
        vertexCount,
        triangleCount,
        positions,
        indices,
        groupIndex,
        groupDtype,
        normals,
    };
}

// Tanga — frame pump. Serializes frame application for the animated export:
// at most one apply in flight, the newest requested target wins (a stale
// pending target is dropped), and a request issued from inside `apply` is
// queued rather than re-entering the apply function.
//
// Pure module: no DOM, no three.js, no imports — the export pipeline strips
// `import`/`export` and concatenates this into the library scope, and the
// unit tests import it directly with `node --test`.

/**
 * Create a frame pump around an async apply function.
 *
 * Contract:
 * - `request(n)` returns a promise that resolves when the pump is next idle
 *   (coalesced requests resolve too — the caller can ignore it).
 * - `busy` is true while an apply is in flight.
 * - `idle()` resolves immediately when idle, otherwise when the current run
 *   finishes.
 * - A rejecting `apply` is reported to `onError` (never rethrown, so a
 *   `requestAnimationFrame`-driven loop survives), the stale target is
 *   cleared, and the pump returns to idle.
 *
 * @param {(n: any) => Promise<void>} apply
 * @param {(err: unknown) => void} [onError]
 * @returns {{ request: (n: any) => Promise<void>, busy: boolean, idle: () => Promise<void> }}
 */
function createFramePump(apply, onError = (err) => console.error(err)) {
    let running = false;
    let pending = null;
    let waiters = [];

    function settle() {
        running = false;
        const w = waiters;
        waiters = [];
        for (const resolve of w) resolve();
    }

    async function drain() {
        running = true;
        try {
            while (pending !== null) {
                const n = pending;
                pending = null;
                try {
                    await apply(n);
                } catch (err) {
                    pending = null; // drop the stale target
                    onError(err);   // never rethrow: rAF loop must survive
                    break;
                }
            }
        } finally {
            settle();
        }
    }

    function whenIdle() {
        if (!running) return Promise.resolve();
        return new Promise((resolve) => waiters.push(resolve));
    }

    return {
        request(n) {
            pending = n; // newest target wins (coalesced)
            if (!running) drain(); // fire-and-forget
            return whenIdle();
        },
        get busy() {
            return running;
        },
        idle() {
            return whenIdle();
        },
    };
}

// Local-space transform expression for an SDF node.
//
// A node's `transform` places its primitive in world space: the serializer
// emits an axis-angle pair `(axis, angle)` that rotates the LOCAL frame onto
// the world frame (a +angle rotation maps local → world). To evaluate the
// primitive — which expects LOCAL coordinates — we must apply the *inverse*,
// i.e. a −angle rotation, to the world point after translating by `-position`.
//
// IQ's `rotationAxisAngle(axis, θ)` already negates the angle internally: it
// returns the transpose of the standard Rodrigues matrix, so it rotates a
// point by −θ around `axis`. To obtain a −angle rotation we therefore pass
// **+angle** (not −angle).

function transformExpr(transform, p = 'p') {
    const pos = transform?.position || [0, 0, 0];
    let expr = `(${p} - vec3(${floatParam(pos[0])}, ${floatParam(pos[1])}, ${floatParam(pos[2])}))`;
    if (transform?.rotation) {
        const axis = transform.rotation.axis;
        const angle = transform.rotation.angle;
        expr = `rotationAxisAngle(normalize(vec3(${floatParam(axis[0])}, ${floatParam(axis[1])}, ${floatParam(axis[2])})), ${floatParam(angle)}) * ${expr}`;
    }
    return expr;
}

function floatParam(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0.0';
    const s = String(n);
    // GLSL ES 3.0 has no implicit int → float conversion, so integral values
    // must carry a `.0` suffix (`3` is an int literal, `3.0` is a float).
    return /[.eE]/.test(s) ? s : `${s}.0`;
}

// Per-primitive-kind GLSL emitters.
//
// Each entry maps the serialized node `kind` (shared with Python
// `sdf/primitives.py`) to a function returning the GLSL call string from the
// node's local-space point expression `p` and its typed `params`.

const vec3 = (v) => `vec3(${floatParam(v[0])}, ${floatParam(v[1])}, ${floatParam(v[2])})`;
const vec2 = (v) => `vec2(${floatParam(v[0])}, ${floatParam(v[1])})`;

function emitPrimitive(node, p) {
    const params = node.params || {};
    switch (node.kind) {
        case 'sphere':
            return `sdSphere(${p}, ${floatParam(params.radius)})`;
        case 'box':
            return `sdBox(${p}, ${vec3(params.halfExtents)})`;
        case 'roundBox':
            return `sdRoundBox(${p}, ${vec3(params.halfExtents)}, ${floatParam(params.radius)})`;
        case 'cylinder':
            return `sdCylinder(${p}, ${floatParam(params.radius)})`;
        case 'cappedCylinder':
            return `sdCappedCylinder(${p}, ${floatParam(params.halfHeight)}, ${floatParam(params.radius)})`;
        case 'torus':
            return `sdTorus(${p}, ${vec2([params.mainRadius, params.tubeRadius])})`;
        case 'cone':
            return `sdCone(${p}, ${floatParam(params.angle)})`;
        case 'cappedCone':
            return `sdCappedCone(${p}, ${floatParam(params.halfHeight)}, ${floatParam(params.radius1)}, ${floatParam(params.radius2)})`;
        case 'ellipsoid':
            return `sdEllipsoid(${p}, ${vec3(params.radii)})`;
        case 'capsule':
            return `sdCapsule(${p}, ${vec3(params.a)}, ${vec3(params.b)}, ${floatParam(params.radiusA)}, ${floatParam(params.radiusB)})`;
        case 'segment':
            return `sdSegment(${p}, ${vec3(params.a)}, ${vec3(params.b)})`;
        case 'plane':
            return `sdPlane(${p}, ${vec3(params.normal)}, ${floatParam(params.offset)})`;
        case 'partialDisk':
            return `sdPartialDisk(${p}, ${floatParam(params.halfHeight)}, ${floatParam(params.radius)}, ${floatParam(params.angle)})`;
        case 'regularPolygon':
            return `sdRegularPolygon(${p}, ${floatParam(params.halfHeight)}, ${floatParam(params.radius)}, ${floatParam(params.sides)})`;
        default:
            throw new Error(`Unknown SDF primitive kind: ${node.kind}`);
    }
}

// Per-combinator-kind GLSL emitters.
//
// Maps a combinator node `kind` to an expression folding its already-emitted
// child distance strings. Hard combinators use IQ min/max with sign
// preservation; `bound` is an alias for a finite clip box (intersect with an
// `sdBox`). A `group` node folds its children in order, each with its own
// `combine` mode (the nested-CSG shape used by `Composed` objects). Smooth
// `smooth_*` modes use the IQ `opSmooth*` helpers and fold down to a scalar by
// taking `.x` (the blend factor is only meaningful at the material-mixing fold
// in the proxy shader / composer, not inside a single member's tree).

// Smooth-blend radius default (matches `sdf/composer.js`).
const COMBINE_SMOOTHNESS_DEFAULT = 0.1;

function _combineSmoothness(node) {
    const k = Number(
        node.smoothness != null ? node.smoothness : COMBINE_SMOOTHNESS_DEFAULT,
    );
    return Number.isFinite(k) ? k : COMBINE_SMOOTHNESS_DEFAULT;
}

function foldOp(op, a, b, k = COMBINE_SMOOTHNESS_DEFAULT) {
    if (op === 'intersection' || op === 'intersect') return `opIntersect(${a}, ${b})`;
    if (op === 'subtract') return `opSubtract(${a}, ${b})`;
    if (op === 'xor') return `opXor(${a}, ${b})`;
    if (op === 'smooth_union') return `opSmoothUnion(${a}, ${b}, ${k}).x`;
    if (op === 'smooth_intersection' || op === 'smooth_intersect') {
        return `opSmoothIntersect(${a}, ${b}, ${k}).x`;
    }
    if (op === 'smooth_subtract') return `opSmoothSubtract(${a}, ${b}, ${k}).x`;
    return `opUnion(${a}, ${b})`;
}

function childExpr(node, child) {
    // A primitive child evaluates in its local space; a combinator child has
    // already been emitted recursively.
    if (child.children) {
        return emitNode(child);
    }
    return emitPrimitive(child, transformExpr(child.transform));
}

function emitNode(node) {
    switch (node.kind) {
        case 'union':
        case 'intersect':
        case 'subtract':
        case 'xor':
        case 'smooth_union':
        case 'smooth_intersection':
        case 'smooth_intersect':
        case 'smooth_subtract': {
            // Uniform fold: every child combines with the node's single op.
            const k = _combineSmoothness(node);
            const [first, ...rest] = node.children;
            let acc = childExpr(node, first);
            for (const child of rest) {
                const d = childExpr(node, child);
                acc = foldOp(node.kind, acc, d, k);
            }
            return acc;
        }
        case 'group': {
            // Ordered fold: each child carries its own `combine` mode.
            const children = node.children || [];
            let acc = null;
            for (const child of children) {
                const d = childExpr(node, child);
                const k = _combineSmoothness(child);
                acc = acc === null ? d : foldOp(child.combine || 'union', acc, d, k);
            }
            return acc === null ? 'MAX_DIST' : acc;
        }
        default:
            throw new Error(`Unknown SDF combinator kind: ${node.kind}`);
    }
}

function emitTree(tree) {
    // A root can be a bare primitive (e.g. a point = a single sphere), a
    // combinator tree, or a `group` of combined constituents.
    if (tree.children) {
        return emitNode(tree);
    }
    return emitPrimitive(tree, transformExpr(tree.transform));
}

window.__tanga = {
    THREE, OrbitControls, CSS2DRenderer, CSS2DObject, Line2, LineSegments2, LineMaterial, LineGeometry, LineSegmentsGeometry, buildSceneObject, buildOverlay, applyTransformToObject, fitCamera, orthoFrustum, finiteAspect, applyOrthoFrustum, createFramePump, updateEntityMesh, removeEntityMesh, AxesOverlay, GridUnderlay, storeImageFrame, takeImageFrame, hasImageFrame, registerImageFrameConsumer,
};
