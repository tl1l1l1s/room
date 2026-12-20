import * as THREE from 'three';
import { ctex } from '../core/canvas';
import { scene } from '../core/stage';

export const LOOKS = ['day', 'cloudy', 'sunset', 'sunsetCloudy', 'night'] as const;
export type Look = typeof LOOKS[number];
export type LookMix = Record<Look, number>;

const WIN = { x0: -1.2, x1: 0.6, y0: 2.525, y1: 4.06, z: -4.14 };
export const SKYC: Record<Look, [string, string, number, number]> = {
  day: ['#e6eef4', '#9fc0e2', 0.92, 0.12], cloudy: ['#c9ced4', '#a9b1bb', 0.72, 0.17], sunset: ['#f3b184', '#7c86bc', 0.7, 0.09],
  sunsetCloudy: ['#b9a8a6', '#878aa0', 0.5, 0.12], night: ['#2a3353', '#121a36', 0.2, 0.012]
};
const _ca = new THREE.Color(), _cb = new THREE.Color(), _cc = new THREE.Color();
export const SKY_W = 512, SKY_H = 448;
type Block = [number, number, number];
const SKYLINE = (() => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mk = (n: number, lo: number, hi: number): Block[] => { const a: Block[] = []; let x = -0.02; while (x < 1.02) { const w = (0.035 + rnd() * 0.06) * (10 / n); a.push([x, w, lo + rnd() * (hi - lo)]); x += w + rnd() * 0.012; } return a; };
  return { far: mk(10, 0.3, 0.5), near: mk(8, 0.2, 0.4), lights: [[0.21, 0.33], [0.37, 0.27], [0.52, 0.36], [0.66, 0.24], [0.83, 0.31]] as [number, number][] };
})();
export interface SkyExtra { moon: number; big: number; clear: number }
const SUN_DAY = [0.64, 0.33], SUN_SET = [0.6, 0.47], MOON_AT = [0.635, 0.355];
const STARS = (() => {
  let s = 23; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, a: [number, number, number, number][] = [];
  for (let i = 0; i < 120; i++) a.push([0.1 + rnd() * 0.85, 0.08 + rnd() * 0.5, 0.45 + rnd() * rnd() * 1.1, 0.45 + rnd() * 0.55]);
  return a;
})();
function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number): void {
  if (a <= 0.004) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); gr.addColorStop(0.45, 'rgba(' + rgb + ',' + (a * 0.32).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function drawMoon(g: CanvasRenderingContext2D, x: number, y: number, r: number, phase: number, a: number, warm: boolean): void {
  if (a <= 0.004) return;
  const c = Math.cos(2 * Math.PI * phase), lit = (1 - c) / 2, rgb = warm ? '250,232,188' : '240,238,226';
  glow(g, x, y, r * (warm ? 3.6 : 3), rgb, a * (0.1 + 0.3 * lit));
  g.save(); g.translate(x, y); if (phase > 0.5) g.scale(-1, 1);
  g.globalAlpha = a * 0.9; g.fillStyle = 'rgb(34,40,62)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = 'rgb(' + rgb + ')';
  g.globalAlpha = a; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  if (c > 0) g.ellipse(0, 0, Math.max(0.01, r * c), r, 0, Math.PI / 2, -Math.PI / 2, true); else g.ellipse(0, 0, Math.max(0.01, -r * c), r, 0, Math.PI / 2, Math.PI * 1.5, false);
  g.closePath(); g.fill(); g.clip();
  g.globalAlpha = a * 0.13; g.fillStyle = warm ? 'rgb(150,120,80)' : 'rgb(120,126,140)';
  for (const [mx, my, mr] of [[-0.32, -0.28, 0.3], [0.26, -0.05, 0.24], [-0.12, 0.38, 0.27], [0.4, 0.42, 0.14]]) { g.beginPath(); g.arc(mx * r, my * r, mr * r, 0, 7); g.fill(); }
  g.restore(); g.globalAlpha = 1;
}
export function drawSky(g: CanvasRenderingContext2D, w: number, h: number, mix: LookMix, ex: SkyExtra = { moon: 0.5, big: 0, clear: 1 }): number {
  const hor = _ca.setRGB(0, 0, 0), top = _cb.setRGB(0, 0, 0); let bright = 0;
  for (const k of LOOKS) { const s = SKYC[k], f = mix[k]; if (!f) continue; hor.add(_cc.set(s[0]).multiplyScalar(f * s[2])); top.add(_cc.set(s[1]).multiplyScalar(f * s[2])); bright += f * s[2]; }
  const css = (c: THREE.Color) => c.getStyle();
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, css(top)); gr.addColorStop(0.72, css(hor)); gr.addColorStop(1, css(hor));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const px = w / 256;
  const starA = mix.night * ex.clear * ex.clear;
  if (starA > 0.02) {
    const mx = MOON_AT[0] * w, my = MOON_AT[1] * h, keep = h * (ex.big ? 0.2 : 0.1);
    for (const [u, v, r, a] of STARS) {
      const x = u * w, y = v * h; if (Math.hypot(x - mx, y - my) < keep) continue;
      g.fillStyle = 'rgba(236,240,255,' + (a * starA * (ex.big ? 0.7 : 1)).toFixed(3) + ')'; g.beginPath(); g.arc(x, y, r * px * 0.62, 0, 7); g.fill();
    }
  }
  if (mix.night > 0.02) drawMoon(g, MOON_AT[0] * w, MOON_AT[1] * h, h * (ex.big ? 0.085 : 0.04), ex.big ? 0.5 : ex.moon, mix.night * (0.35 + 0.65 * ex.clear), !!ex.big);
  if (mix.day + mix.cloudy > 0.02) {
    const x = SUN_DAY[0] * w, y = SUN_DAY[1] * h;
    glow(g, x, y, h * 0.3, '255,250,236', 0.62 * mix.day + 0.2 * mix.cloudy);
    if (mix.day > 0.02) { g.globalAlpha = mix.day; g.fillStyle = '#fffdf3'; g.beginPath(); g.arc(x, y, h * 0.036, 0, 7); g.fill(); g.globalAlpha = 1; }
  }
  if (mix.sunset + mix.sunsetCloudy > 0.02) {
    const x = SUN_SET[0] * w, y = SUN_SET[1] * h;
    glow(g, x, y, h * 0.34, '255,206,150', 0.55 * mix.sunset + 0.16 * mix.sunsetCloudy);
    if (mix.sunset > 0.02) { g.globalAlpha = mix.sunset; g.fillStyle = '#ffe2b4'; g.beginPath(); g.arc(x, y, h * 0.05, 0, 7); g.fill(); g.globalAlpha = 1; }
  }
  const shade = (f: number) => css(_cc.copy(hor).lerp(top, 0.35).multiplyScalar(f));
  const row = (list: Block[], f: number) => { g.fillStyle = shade(f); for (const [x, bw, bh] of list) g.fillRect(x * w, h * (1 - bh), bw * w + 1, h * bh); };
  g.globalAlpha = 0.55; row(SKYLINE.far, 0.82); g.globalAlpha = 0.85; row(SKYLINE.near, 0.66); g.globalAlpha = 1;
  const lit = mix.night + (mix.sunset + mix.sunsetCloudy) * 0.35;
  if (lit > 0.02) {
    g.fillStyle = 'rgba(244,196,138,' + (0.9 * lit).toFixed(3) + ')';
    for (const [x, y] of SKYLINE.lights) {
      let roof = 0; for (const [bx, bw, bh] of SKYLINE.far.concat(SKYLINE.near)) if (x >= bx && x <= bx + bw) roof = Math.max(roof, bh);
      if (roof > 0.1) g.fillRect(x * w - 1.5 * px, h * (1 - Math.min(y, roof - 0.05)), 3 * px, 3 * px);
    }
  }
  return bright;
}
export const skyTex = ctex(SKY_W, SKY_H, () => {});
skyTex.anisotropy = 1;
const outside = new THREE.Group(); scene.add(outside);
export const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
const sky = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.8), skyMat); sky.position.set(-0.78, 3.0, -7.0); outside.add(sky);
export const hazeMat = new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const glassAt = (mat: THREE.Material, dz: number, order: number): THREE.Mesh => { const m = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), mat); m.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WIN.z + dz); m.renderOrder = order; outside.add(m); return m; };
glassAt(hazeMat, 0, 3);
const dropTex = ctex(256, 208, (g, w, h) => {
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 210; i++) {
    const x = rnd() * w, y = rnd() * h, r = 1.1 + rnd() * rnd() * 3.4;
    if (i % 9 === 0) { g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = Math.max(1, r * 0.6); g.beginPath(); g.moveTo(x, y - 10 - rnd() * 34); g.lineTo(x, y); g.stroke(); }
    g.fillStyle = 'rgba(20,26,40,.2)'; g.beginPath(); g.ellipse(x, y + r * 0.25, r, r * 1.15, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.68)'; g.beginPath(); g.ellipse(x - r * 0.15, y - r * 0.2, r * 0.62, r * 0.72, 0, 0, 7); g.fill();
  }
});
export const dropMat = new THREE.MeshBasicMaterial({ map: dropTex, transparent: true, opacity: 0, depthWrite: false });
export const drops = glassAt(dropMat, 0.012, 4); drops.visible = false;

