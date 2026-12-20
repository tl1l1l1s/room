export const QS = new URLSearchParams(location.search);
const HASH_WORDS: Record<string, string[]> = {
  day: ['time', 'day'], sunset: ['time', 'sunset'], night: ['time', 'night'], dawn: ['time', 'dawn'],
  clear: ['weather', 'clear'], cloudy: ['weather', 'cloudy'], rain: ['weather', 'rain'], snow: ['weather', 'snow'], thunder: ['weather', 'thunder'],
  windy: ['wind', '11'], cold: ['temp', '2'], warm: ['temp', '22'], summer: ['month', '7', 'temp', '27'], winter: ['month', '1'],
  xmas: ['holiday', 'xmas'], halloween: ['holiday', 'halloween'], newyear: ['holiday', 'newyear'], cherry: ['holiday', 'cherry'], chuseok: ['holiday', 'chuseok'], plainwall: ['holiday', 'none'], rose: ['sill', 'rose'], tulip: ['sill', 'tulip'], plant: ['sill', 'plant'],
  idle: ['act', 'idle'], type: ['act', 'type'], watch: ['act', 'watch'], sleep: ['act', 'sleep'], away: ['act', 'away'],
  failroom: ['fail', 'room'], failgl: ['fail', 'gl'], failmac: ['fail', 'mac'], lostgl: ['fail', 'lost'], stopgl: ['fail', 'stop'],
  perf: ['perf', '1'], dpr1: ['dpr', '1'], dpr15: ['dpr', '1.5'], dpr175: ['dpr', '1.75'], dpr2: ['dpr', '2'], fullrate: ['fps', '0'], nofx: ['fx', '0']
};
const fromSearch = new Set(QS.keys()); let fromHash: string[] = [];
function readHash(): void {
  for (const k of fromHash) QS.delete(k); fromHash = [];
  for (const w of location.hash.slice(1).toLowerCase().split('-')) { const o = HASH_WORDS[w] ?? []; for (let i = 0; i < o.length; i += 2) if (!fromSearch.has(o[i])) { QS.set(o[i], o[i + 1]); fromHash.push(o[i]); } }
}
readHash(); addEventListener('hashchange', readHash);
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector(s) as T;
export const setLoad = (t: string): void => { $('#load').textContent = t; };
export function flashLoad(t: string, ms = 6000): void { setLoad(t); setTimeout(() => { if ($('#load').textContent === t) setLoad(''); }, ms); }
