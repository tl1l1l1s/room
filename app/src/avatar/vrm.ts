import { write } from '../core/preferences';
import {fitSeatHair,updateHairClearance} from './seatHair';
import {prepare,cupAt,target,focus,phoneGrip,cupGrip,cupSide,holdNow} from './comfort';
import { rhythm, phase, setupLimits, limit, armLimit } from './motion';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMSpringBoneCollider, VRMSpringBoneColliderShapeSphere, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AV_ROT, FWD, HIP_LIFT, LFT, SEAT, UP } from '../core/constants';
import { QS, flashLoad, reduce, setLoad } from '../core/env';
import { fetchBytes } from '../core/net';
import { rest, restingDecoder } from '../core/rest';
import { renderer, scene, view } from '../core/stage';
import { loadCharacter } from './character';
import { avRoot, beh, KEYS, restBehave, SCREEN, stepBehave, updateZs } from './behave';
import { chair } from '../room/props';
import { tidyHair } from './hair';
import { neckline } from './collar';
import { seatSkirt } from './skirt';
import { drapeHair } from './deskhair';
import { cue, fid, stepFidget } from './fidget';
import { standin } from './standin';
import { idbGet } from './store';
import { readModel, sealed } from './guard';
import { TUNE } from './tune';

type Side = 'left' | 'right';
interface Limb { upperArm: THREE.Object3D; lowerArm: THREE.Object3D; hand: THREE.Object3D; middle: THREE.Object3D | null; upperLeg: THREE.Object3D; lowerLeg: THREE.Object3D; foot: THREE.Object3D | null }
interface Rig {
  L1: number; L2: number; palm: Record<Side, THREE.Vector3 | null>;
  T1: number; T2: number; hips0: THREE.Vector3;
  hips: THREE.Object3D; spine: THREE.Object3D; chest: THREE.Object3D | null; head: THREE.Object3D | null; side: Record<Side, Limb>;
}
const loader = new GLTFLoader(sealed); loader.register(p => new VRMLoaderPlugin(p)); loader.setMeshoptDecoder(restingDecoder(MeshoptDecoder));
export const POSE = { desk: [0.07, 0.07] as [number, number], lap: 0.09, chin: 0.1,
  prop: { side: 'right' as Side, f: -0.08, l: 0.43, y: 0.18, lean: 0.05, bend: -0.3, palm: 0.8, lapBack: 0.08, lapIn: 0 },
  /* 윗옷 밑단보다 뒤에 두면 손목이 옷에 묻힌다 */
  nap: { hand: { left: [0.17, 0.165, 0.302], right: [0.205, 0.18, 0.284] } as Record<Side, [number, number, number]>, pole: [-0.75, 0.6, -0.25] as [number, number, number],
    yaw: { left: 0.42, right: 0.32 } as Record<Side, number>, pitch: { left: 0.24, right: 0.27 } as Record<Side, number> } };
export const avatar = {
  vrm: null as VRM | null, custom: false, cue, pose: POSE, tune: TUNE,
  shown: false,
  fresh: false,
};
let rig: Rig | null = null;
const lookObj = new THREE.Object3D(); scene.add(lookObj);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _r = new THREE.Vector3();
/* 서로의 값을 덮어쓰지 않게 ik, twist, poseVRM이 각자 따로 쓴다 */
const _id = new THREE.Vector3(), _idir = new THREE.Vector3(), _ipl = new THREE.Vector3(), _iE = new THREE.Vector3(), _it = new THREE.Vector3();
const _ta = new THREE.Vector3(), _tc = new THREE.Vector3(), _tw = new THREE.Vector3(), _tx = new THREE.Vector3(), _tq = new THREE.Quaternion();
const _S = new THREE.Vector3(), _pole = new THREE.Vector3(), _wa = new THREE.Vector3(), _wb = new THREE.Vector3(), _wc = new THREE.Vector3(), _hq = new THREE.Quaternion(), _qt = new THREE.Quaternion();

