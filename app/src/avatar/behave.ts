import * as THREE from 'three';
import { AV_YAW, HIP_LIFT, LAP_AT, LAP_YAW, SEAT, UP } from '../core/constants';
import { ctex } from '../core/canvas';
import { QS, reduce } from '../core/env';
import { scene, view } from '../core/stage';
import { chair } from '../room/props';
import { TUNE } from './tune';

/* 방문마다 한 가지 행동을 골라 새로 고칠 때까지 유지한다. 시험: ?act=idle|type|watch|sleep|away.
   동작 줄이기가 켜져 있으면 idle로 둔다. */
export type Act = 'idle' | 'type' | 'watch' | 'sleep' | 'away' | 'phone' | 'blanket' | 'drink';
const ACTS: readonly Act[] = ['idle', 'type', 'watch', 'sleep', 'away','phone','blanket','drink'];

export const avRoot = new THREE.Group(); scene.add(avRoot);
const F0 = new THREE.Vector3(Math.sin(AV_YAW), 0, -Math.cos(AV_YAW));
const PIV = new THREE.Vector3(SEAT.x, 0, SEAT.z).addScaledVector(F0, -0.1);
const LF = new THREE.Vector3(Math.sin(LAP_YAW), 0, -Math.cos(LAP_YAW)), LL = new THREE.Vector3().crossVectors(UP, LF);
const DESK_AT = LAP_AT.clone().addScaledVector(LF, -(+(QS.get('back') ?? 0.88)));
const SLIDE = { type: 1, watch: 0.82 };
/** 제자리에서 돌면 등받이가 책상 상판과 겹치므로 물러난다 */
const AWAY_BACK = 0.34;
export const KEYS = LAP_AT.clone().addScaledVector(LF, -(+(QS.get('keyd') ?? 0.14))).add(new THREE.Vector3(0, +(QS.get('keyh') ?? 0.13), 0));
export const SCREEN = LAP_AT.clone().add(new THREE.Vector3(0, 0.36, 0));

