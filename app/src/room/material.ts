import { accessoryShader } from "./finishShader";
import { furnitureGLSL } from './furniture';
import * as THREE from 'three';
import { TEX } from './props';
import { SHADE } from './envcfg';
import { GLOW_A } from './fx';
import { EMIT, EMITC, OWNM, RU, type NodeExtras } from './shared';
import { SUN_GLSL, sunU } from './sunshadow';

const LAMP_VARYING = `
#ifdef LAMP_FINISH
varying vec3 vFinish;
#endif
`;
const ROOM_VS = `
${LAMP_VARYING}
#ifdef LAMP_FINISH
attribute vec3 aSurf;
#endif
attribute vec4 aAlb, aL0, aL1, aL2, aL3;
#ifdef COLLECTIBLE
attribute float aFinishId;
varying vec4 vPiece;
#endif
#ifdef FURNITURE
attribute float aPart;
varying vec4 vFurniture;
#endif
uniform vec3 uC[8]; uniform vec3 uShade; uniform float uShadeK;
varying vec3 vAlb, vLight, vW, vN; varying float vShade;
#ifdef USE_TEX
varying vec2 vUv2;
#endif
void main() {
  vec4 a = aL0 * aL0, b = aL1 * aL1, c = aL2 * aL2, d = aL3 * aL3;
  vec3 keyL = a.rgb * uC[0] + b.rgb * uC[1] + c.rgb * uC[2] + a.a * uC[4] + b.a * uC[5] + c.a * uC[6] + d.a * uC[7], fill = d.rgb * uC[3];
  float fl = dot(fill, vec3(0.2126, 0.7152, 0.0722)), kl = dot(keyL, vec3(0.2126, 0.7152, 0.0722));
  vShade = 1.0 - smoothstep(0.25, 1.3, kl / max(fl, 0.0001));
  vLight = keyL + mix(fill, uShade * fl * 0.94, uShadeK * vShade);
  vAlb = aAlb.rgb * aAlb.rgb;
  #ifdef COLLECTIBLE
  vPiece=vec4(position,aFinishId);
  #endif
  #ifdef LAMP_FINISH
  vFinish = vec3(aSurf.xy, aAlb.a);
  #endif
  vec3 p = position;
  #ifdef FURNITURE
  vFurniture = vec4(p,aPart);
  #endif
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  #ifdef USE_TEX
  vUv2 = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const ROOM_FS = `
${LAMP_VARYING}
uniform float uHover, uFade, uEmit, uAlpha, uSat, uDesat, uGlowA; uniform vec3 uEmitC;
varying vec3 vAlb, vLight, vW, vN; varying float vShade;
${SUN_GLSL}
#ifdef USE_TEX
uniform sampler2D uMap; varying vec2 vUv2;
#endif
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
${furnitureGLSL}
${accessoryShader}
void main() {
  #ifdef FADE
  if (uFade < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
  #endif
  vec3 alb = vAlb;
  #ifdef FURNITURE
  alb = finishSurface(alb);
  #endif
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
  alb = mix(vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), alb, uSat);
  vec3 nn = normalize(vN); if (!gl_FrontFacing) nn = -nn;
  float sv = sunVis(vW, nn);
  vec3 col = alb * (vLight + uSunC * sv);
  #ifdef COLLECTIBLE
  col=accessory(col,vLight+uSunC*sv,nn);
  #endif
  float shade = vShade * (1.0 - sv);
  col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), uDesat * shade);
  #ifdef LAMP_FINISH
  vec3 eye = normalize(cameraPosition - vW);
  vec3 softbox = normalize(vec3(-0.56,0.85,0.52));
  float facing = max(0.0, dot(nn, softbox));
  float gloss = pow(max(0.0, dot(nn,normalize(eye+softbox))), mix(14.,105.,vFinish.y));
  float edge = pow(1.0 - clamp(dot(nn,eye),0.0,1.0), 3.0);
  vec3 reflected = mix(vec3(1.), vec3(1.,.71,.36), step(.9,vFinish.x));
  col *= .92 + .77*facing;
  col += vLight * reflected * vFinish.x * (.84*gloss + .15*edge);
  col += uEmitC * (uEmit / ${EMITC.lamp[1].toFixed(5)}) * vFinish.z * mix(alb,vec3(1.),.08);
  #else
  col += uEmitC * uEmit;
  #endif
  float bloom = uEmit;
  #ifdef LAMP_FINISH
  bloom *= 0.22 * vFinish.z;
  #endif
  col *= 1.0 + 0.2 * uHover; col += vec3(0.012) * uHover;
  gl_FragColor = vec4(col, mix(uAlpha, min(uAlpha, uGlowA), smoothstep(1.0, 2.5, bloom)));     // 스스로 빛나는 것만 블룸이 번지게 표시한다 (room/fx.ts)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function roomMaterial(ex: NodeExtras, own?: string, lampPart = false): THREE.ShaderMaterial {
  const defs: Record<string, number> = {}; if (ex.tex) defs.USE_TEX = 1; if (ex.kind === 'plaster') defs.KIND_PLASTER = 1; if (ex.kind === 'wood') defs.KIND_WOOD = 1;
  if (lampPart) defs.LAMP_FINISH = 1;
  /* 사라졌다 나타나는 소품에만 discard를 넣는다 */
  if (ex.state || own === 'blind') defs.FADE = 1;
  const emit = lampPart ? 'lamp' : ex.emit;
  const e = emit ? EMITC[emit] : undefined;
  const wide = !ex.state && !ex.emit && !ex.tex && !(ex.slot ?? '').startsWith('G_doll') && ex.slot !== 'G_cup';
  const m = new THREE.ShaderMaterial({
    defines: defs, vertexShader: ROOM_VS, fragmentShader: ROOM_FS, side: THREE.DoubleSide,
    uniforms: { ...sunU, uC: RU.uC, uShade: RU.uShade, uShadeK: RU.uShadeK, uSat: { value: wide ? SHADE.wideSat : 1 }, uDesat: { value: SHADE.desat }, uGlowA: GLOW_A, uHover: { value: 0 }, uFade: { value: 1 }, uEmit: { value: 0 }, uEmitC: { value: e ? e[0] : new THREE.Color(0, 0, 0) }, uAlpha: { value: ex.glass ? 0.42 : 1 }, uMap: { value: ex.tex ? TEX[ex.tex] : null } }
  });
  if (ex.glass) { m.transparent = true; m.depthWrite = false; }
  if (emit) (EMIT[emit] ||= []).push(m);
  if (own) (OWNM[own] ||= []).push(m);
  return m;
}
