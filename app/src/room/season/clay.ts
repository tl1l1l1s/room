import * as THREE from 'three';
import { ctex } from '../../core/canvas';
import { reduce } from '../../core/env';
import { hot, renderer, scene } from '../../core/stage';
import { fallU } from '../outside';
import { MIX, OWNM, RU, SHOW } from '../shared';
import { SUN_GLSL, sunU } from '../sunshadow';

/* 여기서 만든 소품은 구운 빛이 없어, 가까운 방 꼭짓점이 받은 빛을 읽어 방과 같은 식으로 칠한다.
   직사광은 sun을 켠 소품만 그늘 지도(sunshadow.ts)에서 읽는다 (USE_SUN). */

/** c: 색이 있는 네 광원(낮 해, 노을 해, 창, 확산광), a: 세기만 있는 네 광원(스탠드, 간접조명, 난로, 화면) */
export interface Lit { c: number[]; a: number[] }
const NO_LIT: Lit = { c: [0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.32, 0.35, 0.34, 0.32], a: [0.25, 0.2, 0, 0.03] };

let cloud: { pos: THREE.BufferAttribute; L: THREE.BufferAttribute[] }[] | null = null;
function roomCloud(): NonNullable<typeof cloud> {
  if (cloud) return cloud;
  const state = new Set<THREE.Object3D>(); for (const k in SHOW) for (const m of SHOW[k].meshes) state.add(m);
  cloud = [];
  for (const o of scene.children) {
    const m = o as THREE.Mesh; if (!m.isMesh || state.has(m)) continue;
    const g = m.geometry; if (!g.attributes.aL0 || !g.attributes.aL3) continue;
    cloud.push({ pos: g.attributes.position as THREE.BufferAttribute, L: [0, 1, 2, 3].map(k => g.attributes['aL' + k] as THREE.BufferAttribute) });
  }
  return cloud;
}
/** flat: 'y'는 눕힌 면(책상, 창턱, 바닥), 'z'는 뒷벽 */
export function sampleLight(p: THREE.Vector3, r = 0.16, d = 0.035, flat: 'y' | 'z' = 'y'): Lit {
  const found: number[][] = [];
  for (let pass = 0; pass < 3 && found.length < 6; pass++) {
    found.length = 0; const rr = r * (1 + pass * 0.8), dd = d * (1 + pass);
    for (const c of roomCloud()) {
      const P = c.pos;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) - p.x, y = P.getY(i) - p.y, z = P.getZ(i) - p.z;
        if (flat === 'y' ? (Math.abs(y) > dd || x * x + z * z > rr * rr) : (Math.abs(z) > dd || x * x + y * y > rr * rr)) continue;
        const v: number[] = []; let sum = 0;
        for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) { const q = c.L[k].getComponent(i, j); v.push(q * q); }     // 저장할 때 제곱근으로 눌러 둔 값
        for (const q of v) sum += q; v.push(sum); found.push(v);
      }
    }
  }
  if (!found.length) return NO_LIT;
  /* 그늘진 점(어두운 쪽 35%)과 유난히 밝은 점(밝은 쪽 15%)을 빼고 평균한다 */
  found.sort((a, b) => a[16] - b[16]);
  const use = found.length < 4 ? found : found.slice(Math.floor(found.length * 0.35), Math.max(Math.floor(found.length * 0.35) + 1, Math.ceil(found.length * 0.85))), avg = new Array<number>(16).fill(0);
  for (const v of use) for (let i = 0; i < 16; i++) avg[i] += v[i] / use.length;
  /* 위에서 오는 스탠드 빛을 다 주면 옆면까지 하얗게 날아가므로 절반쯤만 준다 */
  return { c: [0, 1, 2, 3].flatMap(k => avg.slice(k * 4, k * 4 + 3)), a: [0, 1, 2, 3].map(k => avg[k * 4 + 3] * (k === 0 ? 0.5 : k === 1 ? 0.75 : 1)) };
}

