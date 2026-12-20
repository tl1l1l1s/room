import * as THREE from 'three';
import { CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import { $, QS } from './env';
import { bootFail, TEXT, watchContext } from './fail';

export const stage = $('#stage');
function makeRenderer(): THREE.WebGLRenderer {
  if (QS.get('fx') !== '0') {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default' });
      if (gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: true });
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {}
  }
  return new THREE.WebGLRenderer({ antialias: true, alpha: true });
}
function rendererOrSay(): THREE.WebGLRenderer {
  try { if (QS.get('fail') === 'gl') throw new Error('test: no WebGL'); return makeRenderer(); }
  catch (e) { bootFail(TEXT.noGL); throw e; }
}
export const renderer = rendererOrSay();
export const onContextBack: (() => void)[] = [];
watchContext(renderer.domElement, () => { for (const f of onContextBack) f(); });
export const PX_CAP = Math.min(3, Math.max(0.5, +(QS.get('dpr') ?? 2) || 2));
renderer.setPixelRatio(Math.min(devicePixelRatio, PX_CAP));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.3;
stage.appendChild(renderer.domElement);
export const cssR = new CSS3DRenderer(); cssR.domElement.id = 'css3d'; document.body.insertBefore(cssR.domElement, stage);
export const cssScene = new THREE.Scene();
export const scene = new THREE.Scene();
export const FOV0 = 50;
export const cam = new THREE.PerspectiveCamera(FOV0, 1, 0.05, 100);

export interface Tween { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number; done?: () => void; dur: number; ease: (x: number) => number;  at?: number; onAt?: () => void }

export const view = {
  T0: new THREE.Vector3(-0.33, 2.25, -2.6),
  camPos: new THREE.Vector3(),
  camTgt: new THREE.Vector3(-0.33, 2.25, -2.6),
  homePos: new THREE.Vector3(),
  parallax: new THREE.Vector2(),
  tween: null as Tween | null,
  focused: false
};

export const hits: THREE.Object3D[] = [];
export function hot<T extends THREE.Object3D>(o: T, act: string, label: string): T { o.userData.act = act; o.userData.label = label; hits.push(o); return o; }
