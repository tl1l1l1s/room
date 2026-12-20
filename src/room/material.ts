import * as THREE from 'three';
import { TEX } from './props';
import { EMIT, EMITC, OWNM, RU, type NodeExtras } from './shared';

const ROOM_VS = `
attribute vec4 aAlb, aL0, aL1, aL2, aL3;
uniform vec3 uC[8];
varying vec3 vAlb, vLight, vW;
#ifdef USE_TEX
varying vec2 vUv2;
#endif
void main() {
  vec4 a = aL0 * aL0, b = aL1 * aL1, c = aL2 * aL2, d = aL3 * aL3;
  vLight = a.rgb * uC[0] + b.rgb * uC[1] + c.rgb * uC[2] + d.rgb * uC[3] + a.a * uC[4] + b.a * uC[5] + c.a * uC[6] + d.a * uC[7];
  vAlb = aAlb.rgb * aAlb.rgb;
  vec3 p = position;
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
  #ifdef USE_TEX
  vUv2 = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const ROOM_FS = `
uniform float uHover, uFade, uEmit, uAlpha; uniform vec3 uEmitC;
varying vec3 vAlb, vLight, vW;
#ifdef USE_TEX
uniform sampler2D uMap; varying vec2 vUv2;
#endif
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  if (uFade < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
  vec3 alb = vAlb;
  #ifdef USE_TEX
  alb *= texture2D(uMap, vUv2).rgb;
  #endif
  #ifdef KIND_PLASTER
  vec3 n = abs(normalize(cross(dFdx(vW), dFdy(vW))));
  vec2 q = n.x > n.z ? vW.zy : (n.y > n.z ? vW.xz : vW.xy);
  alb *= 1.0 + (vn(q * 2.3) - 0.5) * 0.07 + (vn(q * 9.0 + 7.0) - 0.5) * 0.04;
  #endif
  #ifdef KIND_WOOD
  alb *= 1.0 + (vn(vec2(vW.x * 1.6, vW.z * 34.0)) - 0.5) * 0.09;
  #endif
  vec3 col = alb * vLight + uEmitC * uEmit;
  col *= 1.0 + 0.2 * uHover; col += vec3(0.012) * uHover;
  gl_FragColor = vec4(col, uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function roomMaterial(ex: NodeExtras, own?: string): THREE.ShaderMaterial {
  const defs: Record<string, number> = {}; if (ex.tex) defs.USE_TEX = 1; if (ex.kind === 'plaster') defs.KIND_PLASTER = 1; if (ex.kind === 'wood') defs.KIND_WOOD = 1;
  const e = ex.emit ? EMITC[ex.emit] : undefined;
  const m = new THREE.ShaderMaterial({
    defines: defs, vertexShader: ROOM_VS, fragmentShader: ROOM_FS, side: THREE.DoubleSide,
    uniforms: { uC: RU.uC, uHover: { value: 0 }, uFade: { value: 1 }, uEmit: { value: 0 }, uEmitC: { value: e ? e[0] : new THREE.Color(0, 0, 0) }, uAlpha: { value: ex.glass ? 0.42 : 1 }, uMap: { value: ex.tex ? TEX[ex.tex] : null } }
  });
  if (ex.glass) { m.transparent = true; m.depthWrite = false; }
  if (ex.emit) (EMIT[ex.emit] ||= []).push(m);
  if (own) (OWNM[own] ||= []).push(m);
  return m;
}