const VS = `
attribute vec3 aCol, aSurf; attribute float aGlow;
uniform vec3 uC[8]; uniform vec3 uLc[4]; uniform float uLa[4]; uniform vec3 uAmb;
varying vec3 vCol, vN, vLight, vW, vObj, vKey, vLampC, vFill, vSurf; varying float vGlow;
#if defined(USE_RELIEF) || defined(USE_MAP)
varying vec2 vUv2;
#endif
void main() {
  vLight = uAmb + uLc[0] * uC[0] + uLc[1] * uC[1] + uLc[2] * uC[2] + uLc[3] * uC[3] + uLa[0] * uC[4] + uLa[1] * uC[5] + uLa[2] * uC[6] + uLa[3] * uC[7];
  vKey = uAmb * 0.7 + uLc[0] * uC[0] + uLc[1] * uC[1] + uLc[2] * uC[2];
  vLampC = uLa[0] * uC[4];
  vFill = uAmb * 0.5 + uLc[3] * uC[3] + uLa[1] * uC[5];
  vCol = aCol; vGlow = aGlow; vSurf = aSurf; vObj = position;
  #if defined(USE_RELIEF) || defined(USE_MAP)
  vUv2 = uv;
  #endif
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
/* aSurf가 0이면 무광이다. USE_RELIEF 그림의 채널: R 돋은 곳, G 진하게 구워진 곳, B 파인 곳 */
const FS = `
uniform float uFade, uHover, uAlpha, uGlowK; uniform vec3 uShade;
varying vec3 vCol, vN, vLight, vW, vObj, vKey, vLampC, vFill, vSurf; varying float vGlow;
#ifdef USE_RELIEF
uniform sampler2D uRelief; uniform float uBump; uniform vec3 uToast, uInkGlow; varying vec2 vUv2;
#endif
#ifdef USE_MAP
uniform sampler2D uMap;
#ifndef USE_RELIEF
varying vec2 vUv2;
#endif
#endif
#ifdef USE_SUN
${SUN_GLSL}
#endif
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void main() {
  if (uFade < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
  vec3 n = normalize(vN), alb = vCol;
  #ifdef USE_MAP
  alb *= texture2D(uMap, vUv2).rgb;
  #endif
  #ifdef USE_RELIEF
  vec3 rl = texture2D(uRelief, vUv2).rgb; float hgt = rl.r - rl.b;
  vec3 dpx = dFdx(vW), dpy = dFdy(vW); float dhx = dFdx(hgt), dhy = dFdy(hgt);
  vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
  n = normalize(abs(det) * n - uBump * sign(det) * (dhx * r1 + dhy * r2));
  alb = mix(alb, alb * uToast, clamp(rl.g * 1.15, 0.0, 1.0)); alb *= 1.0 + 0.1 * rl.b - 0.04 * rl.r;
  #endif
  float glint = 0.0, specCut = 1.0;
  if (vSurf.z > 0.001) {
    if (vSurf.z < 1.5) {
      float blot = vn3(vObj * 26.0) * 0.65 + vn3(vObj * 61.0) * 0.35, pore = smoothstep(0.66, 0.86, vn3(vObj * 240.0));
      alb *= 1.0 + vSurf.z * (0.26 * (blot - 0.5) - 0.2 * pore);
    } else if (vSurf.z < 3.5) {
      float gs = vSurf.z - 2.0, pit = smoothstep(0.56, 0.8, vn3(vObj * 330.0));
      alb *= 1.0 + gs * (0.1 * (vn3(vObj * 40.0) - 0.5) - 0.17 * pit); specCut = 1.0 - 0.7 * gs * pit;
    } else if (vSurf.z < 5.5) {
      float gs = vSurf.z - 4.0;
      alb *= 1.0 + gs * 0.13 * (vn3(vObj * 520.0) - 0.5); glint = gs * smoothstep(0.8, 0.93, vn3(vObj * 900.0 + 7.0));
    } else {
      float gs = vSurf.z - 6.0;
      alb *= 1.0 + gs * (0.1 * (vn3(vObj * 70.0) - 0.5) + 0.05 * (vn3(vObj * 260.0) - 0.5));
    }
  }
  float up = n.y * 0.5 + 0.5, side = max(0.0, dot(n, vec3(-0.25, 0.29, -0.92)));
  vec3 col = alb * vLight * (uShade.x + uShade.y * up + uShade.z * side) + alb * vGlow * uGlowK;
  #ifdef USE_SUN
  col += alb * uSunC * sunVis(vW, gl_FrontFacing ? n : -n);                   // 방의 면과 같은 식이어야 한다 (room/material.ts)
  #endif
  if (vSurf.x > 0.001) {
    vec3 nn = gl_FrontFacing ? n : -n, V = normalize(cameraPosition - vW);
    float metal = step(1.0, vSurf.x), sx = vSurf.x - metal;                 // 1을 넘으면 금속: 반사광이 겉의 색을 띤다
    float sh = mix(9.0, 240.0, vSurf.y * vSurf.y), k = sx * (0.3 + 1.5 * vSurf.y) * specCut;
    vec3 tint = mix(vec3(1.0), alb * 2.6, metal); col *= 1.0 - 0.3 * metal;
    vec3 L1 = normalize(vec3(-0.3, 3.5, -4.0) - vW), L2 = normalize(vec3(0.93, 2.44, -3.0) - vW);
    float s1 = pow(max(dot(nn, normalize(L1 + V)), 0.0), sh), s2 = pow(max(dot(nn, normalize(L2 + V)), 0.0), sh);
    float d3 = max(dot(nn, normalize(vec3(-0.34, 0.74, 0.58) + V)), 0.0), s3 = pow(d3, sh * 0.5) + 0.22 * pow(d3, sh * 0.07);
    float fr = pow(1.0 - max(dot(nn, V), 0.0), 3.0);
    col += tint * k * (s1 * vKey + 0.7 * s2 * vLampC + 0.75 * s3 * vFill) + sx * 0.3 * fr * vLight * mix(vec3(1.0), alb, mix(0.35, 1.0, metal));
  }
  col += glint * 0.45 * vLight;
  #ifdef USE_RELIEF
  col += uInkGlow * clamp(rl.g * 1.15, 0.0, 1.0);
  #endif
  col *= 1.0 + 0.2 * uHover; col += vec3(0.012) * uHover;
  gl_FragColor = vec4(col, uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const OUT_AMB = { value: new THREE.Vector3(1, 1, 1) };
/** 화면에서 늘 같은 밝기로 보이도록 방의 노출을 되돌린다 */
const glowing: [THREE.ShaderMaterial, number][] = [];
export interface ClayOpts { lit?: Lit; amb?: { value: THREE.Vector3 }; alpha?: number; glow?: number; own?: string; shade?: [number, number, number]; side?: THREE.Side;
  relief?: THREE.Texture; bump?: number; toast?: [number, number, number];
  map?: THREE.Texture;
  /** 방 안에 놓는, 비치지 않는 소품에만 쓴다 */ sun?: boolean }
export function clay(o: ClayOpts = {}): THREE.ShaderMaterial {
  const lit = o.lit ?? (o.amb ? { c: new Array<number>(12).fill(0), a: [0, 0, 0, 0] } : NO_LIT), sh = o.shade ?? [0.34, 0.48, 0.14];
  const sun = !!o.sun && !o.amb && !(o.alpha !== undefined && o.alpha < 1);
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, side: o.side ?? THREE.DoubleSide, defines: { ...(o.relief ? { USE_RELIEF: 1 } : {}), ...(o.map ? { USE_MAP: 1 } : {}), ...(sun ? { USE_SUN: 1 } : {}) },
    uniforms: {
      ...(sun ? sunU : {}),
      uMap: { value: o.map ?? null }, uRelief: { value: o.relief ?? null }, uBump: { value: o.bump ?? 0.004 }, uToast: { value: new THREE.Vector3(...(o.toast ?? [0.55, 0.4, 0.26])) }, uInkGlow: { value: new THREE.Vector3(0, 0, 0) },
      uC: RU.uC, uLc: { value: [0, 1, 2, 3].map(k => new THREE.Vector3(lit.c[k * 3], lit.c[k * 3 + 1], lit.c[k * 3 + 2])) }, uLa: { value: lit.a.slice() },
      uAmb: o.amb ?? { value: new THREE.Vector3(0, 0, 0) }, uShade: { value: new THREE.Vector3(sh[0], sh[1], sh[2]) },
      uFade: { value: 1 }, uHover: { value: 0 }, uAlpha: { value: o.alpha ?? 1 }, uGlowK: { value: 0 }
    }
  });
  if (o.alpha !== undefined && o.alpha < 1) m.transparent = true;
  if (o.glow) glowing.push([m, o.glow]);
  if (o.own) (OWNM[o.own] ||= []).push(m);
  return m;
}
export function stepClay(): void {
  const ex = Math.max(0.05, renderer.toneMappingExposure);
  const og = 1.2 + 0.5 * MIX.night; OUT_AMB.value.set(fallU.uC.value.r * 1.06 * og, fallU.uC.value.g * og, fallU.uC.value.b * 0.89 * og);
  for (const [m, k] of glowing) m.uniforms.uGlowK.value = k / ex;
}
export const unExpose = (): number => 1 / Math.max(0.05, renderer.toneMappingExposure);

export const softTex = ctex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
/** 숨겨진 동안에는 광선 검사를 건너뛴다 */
export function tap<T extends THREE.Object3D>(o: T, act: string, label: string): T {
  const cast = o.raycast;
  o.raycast = (ray, found) => (o.visible ? cast.call(o, ray, found) : false);      // false: 자식들도 건너뛴다 (three의 Raycaster)
  o.userData.season = true; return hot(o, act, label);
}
const padMat = new THREE.MeshBasicMaterial({ visible: false });
export function pad(parent: THREE.Object3D, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), padMat); m.position.set(x, y, z); m.name = 'tap_pad'; parent.add(m); return m;
}

