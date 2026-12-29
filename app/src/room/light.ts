import * as THREE from 'three';
import { SEAT } from '../core/constants';
import { QS, reduce } from '../core/env';
import { beh } from '../avatar/behave';
import { renderer, scene } from '../core/stage';
import { amb as weatherSound } from './ambience';
import { blindBusy } from './blind';
import { LEVEL, LOCAL, SHADE, TIME } from './envcfg';
import { ENV, stepEnv } from './envmix';
import { setMoon, stepOutside } from './outside';
import { chime, setCalendar, updateSteam } from './props';
import { seasonShow, seasonWarm } from './season';
import { wantState, type WantState } from './seoul';
import { EMIT, EMITC, MIX, room, RU, SHOW, type MixKey } from './shared';
import { stepSunShadow, sunU } from './sunshadow';

/* Each vertex in room.glb stores how much light every source gives it; envcfg.ts and envmix.ts supply their colours and strengths.
   Direct light (sun, moon, lightning) is not baked and uses one shadow map (sunshadow.ts). */
const hemi = new THREE.HemisphereLight('#f2efe8', '#8a7460', 1); scene.add(hemi);
const lumOf = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const WIN_LUM = lumOf(new THREE.Color(TIME.day.win)), AMB_LUM = lumOf(new THREE.Color(TIME.day.amb)), _hw = new THREE.Color(), _ha = new THREE.Color();
const hue = (c: THREE.Color, to: number, out: THREE.Color): THREE.Color => out.copy(c).multiplyScalar(to / Math.max(1e-4, lumOf(c)));
const key = new THREE.DirectionalLight('#ffe9cc', 1); key.position.set(-3.5, 6, -6); key.target.position.set(SEAT.x, 2, SEAT.z); scene.add(key, key.target);
export const lampAv = new THREE.PointLight(LOCAL.lamp, 0, 7, 1.6); lampAv.position.set(0.9, 2.41, -2.96); scene.add(lampAv);
const screenAv = new THREE.PointLight(LOCAL.screen, 0, 2.6, 1.4); screenAv.position.set(-0.05, 2.0, -2.75); scene.add(screenAv);
const AV_GAIN = 2.2;                                        // 구운 방의 밝기에 아바타를 맞추는 값
const SUN_REF = 0.42;                                       // 구운 빛의 단위로 본 기준 밝기. SUN.k는 이 값의 배수다
const LAMP = new THREE.Color(LOCAL.lamp), HEATER = new THREE.Color(LOCAL.heater), INDIRECT = new THREE.Color(LOCAL.indirect), SCREEN = new THREE.Color(LOCAL.screen), FLASH = new THREE.Color(LOCAL.flash);

export const now = { want: wantState() as WantState, lampOn: null as boolean | null, lampUser: null as boolean | null };
export function setLamp(on: boolean): void { now.lampUser = on; }

const _ca = new THREE.Color(), _cb = new THREE.Color(), _tint = new THREE.Color(), _dir = new THREE.Vector3(), _v3 = new THREE.Vector3();
const FLASH_DIR = new THREE.Vector3(0.14, 0.5, -0.85).normalize();
const GROUND = new THREE.Color('#a08a72'), FRAME_BG = new THREE.Color('#1a1918');

