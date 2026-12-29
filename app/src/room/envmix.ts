import * as THREE from 'three';
import { QS, reduce } from '../core/env';
import { EXPOSURE, SEASON, SLOTS, SUN, TIME, WEATHER, type Season, type Slot, type WxKind } from './envcfg';
import type { WantState } from './seoul';

const WX: readonly WxKind[] = ['overcast', 'rain', 'snow'];
interface Pal { sky: THREE.Color[]; amb: THREE.Color; win: THREE.Color; sun: THREE.Color; shadow: THREE.Color }
const lin = (hex: string): THREE.Color => new THREE.Color(hex);       // THREE.Color는 HEX를 선형 값으로 읽는다
const luma = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const four = (s: string[]): THREE.Color[] => s.length === 4 ? s.map(lin) : [lin(s[0]), lin(s[0]).lerp(lin(s[1]), 0.7), lin(s[1]).lerp(lin(s[2]), 0.4), lin(s[2])];

const CLEAR = {} as Record<Slot, Pal>;
for (const s of SLOTS) { const t = TIME[s]; CLEAR[s] = { sky: t.sky.map(lin), amb: lin(t.amb), win: lin(t.win), sun: lin(t.sun), shadow: lin(t.shadow) }; }
function derive(c: THREE.Color, kind: WxKind, dayness: number): THREE.Color {
  const r = WEATHER[kind], g = luma(c), k = r.lum[1] + (r.lum[0] - r.lum[1]) * dayness, t = lin(r.tint), tl = Math.max(1e-4, luma(t));
  const o = c.clone().lerp(new THREE.Color(g, g, g), r.desat).multiplyScalar(k), ol = luma(o);
  return o.lerp(t.multiplyScalar(ol / tl), r.tintAmt);
}
const WXPAL = {} as Record<WxKind, Record<Slot, Pal>>;
for (const kind of WX) {
  WXPAL[kind] = {} as Record<Slot, Pal>;
  for (const s of SLOTS) {
    const a = WEATHER[kind].anchors[s], c = CLEAR[s], d = TIME[s].dayness;
    WXPAL[kind][s] = a ? { sky: four(a.sky), amb: lin(a.amb), win: lin(a.win), sun: c.sun.clone(), shadow: lin(a.shadow) }
      : { sky: c.sky.map(x => derive(x, kind, d)), amb: derive(c.amb, kind, d), win: derive(c.win, kind, d), sun: c.sun.clone(), shadow: derive(c.shadow, kind, d) };
  }
}

export const ENV = {
  w: Object.fromEntries(SLOTS.map(s => [s, s === 'day' ? 1 : 0])) as Record<Slot, number>,
  cloud: 0, rain: 0, snow: 0,
  sky: [0, 1, 2, 3].map(() => new THREE.Color()),
  amb: new THREE.Color(), win: new THREE.Color(), sun: new THREE.Color(), shadow: new THREE.Color(),
  iSun: 1, iWin: 1, iAmb: 1, iMoon: 0,
  keyDir: new THREE.Vector3(0.3, 0.6, -0.7), keyColor: new THREE.Color(), keyI: 0,
  sunUp: 1, sunU: 0.5, nightness: 0, dayness: 1,
  clear: 1,
  lit: 0, ev: 0, hazeMore: 0,
  season: 'winter' as Season, leaf: 0, bloom: 0, snowCover: 0, wind: 0,
  first: true
};
const DAY_TRY = parseFloat(QS.get('dayup') ?? ''), DAY_MORE = isNaN(DAY_TRY) ? 0 : Math.max(-1, Math.min(1, DAY_TRY));   // 시험: ?dayup=-0.25
export const DAY_UP = EXPOSURE.dayUp + DAY_MORE, CLOUDY_UP = EXPOSURE.cloudyUp + DAY_MORE;
export const EV_TRIM: Record<Slot, number> = { ...EXPOSURE.trim, day: EXPOSURE.trim.day + DAY_UP, morning: EXPOSURE.trim.morning + DAY_UP };

const _a = new THREE.Color();
const rad = Math.PI / 180;
function dirOf(elDeg: number, azDeg: number, out: THREE.Vector3): THREE.Vector3 {
  const el = elDeg * rad, az = azDeg * rad;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}
const seasonOf = (month: number): Season => month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';

