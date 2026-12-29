import { requireGraphics } from './graphics';
import * as THREE from 'three';
import { CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import { $, QS } from './env';
import { watchContext } from './fail';

export const stage = $('#stage');
export const renderer = new THREE.WebGLRenderer(requireGraphics());
/** three가 자원을 다시 올린 뒤에 불린다 */
export const onContextBack: (() => void)[] = [];
watchContext(renderer.domElement, () => { for (const f of onContextBack) f(); });
/* 시험: ?dpr=1.5 또는 #dpr15 */
export const PX_CAP = Math.min(3, Math.max(0.5, +(QS.get('dpr') ?? 2) || 2));
renderer.setPixelRatio(Math.min(devicePixelRatio, PX_CAP));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.3;
stage.appendChild(renderer.domElement);
/* the screen content is real page content, drawn under the WebGL canvas and seen through a transparent plane */
export const cssR = new CSS3DRenderer(); cssR.domElement.id = 'css3d'; document.body.insertBefore(cssR.domElement, stage);
export const cssScene = new THREE.Scene();
export const scene = new THREE.Scene();
export const FOV0 = 50;
export const cam = new THREE.PerspectiveCamera(FOV0, 1, 0.05, 100);

export interface Tween { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number; done?: () => void; dur: number; ease: (x: number) => number; at?: number; onAt?: () => void }

export const view = {
  T0: new THREE.Vector3(-0.33, 2.25, -2.6),
  camPos: new THREE.Vector3(),
  camTgt: new THREE.Vector3(-0.33, 2.25, -2.6),
  homePos: new THREE.Vector3(),
  parallax: new THREE.Vector2(),
  tween: null as Tween | null,
  sized: false,
  focused: false,
  toMac: false                                           // 맥북을 누른 순간부터 닫을 때까지 true. focused는 카메라가 다 돌아온 뒤에 꺼진다
};

export const hits: THREE.Object3D[] = [];
export function hot<T extends THREE.Object3D>(o: T, act: string, label: string): T { o.userData.act = act; o.userData.label = label; hits.push(o); return o; }