let wasAway = false, bodyBg = -1;
export function applyState(dt: number, t: number): void {
  const want = now.want = wantState();
  const dark = want.night + want.sunset;
  now.lampOn = now.lampUser ?? (dark > 0.5 || want.cloud > 0.5);
  const tgt: Record<MixKey, number> = {
    day: want.day * (1 - want.cloud), cloudy: want.day * want.cloud, sunset: want.sunset * (1 - want.cloud), sunsetCloudy: want.sunset * want.cloud, night: want.night,
    lamp: now.lampOn ? 1 : 0, string: dark > 0.5 ? 1 : 0, heater: want.winter, rain: want.rain, snow: want.snow
  };
  const f = MIX.first || reduce ? 1 : Math.min(1, dt * 1.6), fl = MIX.first || reduce ? 1 : Math.min(1, dt * 9);
  for (const k of Object.keys(tgt) as MixKey[]) MIX[k] += (tgt[k] - MIX[k]) * (k === 'lamp' ? fl : f);
  if (MIX.first) ENV.first = true;
  MIX.first = false;
  const day = want.dom === 'day', odd = want.now.days % 2 === 1, cold = !!want.cold, wet = !!(want.rain || want.snow);
  const iced = day && !cold && !want.winter;
  const away = beh.act === 'away';
  const jump = away !== wasAway; wasAway = away;           // the visit's behaviour is known a frame after the room, so the jacket appears at once instead of fading
  const on: Record<string, boolean> = { cup_icedtea: iced && !odd, cup_americano: iced && odd, cup_tea: !iced && !cold, cup_choco: cold, dessert_cake: day, dessert_cookies: !day, wet, rain: !!want.rain, snow: !!want.snow, cold: cold && !away, away, winter: !!want.winter, summer: !!want.summer && !want.holiday, xmas: want.holiday === 'xmas', halloween: want.holiday === 'halloween', newyear: want.holiday === 'newyear', cherry: want.holiday === 'cherry', sill_rose: want.sill === 'rose', sill_tulip: want.sill === 'tulip', sill_plant: want.sill === 'plant' };
  seasonShow(on, want);
  on.blind = !on.summer;
  for (const k in SHOW) {
    const s = SHOW[k], w = on[k] ? 1 : 0; s.cur = s.first || reduce || (jump && (k === 'away' || k === 'cold')) ? w : s.cur + Math.sign(w - s.cur) * Math.min(Math.abs(w - s.cur), dt * 1.8); s.first = false;
    for (const m of s.meshes) { m.visible = s.cur > 0.004 && !(beh.act==='blanket' && m.name==='g32_G_chair_cold'); m.material.uniforms.uFade.value = s.cur; }
  }
  const sm = SHOW.summer ? SHOW.summer.cur : 0;
  if (sm > 0.004 && !reduce) { const a = 0.03 + Math.min(1, want.wind || 0) * 0.07; chime.rotation.z = Math.sin(t * 1.15) * a; chime.rotation.x = Math.sin(t * 0.83 + 1.3) * a * 0.6; }
  else chime.rotation.set(0, 0, 0);
  setCalendar(want.now);
  stepEnv(want, dt, t); setMoon(want.moon, want.chuseok);
  const E = ENV, INFO = room.info, ex = Math.pow(2, E.ev); renderer.toneMappingExposure = ex;
  const zap = weatherSound.flash, dayk = E.dayness, night = E.nightness;
  stepOutside(t, dt, ex, zap);
  const kc = _tint.copy(E.keyColor).multiplyScalar(E.keyI); _dir.copy(E.keyDir);
  if (zap > 0.001) { const g = zap * LOCAL.flashK * 1.6; if (g > E.keyI) _dir.copy(FLASH_DIR); kc.add(_ca.copy(FLASH).multiplyScalar(g)); }
  const keyOn = Math.max(kc.r, kc.g, kc.b) > 0.004;
  const moving = blindBusy() || Object.values(SHOW).some(s => s.cur > 0.004 && s.cur < 0.996);
  stepSunShadow(key, _dir, keyOn, t, moving); sunU.uSunC.value.set(kc.r, kc.g, kc.b).multiplyScalar(SUN_REF);
  hemi.color.copy(hue(E.amb, AMB_LUM, _ha)).lerp(hue(E.win, WIN_LUM, _hw), 0.35); hemi.groundColor.copy(E.shadow).lerp(GROUND, 0.45 * dayk);
  const avAmb = 0.03 + 0.97 * Math.pow(E.iAmb, 1.6), soft = 0.3 * E.iWin * Math.max(0, 1 - E.iSun);
  key.color.copy(E.keyColor).multiplyScalar(E.keyI * 0.48).add(_ca.copy(E.win).multiplyScalar(soft)).add(_cb.copy(FLASH).multiplyScalar(zap * 0.9));
  const kI = Math.max(key.color.r, key.color.g, key.color.b, 1e-4); key.color.multiplyScalar(1 / kI);
  if (!INFO) { hemi.intensity = avAmb * AV_GAIN; key.intensity = kI * AV_GAIN; return; }
  const S = INFO.scale, B = INFO.base, R = INFO.rig.day, C = RU.uC.value;
  C[0].set(0, 0, 0); C[1].set(0, 0, 0);
  /* 팔레트의 색에는 그 시간대의 밝기까지 담겨 있어, 색조만 쓰고 세기는 한 번만 곱한다. 둘 다 곱하면 밤이 두 번 어두워진다 */
  hue(E.win, WIN_LUM, _hw); hue(E.amb, AMB_LUM, _ha);
  C[2].set(_hw.r, _hw.g, _hw.b).multiplyScalar(E.iWin * LEVEL.room * R.win / B.win * S[2]);
  C[3].set(_ha.r, _ha.g, _ha.b).multiplyScalar(E.iAmb * LEVEL.room * R.fill / B.fill * S[3]).add(_v3.set(E.sun.r, E.sun.g, E.sun.b).multiplyScalar(E.iSun * LEVEL.bounce * LEVEL.room * R.fill / B.fill * S[3]));
  const lampK = LOCAL.lampK[1] + (LOCAL.lampK[0] - LOCAL.lampK[1]) * dayk, scrK = LOCAL.screenK[1] + (LOCAL.screenK[0] - LOCAL.screenK[1]) * dayk;
  C[4].set(LAMP.r, LAMP.g, LAMP.b).multiplyScalar(MIX.lamp * S[4] * lampK); C[5].set(INDIRECT.r, INDIRECT.g, INDIRECT.b).multiplyScalar(MIX.string * S[5] * LOCAL.indirectK);
  C[6].set(HEATER.r, HEATER.g, HEATER.b).multiplyScalar(MIX.heater * S[6] * LOCAL.heaterK); C[7].set(SCREEN.r, SCREEN.g, SCREEN.b).multiplyScalar(S[7] * scrK);
  if (zap > 0.001) {
    const g = zap * LOCAL.flashK * LEVEL.room * 0.45 * R.win / B.win * S[2];
    C[2].add(_v3.set(FLASH.r, FLASH.g, FLASH.b).multiplyScalar(g)); C[3].add(_v3.set(FLASH.r, FLASH.g, FLASH.b).multiplyScalar(zap * 0.1 * LEVEL.room * R.fill / B.fill * S[3]));
  }
  const sl = Math.max(1e-4, 0.2126 * E.shadow.r + 0.7152 * E.shadow.g + 0.0722 * E.shadow.b);
  RU.uShade.value.set(E.shadow.r / sl, E.shadow.g / sl, E.shadow.b / sl); RU.uShadeK.value = SHADE.tint;
  roomLook(C, Math.min(1, MIX.sunset + MIX.night));
  hemi.intensity = avAmb * AV_GAIN / ex * (1 + 0.2 * MIX.string * night) * (1 + zap * 0.8); key.intensity = kI * AV_GAIN / ex;
  lampAv.intensity = MIX.lamp * 2.2 * AV_GAIN / ex * (0.3 + 0.7 * (1 - dayk));
  screenAv.intensity = 0.9 * AV_GAIN / ex * (0.25 + 0.75 * (1 - dayk));
  const glowOf: Record<string, number> = { lamp: MIX.lamp, string: MIX.string, heater: MIX.heater, panel: 1, ac: 1 };
  for (const k in EMIT) for (const m of EMIT[k]) m.uniforms.uEmit.value = glowOf[k] * EMITC[k][1];
  const steamOn = Math.max(SHOW.cup_tea ? SHOW.cup_tea.cur : 0, SHOW.cup_choco ? SHOW.cup_choco.cur : 0, seasonWarm());
  _tint.setRGB(1, 0.97, 0.92).multiplyScalar(Math.min(1.7, 0.75 + dayk * 0.6 + MIX.lamp * 0.6) / ex);
  updateSteam(t, steamOn, _tint);
  const bg = _ca.copy(FRAME_BG).lerp(_cb.copy(hemi.color), 0.07 + dayk * 0.06).getHex();
  if (bg !== bodyBg) { bodyBg = bg; document.body.style.backgroundColor = '#' + _ca.getHexString(); }
}

