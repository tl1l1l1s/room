import * as THREE from 'three';
import { canvasOf } from '../core/canvas';
import { SEAT } from '../core/constants';
import { QS, reduce } from '../core/env';
import { beh } from '../avatar/behave';
import { renderer, scene } from '../core/stage';
import { amb as weatherSound } from './ambience';
import { fx } from './fx';
import { dropMat, drops, drawSky, fallU, hazeMat, LOOKS, rainFx, SKY_H, SKY_W, SKYC, skyMat, skyTex, snowFx, type Look, type LookMix } from './outside';
import { chime, setCalendar, updateSteam } from './props';
import { wantState, type WantState } from './seoul';
import { EMIT, EMITC, MIX, room, RU, SHOW, type MixKey, type Rig } from './shared';

const hemi = new THREE.HemisphereLight('#f2efe8', '#8a7460', 1); scene.add(hemi);
const key = new THREE.DirectionalLight('#ffe9cc', 1); key.position.set(-3.5, 6, -6); key.target.position.set(SEAT.x, 2, SEAT.z); scene.add(key, key.target);
export const lampAv = new THREE.PointLight('#ffbf85', 0, 7, 1.6); lampAv.position.set(0.9, 2.41, -2.96); scene.add(lampAv);
const AVL: Record<Look, [string, string, number, string, number]> = {
  day: ['#f4efe6', '#a08a72', 1.0, '#ffe6c4', 1.15], cloudy: ['#e4e6ea', '#8f8a86', 0.95, '#e4e6ea', 0.35], sunset: ['#d9b3a6', '#7a6470', 0.8, '#ff9a5e', 0.85],
  sunsetCloudy: ['#b9aeb4', '#6f6872', 0.75, '#c9b4b0', 0.3], night: ['#7482b8', '#3a3a58', 0.42, '#8ea0e8', 0.12]
};
const AV_GAIN = 2.2;
const DAY_TRY = parseFloat(QS.get('dayup') ?? ''), DAY_MORE = isNaN(DAY_TRY) ? 0 : Math.max(-1, Math.min(1, DAY_TRY));
const DAY_UP = 0.8 + DAY_MORE, CLOUDY_UP = 0.55 + DAY_MORE, AV_DAY = 0.06;
const EV_TRIM: Record<Look, number> = { day: 0 + DAY_UP, cloudy: -0.12 + CLOUDY_UP, sunset: -0.22, sunsetCloudy: -0.2, night: -0.22 };
const SNOW_SKY = 0.2;
const FLASH_K = 1.3;
const LAMP_K = 0.5, STRING_K = 0.7;

export const now = { want: wantState() as WantState, lampOn: null as boolean | null, lampUser: null as boolean | null };
export function setLamp(on: boolean): void { now.lampUser = on; }

const _ca = new THREE.Color(), _cb = new THREE.Color(), _cc = new THREE.Color();
const _v3 = new THREE.Vector3(), _tint = new THREE.Color();
function rigOf(k: Look): Rig {
  const R = room.info!.rig;
  if (k !== 'sunsetCloudy') return R[k];
  const mix = (a: number[], b: number[], f: number) => a.map((v, i) => v + (b[i] - v) * f);
  return { sun: 0, sun_c: [1, 1, 1], win: 75, win_c: mix(R.sunset.win_c, R.cloudy.win_c, 0.6), fill: 190, fill_c: mix(R.sunset.fill_c, R.cloudy.fill_c, 0.6), exposure: 0.68 };
}
let skyKey = '', skyBright = 0.9;

