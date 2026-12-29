import * as THREE from 'three';
import { canvasOf, ctex } from '../core/canvas';
import { reduce } from '../core/env';
import { cam, renderer, scene } from '../core/stage';
import { agxInv, sceneOf, TONE_GLSL } from './agx';
import { branchU, makeBranches } from './branch';
import { lightCity, makeCityLayers, type CityLayer } from './city';
import { WIN_OLD, WIN_RECT } from './winGeom';
import { SEASON, VEG } from './envcfg';
import { ENV } from './envmix';
import { GLOW_A } from './fx';

/* 깊이가 다른 여러 장으로 나눠 세워 카메라가 움직이면 시차가 생긴다.
   화면에 보일 색을 장면 값으로 바꿔 내보내므로(agx.ts) 방의 노출이 바뀌어도 색이 유지된다. */
export type Look = 'day' | 'cloudy' | 'sunset' | 'sunsetCloudy' | 'night';

/* ART: 풍경을 배치한 기준 창 (winGeom.ts). place()의 u, v는 ART 기준이다 */
const WIN = { ...WIN_RECT, z: -4.14 }, ART = WIN_OLD, ART_U0 = (WIN_RECT.x0 - WIN_OLD.x0) / (WIN_OLD.x1 - WIN_OLD.x0);
/* u: 왼쪽 0 ~ 오른쪽 1, v: 아래 0 ~ 위 1. 기준 카메라에서 그 자리에 겹쳐 보이는 깊이 z의 점으로 바꾼다 */
const HOME = new THREE.Vector3(0.63, 3.47, 1.58);
function place(u: number, v: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const k = (z - HOME.z) / (WIN.z - HOME.z);
  return out.set(HOME.x + (ART.x0 + u * (ART.x1 - ART.x0) - HOME.x) * k, HOME.y + (ART.y0 + v * (ART.y1 - ART.y0) - HOME.y) * k, z);
}
function planeAt(z: number, u0: number, u1: number, v0: number, v1: number, mat: THREE.Material, order: number, name: string): THREE.Mesh {
  const a = place(u0, v0, z), b = place(u1, v1, z), m = new THREE.Mesh(new THREE.PlaneGeometry(b.x - a.x, b.y - a.y), mat);
  m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, z); m.renderOrder = order; m.name = name; m.frustumCulled = false; outside.add(m); return m;
}
export const outside = new THREE.Group(); outside.name = 'Outside'; scene.add(outside);
const TAIL = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const unEx = { value: 1 };
const _c = new THREE.Color(), _d = new THREE.Color(), _v = new THREE.Vector3();
const mulberry = (seed: number) => { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const SKY = { z: -15, u0: -1.1, u1: 2.1, v0: -0.8, v1: 2.0, w: 64, h: 512, horizon: 0.34, top: 0.86 };
const skyTex = ctex(SKY.w, SKY.h, () => {}); skyTex.anisotropy = 1; skyTex.generateMipmaps = false; skyTex.minFilter = THREE.LinearFilter;
const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
planeAt(SKY.z, SKY.u0, SKY.u1, SKY.v0, SKY.v1, skyMat, 0, 'Outside_Sky');
const srgb = (x: number): number => x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
const lin = (x: number): number => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
let skyKey = '', skyK = 1;
function drawSky(): void {
  const key = ENV.sky.map(c => c.getHexString()).join('');
  if (key === skyKey) return; skyKey = key;
  /* 어두운 밤하늘도 8비트를 다 쓰도록 가장 밝은 값을 1로 나눠 담고, 재질의 색으로 되곱한다 */
  const stops = ENV.sky.map(c => [srgb(c.r), srgb(c.g), srgb(c.b)]), rows: number[][] = []; let mx = 1e-4;
  for (let y = 0; y < SKY.h; y++) {
    const v = SKY.v1 - (y + 0.5) / SKY.h * (SKY.v1 - SKY.v0), t = Math.min(1, Math.max(0, (SKY.top - v) / (SKY.top - SKY.horizon))), seg = t < 0.35 ? 0 : t < 0.7 ? 1 : 2, f = seg === 0 ? t / 0.35 : seg === 1 ? (t - 0.35) / 0.35 : (t - 0.7) / 0.3;
    const d = [0, 1, 2].map(i => lin(stops[seg][i] + (stops[seg + 1][i] - stops[seg][i]) * f)) as [number, number, number], s = agxInv(d);
    rows.push(s); mx = Math.max(mx, s[0], s[1], s[2]);
  }
  skyK = mx * 1.02;
  const g = canvasOf(skyTex).getContext('2d')!, im = g.createImageData(SKY.w, SKY.h), px = im.data; let seed = 12345;
  for (let y = 0; y < SKY.h; y++) {
    const r = rows[y].map(x => srgb(x / skyK) * 255);
    for (let x = 0; x < SKY.w; x++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const n = seed / 0x7fffffff - 0.5, i = (y * SKY.w + x) * 4; px[i] = r[0] + n; px[i + 1] = r[1] + n; px[i + 2] = r[2] + n; px[i + 3] = 255; }
  }
  g.putImageData(im, 0, 0); skyTex.needsUpdate = true;
}

const discFS = `uniform vec3 uCol; uniform float uA, uGlowA; varying vec2 vUv;
void main() { float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(uCol, mix(1.0, uGlowA, uA));${TAIL}`;
const haloFS = `uniform vec3 uCol; varying vec2 vUv;
void main() { float r = length(vUv - 0.5) * 2.0, a = pow(max(0.0, 1.0 - r), 2.6); gl_FragColor = vec4(uCol * a, 0.0);${TAIL}`;
const mkHalo = (): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() } }, vertexShader: VS, fragmentShader: haloFS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); m.renderOrder = 1; m.frustumCulled = false; outside.add(m); return m; };
const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 1 }, uGlowA: GLOW_A }, vertexShader: VS, fragmentShader: discFS }));
sunDisc.frustumCulled = false; sunDisc.name = 'Outside_Sun'; outside.add(sunDisc);
const sunHalo = mkHalo(), moonHalo = mkHalo();
/** 어두운 쪽은 칠하면 하늘보다 어두운 원판으로 보이므로 그리지 않는다 */
const MOON_PX = 128;
function drawMoon(g: CanvasRenderingContext2D, phase: number, warm: boolean): void {
  const r = MOON_PX / 2 - 2, c = Math.cos(2 * Math.PI * phase), rgb = warm ? '250,232,188' : '240,238,226';
  g.clearRect(0, 0, MOON_PX, MOON_PX); g.save(); g.translate(MOON_PX / 2, MOON_PX / 2); if (phase > 0.5) g.scale(-1, 1);
  g.fillStyle = 'rgb(' + rgb + ')';
  g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  if (c > 0) g.ellipse(0, 0, Math.max(0.01, r * c), r, 0, Math.PI / 2, -Math.PI / 2, true); else g.ellipse(0, 0, Math.max(0.01, -r * c), r, 0, Math.PI / 2, Math.PI * 1.5, false);
  g.closePath(); g.fill(); g.clip();
  g.globalAlpha = 0.13; g.fillStyle = warm ? 'rgb(150,120,80)' : 'rgb(120,126,140)';
  for (const [mx, my, mr] of [[-0.32, -0.28, 0.3], [0.26, -0.05, 0.24], [-0.12, 0.38, 0.27], [0.4, 0.42, 0.14]]) { g.beginPath(); g.arc(mx * r, my * r, mr * r, 0, 7); g.fill(); }
  g.restore(); g.globalAlpha = 1;
}
const moonTex = ctex(MOON_PX, MOON_PX, () => {}); let moonKey = '';
const MOON_VEILED = 0.2;
const moonFS = `uniform sampler2D tM; uniform float uK, uUnEx, uGlowA; varying vec2 vUv;
${TONE_GLSL}
void main() { vec4 t = texture2D(tM, vUv); if (t.a < 0.5) discard; float l = dot(t.rgb, vec3(0.3, 0.6, 0.1));
  gl_FragColor = vec4(toScene(t.rgb * mix(1.0, uK, smoothstep(0.1, 0.5, l))) * uUnEx, mix(1.0, uGlowA, smoothstep(0.3, 0.6, l)));${TAIL}`;
const moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { tM: { value: moonTex }, uK: { value: 1 }, uUnEx: unEx, uGlowA: GLOW_A }, vertexShader: VS, fragmentShader: moonFS }));
moon.frustumCulled = false; moon.name = 'Outside_Moon'; outside.add(moon);

let stars!: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
const starU = { uT: { value: 0 }, uA: { value: 0 }, uPx: { value: 1 }, uUnEx: unEx, uMoon: { value: new THREE.Vector3() } };
{
  const rnd = mulberry(23), N = 150, pos = new Float32Array(N * 3), a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { place(-0.7 + rnd() * 2.4, 0.3 + rnd() * 1.3, SKY.z + 0.2, _v); pos.set([_v.x, _v.y, _v.z], i * 3); a.set([0.7 + rnd() * rnd() * 1.9, 0.35 + rnd() * 0.65, rnd() < 0.34 ? 0.3 + rnd() * 0.7 : 0], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT, uPx; uniform vec3 uMoon; attribute vec3 aS; varying float vB;
void main() { vB = aS.y * (1.0 - 0.45 * aS.z * (0.5 + 0.5 * sin(uT * (0.25 + aS.z * 0.5) + aS.x * 40.0)));
  vB *= smoothstep(uMoon.z, uMoon.z * 1.8, distance(position.xy, uMoon.xy));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, aS.x * uPx); }`,
    fragmentShader: `uniform float uA, uUnEx; varying float vB;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, d) * vB * uA; gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * 1.5 * uUnEx, a);${TAIL}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 1; o.name = 'Outside_Stars'; outside.add(o); stars = o;
}