// 순서: 창, 실내 확산광, 스탠드, 간접등, 난로, 화면 반사광.
const roomLooks = {
  AB: [[1.95,1.68,2.36],[2.39,2.13,2.12],[.95,1,1.04],[1.63,1.57,1.65],[.72,.81,.91],[.94,.96,1]],
  A: [[1.45,1.31,1.21],[2.75,2.48,2.25],[.86,.89,.91],[1.37,1.31,1.28],[.68,.76,.85],[.94,.96,.99]],
  B: [[2.05,1.75,2.62],[1.79,1.56,1.85],[1.03,1.06,1.10],[1.75,1.68,1.78],[.76,.86,.97],[.94,.95,1]],
  C: [[1.14,1.25,1.33],[1.52,1.33,1.10],[1.12,1.21,1.34],[3.10,2.82,2.48],[.85,.95,1.08],[1,1,1]],
} as const;
function roomLook(light: THREE.Vector3[], weight: number) {
  const name = QS.get('roomLight') ?? 'AB';
  if (name !== 'AB' && name !== 'A' && name !== 'B' && name !== 'C') return;
  const gains = roomLooks[name];
  for (let i=0; i<gains.length; i++) {
    const v=light[i+2], [r,g,b]=gains[i];
    v.x*=1+(r-1)*weight;
    v.y*=1+(g-1)*weight;
    v.z*=1+(b-1)*weight;
  }
  RU.uShadeK.value *= 1-weight*({AB:.60,A:.76,B:.32,C:.57}[name]);
}
