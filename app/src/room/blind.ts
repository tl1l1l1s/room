import { finishWindow } from './windowFinish';
import * as THREE from 'three';
import { hot, scene } from '../core/stage';
import { roomMaterial } from './material';
import { OWNM, SHOW, type RoomMesh } from './shared';
import { blindSound } from './sound';
import { cut, keep, pieces, type Piece } from './split';

/* room.glb에는 내린 모양과 끝까지 올린 모양만 있어, 메시를 살과 끈으로 나누고 모자란 살은 맨 아래 살을 복제한다.
   d: 아랫막대가 기본 위치에서 내려간 거리 (여름은 음수). */
const FLOOR_GAP = 0.012;
const T_DOWN = 0.4, T_HOLD = 0.75, T_UP = 0.5, T_SETTLE = 0.24;
let ok = false, phase = 0, clock = 0, d = 0, dFrom = 0, dMax = 1, dSummer = 0, summerMode = false;
/** 위치가 그대로면 꼭짓점을 다시 올리지 않는다 */
let placedD = NaN, placedSummer = false;
let slats: RoomMesh | null = null, ladders: RoomMesh | null = null, asmW: RoomMesh | null = null, asmS: RoomMesh | null = null;
let dyn: THREE.ShaderMaterial | null = null;
let base = new Float32Array(0), slatY: number[] = [], slatZ = 0, per = 0, tilt = 0, stackTopW = 0, stackTopS = 0, ladderLow: number[] = [], ladderY0 = 0;
const hit = new THREE.Group(), hitBody = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false })), hitCord = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hitBody.material);
let X0 = 0, X1 = 0, TOP = 0, railLowW = 0, cordX = 0, cordLowW = 0, cordLowS = 0, Z = 0;
export const blindInfo: Record<string, unknown> = {};