const FALL = { x0: -2.5, x1: 1.0, y0: 1.7, y1: 4.5, z0: -6.4, z1: -4.5 };
export const fallU = { uT: { value: 0 }, uTs: { value: 0 }, uSway: { value: 1 }, uK: { value: 1.45 }, uKr: { value: 1.6 }, uA: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) }, uPx: { value: 1 } };
export type FallFx = (THREE.Points | THREE.Mesh) & { material: THREE.ShaderMaterial };
const H = (FALL.y1 - FALL.y0).toFixed(2), B = FALL.y0.toFixed(2), X0 = FALL.x0.toFixed(2), XW = (FALL.x1 - FALL.x0).toFixed(2);
const mulberry = (seed: number) => { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const fallTail = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeSnow(n: number): FallFx {
  const rnd = mulberry(0x9e3779b9), pos = new Float32Array(n * 3), seed = new Float32Array(n), big = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([FALL.x0 + rnd() * (FALL.x1 - FALL.x0), rnd() * (FALL.y1 - FALL.y0), FALL.z0 + rnd() * (FALL.z1 - FALL.z0)], i * 3); seed[i] = rnd(); big[i] = rnd();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aK', new THREE.BufferAttribute(big, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fallU.uTs, uSway: fallU.uSway, uK: fallU.uK, uA: { value: 0 }, uC: fallU.uC, uPx: fallU.uPx }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uPx, uSway; attribute float aS, aK; varying float vS;
void main() { vec3 p = position; vS = aS;
  float big = aK * aK;
  p.y = ${B} + mod(position.y - uT * (0.5 + aS * 0.28 + big * 0.5), ${H});
  float drift = uT * (0.1 + aS * 0.08) + (sin(uT * (0.9 + aS * 0.8) + aS * 40.0) * 0.11 + sin(uT * 2.3 + aK * 31.0) * 0.035) * uSway;
  p.x = ${X0} + mod(position.x - ${X0} + drift, ${XW});
  float sz = 0.015 + big * 0.036;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * sz / max(0.1, -mv.z); }`,
    fragmentShader: `uniform float uA, uK; uniform vec3 uC; varying float vS;
void main() { float a = uA; vec3 c = uC;
  vec2 d = gl_PointCoord - 0.5; a *= smoothstep(0.5, 0.2, length(d)) * (0.8 + vS * 0.2); c *= uK;
  gl_FragColor = vec4(c, a);${fallTail}`
  });
  const o = new THREE.Points(g, m) as FallFx;
  o.frustumCulled = false; o.renderOrder = 2; o.visible = false; outside.add(o); return o;
}

function makeRain(n: number): FallFx {
  const rnd = mulberry(0x51f15e), pos = new Float32Array(n * 12), seed = new Float32Array(n * 4), end = new Float32Array(n * 4), side = new Float32Array(n * 4), idx = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = FALL.x0 + rnd() * (FALL.x1 - FALL.x0), y = rnd() * (FALL.y1 - FALL.y0), z = FALL.z0 + rnd() * (FALL.z1 - FALL.z0), sd = rnd();
    for (let k = 0; k < 4; k++) { const j = i * 4 + k; pos.set([x, y, z], j * 3); seed[j] = sd; end[j] = k >> 1; side[j] = k & 1 ? 1 : -1; }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aK', new THREE.BufferAttribute(end, 1)); g.setAttribute('aW', new THREE.BufferAttribute(side, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fallU.uT, uK: fallU.uKr, uA: { value: 0 }, uC: fallU.uC }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uT; attribute float aS, aK, aW; varying float vS, vE, vW;
void main() { vec3 p = position; vS = aS; vE = aK; vW = aW;
  float r1 = fract(aS * 7.31), r2 = fract(aS * 3.77);
  float y = mod(position.y - uT * (4.6 + aS * 2.6), ${H}) + aK * (0.24 + r1 * 0.24);
  p.y = ${B} + y; p.x += y * 0.07 + aW * (0.0042 + r2 * 0.0036);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uA, uK; uniform vec3 uC; varying float vS, vE, vW;
void main() { float a = uA * (0.5 + vS * 0.4) * smoothstep(1.0, 0.2, vE) * smoothstep(0.0, 0.08, vE) * (1.0 - vW * vW * 0.55);
  gl_FragColor = vec4(uC * uK, a);${fallTail}`
  });
  const o = new THREE.Mesh(g, m) as FallFx;
  o.frustumCulled = false; o.renderOrder = 2; o.visible = false; outside.add(o); return o;
}
export const rainFx = makeRain(460), snowFx = makeSnow(540);