function aim(bone: THREE.Object3D, child: THREE.Object3D, dirW: THREE.Vector3): void {
  bone.parent!.getWorldQuaternion(_q).invert();
  _v.copy(dirW).normalize().applyQuaternion(_q);
  _r.copy(child.position).normalize();
  bone.quaternion.setFromUnitVectors(_r, _v);
  bone.updateMatrixWorld(true);
}
function rotW(bone: THREE.Object3D, qW: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_q);
  bone.quaternion.copy(_q).invert().multiply(qW).multiply(_q);
  bone.updateMatrixWorld(true);
}
function ik(ua: THREE.Object3D, la: THREE.Object3D, hand: THREE.Object3D, S: THREE.Vector3, H: THREE.Vector3, pole: THREE.Vector3, L1: number, L2: number): void {
  const d = _id.copy(H).sub(S); let D = d.length();
  if(D<1e-9||L1*L2<1e-12)return;
  const minD=Math.sqrt(L1*L1+L2*L2+2*L1*L2*Math.cos(145*Math.PI/180));
  if(D<minD){d.setLength(minD);D=minD;}
  const maxD = (L1 + L2) * 0.995;
  if (D > maxD) { d.setLength(maxD); D = maxD; }
  const dir = _idir.copy(d).normalize();
  const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pl = _ipl.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = _iE.copy(S).addScaledVector(dir, a).addScaledVector(pl, h);
  aim(ua, la, _it.copy(E).sub(S));
  aim(la, hand, _it.copy(S).add(d).sub(E));
}
/* 각도가 ±180도를 넘는 순간 아래팔이 튀지 않게 지난 프레임의 각도에 이어 붙인다 */
const lastTwist = new WeakMap<THREE.Object3D, number>();
function twist(bone: THREE.Object3D, axisW: THREE.Vector3, curW: THREE.Vector3, wantW: THREE.Vector3, f: number, keep = false): void {
  const a = _ta.copy(axisW).normalize();
  const c = _tc.copy(curW).addScaledVector(a, -curW.dot(a)), w = _tw.copy(wantW).addScaledVector(a, -wantW.dot(a));
  if (c.lengthSq() < 1e-6 || w.lengthSq() < 1e-6) return;
  c.normalize(); w.normalize();
  let ang = Math.acos(THREE.MathUtils.clamp(c.dot(w), -1, 1));
  if (_tx.crossVectors(c, w).dot(a) < 0) ang = -ang;
  const was = lastTwist.get(bone); if (keep && was !== undefined) ang += Math.round((was - ang) / (2 * Math.PI)) * 2 * Math.PI;
  lastTwist.set(bone, ang);
  bone.parent!.getWorldQuaternion(_q);
  const W = _tq.copy(_q).multiply(bone.quaternion);
  bone.quaternion.copy(_q.invert()).multiply(_q2.setFromAxisAngle(a, ang * f)).multiply(W);
  bone.updateMatrixWorld(true);
}
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const JOINTS: [string, number][] = [['Proximal', 0.3], ['Intermediate', 0.5], ['Distal', 0.35]];
const SIDES: Side[] = ['left', 'right'];