const wide = (p: Piece, w: number): boolean => p.size.x > w * 0.9;
export function prepBlind(sillY: number): void {
  const sb = SHOW.blind, orig = sb?.meshes[0]; if (!sb || !orig || sb.meshes.length !== 1) return;
  const ps = pieces(orig.geometry); if (!ps.length) return;
  const W = Math.max(...ps.map(p => p.size.x)), bars = ps.filter(p => wide(p, W)).sort((a, b) => b.mid.y - a.mid.y);
  const rail = bars[bars.length - 1], flat = bars.filter(p => p !== rail && p.size.y < 0.012), tilted = bars.filter(p => p !== rail && p.size.y >= 0.012);
  const thin = ps.filter(p => !wide(p, W)), pullX = Math.max(...thin.map(p => p.mid.x));
  const pull = thin.filter(p => Math.abs(p.mid.x - pullX) < 0.05), lad = thin.filter(p => !pull.includes(p));
  if (tilted.length < 2 || !flat.length || !rail || !lad.length) return;
  X0 = rail.min.x; X1 = rail.max.x; Z = rail.mid.z; TOP = Math.max(...lad.map(p => p.max.y)) + 0.06; railLowW = rail.min.y;
  cordX = pullX; cordLowW = Math.min(...pull.map(p => p.min.y)); cordLowS = cordLowW;
  const pitch = (tilted[0].mid.y - tilted[tilted.length - 1].mid.y) / (tilted.length - 1);
  stackTopW = Math.max(...flat.map(p => p.max.y));
  dMax = railLowW - (sillY + FLOOR_GAP);
  const last = tilted[tilted.length - 1], need = Math.max(0, Math.ceil((last.mid.y - (stackTopW - dMax)) / pitch) - 1);
  const all = [...tilted, ...Array.from({ length: need }, () => last)];
  const g = cut(orig.geometry, all, undefined, i => i < tilted.length ? null : new THREE.Vector3(0, -(i - tilted.length + 1) * pitch, 0));
  per = last.verts.length; if (tilted.some(p => p.verts.length !== per)) return;
  base = (g.attributes.position.array as Float32Array).slice(); slatZ = last.mid.z;
  slatY = all.map((p, i) => p.mid.y - (i < tilted.length ? 0 : (i - tilted.length + 1) * pitch));
  { let sy = 0, sz = 0; for (let i = 0; i < per; i++) { const y = base[i * 3 + 1] - slatY[0], z = base[i * 3 + 2] - tilted[0].mid.z; sy += y * z; sz += z * z; } tilt = -Math.atan(sy / sz); }
  dyn = roomMaterial({}, 'blind');
  slats = new THREE.Mesh(g, dyn); slats.name = 'trial_blind_slats'; slats.frustumCulled = false;
  const lg = cut(orig.geometry, lad); ladders = new THREE.Mesh(lg, dyn); ladders.name = 'trial_blind_ladders'; ladders.frustumCulled = false;
  { const P = lg.attributes.position.array as Float32Array, mid = (Math.min(...lad.map(p => p.min.y)) + Math.max(...lad.map(p => p.max.y))) / 2; ladderY0 = Math.min(...lad.map(p => p.min.y)); for (let i = 0; i < P.length / 3; i++) if (P[i * 3 + 1] < mid) ladderLow.push(i); }
  asmW = new THREE.Mesh(cut(orig.geometry, [...flat, rail]), orig.material); asmW.name = 'trial_blind_bottom'; asmW.visible = orig.visible; asmW.frustumCulled = false;
  keep(orig, pull); sb.meshes.push(asmW); (OWNM.blind ||= []).push(orig.material);
  scene.add(slats, ladders, asmW);
  const ss = SHOW.summer;
  let summerCord: RoomMesh | null = null;
  for (const m of ss ? [...ss.meshes] : []) {
    if (m.parent !== scene || m.material.transparent) continue;
    const qs = pieces(m.geometry), up = qs.filter(p => Math.abs(p.size.x - W) < 0.02 && Math.abs(p.mid.x - rail.mid.x) < 0.02 && Math.abs(p.mid.z - Z) < 0.03).sort((a, b) => b.mid.y - a.mid.y);
    if (up.length < 3) continue;
    const srail = up[up.length - 1], cord = qs.filter(p => !up.includes(p) && Math.abs(p.mid.x - pullX) < 0.05 && Math.abs(p.mid.z - pull[0].mid.z) < 0.05 && p.max.y > railLowW);
    asmS = new THREE.Mesh(cut(m.geometry, up), roomMaterial({ state: 'summer' }, 'blind')); asmS.name = 'trial_blind_raised'; asmS.visible = m.visible; asmS.frustumCulled = false;
    keep(m, qs.filter(p => !up.includes(p))); ss!.meshes.push(asmS); scene.add(asmS);
    dSummer = railLowW - srail.min.y; stackTopS = up[0].max.y + dSummer;
    summerCord = m;
    if (cord.length) cordLowS = Math.min(...cord.map(p => p.min.y));
    break;
  }
  hit.add(hitBody, hitCord); scene.add(hit); hot(hit, 'blind', 'Pull the blind');
  ok = true; d = 0; placedD = NaN;
  finishWindow(slats, ladders, asmW, asmS, orig, summerCord);
  place();
  Object.assign(blindInfo, { pieces: ps.length, tilted: tilted.length, flat: flat.length, ladders: lad.length, pull: pull.length, extra: need, pitch: +pitch.toFixed(4), tilt: +tilt.toFixed(3), dMax: +dMax.toFixed(3), dSummer: +dSummer.toFixed(3), summer: !!asmS });
}