function cloudTex(seed: number, n: number, big: number): THREE.CanvasTexture {
  const t = ctex(512, 192, (g, w, h) => {
    const rnd = mulberry(seed);
    for (let i = 0; i < n; i++) {
      const cx = rnd() * w, base = h * (0.56 + rnd() * 0.27), len = big * (0.7 + rnd() * 0.8), puffs = 6 + Math.floor(rnd() * 5);
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < puffs; k++) {
        const f = k / (puffs - 1) - 0.5, hump = Math.cos(f * Math.PI), r = len * (0.2 + 0.3 * hump) * (0.8 + rnd() * 0.35), x = cx + f * len * 1.9, y = base - r * (0.55 + 0.5 * hump) - (pass ? r * 0.22 : 0), rr = pass ? r * 0.78 : r;
        for (const dx of [-w, 0, w]) {
          const gr = g.createRadialGradient(x + dx, y, rr * 0.2, x + dx, y, rr), col = pass ? '255,255,255' : '150,150,150';
          gr.addColorStop(0, 'rgba(' + col + ',' + (pass ? 0.9 : 1) + ')'); gr.addColorStop(0.7, 'rgba(' + col + ',' + (pass ? 0.6 : 0.9) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
          g.fillStyle = gr; g.fillRect(x + dx - rr, y - rr, rr * 2, rr * 2);
        }
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; return t;
}
const cloudFS = `uniform sampler2D tC; uniform float uOff, uA, uFlat; uniform vec3 uLit, uShade, uLow; varying vec2 vUv;
void main() { vec4 t = texture2D(tC, vec2(vUv.x + uOff, vUv.y)); float lit = smoothstep(0.55, 0.98, t.r);
  vec3 c = mix(uShade, uLit, lit * (1.0 - uFlat)); float low = smoothstep(0.42, 0.05, vUv.y); c = mix(c, uLow, low * 0.75);
  gl_FragColor = vec4(c, t.a * uA * (1.0 - low * 0.5));${TAIL}`;
const mkCloud = (z: number, tex: THREE.CanvasTexture, order: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> =>
  planeAt(z, -1.1, 2.1, 0.22, 1.3, new THREE.ShaderMaterial({ uniforms: { tC: { value: tex }, uOff: { value: 0 }, uA: { value: 0 }, uFlat: { value: 0 }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } }, vertexShader: VS, fragmentShader: cloudFS, transparent: true, depthWrite: false }), order, 'Outside_Cloud') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
const clouds = [mkCloud(-14.3, cloudTex(71, 5, 40), 2), mkCloud(-13.9, cloudTex(913, 7, 84), 3)];
const cloudOff = [0.13, 0.57];

const cityU = {
  uLight: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color() }, uFol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uAlt: { value: new THREE.Color() }, uAltK: { value: 0 },
  uSnow: { value: 0 }, uSnowC: { value: [new THREE.Color(VEG.snow), new THREE.Color(VEG.snowShade)] }, uUnEx: unEx, uGlowA: GLOW_A, uLampK: { value: 1 }, uHazeMore: { value: 0 }, uNight: { value: 0 }, uBody: { value: 0.7 }
};
const cityFS = `uniform sampler2D tAlb, tMask; uniform vec3 uLight, uHaze, uFol[3], uAlt, uSnowC[2]; uniform float uCon, uSat, uSnow, uAltK, uUnEx, uHazeMore, uNight, uBody; varying vec2 vUv;
${TONE_GLSL}
void main() { vec4 a = texture2D(tAlb, vUv); if (a.a < 0.01) discard; vec3 m = texture2D(tMask, vUv).rgb, alb = a.rgb;
  float f = smoothstep(0.03, 0.22, m.b);
  vec3 fol = mix(uFol[0], uFol[1], smoothstep(0.3, 0.62, m.b)); fol = mix(fol, uFol[2], smoothstep(0.62, 0.96, m.b));
  fol = mix(fol, uAlt * (0.86 + 0.28 * m.b), uAltK * step(0.5, m.r));
  alb = mix(alb, fol, f);
  alb = mix(alb, mix(uSnowC[1], uSnowC[0], smoothstep(0.2, 0.9, m.g)), clamp(m.g * uSnow * 1.5, 0.0, 1.0));
  vec3 col = alb * uLight * uBody; col = mix(col, col * vec3(0.8, 0.86, 1.0), uNight * 0.3);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, uSat);
  col = mix(uHaze, col, uCon * (1.0 - uHazeMore));
  gl_FragColor = vec4(toScene(col) * uUnEx, a.a);${TAIL}`;
const lampFS = `uniform sampler2D tL; uniform vec3 uHaze; uniform float uCon, uUnEx, uGlowA, uLampK; varying vec2 vUv;
${TONE_GLSL}
void main() { vec4 t = texture2D(tL, vUv); if (t.a < 0.5) discard; vec3 c = mix(uHaze, t.rgb, 0.5 + 0.5 * uCon);
  gl_FragColor = vec4(toScene(c) * uLampK * uUnEx, uGlowA);${TAIL}`;
const city: CityLayer[] = makeCityLayers();
const cityLamps: THREE.Mesh[] = [];
city.forEach((L, i) => {
  const d = L.def;
  planeAt(d.z, d.u0, d.u1, d.v0, d.v1, new THREE.ShaderMaterial({ uniforms: { ...cityU, tAlb: { value: L.alb }, tMask: { value: L.mask }, uCon: { value: d.air[0] }, uSat: { value: d.air[1] } }, vertexShader: VS, fragmentShader: cityFS, transparent: true }), 4 + i, 'Outside_City_' + d.name);
  const lm = planeAt(d.z + 0.02, d.u0, d.u1, d.v0, d.v1, new THREE.ShaderMaterial({ uniforms: { ...cityU, tL: { value: L.lights }, uCon: { value: d.air[0] } }, vertexShader: VS, fragmentShader: lampFS }), 0, 'Outside_Lights_' + d.name);
  lm.visible = false; cityLamps.push(lm);
});

const BR_Z = -5.5;
const branches = (() => { const a = place(-0.2 + ART_U0, 0.2, BR_Z), b = place(1.2, 0.05, BR_Z); return makeBranches([[a.x, a.y, 52, 0.62, 0.075], [b.x, b.y, 118, 0.5, 0.06]], BR_Z, 4242); })();
outside.add(branches);

/* 창밖만 작은 렌더 타깃(tOut)에 먼저 그리고, 젖은 자리에서만 어긋나게 읽는다. */
const OUT_LAYER = 2;
outside.traverse(o => { o.layers.enable(OUT_LAYER); });
let outRT: THREE.WebGLRenderTarget | null = null, outRTok: boolean | null = null;
const paneU = {
  tOut: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uRain: { value: 0 }, uRefr: { value: 0 },
  uHaze: { value: new THREE.Color() }, uRefl: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }
};
const paneFS = `const vec2 PANE_K = vec2(${((WIN_RECT.x1 - WIN_RECT.x0) / (WIN_OLD.x1 - WIN_OLD.x0)).toFixed(4)}, ${((WIN_RECT.y1 - WIN_RECT.y0) / (WIN_OLD.y1 - WIN_OLD.y0)).toFixed(4)});   // 창의 크기가 바뀌어도 빗방울의 크기를 유지하는 배율
uniform sampler2D tOut; uniform vec2 uRes; uniform float uT, uRain, uRefr; uniform vec3 uHaze, uRefl, uRim; varying vec2 vUv;
float h11(float n) { return fract(sin(n * 91.345) * 47453.21); }
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
/* 맺힌 방울. 반환: xy 방울 가운데에서 잰 자리(-1~1), z 덮인 정도 */
vec3 beads(vec2 uv, float cells, float t, float amount) {
  vec2 g = uv * vec2(cells, cells * 0.853), id = floor(g), f = fract(g) - 0.5, r = h22(id);
  float cyc = t * (0.012 + r.x * 0.02) + r.y * 5.0, life = fract(cyc); vec2 r2 = h22(id + floor(cyc) * 3.7 + 11.0);
  float on = step(r2.x, amount), rad = (0.1 + 0.27 * r2.y * r2.y) * (0.5 + 0.5 * smoothstep(0.0, 0.5, life)) * (1.0 - smoothstep(0.93, 1.0, life));
  vec2 d = f - (r - 0.5) * 0.5; d.y *= 0.88;
  return vec3(d / max(rad, 0.001), smoothstep(rad, rad * 0.78, length(d)) * on);
}
/* 흐르는 방울. w: 지나가며 맺힌 방울을 쓸어 간 자리 */
vec4 runner(vec2 uv, float cols, float t, float amount) {
  float gx = uv.x * cols, id = floor(gx), fx = fract(gx) - 0.5, r = h11(id), r2 = h11(id + 31.7);
  float cyc = t * (0.03 + r * 0.045) + r2 * 9.0, k = floor(cyc), ph = fract(cyc), on = step(h11(id * 1.3 + k * 7.1), amount * 0.75);
  float go = ph + 0.03 * sin(ph * 41.0 + r * 20.0) + 0.012 * sin(ph * 97.0), head = 1.1 - go * 1.35;
  float lane = (h11(id + k * 5.1) - 0.5) * 0.5, wob = 0.07 * sin(uv.y * 21.0 + r * 30.0 + k) + 0.03 * sin(uv.y * 57.0 + r2 * 17.0);
  float dx = (fx - lane - wob) / cols, dy = uv.y - head, hr = 0.0095 + 0.0055 * r;
  vec2 d = vec2(dx, dy * 0.8) / hr; float mh = smoothstep(1.0, 0.72, length(d));
  float tw = hr * 0.36 * exp(-max(dy, 0.0) * 4.0), tr = smoothstep(tw, tw * 0.35, abs(dx)) * step(0.0, dy) * exp(-dy * (2.4 + r * 3.0));
  float wide = smoothstep(hr * 1.9, hr * 0.9, abs(dx)) * step(0.0, dy) * step(dy, 0.6);
  return vec4(mh > 0.01 ? d : vec2(dx / max(tw, 0.0001), 0.0), max(mh, tr * 0.8) * on, wide * on);
}
void main() {
  vec3 col = vec3(0.0); float a = 0.0;
  if (uRain > 0.004) {
    vec2 pv = vUv * PANE_K; vec4 r1 = runner(pv, 8.0, uT, uRain), r2 = runner(pv + 0.37, 13.0, uT * 1.15, uRain); float wipe = max(r1.w, r2.w);
    vec3 b1 = beads(pv, 15.0, uT, uRain * 0.6), b2 = beads(pv + 0.21, 31.0, uT * 1.2, uRain * 0.7), b3 = beads(pv + 0.43, 58.0, uT * 0.8, uRain * 0.55);
    b1.z *= 1.0 - wipe; b2.z *= 1.0 - wipe; b3.z *= 1.0 - wipe;
    vec3 d = r1.z > r2.z ? r1.xyz : r2.xyz; if (b1.z > d.z) d = b1; if (b2.z > d.z) d = b2; if (b3.z > d.z) d = b3;
    if (d.z > 0.004) {
      float rr = min(1.0, length(d.xy)), hl = smoothstep(0.5, 1.0, rr) * max(0.0, dot(normalize(d.xy + 0.0001), vec2(-0.55, 0.83)));
      float shade = 1.0 - 0.3 * smoothstep(0.4, 1.0, rr) * max(0.0, dot(normalize(d.xy + 0.0001), vec2(0.5, -0.86)));
      vec2 s = gl_FragCoord.xy / uRes;
      vec3 refr = uRefr > 0.5 ? texture2D(tOut, s - d.xy * vec2(0.018, 0.03) * (0.4 + 0.6 * rr)).rgb : uRim * 0.5;
      col = refr * shade + uRim * hl * 0.9; a = d.z * (uRefr > 0.5 ? 1.0 : 0.4);
    }
  }
  float band = smoothstep(0.0, 0.07, vUv.x + vUv.y * 0.55 - 0.42) * smoothstep(0.16, 0.09, vUv.x + vUv.y * 0.55 - 0.42) + 0.6 * smoothstep(0.0, 0.03, vUv.x + vUv.y * 0.55 - 0.66) * smoothstep(0.07, 0.04, vUv.x + vUv.y * 0.55 - 0.66);
  gl_FragColor = vec4(col * a + (uHaze + uRefl * band) * (1.0 - a * 0.6), a);${TAIL}`;
const pane = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), new THREE.ShaderMaterial({ uniforms: paneU, vertexShader: VS, fragmentShader: paneFS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
pane.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WIN.z); pane.renderOrder = 12; pane.name = 'Outside_Glass'; scene.add(pane);
const _size = new THREE.Vector2();
function captureOutside(): void {
  if (outRTok === false) { paneU.uRefr.value = 0; return; }
  renderer.getDrawingBufferSize(_size);
  const w = Math.max(8, Math.round(_size.x / 3)), h = Math.max(8, Math.round(_size.y / 3));
  try {
    if (!outRT) {
      if (!renderer.capabilities.isWebGL2 || !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) { outRTok = false; return; }
      outRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); outRTok = true;
    }
    if (outRT.width !== w || outRT.height !== h) outRT.setSize(w, h);
    /* 비와 눈은 레이어가 달라 빠진다 */
    const mask = cam.layers.mask; cam.layers.set(OUT_LAYER);
    renderer.setRenderTarget(outRT); renderer.clear(); renderer.render(outside, cam); renderer.setRenderTarget(null);
    cam.layers.mask = mask;
    paneU.tOut.value = outRT.texture; paneU.uRes.value.copy(_size); paneU.uRefr.value = 1;
  } catch (e) { console.warn(e); outRTok = false; paneU.uRefr.value = 0; }
}

interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
const NEAR: Box = { x0: -2.5, x1: 1.0, y0: 1.7, y1: 4.5, z0: -6.4, z1: -4.5 }, FAR: Box = { x0: -4.4, x1: 1.4, y0: 0.6, y1: 5.6, z0: -9.3, z1: -6.8 };
/** uT: 비의 시간, uTs: 눈의 시간, uSway: 눈의 흔들림, uC: 창밖의 빛, uWind: 바람 0~1 */
export const fallU = { uT: { value: 0 }, uTs: { value: 0 }, uSway: { value: 1 }, uC: { value: new THREE.Color(1, 1, 1) }, uPx: { value: 1 }, uWind: { value: 0 }, uRainC: { value: new THREE.Color(1, 1, 1) }, uSnowC: { value: new THREE.Color(1, 1, 1) } };
export type FallFx = (THREE.Points | THREE.Mesh) & { material: THREE.ShaderMaterial };

function makeSnow(n: number, B: Box, sizeK: number): FallFx {
  const rnd = mulberry(0x9e3779b9 + n), pos = new Float32Array(n * 3), seed = new Float32Array(n), big = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([B.x0 + rnd() * (B.x1 - B.x0), rnd() * (B.y1 - B.y0), B.z0 + rnd() * (B.z1 - B.z0)], i * 3); seed[i] = rnd(); big[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aK', new THREE.BufferAttribute(big, 1));
  const H = (B.y1 - B.y0).toFixed(2), Y0 = B.y0.toFixed(2), X0 = B.x0.toFixed(2), XW = (B.x1 - B.x0).toFixed(2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fallU.uTs, uSway: fallU.uSway, uA: { value: 0 }, uDen: { value: 1 }, uC: fallU.uSnowC, uPx: fallU.uPx, uWind: fallU.uWind }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uPx, uSway, uWind; attribute float aS, aK; varying float vS;
void main() { vec3 p = position; vS = aS;
  float big = aK * aK;
  p.y = ${Y0} + mod(position.y - uT * (0.5 + aS * 0.28 + big * 0.5), ${H});
  float drift = uT * (0.1 + aS * 0.08 + uWind * 0.55) + (sin(uT * (0.9 + aS * 0.8) + aS * 40.0) * 0.11 + sin(uT * 2.3 + aK * 31.0) * 0.035) * uSway;
  p.x = ${X0} + mod(position.x - ${X0} + drift, ${XW});
  float sz = (0.015 + big * 0.036) * ${sizeK.toFixed(2)};
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * sz / max(0.1, -mv.z); }`,
    fragmentShader: `uniform float uA, uDen; uniform vec3 uC; varying float vS;
void main() { if (vS > uDen) discard; vec2 d = gl_PointCoord - 0.5; float a = uA * smoothstep(0.5, 0.2, length(d)) * (0.8 + vS * 0.2);
  gl_FragColor = vec4(uC, a);${TAIL}`
  });
  const o = new THREE.Points(g, m) as FallFx;
  o.frustumCulled = false; o.renderOrder = 8; o.visible = false; o.name = 'Outside_Snow'; outside.add(o); return o;
}
function makeRain(n: number, B: Box): FallFx {
  const rnd = mulberry(0x51f15e + n), pos = new Float32Array(n * 12), seed = new Float32Array(n * 4), end = new Float32Array(n * 4), side = new Float32Array(n * 4), idx = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = B.x0 + rnd() * (B.x1 - B.x0), y = rnd() * (B.y1 - B.y0), z = B.z0 + rnd() * (B.z1 - B.z0), sd = rnd();
    for (let k = 0; k < 4; k++) { const j = i * 4 + k; pos.set([x, y, z], j * 3); seed[j] = sd; end[j] = k >> 1; side[j] = k & 1 ? 1 : -1; }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aK', new THREE.BufferAttribute(end, 1)); g.setAttribute('aW', new THREE.BufferAttribute(side, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const H = (B.y1 - B.y0).toFixed(2), Y0 = B.y0.toFixed(2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fallU.uT, uA: { value: 0 }, uDen: { value: 1 }, uC: fallU.uRainC, uWind: fallU.uWind }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind; attribute float aS, aK, aW; varying float vS, vE, vW;
void main() { vec3 p = position; vS = aS; vE = aK; vW = aW;
  float r1 = fract(aS * 7.31), r2 = fract(aS * 3.77), slant = 0.07 + uWind * 0.3;
  float y = mod(position.y - uT * (4.6 + aS * 2.6), ${H}) + aK * (0.24 + r1 * 0.24);
  p.y = ${Y0} + y; p.x += y * slant + aW * (0.0042 + r2 * 0.0036);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uA, uDen; uniform vec3 uC; varying float vS, vE, vW;
void main() { if (vS > uDen) discard; float a = uA * (0.5 + vS * 0.4) * smoothstep(1.0, 0.2, vE) * smoothstep(0.0, 0.08, vE) * (1.0 - vW * vW * 0.55);
  gl_FragColor = vec4(uC, a);${TAIL}`
  });
  const o = new THREE.Mesh(g, m) as FallFx;
  o.frustumCulled = false; o.renderOrder = 8; o.visible = false; o.name = 'Outside_Rain'; outside.add(o); return o;
}
export const rainFx = makeRain(420, NEAR), snowFx = makeSnow(480, NEAR, 1);
const rainFar = makeRain(520, FAR), snowFar = makeSnow(620, FAR, 1.15);
for (const o of [rainFx, snowFx, rainFar, snowFar]) o.layers.set(0);

const DAY_SKY = (() => { const a = new THREE.Color('#97C3E7'), b = new THREE.Color('#BED9EC'); return a.add(b); })();
const SEASON_C = Object.fromEntries(Object.entries(SEASON).map(([k, S]) => [k, { leaf: S.leaf.map(h => new THREE.Color(h)), bloom: new THREE.Color(S.bloom[0]) }])) as Record<keyof typeof SEASON, { leaf: THREE.Color[]; bloom: THREE.Color }>;
const SPRING_BLOOM = SEASON.spring.bloom.map(h => new THREE.Color(h));
const SUN_HI = new THREE.Color('#FFF6E4'), SUN_WARM = new THREE.Color('#FFD9A8'), MOON_BIG = new THREE.Color('#F5DFAE'), MOON_COOL = new THREE.Color('#B8C8EE'), SNOW_C = new THREE.Color(VEG.snow);
let lampAt = -1e9, lampRate = -1;
export function stepOutside(t: number, dt: number, ex: number, flash: number): void {
  const E = ENV, un = 1 / Math.max(0.05, ex), tt = reduce ? 0 : t; unEx.value = un;
  const night = E.nightness, dayk = E.dayness, clear = E.clear;
  drawSky(); skyMat.color.setScalar(skyK * un * (1 + flash * 0.5));
  const L = cityU.uLight.value.copy(E.sky[1]).add(E.sky[2]); L.r = Math.min(1.25, L.r / DAY_SKY.r); L.g = Math.min(1.25, L.g / DAY_SKY.g); L.b = Math.min(1.25, L.b / DAY_SKY.b);
  L.lerp(_c.setScalar((L.r + L.g + L.b) / 3), 0.35).multiplyScalar(1 + flash * 0.6);
  cityU.uHaze.value.copy(E.sky[3]).lerp(E.sky[2], 0.3); cityU.uHazeMore.value = E.hazeMore; cityU.uNight.value = night;
  const S = SEASON_C[E.season];
  for (let i = 0; i < 3; i++) { cityU.uFol.value[i].copy(S.leaf[i]); branchU.uFol.value[i].copy(cityU.uFol.value[i]); }
  cityU.uAlt.value.copy(S.bloom); cityU.uAltK.value = E.season === 'spring' ? E.bloom : E.season === 'autumn' ? 1 : 0;
  cityU.uSnow.value = E.snowCover;
  branchU.uBlo.value[0].copy(SPRING_BLOOM[0]); branchU.uBlo.value[1].copy(SPRING_BLOOM[1]);
  branchU.uLight.value.copy(L); branchU.uUnEx.value = un; branchU.uLeaf.value = E.leaf; branchU.uBloom.value = E.bloom; branchU.uSnow.value = E.snowCover; branchU.uT.value = tt;
  const gust = 0.5 + 0.5 * Math.sin(tt * 0.17 + Math.sin(tt * 0.071) * 1.7), calm = VEG.sway[0] + (VEG.sway[1] - VEG.sway[0]) * gust, strong = VEG.swayWind[0] + (VEG.swayWind[1] - VEG.swayWind[0]) * gust;
  branchU.uAmp.value = reduce ? 0 : (calm + (strong - calm) * E.wind) * Math.PI / 180 / 1.3;
  const lampOn = E.lit > 0.004 || night > 0.02;
  if (t - lampAt > 1.5 || Math.abs(E.lit - lampRate) > 0.03 || lampAt < 0) { lampAt = t; lampRate = E.lit; for (const Lr of city) lightCity(Lr, lampOn ? E.lit : 0, tt); }
  cityU.uLampK.value = 0.5 + 0.4 * Math.min(1, night * 1.3 + (1 - dayk) * 0.3);
  for (const m of cityLamps) m.visible = lampOn;
  const sunLow = 1 - Math.min(1, Math.max(0, (E.sunUp - 0.62) / 0.24)), sunIn = sunLow * Math.min(1, Math.max(0, (E.w.morning + E.w.day + E.w.sunset + E.w.dawn * 0.6 + E.w.dusk * 0.1))), sv = 0.25 + 0.57 * E.sunUp, su = 0.66 + 0.1 * E.sunU, warm = E.w.sunset + E.w.dawn + E.w.dusk;
  const sr = (0.05 + 0.03 * warm) * (ART.y1 - ART.y0) * ((SKY.z + 0.5 - HOME.z) / (WIN.z - HOME.z));
  place(su, sv, SKY.z + 0.5, sunDisc.position); sunDisc.scale.setScalar(sr * 2); sunDisc.visible = sunIn * clear > 0.05;
  sceneOf(_d.copy(SUN_HI).lerp(SUN_WARM, Math.min(1, warm)), sunDisc.material.uniforms.uCol.value as THREE.Color).multiplyScalar(un * (2.2 + 1.2 * dayk)); sunDisc.material.uniforms.uA.value = sunIn * clear;
  sunHalo.position.copy(sunDisc.position); sunHalo.position.z -= 0.05; sunHalo.scale.setScalar(sr * (9 + 5 * warm)); sunHalo.visible = sunIn > 0.03;
  (sunHalo.material.uniforms.uCol.value as THREE.Color).copy(E.sun).multiplyScalar(un * sunIn * (0.2 + 0.8 * clear) * (0.55 + 0.45 * warm) * (GLOW_A.value > 0.99 ? 0.12 : 1));
  const big = !!moonBig, mk = Math.round(moonPhase * 48) + (big ? 'b' : ''), mIn = Math.min(1, E.w.night + E.w.midnight + E.w.dusk * 0.7 + E.w.dawn * 0.3);
  if (mk !== moonKey) { moonKey = mk; drawMoon(canvasOf(moonTex).getContext('2d')!, big ? 0.5 : moonPhase, big); moonTex.needsUpdate = true; }
  const mr = (big ? 0.11 : 0.052) * (ART.y1 - ART.y0) * ((SKY.z + 0.5 - HOME.z) / (WIN.z - HOME.z));
  const lit = 1 - Math.abs(1 - 2 * (big ? 0.5 : moonPhase)), litK = Math.min(1, lit * 10);
  place(0.735, 0.745, SKY.z + 0.5, moon.position); moon.scale.setScalar(mr * 2); moon.visible = mIn * clear > MOON_VEILED && litK > 0; moon.material.uniforms.uK.value = (0.5 + 0.5 * clear) * (0.55 + 0.45 * mIn) * 1.05;
  moonHalo.position.copy(moon.position); moonHalo.position.z -= 0.05; moonHalo.scale.setScalar(mr * (big ? 7 : 8)); moonHalo.visible = mIn * (0.25 + 0.75 * clear) > 0.04 && litK > 0;
  (moonHalo.material.uniforms.uCol.value as THREE.Color).copy(big ? MOON_BIG : MOON_COOL).multiplyScalar(un * mIn * (0.1 + 0.32 * lit) * litK * (0.35 + 0.65 * clear));
  starU.uT.value = tt; starU.uA.value = Math.min(1, E.w.night + E.w.midnight + E.w.dusk * 0.35 + E.w.dawn * 0.1) * clear * clear; starU.uPx.value = Math.max(1, renderer.domElement.height / 520);
  starU.uMoon.value.set(moon.position.x, moon.position.y, moon.visible ? mr * 1.5 : 0.0001); stars.visible = starU.uA.value > 0.02;
  if (!reduce) { cloudOff[0] += dt / (3.2 * 300) * (1 + E.wind * 0.8); cloudOff[1] += dt / (3.2 * 150) * (1 + E.wind * 0.8); }
  const over = Math.min(1, E.cloud);
  _c.copy(E.sky[3]).lerp(_d.setRGB(1, 1, 1), 0.66 * dayk * (1 - 0.8 * over)).lerp(_d.copy(E.sun), 0.3 * warm * clear);
  _d.copy(E.sky[1]).lerp(E.sky[3], 0.42).multiplyScalar(0.95 - 0.06 * over);
  clouds.forEach((c, i) => {
    const u = c.material.uniforms; u.uOff.value = cloudOff[i] % 1;
    sceneOf(_c, u.uLit.value as THREE.Color).multiplyScalar(un); sceneOf(_d, u.uShade.value as THREE.Color).multiplyScalar(un); sceneOf(E.sky[3], u.uLow.value as THREE.Color).multiplyScalar(un);
    u.uA.value = i === 0 ? 0.92 * (1 - 0.35 * night) * (1 - 0.4 * over) : Math.min(1, 0.1 + over * 0.6); u.uFlat.value = 0.6 * over; c.visible = u.uA.value > 0.02;
  });
  const px = renderer.domElement.height * 1.1; fallU.uPx.value = px; fallU.uWind.value = E.wind;
  _c.copy(E.sky[2]).lerp(E.sky[3], 0.5);
  sceneOf(_d.copy(_c).multiplyScalar(0.62).addScalar(0.05), fallU.uC.value).multiplyScalar(un);
  sceneOf(_d.copy(_c).multiplyScalar(1.12).addScalar(0.07 + 0.05 * dayk), fallU.uRainC.value).multiplyScalar(un * (1 + flash));
  sceneOf(_d.copy(SNOW_C).multiplyScalar(0.5 + 0.5 * dayk).lerp(_c, 0.18).addScalar(0.1 * (1 - dayk)), fallU.uSnowC.value).multiplyScalar(un);
  const rain = E.rain, snow = E.snow;
  for (const [o, a, far] of [[rainFx, rain, 0], [rainFar, rain, 1], [snowFx, snow, 0], [snowFar, snow, 1]] as [FallFx, number, number][]) {
    o.visible = a > 0.01; const u = o.material.uniforms; u.uA.value = (far ? 0.5 : 0.82) * Math.min(1, a * 1.6) * (o === rainFx || o === rainFar ? 0.75 : 1); u.uDen.value = a;
  }
  /* 카메라 효과가 꺼지면 감마 공간에서 더해져 더 밝아지므로 그만큼 줄인다 */
  const direct = GLOW_A.value > 0.99 ? 0.08 : 1;
  const hz = (0.004 + 0.038 * dayk + 0.02 * E.hazeMore * (0.3 + 0.7 * dayk)) * (1 + flash * 2);
  sceneOf(_d.copy(_c).multiplyScalar(hz / Math.max(0.05, 0.3 * _c.r + 0.6 * _c.g + 0.1 * _c.b)), paneU.uHaze.value).multiplyScalar(un * direct);
  sceneOf(_d.copy(_c).multiplyScalar(0.05 * (0.2 + 0.8 * dayk)).addScalar(0.003), paneU.uRefl.value).multiplyScalar(un * direct);
  sceneOf(_d.copy(_c).multiplyScalar(1.25).addScalar(0.12), paneU.uRim.value).multiplyScalar(un * (1 + flash));
  paneU.uRain.value = rain; paneU.uT.value = reduce ? 7 : t;
  if (rain > 0.004) captureOutside(); else paneU.uRefr.value = 0;
}
let moonPhase = 0.5, moonBig = 0;
export function setMoon(phase: number, big: number): void { moonPhase = phase; moonBig = big; }
