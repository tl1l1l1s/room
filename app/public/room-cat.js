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

function localSlots() {
  const now = seoulNow();
  return slotWeights(now.h, ...sunTimes(now.doy));
}

// The admin and privacy pages run without the 3D scene.
export function installCat(readSlots = localSlots) {
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.sizes = 'any';
  const logo = document.getElementById('room-cat');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const eyes = {
    day: '<circle r="5.2"/>',
    dusk: '<path d="M-7 -1H7a7 6 0 0 1-14 0"/>',
    night: '<path d="M-7 -1Q0 10 7 -1" fill="none" stroke="#fff8e8" stroke-width="4.6"/>'
  };
  function svg(phase, outline, small) {
    const eye = eyes[phase];
    const paw = '<path d="M-10 0a10 10 0 0 1 20 0v2c0 8-20 8-20 0Z" stroke="#fff" stroke-width="2"/>' +
      (small ? '' : '<path d="M-3 1v6m6-6v6" stroke="#fff" stroke-width="2"/>');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 80" fill="#121113" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="${outline ? '#fff8e8' : 'none'}" stroke-width="3" paint-order="stroke">
        <path d="M15 28Q16 13 21 5Q24 0 39 13Q54 9 69 13Q84 0 87 5Q92 13 93 28Q107 60 75 65H33Q1 60 15 28Z"/>
        <rect x="3" y="56" width="102" height="20" rx="5" fill="#8999f5"/>
      </g>
      <path d="M19 37L4 34M19 44L4 47M89 37L104 34M89 44L104 47" stroke="${outline ? '#fff8e8' : '#121113'}" stroke-width="4"/>
      <g fill="#fff8e8"><g transform="translate(36 34)">${eye}</g><g transform="translate(72 34)">${eye}</g>
        <ellipse cx="54" cy="43" rx="4" ry="2.7"/></g>
      <g transform="translate(30 55)">${paw}</g><g transform="translate(78 55)">${paw}</g>
    </svg>`;
  }

  let previous;
  function refresh() {
    const slots = readSlots();
    const phase = slots.sunset + slots.dusk >= 0.5 ? 'dusk' :
      slots.day + slots.morning >= 0.5 ? 'day' : 'night';
    const key = phase + dark.matches;
    if (key === previous) return;
    previous = key;
    const old = link.href;
    link.href = URL.createObjectURL(new Blob([svg(phase, dark.matches, true)], {type:'image/svg+xml'}));
    document.head.append(link);
    if (logo) logo.innerHTML = svg(phase, dark.matches, false);
    if (old) URL.revokeObjectURL(old);
  }
  refresh();
  dark.addEventListener('change', refresh);
  addEventListener('pageshow', refresh);
  addEventListener('hashchange', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 60000);
}

if (typeof document !== 'undefined' && document.querySelector('script[data-room-cat]')) installCat();
