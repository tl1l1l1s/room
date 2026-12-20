import * as THREE from 'three';
import { QS, reduce } from '../core/env';
import { cam, onContextBack, renderer, scene, view } from '../core/stage';

interface Pipe {
  scene: THREE.WebGLRenderTarget; dof: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget;
  mDof: THREE.ShaderMaterial; mBright: THREE.ShaderMaterial; mBlur: THREE.ShaderMaterial; mOut: THREE.ShaderMaterial;
  cam: THREE.OrthographicCamera; quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  w: number; h: number; bw: number; bh: number;
}
export const fx = { on: false, amt: 1 };
let P: Pipe | null = null;

const DOF_FS = `
#define LOW_C ${(+(QS.get('lowc') ?? 0.38)).toFixed(3)}
uniform sampler2D tC, tD; uniform vec2 uPx; uniform float uNear, uFar, uFocus, uAmt; varying vec2 vUv;
float viewZ(vec2 uv) { float d = texture2D(tD, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
float coc(float z) { return smoothstep(0.1, 0.75, abs(z - uFocus) / max(z, 0.05)); }
void main() {
  vec4 c0 = texture2D(tC, vUv); float c = coc(viewZ(vUv)) * uAmt;
  if (c < 0.02) { gl_FragColor = c0; return; }
  vec4 acc = c0; float wsum = 1.0;
  int n = c < LOW_C ? 6 : 12; float fn = float(n);
  for (int i = 0; i < 12; i++) {
    if (i >= n) break;
    float fi = float(i), r = sqrt((fi + 0.5) / fn), a = fi * 2.39996323;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * c * uPx;
    float w = clamp(coc(viewZ(uv)) * uAmt / c, 0.12, 1.0);
    acc += texture2D(tC, uv) * w; wsum += w;
  }
  gl_FragColor = acc / wsum;
}`;
const BRIGHT_FS = `
uniform sampler2D tC; uniform vec2 uPx; uniform float uThr; varying vec2 vUv;
void main() {
  vec3 c = (texture2D(tC, vUv + uPx * vec2(-1, -1)).rgb + texture2D(tC, vUv + uPx * vec2(1, -1)).rgb + texture2D(tC, vUv + uPx * vec2(-1, 1)).rgb + texture2D(tC, vUv + uPx * vec2(1, 1)).rgb) * 0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(min(c, vec3(24.0)) * smoothstep(uThr, uThr * 2.6, l), 1.0);
}`;
const BLUR_FS = `
uniform sampler2D tC; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tC, vUv).rgb * 0.2270270;
  c += (texture2D(tC, vUv + uDir * 1.3846154).rgb + texture2D(tC, vUv - uDir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(tC, vUv + uDir * 3.2307692).rgb + texture2D(tC, vUv - uDir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;
const OUT_FS = `
uniform sampler2D tC, tB; uniform float uBloom, uT, uVig, uGrain; varying vec2 vUv;
void main() {
  vec4 s = texture2D(tC, vUv); vec3 c = s.rgb + texture2D(tB, vUv).rgb * uBloom;
  vec2 q = (vUv - 0.5) * 2.0; c *= 1.0 - uVig * smoothstep(0.55, 1.5, length(q));
  gl_FragColor = vec4(c, s.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT * 61.0, vec2(0.06711056, 0.00583715))));
  gl_FragColor.rgb = max(gl_FragColor.rgb + (n - 0.5) * uGrain * s.a, 0.0);
}`;

function fxInit(): void {
  if (QS.get('fx') === '0') return;
  try {
    if (!renderer.capabilities.isWebGL2 || !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) return;
    const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const samples = Math.min(4, renderer.capabilities.maxSamples || 0);
    const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples });
    sceneRT.depthTexture = new THREE.DepthTexture(4, 4); sceneRT.depthTexture.type = THREE.UnsignedIntType;
    const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const pass = (fs: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    const mDof = pass(DOF_FS, { tC: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: cam.near }, uFar: { value: cam.far }, uFocus: { value: 5 }, uAmt: { value: 1 } });
    const mBright = pass(BRIGHT_FS, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: 1 } });
    const mBlur = pass(BLUR_FS, { tC: { value: null }, uDir: { value: new THREE.Vector2() } });
    const mOut = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tC: { value: null }, tB: { value: null }, uBloom: { value: 0.3 }, uT: { value: 0 }, uVig: { value: 0.3 }, uGrain: { value: 0.02 } },
      fragmentShader: OUT_FS
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mOut); quad.frustumCulled = false;
    P = {
      scene: sceneRT, dof: new THREE.WebGLRenderTarget(4, 4, HF), a: new THREE.WebGLRenderTarget(4, 4, HF), b: new THREE.WebGLRenderTarget(4, 4, HF),
      mDof, mBright, mBlur, mOut, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad, w: 0, h: 0, bw: 0, bh: 0
    };
    fx.on = true;
  } catch (e) { console.warn(e); fx.on = false; P = null; }
}
export function fxResize(): void {
  if (!fx.on || !P) return;
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(4, v.x), h = Math.max(4, v.y);
  P.scene.setSize(w, h); P.dof.setSize(w, h);
  const bw = Math.max(2, Math.round(w / 4)), bh = Math.max(2, Math.round(h / 4)); P.a.setSize(bw, bh); P.b.setSize(bw, bh);
  P.w = w; P.h = h; P.bw = bw; P.bh = bh;
}
const _fxFocus = new THREE.Vector3(0.6, 1.8, -2.8);
let fxChecked = 0;
function drawPass(p: Pipe, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void { p.quad.material = mat; renderer.setRenderTarget(target); renderer.render(p.quad, p.cam); }
export function renderFrame(t: number, dt: number): void {
  const p = P;
  if (!fx.on || !p || !p.w) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
  renderer.setRenderTarget(p.scene); renderer.clear(); renderer.render(scene, cam);
  fx.amt += ((view.focused ? 0 : 1) - fx.amt) * Math.min(1, dt * 4);
  const u = p.mDof.uniforms; u.tC.value = p.scene.texture; u.tD.value = p.scene.depthTexture; u.uAmt.value = fx.amt;
  u.uFocus.value = cam.position.distanceTo(_fxFocus); u.uPx.value.set(p.h * 0.0042 / p.w, 0.0042);
  const blur = fx.amt > 0.004;
  if (blur) drawPass(p, p.mDof, p.dof);
  const src = blur ? p.dof.texture : p.scene.texture;
  const ex = renderer.toneMappingExposure;
  p.mBright.uniforms.tC.value = src; p.mBright.uniforms.uPx.value.set(1 / p.w, 1 / p.h); p.mBright.uniforms.uThr.value = 1.05 / ex;
  drawPass(p, p.mBright, p.a);
  for (const step of [1, 2.2]) {
    p.mBlur.uniforms.tC.value = p.a.texture; p.mBlur.uniforms.uDir.value.set(step / p.bw, 0); drawPass(p, p.mBlur, p.b);
    p.mBlur.uniforms.tC.value = p.b.texture; p.mBlur.uniforms.uDir.value.set(0, step / p.bh); drawPass(p, p.mBlur, p.a);
  }
  const o = p.mOut.uniforms; o.tC.value = src; o.tB.value = p.a.texture; o.uT.value = reduce ? 0 : Math.floor(t * 24) % 97;
  drawPass(p, p.mOut, null);
  if (fxChecked < 3 && ++fxChecked === 3) {
    const gl = renderer.getContext(); if (gl.getError() !== gl.NO_ERROR) { fx.on = false; console.warn('camera effects turned off'); }
  }
}
fxInit(); fxResize();
onContextBack.push(() => { fxChecked = 0; fxResize(); });