function setupVRM(v: VRM): void {
  setupLimits(v);
  const H = v.humanoid;
  const node = (n: string): THREE.Object3D | null => H.getNormalizedBoneNode(n as VRMHumanBoneName);
  const B = (n: string): THREE.Object3D => node(n)!;
  const wp = (n: string): THREE.Vector3 => B(n).getWorldPosition(new THREE.Vector3());
  H.resetNormalizedPose();
  v.scene.position.set(0, 0, 0); v.scene.scale.setScalar(1); v.scene.rotation.y = ((v.scene.userData.baseRotY as number) || 0) + AV_ROT; v.scene.updateMatrixWorld(true);
  const localOf = (n: string, w: THREE.Vector3): THREE.Vector3 | null => { const b = node(n); return b ? w.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()) : null; };
  /* 손가락 본이 없는 모델은 손바닥은 아래, 굽는 축은 앞으로 가정한다 */
  const handAxes = (s: Side): { palm: THREE.Vector3; curl: THREE.Vector3 } => {
    const k = s === 'left' ? 1 : -1, h = node(s + 'Hand'), a = node(s + 'IndexProximal'), b = node(s + 'LittleProximal');
    const palmW = new THREE.Vector3(0, -1, 0), curlW = FWD.clone().multiplyScalar(k);
    if (h && a && b) {
      const hp = h.getWorldPosition(new THREE.Vector3()), ia = a.getWorldPosition(new THREE.Vector3()).sub(hp), ib = b.getWorldPosition(new THREE.Vector3()).sub(hp);
      const n = new THREE.Vector3().crossVectors(ia, ib).multiplyScalar(-k), along = ia.add(ib);
      if (n.lengthSq() > 1e-10 && along.lengthSq() > 1e-10) { palmW.copy(n.normalize()); curlW.crossVectors(palmW, along.normalize()).normalize(); }
    }
    return { palm: palmW, curl: curlW };
  };
  const axes: Record<Side, { palm: THREE.Vector3; curl: THREE.Vector3 }> = { left: handAxes('left'), right: handAxes('right') };
  const palm: Record<Side, THREE.Vector3 | null> = { left: localOf('leftHand', axes.left.palm), right: localOf('rightHand', axes.right.palm) };
  SIDES.forEach(s => {
    FINGERS.forEach(f => JOINTS.forEach(([j, ang]) => {
      const n = s + f + j, ax = localOf(n, axes[s].curl);
      if (ax) B(n).quaternion.setFromAxisAngle(ax.normalize(), -ang * (f === 'Index' ? 0.7 : 1));
    }));
    const tp = s + 'ThumbProximal', ax = localOf(tp, axes[s].palm.clone().negate());
    if (ax) B(tp).quaternion.setFromAxisAngle(ax.normalize(), (s === 'left' ? 1 : -1) * 0.25);
  });
  for (const {node} of Object.values(H.normalizedHumanBones)) limit(node);
  v.scene.updateMatrixWorld(true);
  const lower = wp('leftLowerLeg').distanceTo(wp('leftFoot')), footY = Math.max(0.04, wp('leftFoot').y);
  v.scene.scale.setScalar((SEAT.y + HIP_LIFT) / (lower + footY));
  v.scene.updateMatrixWorld(true);
  SIDES.forEach(s => {
    const k = s === 'left' ? 1 : -1;
    aim(B(s + 'UpperLeg'), B(s + 'LowerLeg'), LFT.clone().multiplyScalar(k * 0.1).addScaledVector(UP, -0.03).add(FWD));
    aim(B(s + 'LowerLeg'), B(s + 'Foot'), UP.clone().negate().addScaledVector(FWD, 0.08));
  });
  const hips = wp('hips');
  v.scene.position.add(new THREE.Vector3(SEAT.x, SEAT.y + HIP_LIFT, SEAT.z).sub(hips));
  v.scene.updateMatrixWorld(true);
  const limb = (s: Side): Limb => ({ upperArm: B(s + 'UpperArm'), lowerArm: B(s + 'LowerArm'), hand: B(s + 'Hand'), middle: node(s + 'MiddleProximal'), upperLeg: B(s + 'UpperLeg'), lowerLeg: B(s + 'LowerLeg'), foot: node(s + 'Foot') });
  rig = {
    L1: wp('leftUpperArm').distanceTo(wp('leftLowerArm')),
    L2: wp('leftLowerArm').distanceTo(wp('leftHand')),
    palm,
    T1: wp('leftUpperLeg').distanceTo(wp('leftLowerLeg')), T2: wp('leftLowerLeg').distanceTo(wp('leftFoot')), hips0: B('hips').position.clone(),
    hips: B('hips'), spine: B('spine'), chest: node('chest'), head: node('head'), side: { left: limb('left'), right: limb('right') }
  };
  if (v.lookAt) v.lookAt.target = lookObj;
}
/* 방석 속으로 들어간 옷자락이 아래로 보이지 않게 의자 좌표의 다섯 면 안쪽을 잘라 낸다 */
const SEAT_BOX = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -0.56), new THREE.Plane(new THREE.Vector3(-1, 0, 0), -0.62),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.36), new THREE.Plane(new THREE.Vector3(0, 0, -1), -0.80), new THREE.Plane(new THREE.Vector3(0, 1, 0), -(SEAT.y - 0.07))];
const seatClip = SEAT_BOX.map(p => p.clone());
/** 의자의 행렬이 그대로면 다섯 면도 다시 계산하지 않는다 */
const clipAt = new Float64Array(16).fill(NaN);
function placeSeatClip(): void {
  chair.updateMatrixWorld();
  const e = chair.matrixWorld.elements; let same = true;
  for (let i = 0; i < 16; i++) if (!Object.is(e[i], clipAt[i])) { clipAt[i] = e[i]; same = false; }
  if (same) return;
  for (let i = 0; i < SEAT_BOX.length; i++) seatClip[i].copy(SEAT_BOX[i]).applyMatrix4(chair.matrixWorld);
}
/** 반투명으로 바꾸면 머리카락과 옷의 안쪽 면이 비치므로 화소를 흩어 버린다 */
export const GONE = { value: 0 };
type Hook = THREE.Material['onBeforeCompile'];
const goneHook: Hook = sh => {
  sh.uniforms.uGone = GONE;
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uGone;\nvoid main() {\n  if ( uGone > 0.0 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) < uGone ) discard;');
};
function fadeable(root: THREE.Object3D): void {
  root.traverse(o => {
    const m = (o as THREE.Mesh).material; if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) { const before = x.onBeforeCompile; x.onBeforeCompile = function (sh, r) { before.call(this, sh, r); goneHook.call(this, sh, r); }; x.needsUpdate = true; }
  });
}
function clipAtSeat(root: THREE.Object3D): void {
  renderer.localClippingEnabled = true;
  root.traverse(o => { const m = (o as THREE.Mesh).material; if (!m) return; for (const x of Array.isArray(m) ? m : [m]) { x.clippingPlanes = seatClip; x.clipIntersection = true; x.needsUpdate = true; } });
}
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _nq = new THREE.Quaternion();
const _dc = new THREE.Vector3();
let blinkT = 3, glance = 0, glanceT = 9, lookP = 0;
const LOOK_TURN = 1.3, LOOK_FOR = 4.6;
const LOOK_UP = 0.12;
const _up = new THREE.Vector3(), _pl = new THREE.Vector3(), _pp = new THREE.Vector3(), _qd = new THREE.Quaternion();
const _h = new THREE.Vector3(), _k = new THREE.Vector3(), _top = new THREE.Vector3();
const LAP_UP = 0.07;
const SIT = { back: 0.16, recline: 0.2, shin: 0.36, knees: 0.015, hand: 0.2, apart: 0.07 };
const _o = new THREE.Vector3(), _os = new THREE.Vector3(), _oq = new THREE.Quaternion();
const supports=SIDES.map(()=>({at:new THREE.Vector3(),rot:new THREE.Quaternion()}));
const legPole=new THREE.Vector3(), hipYaw=new THREE.Quaternion();
function sitEase(e: number, yaw:number, shift:number): void {
  const { hips, side, T1, T2, hips0 } = rig!, { cf, cl } = beh;
  hips.quaternion.identity();
  hips.parent!.getWorldQuaternion(_oq).invert(); hips.parent!.getWorldScale(_os);
  _o.copy(cf).multiplyScalar(-SIT.back * e + (beh.act==='blanket'?.12:beh.act==='drink'?.175:beh.act==='phone'?.079:0)).applyQuaternion(_oq).divide(_os);
  hips.position.copy(hips0).add(_o); hips.updateMatrixWorld(true);
  const a = 0.08 + (SIT.shin - 0.08) * e;
  const drop = 0.03 + T2 * (1 / Math.hypot(1, 0.08) - 1 / Math.hypot(1, a)) / T1;            // 정강이를 내민 만큼 무릎을 낮춰 발이 뜨지 않게 한다
  const splay = 0.1 + (SIT.knees - 0.1) * e, flat = Math.atan(a) - Math.atan(0.08);
  for (let i = 0; i < SIDES.length; i++) {
    const s = SIDES[i], L = side[s], k = s === 'left' ? 1 : -1;
    aim(L.upperLeg, L.lowerLeg, _o.copy(cl).multiplyScalar(k * splay).addScaledVector(UP, -drop).add(cf));
    aim(L.lowerLeg, L.foot!, _o.copy(UP).negate().addScaledVector(cf, a));
    const foot=L.foot!;
    rotW(foot, _oq.setFromAxisAngle(cl, flat));
    foot.getWorldPosition(supports[i].at);
    foot.getWorldQuaternion(supports[i].rot);
  }
  // Anchor both feet to the neutral chair pose before shifting weight.
  hips.parent!.getWorldQuaternion(_oq).invert();
  hips.position.add(_o.copy(cl).multiplyScalar(shift).applyQuaternion(_oq).divide(_os));
  rotW(hips,hipYaw.setFromAxisAngle(UP,yaw));
  limit(hips);
  for (let i=0;i<2;i++){
    const L=side[SIDES[i]], foot=L.foot!, target=supports[i];
    legPole.copy(cf).addScaledVector(cl,(i===0?1:-1)*splay).addScaledVector(UP,-drop);
    ik(L.upperLeg,L.lowerLeg,foot,L.upperLeg.getWorldPosition(_S),target.at,legPole,T1*beh.here**2*(3-2*beh.here),T2*beh.here**2*(3-2*beh.here));
    limit(L.upperLeg);limit(L.lowerLeg);
    foot.parent!.getWorldQuaternion(_oq);
    foot.quaternion.copy(_oq.invert()).multiply(target.rot);limit(foot);
  }
}
/* 긴 뒷머리가 등받이를 뚫지 않게 의자에 둥근 콜라이더를 붙인다. three-vrm은 콜라이더 반지름에 배율을 곱하지 않는다 */
const backPad = new VRMSpringBoneCollider(new VRMSpringBoneColliderShapeSphere({ radius: 0.9, offset: new THREE.Vector3(0, 1.55, -0.557 - 0.9) }));
function padHair(v: VRM): void {
  const sb = v.springBoneManager; if (!sb) return;
  if (backPad.parent !== chair) chair.add(backPad);
  const group = { name: 'chair back', colliders: [backPad] };
  for (const j of sb.joints) if (/hair/i.test(j.bone.name)) j.colliderGroups.push(group);
}
function mouthAt(out: THREE.Vector3): THREE.Vector3 {
  const v = avatar.vrm, head = v?.humanoid?.getNormalizedBoneNode('head'); if (!v || !head) return out.copy(beh.head);
  const eye = v.lookAt?.offsetFromHeadBone;
  out.set(eye?.x ?? 0, (eye?.y ?? 0.06) - 0.045, (eye?.z ?? 0.08) + 0.03);
  return head.localToWorld(out);
}
function handRest(k: number, t = 0, i = 0): THREE.Vector3 {
  const e = TUNE.sit ? 1 - beh.desk : 0, u = TUNE.upright ? beh.desk : 0;
  const h = _h.set(beh.seat.x, SEAT.y + HIP_LIFT + 0.13 + (TUNE.skirt ? LAP_UP : 0), beh.seat.z).addScaledVector(beh.cf, 0.34 - SIT.hand * e - POSE.lap * u).addScaledVector(beh.cl, k * (0.11 + SIT.apart * e));
  if (!reduce) h.y += Math.sin(3*phase(t-.145)+i)*.0015;
  return h;
}
function handKeys(k: number, t: number, i: number): THREE.Vector3 {
  const h = _k.copy(KEYS).addScaledVector(beh.ll, k * 0.22);
  if (!reduce) {
    const bx = 0.5 + 0.5 * Math.sin(phase(t)*2 + i * 2.1), bc = Math.min(1, Math.max(0, (bx - 0.16) / 0.12));
    const burst = TUNE.keys ? bc * bc * (3 - 2 * bc) : bx > 0.22 ? 1 : 0;
    h.y += Math.sin(phase(t)*22 + i * 1.7)**2 * 0.022 * burst;
    h.addScaledVector(beh.ll, Math.sin(phase(t)*4 + i * 4) * 0.035 * burst);
  }
  return h;
}
/** 스프링본을 지금 자세에서 다시 시작해 미리 가라앉힌다. 그러지 않으면 몸을 옮긴 뒤 머리카락이 몇 초 동안 끌려온다 */
function settle(v: VRM): void {
  v.update(0);
  const sb = v.springBoneManager; if (!sb) return;
  sb.reset();
  for (let i = 0; i < 120; i++) sb.update(1 / 30);
}
const restingFingers=new Map<THREE.Object3D,THREE.Quaternion>();
export function poseVRM(t: number, dt: number, night = false, winter=false): void {
  const vrm = avatar.vrm; if (!vrm || !rig) return;
  if(import.meta.env.DEV && QS.has('moment'))t=Number(QS.get('moment')) || 0;
  const jumped = stepBehave(dt, night,winter); placeSeatClip();updateHairClearance();
  const { L1, L2, palm, spine, chest, head, side } = rig, { cf, cl } = beh, desk = beh.desk, zz = beh.sleep;
  if (!reduce) { glanceT -= dt; if (glanceT < 0) { glance = LOOK_FOR - LOOK_TURN; glanceT = 10 + Math.random() * 8; } }
  if (glance > 0) glance -= dt;
  const looking = glance > 0 && beh.act === 'idle' && zz < 0.2;
  lookP = reduce ? 0 : Math.min(1, Math.max(0, lookP + (looking ? dt : -dt) / LOOK_TURN));
  const look = lookP * lookP * (3 - 2 * lookP);
  _dc.copy(view.camPos).sub(beh.head); const gYaw = THREE.MathUtils.clamp(Math.atan2(_dc.dot(cl), _dc.dot(cf)), -0.8, 0.8) * (1 - desk) * (1 - zz);
  const C=prepare(t,reduce,vrm.scene.visible);
  const holding=C.reading||C.sipping;
  if(!holding && restingFingers.size){
    for(const [node,q] of restingFingers) node.quaternion.copy(q);
    restingFingers.clear();
  }
  if(holding && !restingFingers.size){
    for(const [name,{node}] of Object.entries(vrm.humanoid.normalizedHumanBones)){
      if(/^(left|right)(Thumb|Index|Middle|Ring|Little)/.test(name)) restingFingers.set(node,node.quaternion.clone());
    }
  }
  const motion=rhythm(t,zz,desk,reduce), {breath,dip}=motion;
  stepFidget(dt, night);
  const yw = C.active?0:fid.yawn, gape=yw, cover=yw;
  const nod = reduce ? 0 : Math.sin(phase(t)*6) * 0.012 * beh.type;
  const ease = TUNE.sit ? 1 - desk : 0, lean = (C.reading?.244:C.sipping?.105:C.cozy?.165:SIT.recline) * ease;
  if (TUNE.sit) { sitEase(ease,motion.yaw,motion.shift); backPad.updateWorldMatrix(true, false); }
  const NP = POSE.nap, nap = TUNE.nap ? zz * zz * (3 - 2 * zz) : 0;
  const asym = TUNE.hands && !C.active ? (1 - desk) : 0, PR = POSE.prop, pk = PR.side === 'left' ? 1 : -1, tip = PR.lean * asym * (1 - nap);
  const upr = TUNE.upright ? desk : 0, chin = TUNE.chin ? POSE.chin * (1 - desk) * (1 - zz) * (1 - look) : 0;
  rotW(spine, _qa.setFromAxisAngle(cl, 0.03 + 0.07 * desk - POSE.desk[0] * upr + 0.115 * zz + .035*dip - lean * 0.7).premultiply(_qd.setFromAxisAngle(cf, -pk * tip)));
  spine.quaternion.premultiply(_qt.setFromAxisAngle(UP,-1.65*motion.yaw));
  limit(spine);spine.updateMatrixWorld(true);
  if (chest) rotW(chest, _qa.setFromAxisAngle(cl, 0.04 + breath + 0.05 * desk - POSE.desk[1] * upr + 0.105 * zz + .04*dip - lean * 0.3 - 0.04 * yw));
  if(chest)limit(chest);
  const neck=vrm.humanoid.getNormalizedBoneNode('neck');
  if(neck){neck.rotation.set((C.reading?.165:0)+.115*zz+.036*dip,0,.04*zz);limit(neck);}
  const sway = reduce ? 0 : Math.sin(phase(t)*2) * 0.018 * (1 - desk) * (1 - zz);
  _qc.setFromAxisAngle(UP, (C.reading||C.sipping?0:gYaw * (0.45 + 0.55 * look))+.65*motion.yaw);
  _qa.setFromAxisAngle(cl, (C.reading?.48:C.sipping?.35-.21*C.sip:C.cozy?.125:.04) - LOOK_UP * look - chin + desk * (0.1 + 0.16 * beh.type) - 0.14 * yw + nod + zz * .18 + .08*dip - .78*breath + lean * 0.85 * (1 - 0.6 * zz)); _qb.setFromAxisAngle(cf, sway * (1 - look) + zz * 0.075 + pk * tip * 0.95);
  rotW(head!, _qc.multiply(_qa).multiply(_qb));limit(head!);
  if(C.sipping && vrm.scene.visible)cupAt(head!);
  for (let i = 0; i < SIDES.length; i++) {
    const s = SIDES[i], L = side[s], k = s === 'left' ? 1 : -1;
    const hide = s === 'right' ? cover : 0;
    /* 손목은 앞을 보고 앉을 때만 돌린다. 그 밖의 자세는 모델 그대로 둔다 */
    const turnHand = !C.active && TUNE.sit && ease * (1 - hide) > 0.01 && !!L.middle;
    if (TUNE.wrist && !turnHand) { L.hand.quaternion.identity(); L.hand.updateMatrixWorld(true); }
    const shoulder=vrm.humanoid.getNormalizedBoneNode(s==='left'?'leftShoulder':'rightShoulder');
    if(shoulder){shoulder.rotation.z=k*motion.shoulder;limit(shoulder);}
    L.hand.quaternion.identity();
    const S = L.upperArm.getWorldPosition(_S);
    const Ht = handRest(k, t, i);
    const prop = s === PR.side ? asym * (1 - nap) : 0, lie = asym - prop;
    if (lie > 0.001) Ht.addScaledVector(cf, -PR.lapBack * lie).addScaledVector(cl, -k * PR.lapIn * lie);
    if (prop > 0.001) Ht.lerp(_pp.copy(beh.seat).addScaledVector(cf, PR.f).addScaledVector(cl, k * PR.l).addScaledVector(UP, PR.y), prop);
    if (nap > 0.001) { const a = NP.hand[s]; Ht.lerp(_pp.copy(beh.seat).addScaledVector(cf, a[0]).addScaledVector(cl, k * a[1]).addScaledVector(UP, a[2]), nap); }
    if (beh.type > 0.001) Ht.lerp(handKeys(k, t, i), beh.type * beh.type * (3 - 2 * beh.type));
    const pole = _pole.copy(cl).multiplyScalar(k * (0.9+motion.elbow)).addScaledVector(UP, -0.35).addScaledVector(cf, -0.5);
    /* 손이 입으로 갈 때 팔꿈치가 뒤로 넘어가지 않게 그 방향을 덜어 낸다 */
    const back = TUNE.reach ? prop * (1 - hide) : prop;
    if (back > 0.001) pole.lerp(_pl.copy(cf).multiplyScalar(-1).addScaledVector(cl, k * 0.5), back);
    if (nap > 0.001) pole.lerp(_pl.copy(cf).multiplyScalar(NP.pole[0]).addScaledVector(cl, k * NP.pole[1]).addScaledVector(UP, NP.pole[2]), nap);
    if(C.active){
      target(Ht,k,reduce?0:t);
      pole.copy(cl).multiplyScalar(k*(C.reading?1.05:.62)).addScaledVector(UP,C.reading?-.48:-.89).addScaledVector(cf,C.reading?-1.05:-.48);
    }
    if (hide > 0.001 && head) Ht.lerp(mouthAt(_up).addScaledVector(cf, 0.2).addScaledVector(UP, -0.06).addScaledVector(cl, -0.08), hide);
    pole.addScaledVector(UP,motion.elbow);
    ik(L.upperArm, L.lowerArm, L.hand, S, Ht, pole, L1, L2);
    const pm = palm[s];
    if (pm) {
      const hq = L.hand.getWorldQuaternion(_hq);
      twist(L.lowerArm, L.hand.getWorldPosition(_wa).sub(L.lowerArm.getWorldPosition(_wb)), _wc.copy(pm).applyQuaternion(hq), C.sipping?cupSide(_pl,k):C.reading?_pl.copy(cl).multiplyScalar(-k).addScaledVector(UP,.18):_pl.set(0, -1, 0).lerp(_pp.copy(cl).multiplyScalar(-k * PR.palm).addScaledVector(cf, PR.palm - 1), prop).lerp(_dc.copy(cf).negate(), hide), C.sipping ? 1 : C.reading ? .82 : 0.85, TUNE.roll && (hide > 0.001));
    }
    armLimit(L.upperArm,L.lowerArm,true);armLimit(L.lowerArm,L.hand,false);
    /* 팔뚝 방향 그대로 두면 두 손의 손가락이 서로 겹친다 */
    if (turnHand) {
      /* 돌려 둔 손목에서 다시 재면 프레임마다 떨리므로 회전을 지우고 잰다 */
      const hand = L.hand; hand.quaternion.identity(); hand.updateMatrixWorld(true);
      const d = L.middle!.getWorldPosition(_wa).sub(hand.getWorldPosition(_wb)), yaw = Math.atan2(d.dot(cl), d.dot(cf)), w = ease * (1 - hide) * (1 - prop);
      let turn = -w * yaw / (1 + w); if (Math.abs(yaw + turn) > 0.8) turn = -Math.sign(yaw) * 0.8 * w;
      rotW(hand, _qt.setFromAxisAngle(UP, turn).premultiply(_qd.setFromAxisAngle(cf, -k * PR.bend * prop * (1 - hide))));
    }
    if (nap > 0.001 && L.middle) {
      const hand = L.hand, yw = NP.yaw[s], pt = NP.pitch[s]; _nq.copy(hand.quaternion); hand.quaternion.identity(); hand.updateMatrixWorld(true);
      const d = L.middle.getWorldPosition(_wa).sub(hand.getWorldPosition(_wb)).normalize();
      const g = _wc.copy(cf).multiplyScalar(Math.cos(yw) * Math.cos(pt)).addScaledVector(cl, -k * Math.sin(yw) * Math.cos(pt)).addScaledVector(UP, -Math.sin(pt));
      rotW(hand, _qt.setFromUnitVectors(d, g)); hand.quaternion.copy(_nq.slerp(hand.quaternion, nap)); hand.updateMatrixWorld(true);
    }
    if(C.reading){phoneGrip(L.hand,k);L.hand.rotateX(-k*.30);}
    else if(C.sipping&&L.middle&&pm)cupGrip(L.hand,k,L.middle.position,pm);
    else if(C.cozy&&L.middle){
      const d=L.middle.getWorldPosition(_wa).sub(L.hand.getWorldPosition(_wb)).normalize();
      const g=_wc.copy(cf).addScaledVector(cl,-k*.39).addScaledVector(UP,-.31).normalize();
      rotW(L.hand,_qt.setFromUnitVectors(d,g));
    }
    if(C.active){
      for(const f of FINGERS)for(const [j,a] of JOINTS){
        const bone=vrm.humanoid.getNormalizedBoneNode((s+f+j) as VRMHumanBoneName);
        if(!bone)continue;
        if(C.reading){
          const curl=f==='Index' ? (k>0 ? .56 : .51) : f==='Middle' ? .81 : 1.06;
          bone.rotation.z=-k*(j==='Proximal' ? curl : j==='Intermediate' ? .14 : .06);
          if(j==='Proximal') bone.rotation.y=k*(f==='Index' ? .24 : f==='Middle' ? .1 : f==='Ring' ? -.04 : -.19);
        }else if(C.sipping){
          const bend=holdNow().fingers[FINGERS.indexOf(f)];
          bone.rotation.set(0,j==='Proximal' ? k*bend[3] : 0,-k*bend[j==='Proximal' ? 0 : j==='Intermediate' ? 1 : 2]);
        }else{
          bone.rotation.z=-k*a*.62*(f==='Index' ? .7 : 1);
        }
        limit(bone);
      }
      if(C.reading){
        const thumb=vrm.humanoid.getNormalizedBoneNode((s+'ThumbProximal') as VRMHumanBoneName);
        const base=vrm.humanoid.getNormalizedBoneNode((s+'ThumbMetacarpal') as VRMHumanBoneName);
        if(base){
          base.rotation.set(0,k*(k>0 ? .18 : -.08),-k*(k>0 ? .43 : .56));
          limit(base);
        }
        if(thumb){
          thumb.rotation.y=k*.63+.09*Math.sin(phase(reduce?0:t)*8);
          limit(thumb);
        }
      }
      if(C.sipping){
        const [x,y,z,mid,end]=holdNow().thumb;
        for(const [j,bx,by,bz] of [['ThumbMetacarpal',x,y,z],['ThumbProximal',0,mid,0],['ThumbDistal',0,end,0]] as const){
          const bone=vrm.humanoid.getNormalizedBoneNode((s+j) as VRMHumanBoneName);
          if(bone){bone.rotation.set(bx,k*by,k*bz);limit(bone);}
        }
      }
    }
    if(!holding)L.hand.rotateZ(k*motion.wrist*(1-.7*desk));
    limit(L.hand);
  }
  const em = vrm.expressionManager;
  if (em) {
    blinkT -= dt;
    let b = 0; if (blinkT < 0.15) b = Math.sin(Math.max(0, blinkT) / 0.15 * Math.PI);
    if (blinkT < 0) blinkT = 2.5 + Math.random() * 3;
    em.setValue('blink', Math.max(b, Math.min(1, zz * 1.6), 0.92 * gape));
    em.setValue('aa', 0.85 * gape);
    const smile = TUNE.smile ? 1 : 0;
    em.setValue('happy', 0.4 * smile * look); em.setValue('relaxed', (0.2 - 0.05 * look) * smile + 0.3 * zz * (1 - look));
  }
  _dc.copy(view.camPos).lerp(SCREEN, desk);
  focus(_dc);
  if (jumped) lookObj.position.copy(_dc); else lookObj.position.lerp(_dc, Math.min(1, dt * 4));
  if (head) updateZs(t, head.getWorldPosition(_top).add(_dc.set(0, 0.3, 0)));
  if (TUNE.desk) drapeHair(vrm);
  if (jumped && dt > 0) settle(vrm);
}