export const beh = {
  act: 'idle' as Act, yaw: AV_YAW, slide: 0, back: 0,
  type: 0, desk: 0, sleep: 0, here: 1,
  cf: F0.clone(), cl: new THREE.Vector3().crossVectors(UP, F0), seat: SEAT.clone(), head: SEAT.clone().add(new THREE.Vector3(0, 1.58, 0)),
  ll: LL
};
const forced = (): Act | null => { const q = QS.get('act') as Act | null; return q && ACTS.includes(q) ? q : null; };
let visit: Act | null = null;
export function pickVisit(night: boolean, winter:boolean, roll=Math.random()): Act {
  const bag: Act[] = ['idle', 'idle', 'idle', 'type', 'type', 'type', 'watch', 'watch', 'sleep', 'away', 'drink', 'phone', ...(winter ? ['blanket'] as Act[] : []), ...(night ? ['sleep', 'sleep'] as Act[] : [])];
  return bag[Math.floor(roll * bag.length)];
}
let snap = true;
const placed = [NaN, NaN, NaN, NaN];
function place(): void {
  const { cf, cl, seat, head } = beh;
  cf.set(Math.sin(beh.yaw), 0, -Math.cos(beh.yaw)); cl.crossVectors(UP, cf);
  const px = PIV.x + (DESK_AT.x - PIV.x) * beh.slide, pz = PIV.z + (DESK_AT.z - PIV.z) * beh.slide + AWAY_BACK * beh.back;
  seat.set(px + cf.x * 0.1, SEAT.y, pz + cf.z * 0.1); head.copy(seat); head.y += 1.58;
  chair.position.set(seat.x, 0, seat.z); chair.rotation.y = Math.PI - beh.yaw;
  avRoot.position.set(px, SEAT.y + HIP_LIFT, pz); avRoot.rotation.y = AV_YAW - beh.yaw;
  const s = beh.here * beh.here * (3 - 2 * beh.here), sc = Math.max(0.0001, s); avRoot.scale.setScalar(sc); avRoot.visible = beh.here > 0.01;
  /* 움직인 프레임에만 전체 행렬을 갱신한다. three-vrm이 머리카락 끝 마디의 길이를 잴 때 이 값을 읽는다 */
  if (px !== placed[0] || pz !== placed[1] || beh.yaw !== placed[2] || sc !== placed[3]) { placed[0] = px; placed[1] = pz; placed[2] = beh.yaw; placed[3] = sc; avRoot.updateMatrixWorld(true); }
}
export function restBehave(): void {
  beh.yaw = AV_YAW; beh.slide = 0; beh.back = 0; beh.type = beh.desk = beh.sleep = 0; beh.here = 1; snap = true; place();
}
const near = (cur: number, to: number, k: number): number => cur + (to - cur) * k;
/** true: 굴러가는 모습 없이 바로 놓았다. 호출한 쪽이 스프링본을 다시 가라앉혀야 한다 */
export function stepBehave(dt: number, night: boolean, winter:boolean): boolean {
  if (!visit && dt > 0) { visit = reduce ? 'idle' : pickVisit(night,winter); snap = true; }   // dt 0 호출에서는 밤낮을 아직 모른다
  const want = forced() ?? visit ?? 'idle';
  beh.act = !TUNE.stay && view.focused && want !== 'away' ? 'idle' : want;
  const a = beh.act, atDesk = a === 'type' || a === 'watch', now = reduce || snap;
  const k = now ? 1 : Math.min(1, dt * 2.4), kq = now ? 1 : Math.min(1, dt * 4.5);
  const yawTo = atDesk ? LAP_YAW : a === 'away' ? AV_YAW + 0.5 : AV_YAW, slideTo = a === 'type' ? SLIDE.type : a === 'watch' ? SLIDE.watch : 0;
  const backTo = a === 'away' ? 1 : 0;
  const gone = beh.here < 0.02, settled = Math.abs(beh.yaw - yawTo) < 0.06 && Math.abs(beh.slide - slideTo) < 0.08 && Math.abs(beh.back - backTo) < 0.08;
  if (a !== 'away' || gone || now) { beh.yaw = near(beh.yaw, yawTo, k); beh.slide = near(beh.slide, slideTo, k); beh.back = near(beh.back, backTo, k); }
  beh.here = Math.min(1, Math.max(0, beh.here + (a === 'away' ? -1 : settled || beh.here > 0.02 ? 1 : 0) * (now ? 1 : dt * 3.2)));
  const arrived = Math.abs(beh.slide - slideTo) < 0.15 && Math.abs(beh.yaw - yawTo) < 0.12;
  beh.type = near(beh.type, a === 'type' && arrived ? 1 : 0, kq);
  beh.desk = near(beh.desk, atDesk ? 1 : 0, k);
  beh.sleep = near(beh.sleep, a === 'sleep' ? 1 : 0, now ? 1 : Math.min(1, dt * 1.2));
  const jumped = snap; snap = false; place(); return jumped;
}

const zTex = ctex(64, 64, g => {
  g.clearRect(0, 0, 64, 64);
  g.font = '700 50px "Pretendard Variable", Pretendard, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(70,62,88,.55)'; g.strokeText('z', 32, 30); g.fillStyle = '#f4ecdf'; g.fillText('z', 32, 30);
});
const zs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })); s.visible = false; s.renderOrder = 5; scene.add(s); return s; });
export function updateZs(t: number, headTop: THREE.Vector3): void {
  zs.forEach((s, i) => {
    const on = beh.sleep > 0.6 && beh.here > 0.9; if (!on) { s.visible = false; return; }
    const p = reduce ? 0.25 + i * 0.25 : (t * 0.28 + i / 3) % 1;
    s.visible = true; s.position.copy(headTop).addScaledVector(beh.cl, -0.16 - p * 0.2 + Math.sin(p * 9 + i) * 0.03); s.position.y += 0.08 + p * 0.62;
    s.scale.setScalar(0.11 + p * 0.13); s.material.opacity = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.92;
  });
}
