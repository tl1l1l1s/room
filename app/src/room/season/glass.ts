import * as THREE from 'three';
import { ctex } from '../../core/canvas';
import { WIN_H, WIN_RECT, WIN_W } from '../winGeom';
import { reduce } from '../../core/env';
import { scene } from '../../core/stage';
import { MIX } from '../shared';
import { OUT_AMB, unExpose } from './clay';
import { rng, pastel } from './kit';
import type { Plan } from './plan';

const WIN = { ...WIN_RECT, z: -4.14 };
const FALL = { x0: -2.5, x1: 1.0, y0: 1.9, y1: 4.5, z0: -5.9, z1: -4.4 };
const TAIL = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type Fall = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
function makeFall(n: number, seed: number, colors: string[], size: number, speed: number, leaf: boolean, bright: number): Fall {
  const rnd = rng(seed), pos = new Float32Array(n * 12), aS = new Float32Array(n * 4), aK = new Float32Array(n * 4), aQ = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint16Array(n * 6), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = FALL.x0 + rnd() * (FALL.x1 - FALL.x0), y = rnd() * (FALL.y1 - FALL.y0), z = FALL.z0 + rnd() * (FALL.z1 - FALL.z0), s = rnd(), k = rnd();
    pastel(c.set(colors[Math.floor(rnd() * colors.length)]));
    for (let q = 0; q < 4; q++) { const j = i * 4 + q; pos.set([x, y, z], j * 3); aS[j] = s; aK[j] = k; aQ.set([q & 1 ? 1 : -1, q >> 1 ? 1 : -1], j * 2); col.set([c.r, c.g, c.b], j * 3); }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1)); g.setAttribute('aK', new THREE.BufferAttribute(aK, 1));
  g.setAttribute('aQ', new THREE.BufferAttribute(aQ, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const H = (FALL.y1 - FALL.y0).toFixed(2), B = FALL.y0.toFixed(2), X0 = FALL.x0.toFixed(2), XW = (FALL.x1 - FALL.x0).toFixed(2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uSway: { value: 1 }, uA: { value: 0 }, uAmb: OUT_AMB, uK: { value: bright } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uSway; attribute float aS, aK; attribute vec2 aQ; attribute vec3 aCol; varying vec2 vQ; varying vec3 vCol; varying float vF;
void main() {
  float y = ${B} + mod(position.y - uT * ${speed.toFixed(3)} * (0.6 + aS * 0.7), ${H});
  float ph = uT * (0.8 + aK * 0.9) + aS * 40.0;
  float x = ${X0} + mod(position.x - ${X0} + uT * (0.14 + aK * 0.12) + sin(ph) * 0.17 * uSway, ${XW});
  float z = position.z + cos(ph * 0.7) * 0.07 * uSway;
  float a = ph * 1.3 * uSway + aS * 6.0, b = ph * 2.1 * uSway + aK * 6.0;
  vec3 ax = vec3(cos(a), sin(a), 0.0), ay = vec3(-sin(a) * cos(b), cos(a) * cos(b), sin(b));
  vec3 p = vec3(x, y, z) + (ax * aQ.x + ay * aQ.y) * ${size.toFixed(4)} * (0.7 + aK * 0.6);
  vQ = aQ; vCol = aCol; vF = 0.7 + 0.3 * abs(cos(b));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uA, uK; uniform vec3 uAmb; varying vec2 vQ; varying vec3 vCol; varying float vF;
void main() {
  float d = ${leaf ? 'abs(vQ.x) * 1.9 + vQ.y * vQ.y' : 'length(vQ * vec2(1.0, 1.3))'};
  if (d > 1.0) discard;
  ${leaf ? 'float vein = 1.0 - 0.22 * smoothstep(0.12, 0.0, abs(vQ.x));' : 'float vein = 1.0;'}
  gl_FragColor = vec4(vCol * uAmb * uK * vF * vein, uA);${TAIL}`
  });
  const o: Fall = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; o.visible = false; o.name = leaf ? 'Season_Leaves' : 'Season_Petals'; scene.add(o); return o;
}

function onGlass<M extends THREE.Material>(mat: M, dz: number, order: number, name: string): THREE.Mesh<THREE.PlaneGeometry, M> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), mat);
  m.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WIN.z + dz); m.renderOrder = order; m.visible = false; m.name = name; scene.add(m); return m;
}
function frostTex(): THREE.CanvasTexture {
  return ctex(288, 246, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data;
    let s = 3; const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    const wave = Array.from({ length: w }, (_, x) => Math.sin(x * 0.07) * 0.5 + Math.sin(x * 0.19 + 1) * 0.3 + rnd() * 0.25);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const half = w / 2, px = x < half ? x : x - half;
      const side = Math.min(px, half - px), fromBottom = h - y, fromTop = y;
      const a = 0.95 * Math.exp(-fromBottom / (h * (0.13 + 0.035 * wave[x]))) + 0.7 * Math.exp(-side / (w * 0.035)) + 0.3 * Math.exp(-fromTop / (h * 0.05));
      const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * Math.min(0.92, a));
    }
    g.putImageData(im, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,0.92)'; g.lineWidth = w * 0.013;
    const hx = w * 0.13, hy = h * 0.86, k = w * 0.032;
    g.beginPath(); g.moveTo(hx, hy + k * 0.9); g.bezierCurveTo(hx - k * 1.5, hy - k * 0.1, hx - k * 0.9, hy - k * 1.2, hx, hy - k * 0.45); g.bezierCurveTo(hx + k * 0.9, hy - k * 1.2, hx + k * 1.5, hy - k * 0.1, hx, hy + k * 0.9); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 90; i++) { const x = rnd() * w, y = h * (0.5 + rnd() * 0.32); g.beginPath(); g.arc(x, y, 0.5 + rnd() * 1.0, 0, 7); g.fill(); }
  });
}
const RUN_FS = `
uniform float uT, uA; uniform vec3 uCol; varying vec2 vUv;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float acc = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L), cols = (L == 0 ? 11.0 : 17.0) * ${(WIN_W / 1.8).toFixed(4)};   // 창의 폭이 바뀌어도 줄의 간격을 유지한다
    float gx = vUv.x * cols + fl * 0.37, id = floor(gx), fx = fract(gx) - 0.5;
    float r = h1(id + fl * 17.0), r2 = h1(id * 1.7 + 3.1 + fl * 5.0);
    float cyc = uT * (0.07 + r * 0.11) + r2 * 7.0, life = floor(cyc);
    float head = 1.12 - fract(cyc) * 1.45;
    float off = (h1(id + life * 3.3) - 0.5) * 0.5;
    float wob = sin(vUv.y * 19.0 + r * 40.0 + life) * 0.085 + sin(vUv.y * 47.0 + r2 * 20.0) * 0.035;
    float dx = (fx - off - wob) * ${WIN_W.toFixed(4)} / cols, dy = (vUv.y - head) * ${WIN_H.toFixed(4)};
    float w = 0.0075 + r2 * 0.004;
    float trail = smoothstep(w, w * 0.3, abs(dx)) * step(0.0, dy) * exp(-dy * (2.6 + r * 3.0)) * 0.75;
    float drop = smoothstep(w * 2.7, w * 1.1, length(vec2(dx, dy * 0.72)));
    acc += trail + drop;
  }
  gl_FragColor = vec4(uCol, clamp(acc, 0.0, 1.0) * uA);${TAIL}`;

const STAR_FS = `
uniform float uA; uniform vec3 uCol; varying vec2 vUv;
void main() { float a = pow(vUv.x, 2.6) * pow(1.0 - abs(vUv.y - 0.5) * 2.0, 2.0); gl_FragColor = vec4(uCol, 1.0) * clamp(a, 0.0, 1.0) * uA;${TAIL}`;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export class GlassSeason {
  private petals: Fall | null = null; private leaves: Fall | null = null;
  private frost: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private runs: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private star: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private lv = { petals: 0, leaves: 0, frost: 0, runs: 0 };
  private starIn = 8 + Math.random() * 30; private starK = -1; private starFrom = new THREE.Vector3(); private starTo = new THREE.Vector3();
  holdStar: number | null = null;

  private ease(key: keyof GlassSeason['lv'], on: boolean, dt: number, first: boolean): number {
    const w = on ? 1 : 0, c = this.lv[key];
    return this.lv[key] = first || reduce ? w : c + Math.sign(w - c) * Math.min(Math.abs(w - c), dt * 0.6);
  }
  step(plan: Plan, dt: number, t: number, first: boolean): void {
    const tf = reduce ? t * 0.4 : t, sway = reduce ? 0 : 1;
    if (plan.petals && !this.petals) this.petals = makeFall(150, 0x51ed27, ['#f4c9d2', '#eeb3c0', '#f9dfe3', '#e9a3b4'], 0.025, 0.36, false, 0.8);
    if (this.petals) { const a = this.ease('petals', plan.petals, dt, first); this.petals.visible = a > 0.01; const u = this.petals.material.uniforms; u.uA.value = a * 0.96; u.uT.value = tf; u.uSway.value = sway; u.uK.value = 0.8 * (1 - 0.45 * MIX.night); }
    if (plan.leaves && !this.leaves) this.leaves = makeFall(80, 0x2f6e2b, ['#c47a22', '#a8452a', '#d39a2a', '#8f5a2e', '#b85a26'], 0.075, 0.5, true, 0.72);
    if (this.leaves) { const a = this.ease('leaves', plan.leaves, dt, first); this.leaves.visible = a > 0.01; const u = this.leaves.material.uniforms; u.uA.value = a; u.uT.value = tf; u.uSway.value = sway; }
    if (plan.frost && !this.frost) this.frost = onGlass(new THREE.MeshBasicMaterial({ map: frostTex(), transparent: true, opacity: 0, depthWrite: false }), 0.006, 4, 'Season_Frost');
    if (this.frost) { const a = this.ease('frost', plan.frost, dt, first); this.frost.visible = a > 0.01; this.frost.material.opacity = a * (1 - 0.3 * MIX.night); const c = OUT_AMB.value; this.frost.material.color.setRGB(c.x * 1.05, c.y * 1.1, c.z * 1.25); }
    if (plan.runs && !this.runs) this.runs = onGlass(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) } }, vertexShader: VS, fragmentShader: RUN_FS, transparent: true, depthWrite: false }), 0.009, 4, 'Season_RainRuns');
    if (this.runs) { const a = this.ease('runs', plan.runs, dt, first); this.runs.visible = a > 0.01; const u = this.runs.material.uniforms, c = OUT_AMB.value; u.uA.value = a * 0.92; u.uT.value = reduce ? 3 : t; (u.uCol.value as THREE.Color).setRGB(c.x * 1.15, c.y * 1.2, c.z * 1.4); }
    this.stepStar(plan, dt);
  }
  private stepStar(plan: Plan, dt: number): void {
    if (!plan.stars || reduce) { if (this.star) this.star.visible = false; this.starK = -1; return; }
    if (!this.star) {
      this.star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) } }, vertexShader: VS, fragmentShader: STAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.star.frustumCulled = false; this.star.renderOrder = 1; this.star.visible = false; this.star.name = 'Season_ShootingStar'; scene.add(this.star);
    }
    if (this.holdStar !== null) { if (this.starK < 0) this.aim(0.5, 0.4); this.starK = this.holdStar; }
    else if (this.starK < 0) { this.starIn -= dt; if (this.starIn <= 0) { this.aim(Math.random(), Math.random()); this.starK = 0; this.starIn = plan.force.star ? 3.5 + Math.random() * 3 : 30 + Math.random() * 70; } }
    else { this.starK += dt / 0.85; if (this.starK >= 1) this.starK = -1; }
    const s = this.star; s.visible = this.starK >= 0; if (!s.visible) return;
    const k = this.starK, e = 1 - (1 - k) * (1 - k), len = 0.95 * Math.min(1, k * 4);
    const head = this.starFrom.clone().lerp(this.starTo, e), dir = this.starTo.clone().sub(this.starFrom).normalize();
    s.position.copy(head).addScaledVector(dir, -len / 2); s.scale.set(Math.max(0.01, len), 0.024, 1); s.rotation.z = Math.atan2(dir.y, dir.x);
    s.material.uniforms.uA.value = Math.sin(Math.PI * Math.min(1, k)) ** 0.6;
    (s.material.uniforms.uCol.value as THREE.Color).setRGB(0.95, 0.97, 1.1).multiplyScalar(3.2 * unExpose());
  }
  hide(): void { for (const m of [this.petals, this.leaves, this.frost, this.runs, this.star]) if (m) m.visible = false; }
  private aim(a: number, b: number): void { this.starFrom.set(-0.75 + a * 0.4, 3.78 - b * 0.1, -6.92); this.starTo.set(this.starFrom.x - 1.0, this.starFrom.y - 0.46, -6.92); }
}