export function stepEnv(want: WantState, dt: number, t: number): void {
  const E = ENV, snap = E.first || reduce, f = snap ? 1 : Math.min(1, dt * 1.2);
  for (const s of SLOTS) E.w[s] += (want.slots[s] - E.w[s]) * f;
  E.cloud += (want.cloud - E.cloud) * f; E.rain += (want.rain - E.rain) * f; E.snow += (want.snow - E.snow) * f;
  E.wind += ((want.wind || 0) - E.wind) * f;
  /* 눈 > 비 > 흐림 순으로 차지하고 나머지가 맑은 날 */
  const kS = E.snow, kR = E.rain * (1 - kS), kO = Math.max(0, E.cloud - E.rain - E.snow), kC = Math.max(0, 1 - kS - kR - kO);
  const part: [Record<Slot, Pal>, number][] = [[CLEAR, kC], [WXPAL.overcast, kO], [WXPAL.rain, kR], [WXPAL.snow, kS]];
  for (const c of E.sky) c.setRGB(0, 0, 0); E.amb.setRGB(0, 0, 0); E.win.setRGB(0, 0, 0); E.sun.setRGB(0, 0, 0); E.shadow.setRGB(0, 0, 0);
  let iSun = 0, iWin = 0, iAmb = 0, lit = 0, ev = 0, day = 0, night = 0;
  for (const s of SLOTS) {
    const w = E.w[s]; if (w < 1e-5) continue; const T = TIME[s];
    for (const [P, k] of part) {
      if (k < 1e-5) continue; const p = P[s], wk = w * k;
      for (let i = 0; i < 4; i++) E.sky[i].add(_a.copy(p.sky[i]).multiplyScalar(wk));
      E.amb.add(_a.copy(p.amb).multiplyScalar(wk)); E.win.add(_a.copy(p.win).multiplyScalar(wk)); E.shadow.add(_a.copy(p.shadow).multiplyScalar(wk));
    }
    E.sun.add(_a.copy(CLEAR[s].sun).multiplyScalar(w));
    const capped = Math.min(T.I[0], WEATHER.overcast.direct) * kO + Math.min(T.I[0], WEATHER.rain.direct) * kR + Math.min(T.I[0], WEATHER.snow.direct) * kS;
    iSun += w * (T.I[0] * kC + capped);
    iWin += w * T.I[1] * (kC + kO * WEATHER.overcast.winK + kR * WEATHER.rain.winK + kS * WEATHER.snow.winK);
    iAmb += w * T.I[2] * (kC + kO * WEATHER.overcast.ambK + kR * WEATHER.rain.ambK + kS * WEATHER.snow.ambK);
    lit += w * (T.lit[0] + T.lit[1]) / 2; ev += w * (EXPOSURE.base + EV_TRIM[s]); day += w * T.dayness;
    if (s === 'night') night += w; else if (s === 'midnight') night += w; else if (s === 'dusk') night += w * 0.55; else if (s === 'dawn') night += w * 0.5;
  }
  const dayish = E.w.day + E.w.morning;
  ev += (CLOUDY_UP - DAY_UP) * kO * dayish + EXPOSURE.rain * kR + EXPOSURE.snow * kS + (CLOUDY_UP - DAY_UP) * (kR + kS) * dayish * 0.8;
  E.iWin = iWin; E.iAmb = iAmb; E.lit = lit; E.ev = ev; E.dayness = day; E.nightness = Math.min(1, night);
  E.hazeMore = kO * WEATHER.overcast.hazeMore + kR * WEATHER.rain.hazeMore + kS * WEATHER.snow.hazeMore;
  E.clear = Math.max(0, 1 - (kO * WEATHER.overcast.veil + kR * WEATHER.rain.veil + kS * WEATHER.snow.veil));
  const u = Math.min(1, Math.max(0, want.sunU)), mon = want.month, summerK = 0.5 - 0.5 * Math.cos((mon - 0.5) / 12 * 2 * Math.PI);
  const elHigh = SUN.elHigh[0] + (SUN.elHigh[1] - SUN.elHigh[0]) * summerK, up = Math.pow(Math.sin(Math.PI * u), 0.85);
  E.sunU = u; E.sunUp = up;
  const partly = Math.min(1, E.cloud * 2.2) * kC, dip = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.021 + Math.sin(t * 0.0083) * 2.1);
  E.iSun = iSun * (1 - SUN.cloudDip * partly * dip);
  E.iMoon = (E.w.night + E.w.midnight * 0.8 + E.w.dusk * 0.25) * E.clear * (0.25 + 0.75 * (1 - Math.abs(1 - 2 * (want.chuseok ? 0.5 : want.moon)))) * SUN.moonK;
  if (E.iSun * SUN.k >= E.iMoon) { dirOf(SUN.elLow + (elHigh - SUN.elLow) * up, SUN.az[0] + (SUN.az[1] - SUN.az[0]) * u, E.keyDir); E.keyColor.copy(E.sun); E.keyI = E.iSun * SUN.k; }
  else { dirOf(SUN.moonEl, SUN.moonAz, E.keyDir); E.keyColor.copy(E.sun); E.keyI = E.iMoon; }
  const qd = /^(\d{1,2})(\d{2})$/.exec(QS.get('date') ?? ''), month = qd ? +qd[1] : want.month, md = qd ? +qd[1] * 100 + +qd[2] : month * 100 + want.now.day;
  const season = seasonOf(month); E.season = season;
  const S = SEASON[season], bloomOn = season === 'spring' && md >= 325 && md <= 420 ? 1 : 0;
  const leafT = season === 'spring' && bloomOn ? 0.18 : season === 'autumn' && md > 1115 ? 0.4 : S.density, fs = snap ? 1 : Math.min(1, dt * 0.5);
  E.leaf += (leafT - E.leaf) * fs; E.bloom += (bloomOn * S.bloomAmt - E.bloom) * fs;
  const coverT = want.snow ? 1 : 0, fc = snap ? 1 : Math.min(1, dt * (coverT > E.snowCover ? 0.08 : season === 'winter' ? 0.002 : 0.02));
  E.snowCover += (coverT - E.snowCover) * fc;
  E.first = false;
}