const blobTex = ctex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.62)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });

export class Prop {
  group = new THREE.Group(); mats: THREE.ShaderMaterial[] = []; cur = 0; first = true;
  private blobs: [THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, number][] = [];
  constructor(parent: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) { this.group.position.set(x, y, z); this.group.rotation.y = ry; this.group.visible = false; parent.add(this.group); }
  mesh(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, name: string, parent: THREE.Object3D = this.group): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const m = new THREE.Mesh(geo, mat); m.name = 'Season_' + name; parent.add(m); if (!this.mats.includes(mat)) this.mats.push(mat); return m;
  }
  blob(x: number, z: number, r: number, a = 0.3, y = 0.004, sx = 1): this {
    const mat = new THREE.MeshBasicMaterial({ map: blobTex, color: 0x000000, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2 * sx, r * 2), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; m.userData.soft = true; this.group.add(m); this.blobs.push([m, a]); return this;
  }
  fade(on: boolean, dt: number, now = false): number {
    const w = on ? 1 : 0;
    this.cur = this.first || reduce || now ? w : this.cur + Math.sign(w - this.cur) * Math.min(Math.abs(w - this.cur), dt * 1.8); this.first = false;
    this.group.visible = this.cur > 0.004;
    if (this.group.visible) { for (const m of this.mats) m.uniforms.uFade.value = this.cur; for (const [b, a] of this.blobs) b.material.opacity = a * this.cur; }
    return this.cur;
  }
}
