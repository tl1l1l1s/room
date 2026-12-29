import { QS } from '../core/env';
import { timed } from '../core/net';
import { SLOTS, type Slot } from './envcfg';

/* Weather data by Open-Meteo.com (CC BY 4.0).
   Test options, after ? or as words after # (core/env.ts): time (dawn, morning, day, afternoon, sunset, dusk, night, midnight or 0-24),
   weather (clear, cloudy, rain, snow, thunder), temp (degrees C), month (1-12), sill (rose, tulip, plant),
   holiday (xmas, halloween, newyear, cherry, chuseok, none), moon (0 new, 0.5 full), wind (m/s), dayup (EV). */
export const SEOUL = { lat: 37.5665, lon: 126.978 };
export type Weather = 'clear' | 'cloudy' | 'rain' | 'snow';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type Holiday = '' | 'xmas' | 'halloween' | 'newyear' | 'cherry';
export type Sill = 'rose' | 'tulip' | 'plant';
export interface SeoulNow { h: number; mon: number; day: number; wd: number; doy: number; days: number }
export interface TimeWeights { day: number; sunset: number; night: number }
export interface WantState extends TimeWeights {
  dom: TimeOfDay; weather: Weather; cloud: number; rain: number; snow: number; cold: number; winter: number; summer: number; sill: Sill;
  holiday: Holiday;
  /** moon: 0 삭, 0.5 보름 */
  chuseok: number; moon: number;
  thunder: number; wind: number; h: number;
  slots: Record<Slot, number>; sunU: number;
  month: number; temp: number | null; now: SeoulNow; sr: number; ss: number;
}

export const WX = { code: null as number | null, temp: null as number | null, wind: null as number | null, gust: null as number | null, sunrise: null as number | null, sunset: null as number | null, live: false };

export function seoulNow(ms = Date.now()): SeoulNow {
  const d = new Date(ms + 9 * 3600e3);                      // 한국은 서머타임이 없어 UTC+9로 계산한다
  const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  return { h: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600, mon: d.getUTCMonth(), day: d.getUTCDate(), wd: d.getUTCDay(), doy, days: Math.floor(d.getTime() / 864e5) };
}
/** 서울 시각(시간 단위). 날씨 자료를 받지 못했을 때 쓴다 */
export function sunTimes(doy: number): [number, number] {
  const g = 2 * Math.PI / 365 * (doy - 1), r = Math.PI / 180;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(SEOUL.lat * r) * Math.cos(dec)) - Math.tan(SEOUL.lat * r) * Math.tan(dec)) / r;
  return [(720 - 4 * (SEOUL.lon + ha) - eq + 540) / 60, (720 - 4 * (SEOUL.lon - ha) - eq + 540) / 60];
}
const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function slotWeights(h: number, sr: number, ss: number): Record<Slot, number> {
  const SR = sr * 60, SS = ss * 60, mid = (SR + SS) / 2, m = (((h * 60) % 1440) + 1440) % 1440;
  const keys: [number, Slot][] = [
    [60, 'midnight'], [210, 'midnight'], [Math.max(225, SR - 90), 'night'], [SR - 35, 'dawn'], [SR + 5, 'dawn'], [SR + 45, 'morning'], [SR + 120, 'morning'],
    [Math.min(SR + 210, mid - 20), 'day'], [Math.max(SS - 150, mid + 20), 'day'], [SS - 45, 'sunset'], [SS + 5, 'sunset'], [SS + 30, 'dusk'], [SS + 52, 'dusk'], [SS + 95, 'night'], [Math.max(SS + 110, 1395), 'night']
  ];
  for (let i = 1; i < keys.length; i++) keys[i][0] = Math.max(keys[i][0], keys[i - 1][0] + 1);
  const all: [number, Slot][] = [[keys[keys.length - 1][0] - 1440, keys[keys.length - 1][1]], ...keys, [keys[0][0] + 1440, keys[0][1]]];
  const out = {} as Record<Slot, number>; for (const k of SLOTS) out[k] = 0;
  for (let i = 0; i + 1 < all.length; i++) {
    const [a, sa] = all[i], [b, sb] = all[i + 1]; if (m < a || m > b) continue;
    const t = sstep(a, b, m); out[sa] += 1 - t; out[sb] += t; break;
  }
  return out;
}
/** WMO weather code -> what the room shows */
export function weatherOf(code: number | null): Weather {
  if (code == null) return 'clear';
  if (code <= 2) return 'clear';
  if (code === 3 || code === 45 || code === 48) return 'cloudy';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}
