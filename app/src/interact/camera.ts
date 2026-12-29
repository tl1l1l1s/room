import * as THREE from 'three';
import { avatar, GONE } from '../avatar/vrm';
import { STAND, standin } from '../avatar/standin';
import { HEAD_AT } from '../core/constants';
import { QS, reduce } from '../core/env';
import { cam, cssR, FOV0, PX_CAP, renderer, scene, stage, view, type Tween } from '../core/stage';
import { fxResize } from '../room/fx';
import { scr } from '../room/props';

const T0_Y = 2.25;
const OFF = new THREE.Vector3(0.96, 1.22, 4.18);
const FRAME_A = 2 / 3;
const PHONE_PAD = +(QS.get('pad') ?? 0.12), PHONE_DROP = +(QS.get('drop') ?? 0.62);

/** 같은 크기로 다시 맞춰도 캔버스가 비워지고 새로 잡히므로 건너뛴다 */
let sizedW = -1, sizedH = -1, sizedPr = -1;
export function resize(): void {
  const w = stage.clientWidth, h = stage.clientHeight;
  /* 크기가 0일 때 계산하면 카메라 값이 NaN이 되어 three가 오류를 낸다. 크기가 생기면 ResizeObserver가 다시 부른다 */
  if (!(w >= 1 && h >= 1)) { view.sized = false; return; }
  view.sized = true;
  const pr = Math.min(devicePixelRatio, PX_CAP), fresh = w !== sizedW || h !== sizedH || pr !== sizedPr; sizedW = w; sizedH = h; sizedPr = pr;
  if (fresh) {
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
  }
  // 2:3보다 넓은 틀은 2:3 구도를 그대로 쓰고 좌우만 더 보여 준다
  const a = w / h, ae = Math.min(a, FRAME_A), wide = ae < 0.8 ? 0.8 / ae : 1, n = Math.min(1, Math.max(0, (0.8 - ae) / 0.36)), k = Math.sqrt(wide);
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV0 / 2)) * wide / k * (1 + PHONE_PAD * n)));
  if (Math.abs(cam.fov - fov) > 1e-3) cam.fov = fov;
  cam.aspect = a; cam.updateProjectionMatrix();
  view.T0.y = T0_Y - PHONE_DROP * n;
  view.homePos.copy(view.T0).addScaledVector(OFF, k);
  if (!view.focused && !view.tween) { view.camPos.copy(view.homePos); view.camTgt.copy(view.T0); }
  if (view.focused && !view.tween) { const [p, t] = focusPose(); view.camPos.copy(p); view.camTgt.copy(t); }
  if (fresh) { cssR.setSize(w, h); fxResize(); }
}
new ResizeObserver(resize).observe(stage);
/* 배율이 다른 모니터로 옮기면 틀의 크기는 그대로라 따로 지켜본다 */
(function watchRatio(): void {
  try { matchMedia('(resolution: ' + devicePixelRatio + 'dppx)').addEventListener('change', () => { resize(); watchRatio(); }, { once: true }); } catch { }
})();

function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const B = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return x => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (B(x1, x2, t) < x) lo = t; else hi = t; } return B(y1, y2, t); };
}
export const easeIn = bezier(0.13, 0.99, 0, 1);
export const easeOut = (x: number): number => x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2;
export function flyTo(pos: THREE.Vector3, tgt: THREE.Vector3, done?: () => void, dur = 0.9, ease: Tween['ease'] = easeOut, onAt?: () => void, at = 0.9): void {
  if (reduce) { view.camPos.copy(pos); view.camTgt.copy(tgt); onAt?.(); done?.(); return; }
  view.tween = { p0: view.camPos.clone(), t0: view.camTgt.clone(), p1: pos.clone(), t1: tgt.clone(), k: 0, done, dur, ease, at, onAt };
}
export function updateCam(dt: number): void {
  const tw = view.tween;
  if (tw) {
    tw.k = Math.min(1, tw.k + dt / tw.dur);
    const e = tw.ease(tw.k);
    view.camPos.lerpVectors(tw.p0, tw.p1, e); view.camTgt.lerpVectors(tw.t0, tw.t1, e);
    if (tw.onAt && e >= (tw.at ?? 1)) { const f = tw.onAt; tw.onAt = undefined; f(); }
    if (tw.k >= 1) { const d = tw.done; view.tween = null; d?.(); }
  }
  cam.position.copy(view.camPos);
  if (!view.focused && !view.tween) { cam.position.x += view.parallax.x * 0.5; cam.position.y -= view.parallax.y * 0.3; }
  cam.lookAt(view.camTgt);
  /* 화면으로 다가갈 때 아바타가 시야를 가리지 않게 숨긴다 */
  const hide = view.toMac || cam.position.distanceTo(HEAD_AT) < 1.25;
  if (avatar.fresh) { avatar.fresh = false; if (!hide && !reduce) { gone = 1; late = true; } }
  if (hide) late = false;
  gone = reduce ? +hide : Math.min(1, Math.max(0, gone + (hide ? dt : -dt) / (late ? LATE_S : GONE_S)));
  if (gone <= 0) late = false;
  GONE.value = gone; STAND.value = late ? gone : 1;
  standin.visible = avatar.vrm ? late : !hide; if (avatar.vrm) avatar.vrm.scene.visible = gone < 0.999;
}
const LATE_S = 0.7;
let late = false;
const GONE_S = 0.14;
let gone = 0;
export const COMPACT_BELOW = 520;
const narrow = (): boolean => stage.clientWidth < COMPACT_BELOW;
export function focusFill(): number { return narrow() ? 0.92 : Math.min(0.8, Math.max(0.76, 846 / Math.max(1, stage.clientWidth))); }
export function focusPose(): [THREE.Vector3, THREE.Vector3] {
  scene.updateMatrixWorld();
  const c = scr.getWorldPosition(new THREE.Vector3()), n = scr.getWorldDirection(new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0), th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const tilt = narrow() ? 0.07 : 0.16;
  const dir = n.clone().applyAxisAngle(up, narrow() ? 0 : tilt).addScaledVector(up, tilt).normalize();   // 비스듬히 보면 가까운 쪽이 커져 틀 밖으로 잘린다
  const tgt = c.clone().addScaledVector(up, narrow() ? -0.02 : -0.08);
  const D = Math.max(0.42 / th, 0.55 / (th * cam.aspect * focusFill()));
  return [tgt.clone().addScaledVector(dir, D), tgt];
}
