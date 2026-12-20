import { $, QS } from '../core/env';
import { timed } from '../core/net';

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
  chuseok: number; moon: number;
  thunder: number; wind: number; h: number;
  month: number; temp: number | null; now: SeoulNow; sr: number; ss: number;
}

export const WX = { code: null as number | null, temp: null as number | null, wind: null as number | null, gust: null as number | null, sunrise: null as number | null, sunset: null as number | null, live: false };

export function seoulNow(): SeoulNow {
  const d = new Date(Date.now() + 9 * 3600e3);
  const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  return { h: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600, mon: d.getUTCMonth(), day: d.getUTCDate(), wd: d.getUTCDay(), doy, days: Math.floor(d.getTime() / 864e5) };
}
export function sunTimes(doy: number): [number, number] {
  const g = 2 * Math.PI / 365 * (doy - 1), r = Math.PI / 180;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(SEOUL.lat * r) * Math.cos(dec)) - Math.tan(SEOUL.lat * r) * Math.tan(dec)) / r;
  return [(720 - 4 * (SEOUL.lon + ha) - eq + 540) / 60, (720 - 4 * (SEOUL.lon - ha) - eq + 540) / 60];
}
const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function timeWeights(h: number, sr: number, ss: number): TimeWeights {
  const m = h * 60, SR = sr * 60, SS = ss * 60;
  if (m < (SR + SS) / 2) { const up = sstep(SR - 30, SR + 30, m); return { day: up, sunset: 0, night: 1 - up }; }
  const dusk = sstep(SS - 60, SS - 40, m), dark = sstep(SS + 25, SS + 45, m);
  return { day: 1 - dusk, sunset: dusk * (1 - dark), night: dark };
}
export function weatherOf(code: number | null): Weather {
  if (code == null) return 'clear';
  if (code <= 2) return 'clear';
  if (code === 3 || code === 45 || code === 48) return 'cloudy';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}
export const isThunder = (code: number | null): boolean => code === 95 || code === 96 || code === 99;
export function windLevel(speed: number | null, gust: number | null): number {
  const v = Math.max(speed ?? 0, (gust ?? 0) * 0.65);
  return Math.min(1, Math.max(0, (v - 5) / 8));
}
const CHUSEOK: Record<number, number> = { 2027: 915, 2028: 1003 };
export const moonPhase = (days: number): number => { const p = ((days - 10962.76) / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
const WEATHERS: readonly Weather[] = ['clear', 'cloudy', 'rain', 'snow'];
export function wantState(): WantState {
  const now = seoulNow(), qt = QS.get('time'), qw = QS.get('weather'), qc = QS.get('temp');
  const [sr0, ss0] = sunTimes(now.doy), sr = WX.sunrise ?? sr0, ss = WX.sunset ?? ss0;
  let tw: TimeWeights;
  let h = now.h;
  if (qt === 'day' || qt === 'sunset' || qt === 'night') { tw = { day: +(qt === 'day'), sunset: +(qt === 'sunset'), night: +(qt === 'night') }; h = qt === 'day' ? 13 : qt === 'sunset' ? ss : 23; }
  else { h = qt === 'dawn' ? sr + 0.6 : qt !== null && !isNaN(parseFloat(qt)) ? ((parseFloat(qt) % 24) + 24) % 24 : now.h; tw = timeWeights(h, sr, ss); }
  const forced = qw === 'thunder' || WEATHERS.includes(qw as Weather);
  const weather: Weather = qw === 'thunder' ? 'rain' : forced ? (qw as Weather) : weatherOf(WX.code);
  const thunder = forced ? qw === 'thunder' : isThunder(WX.code);
  const qv = parseFloat(QS.get('wind') ?? ''), wind = windLevel(isNaN(qv) ? WX.wind : qv, isNaN(qv) ? WX.gust : null);
  const temp = qc !== null && !isNaN(parseFloat(qc)) ? parseFloat(qc) : WX.temp;
  const dom: TimeOfDay = tw.night >= tw.day && tw.night >= tw.sunset ? 'night' : (tw.sunset >= tw.day ? 'sunset' : 'day');
  const cold = temp != null && temp <= 5;
  const qm = parseInt(QS.get('month') ?? '', 10), month = qm >= 1 && qm <= 12 ? qm : now.mon + 1;
  const winter = month === 12 || month <= 2;
  const summer = month >= 6 && month <= 8;
  const qsill = QS.get('sill'); const sill: Sill = qsill === 'rose' || qsill === 'tulip' || qsill === 'plant' ? qsill : month >= 3 && month <= 5 ? 'tulip' : summer ? 'plant' : 'rose';
  const qh = QS.get('holiday'), md = (now.mon + 1) * 100 + now.day;
  const holiday: Holiday = qh === 'xmas' || qh === 'halloween' || qh === 'newyear' || qh === 'cherry' ? qh : qh === 'none' || qh === 'chuseok' ? '' : md >= 1218 && md <= 1225 ? 'xmas' : md >= 1024 && md <= 1031 ? 'halloween' : md >= 101 && md <= 107 ? 'newyear' : md >= 401 && md <= 407 ? 'cherry' : '';
  const yr = new Date(now.days * 864e5).getUTCFullYear(), cs = CHUSEOK[yr];
  const chuseok = qh === 'chuseok' || (!qh && cs !== undefined && Math.abs(now.days - Date.UTC(yr, Math.floor(cs / 100) - 1, cs % 100) / 864e5) <= 1);
  const qmoon = parseFloat(QS.get('moon') ?? ''), moon = qmoon >= 0 && qmoon <= 1 ? qmoon : moonPhase(now.days - 9 / 24 + now.h / 24);
  const cloud = weather === 'clear' ? (WX.code === 2 && !qw ? 0.35 : 0) : 1;
  return { ...tw, dom, weather, cloud, rain: +(weather === 'rain'), snow: +(weather === 'snow'), cold: +cold, winter: +winter, summer: +summer, sill, holiday, chuseok: +chuseok, moon, thunder: +thunder, wind, h, month, temp, now, sr, ss };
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
  const c = $('#wcredit'); if (c) c.dataset.live = WX.live ? '1' : '0';
  if (!WX.live && !wxRetried && navigator.onLine !== false) { wxRetried = true; setTimeout(() => { void fetchWeather(); }, 20000); }
}
addEventListener('online', () => { if (!WX.live || Date.now() - wxTried > 5 * 60e3) void fetchWeather(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - wxTried > 15 * 60e3) void fetchWeather(); });