/** WMO 95(뇌우), 96·99(우박을 동반한 뇌우) */
export const isThunder = (code: number | null): boolean => code === 95 || code === 96 || code === 99;
/** 풍속(또는 돌풍의 0.65배) 5 m/s부터 들리고 13 m/s에서 가장 크다 */
export function windLevel(speed: number | null, gust: number | null): number {
  const v = Math.max(speed ?? 0, (gust ?? 0) * 0.65);
  return Math.min(1, Math.max(0, (v - 5) / 8));
}
/** 한국천문연구원 달력자료 기준 (월*100+일). 표에 없는 해에는 추석 보름달을 띄우지 않는다 */
const CHUSEOK: Record<number, number> = { 2027: 915, 2028: 1003 };
/** 2000년 1월 6일의 삭에서 평균 삭망월로 센 근삿값 (하루 안팎 어긋날 수 있다) */
export const moonPhase = (days: number): number => { const p = ((days - 10962.76) / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
const WEATHERS: readonly Weather[] = ['clear', 'cloudy', 'rain', 'snow'];
/* 매 프레임 불리므로 입력이 그대로면 앞의 결과를 돌려준다. 돌려받은 쪽은 읽기만 해야 한다 */
const WANT_Q = ['time', 'weather', 'temp', 'date', 'month', 'wind', 'sill', 'holiday', 'moon'] as const;
const wantQ: (string | null)[] = WANT_Q.map(() => null), wantWx: (number | null)[] = [null, null, null, null, null, null];
let wantSec = NaN, wantMemo: WantState | null = null;
export function wantState(): WantState {
  const ms = Date.now(), sec = Math.floor(ms / 1000);
  let same = wantMemo !== null && sec === wantSec && WX.code === wantWx[0] && WX.temp === wantWx[1] && WX.wind === wantWx[2] && WX.gust === wantWx[3] && WX.sunrise === wantWx[4] && WX.sunset === wantWx[5];
  for (let i = 0; i < WANT_Q.length; i++) { const v = QS.get(WANT_Q[i]); if (v !== wantQ[i]) { wantQ[i] = v; same = false; } }
  if (same) return wantMemo!;
  wantSec = sec; wantWx[0] = WX.code; wantWx[1] = WX.temp; wantWx[2] = WX.wind; wantWx[3] = WX.gust; wantWx[4] = WX.sunrise; wantWx[5] = WX.sunset;
  return wantMemo = makeWant(ms);
}
function makeWant(ms: number): WantState {
  const now = seoulNow(ms), qt = QS.get('time'), qw = QS.get('weather'), qc = QS.get('temp');
  const qdate = /^(\d{1,2})(\d{2})$/.exec(QS.get('date') ?? ''), qmon = parseInt(QS.get('month') ?? '', 10);
  const tryDoy = qdate ? Math.floor((Date.UTC(2027, +qdate[1] - 1, +qdate[2]) - Date.UTC(2027, 0, 0)) / 864e5) : qmon >= 1 && qmon <= 12 ? Math.floor((Date.UTC(2027, qmon - 1, 15) - Date.UTC(2027, 0, 0)) / 864e5) : null;
  const [sr0, ss0] = sunTimes(tryDoy ?? now.doy), sr = tryDoy !== null ? sr0 : WX.sunrise ?? sr0, ss = tryDoy !== null ? ss0 : WX.sunset ?? ss0;
  const NAMED: Record<string, number> = { dawn: sr - 0.25, morning: sr + 1.4, day: 13, afternoon: ss - 2.1, sunset: ss - 0.3, dusk: ss + 0.68, night: 21.5, midnight: 2 };
  const h = qt !== null && qt in NAMED ? NAMED[qt] : qt !== null && !isNaN(parseFloat(qt)) ? ((parseFloat(qt) % 24) + 24) % 24 : now.h;
  const slots = slotWeights(h, sr, ss), tw: TimeWeights = { day: slots.day + slots.morning + 0.3 * slots.dawn, sunset: slots.sunset, night: slots.dusk + slots.night + slots.midnight + 0.7 * slots.dawn };
  const sunU = (h - sr) / (ss - sr);
  const forced = qw === 'thunder' || WEATHERS.includes(qw as Weather);
  const weather: Weather = qw === 'thunder' ? 'rain' : forced ? (qw as Weather) : weatherOf(WX.code);
  const thunder = forced ? qw === 'thunder' : isThunder(WX.code);
  const qv = parseFloat(QS.get('wind') ?? ''), wind = windLevel(isNaN(qv) ? WX.wind : qv, isNaN(qv) ? WX.gust : null);
  const temp = qc !== null && !isNaN(parseFloat(qc)) ? parseFloat(qc) : WX.temp;
  const dom: TimeOfDay = tw.night >= tw.day && tw.night >= tw.sunset ? 'night' : (tw.sunset >= tw.day ? 'sunset' : 'day');
  const qm = parseInt(QS.get('month') ?? '', 10), month = qm >= 1 && qm <= 12 ? qm : now.mon + 1;
  const winter = month === 12 || month <= 2;
  /* 기온을 모르면 겨울에는 추운 날로 본다 (season/plan.ts의 frost와 같은 기준) */
  const cold = temp != null ? temp <= 5 : winter;
  const summer = month >= 6 && month <= 8;
  const qsill = QS.get('sill'); const sill: Sill = qsill === 'rose' || qsill === 'tulip' || qsill === 'plant' ? qsill : month >= 3 && month <= 5 ? 'tulip' : summer ? 'plant' : 'rose';
  const qh = QS.get('holiday'), md = (now.mon + 1) * 100 + now.day;
  const holiday: Holiday = qh === 'xmas' || qh === 'halloween' || qh === 'newyear' || qh === 'cherry' ? qh : qh === 'none' || qh === 'chuseok' ? '' : md >= 1218 && md <= 1225 ? 'xmas' : md >= 1024 && md <= 1031 ? 'halloween' : md >= 101 && md <= 107 ? 'newyear' : md >= 401 && md <= 407 ? 'cherry' : '';
  const yr = new Date(now.days * 864e5).getUTCFullYear(), cs = CHUSEOK[yr];
  const chuseok = qh === 'chuseok' || (!qh && cs !== undefined && Math.abs(now.days - Date.UTC(yr, Math.floor(cs / 100) - 1, cs % 100) / 864e5) <= 1);
  const qmoon = parseFloat(QS.get('moon') ?? ''), moon = qmoon >= 0 && qmoon <= 1 ? qmoon : moonPhase(now.days - 9 / 24 + now.h / 24);
  const cloud = weather === 'clear' ? (WX.code === 2 && !qw ? 0.35 : 0) : 1;
  return { ...tw, dom, weather, cloud, rain: +(weather === 'rain'), snow: +(weather === 'snow'), cold: +cold, winter: +winter, summer: +summer, sill, holiday, chuseok: +chuseok, moon, thunder: +thunder, wind, h, slots, sunU, month, temp, now, sr, ss };
}
let wxTried = 0, wxRetried = false;
export async function fetchWeather(): Promise<void> {
  wxTried = Date.now();
  try {
    const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + SEOUL.lat + '&longitude=' + SEOUL.lon + '&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m&wind_speed_unit=ms&daily=sunrise,sunset&timezone=Asia%2FSeoul&forecast_days=1';
    type Wx = { current?: { weather_code?: unknown; temperature_2m?: unknown; wind_speed_10m?: unknown; wind_gusts_10m?: unknown }; daily?: { sunrise?: unknown[]; sunset?: unknown[] } };
    const j = await timed(12000, async signal => {
      const r = await fetch(u, signal ? { signal } : undefined); if (!r.ok) throw new Error('weather ' + r.status);
      return await r.json() as Wx;
    });
    const hm = (s: unknown): number | null => { const m = /T(\d\d):(\d\d)/.exec(String(s)); return m ? +m[1] + +m[2] / 60 : null; };
    if (typeof j?.current?.weather_code === 'number') WX.code = j.current.weather_code;
    if (typeof j?.current?.temperature_2m === 'number') WX.temp = j.current.temperature_2m;
    WX.wind = typeof j?.current?.wind_speed_10m === 'number' ? j.current.wind_speed_10m : null; WX.gust = typeof j?.current?.wind_gusts_10m === 'number' ? j.current.wind_gusts_10m : null;
    WX.sunrise = hm(j?.daily?.sunrise?.[0]); WX.sunset = hm(j?.daily?.sunset?.[0]); WX.live = true;
  } catch { WX.live = false; }
  if (!WX.live && !wxRetried && navigator.onLine !== false) { wxRetried = true; setTimeout(() => { void fetchWeather(); }, 20000); }
}
/* 가려진 탭에서는 15분 타이머가 늦어지므로 돌아왔을 때 바로 다시 받는다 */
addEventListener('online', () => { if (!WX.live || Date.now() - wxTried > 5 * 60e3) void fetchWeather(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - wxTried > 15 * 60e3) void fetchWeather(); });