let wasAway = false;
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
  MIX.first = false;
  const day = want.dom === 'day', odd = want.now.days % 2 === 1, cold = !!want.cold, wet = !!(want.rain || want.snow);
  const away = beh.act === 'away';
  const jump = away !== wasAway; wasAway = away;
  const on: Record<string, boolean> = { cup_icedtea: day && !cold && !odd, cup_americano: day && !cold && odd, cup_tea: !day && !cold, cup_choco: cold, dessert_cake: day, dessert_cookies: !day, wet, rain: !!want.rain, snow: !!want.snow, cold: cold && !away, away, winter: !!want.winter, summer: !!want.summer && !want.holiday, xmas: want.holiday === 'xmas', halloween: want.holiday === 'halloween', newyear: want.holiday === 'newyear', cherry: want.holiday === 'cherry', sill_rose: want.sill === 'rose', sill_tulip: want.sill === 'tulip', sill_plant: want.sill === 'plant' };
  on.blind = !on.summer;
  for (const k in SHOW) {
    const s = SHOW[k], w = on[k] ? 1 : 0; s.cur = s.first || reduce || (jump && (k === 'away' || k === 'cold')) ? w : s.cur + Math.sign(w - s.cur) * Math.min(Math.abs(w - s.cur), dt * 1.8); s.first = false;
    for (const m of s.meshes) { m.visible = s.cur > 0.004; m.material.uniforms.uFade.value = s.cur; }
  }
  const sm = SHOW.summer ? SHOW.summer.cur : 0;
  if (sm > 0.004 && !reduce) { const a = 0.03 + Math.min(1, want.wind || 0) * 0.07; chime.rotation.z = Math.sin(t * 1.15) * a; chime.rotation.x = Math.sin(t * 0.83 + 1.3) * a * 0.6; }
  else chime.rotation.set(0, 0, 0);
  setCalendar(want.now);
  const mix = {} as LookMix; let hz = 0; for (const k of LOOKS) { mix[k] = MIX[k]; hz += MIX[k] * SKYC[k][3]; }
  const sk = LOOKS.map(k => Math.round(MIX[k] * 60)).join(',') + ';' + Math.round(want.moon * 48) + ';' + want.chuseok + ';' + Math.round(want.cloud * 10);
  if (sk !== skyKey) { skyKey = sk; skyBright = drawSky(canvasOf(skyTex).getContext('2d')!, SKY_W, SKY_H, mix, { moon: want.moon, big: want.chuseok, clear: 1 - want.cloud }); skyTex.needsUpdate = true; }
  if (!fx.on) hz *= 0.16;
  const skyKeep = Math.pow(2, -(DAY_UP * MIX.day + CLOUDY_UP * MIX.cloudy));
  hz *= skyKeep; hazeMat.color.setRGB(hz, hz, hz * 1.03);
  _tint.setRGB(0.8, 0.84, 0.9).multiplyScalar((0.25 + skyBright) * skyKeep);
  fallU.uC.value.copy(_tint); fallU.uPx.value = renderer.domElement.height * 1.1;
  skyMat.color.setScalar(skyKeep * (1 - SNOW_SKY * MIX.snow * (MIX.day + MIX.cloudy)));
  const rainDay = MIX.day + MIX.cloudy;
  fallU.uKr.value = 0.8 + 2.3 * rainDay + 0.7 * MIX.sunset;
  fallU.uK.value = 1.45 + 1.5 * (MIX.day + MIX.cloudy);
  rainFx.material.uniforms.uA.value = MIX.rain * (0.62 + 0.38 * Math.min(1, rainDay)); rainFx.visible = MIX.rain > 0.01; snowFx.material.uniforms.uA.value = MIX.snow; snowFx.visible = MIX.snow > 0.01;
  dropMat.opacity = MIX.rain * 0.9; dropMat.color.copy(_tint).multiplyScalar(0.9); drops.visible = MIX.rain > 0.01;
  const skyC = _ca.setRGB(0, 0, 0), gnd = _cb.setRGB(0, 0, 0), kc = key.color.setRGB(0, 0, 0); let amb = 0, kI = 0, ev = 0;
  for (const k of LOOKS) { const a = AVL[k], w = MIX[k]; if (!w) continue; skyC.add(_cc.set(a[0]).multiplyScalar(w)); gnd.add(_cc.set(a[1]).multiplyScalar(w)); kc.add(_cc.set(a[3]).multiplyScalar(w)); amb += a[2] * w; kI += a[4] * w; }
  hemi.color.copy(skyC); hemi.groundColor.copy(gnd);
  const INFO = room.info;
  if (!INFO) { hemi.intensity = amb * AV_GAIN; key.intensity = kI * AV_GAIN; return; }
  const S = INFO.scale, B = INFO.base, C = RU.uC.value;
  for (let i = 0; i < 4; i++) C[i].set(0, 0, 0);
  for (const k of LOOKS) {
    const w = MIX[k]; if (!w) continue; const r = rigOf(k); ev += w * (r.exposure + EV_TRIM[k]);
    if (k === 'day') C[0].add(_v3.fromArray(r.sun_c).multiplyScalar(w * r.sun / B.sunDay * S[0]));
    if (k === 'sunset') C[1].add(_v3.fromArray(r.sun_c).multiplyScalar(w * r.sun / B.sunSet * S[1]));
    C[2].add(_v3.fromArray(r.win_c).multiplyScalar(w * r.win / B.win * S[2]));
    C[3].add(_v3.fromArray(r.fill_c).multiplyScalar(w * r.fill / B.fill * S[3]));
  }
  C[4].fromArray(INFO.lightc.lamp).multiplyScalar(MIX.lamp * S[4] * LAMP_K * (1 - 0.3 * (MIX.day + MIX.cloudy))); C[5].fromArray(INFO.lightc.string).multiplyScalar(MIX.string * S[5] * STRING_K);
  C[6].fromArray(INFO.lightc.heater).multiplyScalar(MIX.heater * S[6]); C[7].fromArray(INFO.lightc.screen).multiplyScalar(S[7]);
  const ex = Math.pow(2, ev); renderer.toneMappingExposure = ex;
  const zap = weatherSound.flash;
  if (zap > 0.001) {
    const rd = INFO.rig.day, g = zap * Math.pow(2, rd.exposure) / ex;
    C[2].add(_v3.set(0.8, 0.87, 1).multiplyScalar(g * FLASH_K * rd.win / B.win * S[2])); C[3].add(_v3.set(0.8, 0.87, 1).multiplyScalar(g * FLASH_K * 0.35 * rd.fill / B.fill * S[3]));
    hazeMat.color.addScalar(zap * 0.3);
  }
  const avDay = 1 + AV_DAY * (MIX.day + MIX.cloudy);
  hemi.intensity = amb * AV_GAIN / ex * avDay * (1 + 0.25 * MIX.string * (MIX.night + MIX.sunset)) * (1 + zap * 1.2); key.intensity = kI * AV_GAIN / ex * avDay; lampAv.intensity = MIX.lamp * 2.2 * AV_GAIN / ex * (0.35 + 0.65 * (MIX.night + MIX.sunset * 0.6));
  const glowOf: Record<string, number> = { lamp: MIX.lamp, string: MIX.string, heater: MIX.heater, panel: 1, ac: 1 };
  for (const k in EMIT) for (const m of EMIT[k]) m.uniforms.uEmit.value = glowOf[k] * EMITC[k][1];
  const steamOn = Math.max(SHOW.cup_tea ? SHOW.cup_tea.cur : 0, SHOW.cup_choco ? SHOW.cup_choco.cur : 0);
  _tint.setRGB(1, 0.97, 0.92).multiplyScalar(Math.min(1.7, 0.75 + (MIX.day + MIX.cloudy) * 0.6 + MIX.sunset * 0.4 + MIX.lamp * 0.6) / ex);
  updateSteam(t, steamOn, _tint);
  document.body.style.backgroundColor = '#' + _ca.set('#1a1918').lerp(_cb.copy(hemi.color), 0.07 + (MIX.day + MIX.cloudy) * 0.06).getHexString();
}
