import * as THREE from 'three';
import { TONE_GLSL } from './agx';

/* 가지, 잎, 꽃이 한 평면에 있어 보간된 깊이로는 겹침 순서가 프레임마다 바뀐다. 픽셀 위치로 계산한 깊이를 써서
   나중에 그린 것이 늘 위에 오게 한다. 알파는 블룸 표시로 쓰이므로(fx.ts) max로 섞어 1로 남긴다. */
const rng = (seed: number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export interface BranchU { uT: { value: number }; uAmp: { value: number }; uLeaf: { value: number }; uBloom: { value: number }; uSnow: { value: number }; uUnEx: { value: number };
  uVp: { value: THREE.Vector4 }; uMs: { value: number }; uLight: { value: THREE.Color }; uBark: { value: THREE.Color }; uFol: { value: THREE.Color[] }; uBlo: { value: THREE.Color[] }; uSnowC: { value: THREE.Color[] } }
export const branchU: BranchU = {
  uT: { value: 0 }, uAmp: { value: 0.02 }, uLeaf: { value: 0 }, uBloom: { value: 0 }, uSnow: { value: 0 }, uUnEx: { value: 1 },
  uVp: { value: new THREE.Vector4(0, 0, 1, 1) }, uMs: { value: 0 },
  uLight: { value: new THREE.Color(1, 1, 1) }, uBark: { value: new THREE.Color('#71696E') }, uFol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
  uBlo: { value: [new THREE.Color(), new THREE.Color()] }, uSnowC: { value: [new THREE.Color('#E3E9F2'), new THREE.Color('#B6C3DA')] }
};

export function makeBranches(roots: [number, number, number, number, number][], z: number, seed: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const rnd = rng(seed);
  const P: number[] = [], Q: number[] = [], C: number[] = [], K: number[] = [], PV: number[] = [], SW: number[] = [], RT: number[] = [], I: number[] = [];
  /* aQ: 네모 안의 위치와 크기, aK: [종류, 밝기, 문턱], aPv: 큰 가지의 축, aSw: [뿌리에서의 거리, 가지 안의 거리, 위상], aRt: 뿌리 */
  const vert = (x: number, y: number, qx: number, qy: number, size: number, kind: number, tone: number, seedv: number, pv: number[], sw: number[], rt: number[], lx = 0, ly = 0): number => {
    P.push(x, y, z); Q.push(qx, qy, size); C.push(lx, ly); K.push(kind, tone, seedv); PV.push(pv[0], pv[1]); SW.push(sw[0], sw[1], sw[2]); RT.push(rt[0], rt[1]); return P.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) => { I.push(a, b, c, c, b, d); };
  for (const [rx, ry, deg, len0, w0] of roots) {
    const rt = [rx, ry], reach = len0 * 3.1;
    const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number, pv: number[], ph: number, limbLen: number, along: number): void => {
      const limb = depth === 1 ? [x, y] : pv, lph = depth === 1 ? rnd() : ph, lLen = depth === 1 ? len * 2.6 : limbLen;
      let px = x, py = y, a = ang, wA = w, done = depth === 1 ? 0 : along;
      const steps = depth === 0 ? 4 : 3, bend = (rnd() - 0.5) * 0.5;
      for (let s = 0; s < steps; s++) {
        const l = len / steps, nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l, wB = w * (1 - (s + 1) / steps * 0.42);
        const ox = -Math.sin(a), oy = Math.cos(a), d0 = Math.hypot(px - rx, py - ry) / reach, d1 = Math.hypot(nx - rx, ny - ry) / reach;
        const s0 = [d0, depth === 0 ? 0 : done / lLen, lph], s1 = [d1, depth === 0 ? 0 : (done + l) / lLen, lph], tone = 0.82 + rnd() * 0.3;
        const i0 = vert(px - ox * wA / 2, py - oy * wA / 2, 0, 0, 0, 0, tone, 0, limb, s0, rt), i1 = vert(px + ox * wA / 2, py + oy * wA / 2, 0, 0, 0, 0, tone, 0, limb, s0, rt);
        const i2 = vert(nx - ox * wB / 2, ny - oy * wB / 2, 0, 0, 0, 0, tone, 0, limb, s1, rt), i3 = vert(nx + ox * wB / 2, ny + oy * wB / 2, 0, 0, 0, 0, tone, 0, limb, s1, rt);
        quad(i0, i1, i2, i3);
        if (Math.abs(Math.cos(a)) > 0.45 && wA > 0.012) {
          const up = oy > 0 ? 1 : -1, ex = ox * up, ey = oy * up, h = Math.min(0.05, wA * 0.9 + 0.012);
          const j0 = vert(px + ex * wA * 0.2, py + ey * wA * 0.2, 0, 0, 0, 2, 0, 0, limb, s0, rt), j1 = vert(px + ex * wA * 0.2, py + ey * wA * 0.2, ex, ey, h, 2, 1, 0, limb, s0, rt, 0, 1);
          const j2 = vert(nx + ex * wB * 0.2, ny + ey * wB * 0.2, 0, 0, 0, 2, 0, 0, limb, s1, rt), j3 = vert(nx + ex * wB * 0.2, ny + ey * wB * 0.2, ex, ey, h * 0.9, 2, 1, 0, limb, s1, rt, 0, 1);
          quad(j0, j1, j2, j3);
        }
        if (depth >= 1) {
          const n = depth >= 3 ? 5 : depth === 2 ? 4 : 2;
          for (let k = 0; k < n; k++) {
            const t = rnd(), lx = px + (nx - px) * t + (rnd() - 0.5) * 0.09, ly = py + (ny - py) * t + (rnd() - 0.5) * 0.09, sw = [d0 + (d1 - d0) * t, s0[1] + (s1[1] - s0[1]) * t, lph];
            for (const kind of [1, 3]) {                                             // 1 잎, 3 꽃
              if (kind === 3 && rnd() < 0.25) continue;
              const cx = kind === 1 ? lx : lx + (rnd() - 0.5) * 0.05, cy = kind === 1 ? ly : ly + (rnd() - 0.5) * 0.05, size = kind === 1 ? 0.034 + rnd() * 0.026 : 0.022 + rnd() * 0.018, tone = rnd(), sd = 0.04 + rnd() * 0.92, rot = rnd() * 6.283;
              const c = Math.cos(rot), sn = Math.sin(rot), ids: number[] = [];
              for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ids.push(vert(cx, cy, qx * c - qy * sn, qx * sn + qy * c, size, kind, tone, sd, limb, sw, rt, qx, qy));
              quad(ids[0], ids[1], ids[2], ids[3]);
            }
          }
        }
        px = nx; py = ny; wA = wB; a += bend / steps + (rnd() - 0.5) * 0.22; done += l;
        if (depth < 3 && s >= 1 && rnd() < (depth === 0 ? 0.95 : 0.6)) grow(px, py, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.55), len * (0.5 + rnd() * 0.22), wA * 0.62, depth + 1, limb, lph, lLen, done);
      }
      if (depth < 3) for (const sgn of [-1, 1]) grow(px, py, a + sgn * (0.22 + rnd() * 0.38), len * (0.6 + rnd() * 0.18), wA * 0.74, depth + 1, limb, lph, lLen, done);
    };
    grow(rx, ry, deg * Math.PI / 180, len0, w0, 0, rt, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 3));
  g.setAttribute('aPv', new THREE.Float32BufferAttribute(PV, 2)); g.setAttribute('aSw', new THREE.Float32BufferAttribute(SW, 3)); g.setAttribute('aRt', new THREE.Float32BufferAttribute(RT, 2));
  g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: branchU as unknown as Record<string, THREE.IUniform>, side: THREE.DoubleSide, alphaToCoverage: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `uniform float uT, uAmp, uLeaf, uBloom, uSnow; attribute vec3 aQ, aK, aSw; attribute vec2 aPv, aRt, aC; varying vec3 vK; varying vec2 vQ; flat varying vec3 vPl;
vec2 rot(vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; return c + vec2(p.x * k - p.y * s, p.x * s + p.y * k); }
void main() {
  vec3 p = position; vK = aK; vQ = aC;
  float ph = aSw.z * 6.2832;
  float a1 = uAmp * 1.6 * (sin(uT * (0.55 + aSw.z * 0.5) + ph) + 0.35 * sin(uT * (1.7 + aSw.z) + ph * 2.3)) * aSw.y;
  p.xy = rot(p.xy, aPv, a1);
  float a0 = uAmp * (sin(uT * 0.42 + aRt.x * 3.0) + 0.3 * sin(uT * 0.97 + 1.3)) * pow(aSw.x, 1.2);
  p.xy = rot(p.xy, aRt, a0);
  if (aK.x > 0.5) {
    bool isSnow = aK.x > 1.5 && aK.x < 2.5;
    float amt = aK.x < 1.5 ? uLeaf : isSnow ? uSnow : uBloom;
    float show = isSnow ? amt : smoothstep(aK.z - 0.04, aK.z + 0.04, amt * 1.04);
    float flut = isSnow ? 0.0 : uAmp * 6.0 * sin(uT * (1.9 + aK.z * 1.7) + aK.z * 40.0);
    vec2 q = aQ.xy; float s = sin(flut), k = cos(flut); q = vec2(q.x * k - q.y * s, q.x * s + q.y * k);
    p.xy += q * aQ.z * show;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  /* 나무 평면의 깊이식 z = a x + b y + c (NDC): 모든 꼭짓점에서 같은 값이어야 한다 */
  mat4 M = projectionMatrix * modelViewMatrix;
  vec4 c0 = M * vec4(0.0, 3.0, position.z, 1.0), c1 = M * vec4(1.0, 3.0, position.z, 1.0), c2 = M * vec4(0.0, 4.0, position.z, 1.0);
  vec3 n0 = c0.xyz / c0.w, d1 = c1.xyz / c1.w - n0, d2 = c2.xyz / c2.w - n0;
  vec2 ab = vec2(d1.z * d2.y - d2.z * d1.y, d2.z * d1.x - d1.z * d2.x) / (d1.x * d2.y - d1.y * d2.x);
  vPl = vec3(ab, n0.z - dot(ab, n0.xy));
}`,
    fragmentShader: `uniform vec3 uLight, uBark, uFol[3], uBlo[2], uSnowC[2]; uniform float uUnEx, uMs; uniform vec4 uVp; varying vec3 vK; varying vec2 vQ; flat varying vec3 vPl;
${TONE_GLSL}
void main() {
  vec3 c; float e = 1.0;                                   // e: 오려 내는 선까지의 거리 (0보다 작으면 모양 밖)
  if (vK.x < 0.5) c = uBark * vK.y;
  else if (vK.x < 1.5) { e = 1.0 - (abs(vQ.x) * 1.7 + vQ.y * vQ.y); c = mix(uFol[0], uFol[1], smoothstep(0.0, 0.5, vK.y)); c = mix(c, uFol[2], smoothstep(0.5, 1.0, vK.y)); c *= 0.9 + 0.1 * vQ.y; }
  else if (vK.x < 2.5) c = mix(uSnowC[1], uSnowC[0], smoothstep(0.1, 0.7, vQ.y));
  else { float a = atan(vQ.y, vQ.x), r = length(vQ); e = 0.72 + 0.26 * cos(a * 5.0) - r; c = mix(uBlo[0], uBlo[1], vK.y); c = mix(c, uBlo[0] * 0.86, smoothstep(0.34, 0.0, r)); }
  float al = uMs > 0.5 ? clamp(e / max(fwidth(e), 1e-5) + 0.5, 0.0, 1.0) : step(0.0, e);
  if (al <= 0.0) discard;
  gl_FragColor = vec4(toScene(c * uLight) * uUnEx, al);
  vec2 n = (gl_FragCoord.xy - uVp.xy) / uVp.zw * 2.0 - 1.0; gl_FragDepth = (dot(vPl.xy, n) + vPl.z) * 0.5 + 0.5;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'Outside_Branches'; o.renderOrder = 1;
  let canvasMs = -1;
  o.onBeforeRender = (r: THREE.WebGLRenderer) => {
    const rt = r.getRenderTarget(); r.getCurrentViewport(branchU.uVp.value);
    if (!rt && canvasMs < 0) canvasMs = r.getContext().getContextAttributes()?.antialias ? 1 : 0;
    branchU.uMs.value = rt ? (rt.samples > 0 ? 1 : 0) : canvasMs; m.uniformsNeedUpdate = true;
  };
  return o;
}
