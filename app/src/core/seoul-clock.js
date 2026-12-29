export const SEOUL = { lat: 37.5665, lon: 126.978 };
export function seoulNow(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600e3);                      // 한국은 서머타임이 없어 UTC+9로 계산한다
  const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  return { h: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600, mon: d.getUTCMonth(), day: d.getUTCDate(), wd: d.getUTCDay(), doy, days: Math.floor(d.getTime() / 864e5) };
}
/** 서울 시각(시간 단위). 날씨 자료를 받지 못했을 때 쓴다 */
export function sunTimes(doy) {
  const g = 2 * Math.PI / 365 * (doy - 1), r = Math.PI / 180;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(SEOUL.lat * r) * Math.cos(dec)) - Math.tan(SEOUL.lat * r) * Math.tan(dec)) / r;
  return [(720 - 4 * (SEOUL.lon + ha) - eq + 540) / 60, (720 - 4 * (SEOUL.lon - ha) - eq + 540) / 60];
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function slotWeights(h, sr, ss) {
  const SR = sr * 60, SS = ss * 60, mid = (SR + SS) / 2, m = (((h * 60) % 1440) + 1440) % 1440;
  const keys = [
    [60, 'midnight'], [210, 'midnight'], [Math.max(225, SR - 90), 'night'], [SR - 35, 'dawn'], [SR + 5, 'dawn'], [SR + 45, 'morning'], [SR + 120, 'morning'],
    [Math.min(SR + 210, mid - 20), 'day'], [Math.max(SS - 150, mid + 20), 'day'], [SS - 45, 'sunset'], [SS + 5, 'sunset'], [SS + 30, 'dusk'], [SS + 52, 'dusk'], [SS + 95, 'night'], [Math.max(SS + 110, 1395), 'night']
  ];
  for (let i = 1; i < keys.length; i++) keys[i][0] = Math.max(keys[i][0], keys[i - 1][0] + 1);
  const all = [[keys[keys.length - 1][0] - 1440, keys[keys.length - 1][1]], ...keys, [keys[0][0] + 1440, keys[0][1]]];
  const out = {}; for (const [, k] of keys) out[k] = 0;
  for (let i = 0; i + 1 < all.length; i++) {
    const [a, sa] = all[i], [b, sb] = all[i + 1]; if (m < a || m > b) continue;
    const t = sstep(a, b, m); out[sa] += 1 - t; out[sb] += t; break;
  }
  return out;
}