export async function loadVRM(src: string | ArrayBuffer | null): Promise<boolean> {
  try {
    const gltf = src === null ? await loadCharacter(loader)
      : await loader.parseAsync(typeof src === 'string' ? await fetchBytes(src) : src, '');
    const v = gltf.userData.vrm as VRM | undefined;
    if (!v) throw new Error('not vrm');
    await rest(); VRMUtils.removeUnnecessaryVertices(gltf.scene);
    await rest(); VRMUtils.combineSkeletons(gltf.scene);
    await rest();
    VRMUtils.rotateVRM0(v);
    v.scene.userData.baseRotY = v.scene.rotation.y;
    v.scene.traverse(o => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    if (TUNE.hair) { tidyHair(v); fitSeatHair(v.scene); }
    await rest(); if (TUNE.skirt) seatSkirt(v); await rest(); if (TUNE.neck) neckline(v);
    await rest();
    const late = !avatar.vrm && avatar.shown;
    if (avatar.vrm) { avatar.vrm.scene.removeFromParent(); VRMUtils.deepDispose(avatar.vrm.scene); }
    restBehave();
    avatar.vrm = v; scene.add(v.scene);
    setupVRM(v); avRoot.attach(v.scene); clipAtSeat(v.scene); fadeable(v.scene);
    if (TUNE.sit) padHair(v);
    poseVRM(0, 0); settle(v);
    if (late) avatar.fresh = true; else standin.visible = false;
    setLoad('');
    return true;
  } catch (err) {
    console.warn(err);
    if (avatar.vrm) setLoad('Could not load this file. Please check that it is a VRM file.');
    return false;
  }
}
let againOnline = false;
export async function loadDefaultVRM(): Promise<boolean> {
  if (await loadVRM(null)) return true;
  standin.visible = true; flashLoad('Could not load the avatar, so a stand-in is shown.', 8000);
  /* 연결 문제였을 수 있어 온라인이 되면 한 번 더 받는다 */
  if (!againOnline) { againOnline = true; addEventListener('online', () => { if (!avatar.vrm) void loadDefaultVRM(); }, { once: true }); }
  return false;
}
const mark = (custom: boolean): void => { write('room.avatar', custom ? 'custom' : null); };

export async function loadFirstAvatar(): Promise<void> {
  let f: ArrayBuffer | null = null; try { f = await readModel(await idbGet()); } catch {}
  mark(!!f);
  if (f) { avatar.custom = true; if (await loadVRM(f)) return; avatar.custom = false; }
  await loadDefaultVRM();
}