const stackTop = (): number => (summerMode ? stackTopS : stackTopW) - d;
function place(): void {
  if (!slats || !ladders || !asmW) return;
  const P = slats.geometry.attributes.position.array as Float32Array, top = stackTop();
  for (let s = 0; s < slatY.length; s++) {
    const gap = slatY[s] - top, k = Math.min(1, (gap - 0.004) / 0.024), o = s * per * 3;
    if (gap <= 0.002) { for (let i = 0; i < per; i++) { P[o + i * 3] = X0; P[o + i * 3 + 1] = slatY[s]; P[o + i * 3 + 2] = slatZ; } continue; }
    if (k >= 1) { for (let i = 0; i < per * 3; i++) P[o + i] = base[o + i]; continue; }
    const a = -(1 - Math.max(0, k)) * tilt, c = Math.cos(a), sn = Math.sin(a);
    for (let i = 0; i < per; i++) { const y = base[o + i * 3 + 1] - slatY[s], z = base[o + i * 3 + 2] - slatZ; P[o + i * 3] = base[o + i * 3]; P[o + i * 3 + 1] = slatY[s] + y * c - z * sn; P[o + i * 3 + 2] = slatZ + y * sn + z * c; }
  }
  slats.geometry.attributes.position.needsUpdate = true;
  const L = ladders.geometry.attributes.position.array as Float32Array;
  for (const i of ladderLow) L[i * 3 + 1] = ladderY0 - d;
  ladders.geometry.attributes.position.needsUpdate = true;
  asmW.position.y = summerMode ? 0 : -d;
  if (asmS) asmS.position.y = summerMode ? -(d - dSummer) : 0;
}
function placeHit(): void {
  const low = railLowW - d - 0.03, high = TOP + 0.04;
  hitBody.position.set((X0 + X1) / 2, (low + high) / 2, Z + 0.02); hitBody.scale.set(X1 - X0 + 0.06, high - low, 0.12);
  const cl = (summerMode ? cordLowS : cordLowW) - 0.03;
  hitCord.position.set(cordX, (cl + high) / 2, Z + 0.05); hitCord.scale.set(0.16, high - cl, 0.12);
  hit.updateMatrixWorld(true);
}

export function pullBlind(): void {
  if (!ok || phase) return;                    // 직접 누른 동작이라 동작 줄이기가 켜져 있어도 움직인다
  const sum = (SHOW.summer?.cur ?? 0) > 0.5 && !!asmS, win = (SHOW.blind?.cur ?? 0) > 0.5; if (!sum && !win) return;
  summerMode = sum; dFrom = d = sum ? dSummer : 0; phase = 1; clock = 0; blindSound(T_DOWN, true);
}
const lerp = (a: number, b: number, x: number): number => a + (b - a) * x;
export function stepBlind(dt: number): void {
  if (!ok || !slats || !ladders || !dyn) return;
  if (!phase) summerMode = (SHOW.summer?.cur ?? 0) > 0.5 && !!asmS;
  if (phase) {
    clock += dt;
    if (phase === 1) {
      const x = Math.min(1, clock / T_DOWN); d = lerp(dFrom, dMax, x * x);
      if (x >= 1) { phase = 2; clock = 0; }
    } else if (phase === 2) {
      const b = clock < 0.26 ? Math.abs(Math.sin(Math.PI * clock / 0.13)) * (1 - clock / 0.26) : 0; d = dMax - 0.03 * b;
      if (clock >= T_HOLD) { phase = 3; clock = 0; blindSound(T_UP, false); }
    } else if (phase === 3) {
      const x = Math.min(1, clock / T_UP), e = 1 - Math.pow(1 - x, 3); d = lerp(dMax, dFrom, e);
      if (x >= 1) { phase = 4; clock = 0; }
    } else {
      const b = clock < T_SETTLE ? Math.abs(Math.sin(Math.PI * clock / (T_SETTLE / 2))) * (1 - clock / T_SETTLE) : 0; d = dFrom + 0.012 * b;
      if (clock >= T_SETTLE) { phase = 0; d = dFrom; }
    }
  } else d = hold === null ? (summerMode ? dSummer : 0) : lerp(summerMode ? dSummer : 0, dMax, hold);
  if (d !== placedD || summerMode !== placedSummer) { place(); placeHit(); placedD = d; placedSummer = summerMode; }
  const fb = SHOW.blind?.cur ?? 0, fs = summerMode && (phase || hold !== null) ? SHOW.summer?.cur ?? 0 : 0, f = Math.max(fb, fs);
  dyn.uniforms.uFade.value = f; slats.visible = ladders.visible = f > 0.004;
}
export const blindBusy = (): boolean => phase !== 0 || hold !== null;
let hold: number | null = null;
export function poseBlind(x: number | null): void { hold = x; phase = 0; }
export const blindHit = hit;
