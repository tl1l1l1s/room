export const QS = new URLSearchParams(location.search);
/* 다른 페이지의 틀 안에서는 ? 옵션이 전달되지 않을 수 있어 # 뒤의 낱말도 받는다 (#night-snow-type) */
const HASH_WORDS: Record<string, string[]> = {   // 낱말 하나가 [이름, 값, 이름, 값...]을 정한다
  day: ['time', 'day'], sunset: ['time', 'sunset'], night: ['time', 'night'], dawn: ['time', 'dawn'], morning: ['time', 'morning'], afternoon: ['time', 'afternoon'], dusk: ['time', 'dusk'], midnight: ['time', 'midnight'],
  clear: ['weather', 'clear'], cloudy: ['weather', 'cloudy'], rain: ['weather', 'rain'], snow: ['weather', 'snow'], thunder: ['weather', 'thunder'],
  windy: ['wind', '11'], cold: ['temp', '2'], warm: ['temp', '22'], summer: ['month', '7', 'temp', '27'], winter: ['month', '1'],
  xmas: ['holiday', 'xmas'], halloween: ['holiday', 'halloween'], newyear: ['holiday', 'newyear'], cherry: ['holiday', 'cherry'], chuseok: ['holiday', 'chuseok'], plainwall: ['holiday', 'none'], rose: ['sill', 'rose'], tulip: ['sill', 'tulip'], plant: ['sill', 'plant'],
  spring: ['month', '4', 'date', '0410', 'temp', '15', 'holiday', 'none'], autumn: ['month', '10', 'date', '1020', 'temp', '14', 'holiday', 'none'], jangma: ['month', '7', 'date', '0705', 'temp', '24', 'weather', 'rain', 'holiday', 'none'],
  petals: ['fall', 'petals'], leaves: ['fall', 'leaves'], dawnbirds: ['time', 'dawn', 'bird', '1'], cat: ['cat', '1'], star: ['time', 'night', 'star', '1'], birthday: ['bday', '1'],
  pepero: ['month', '11', 'date', '1111', 'holiday', 'none'], valentine: ['month', '2', 'date', '0214'],
  idle: ['act', 'idle'], type: ['act', 'type'], watch: ['act', 'watch'], sleep: ['act', 'sleep'], away: ['act', 'away'],
  failroom: ['fail', 'room'], failgl: ['fail', 'gl'], failmac: ['fail', 'mac'], lostgl: ['fail', 'lost'], stopgl: ['fail', 'stop'],
  perf: ['perf', '1'], dpr1: ['dpr', '1'], dpr15: ['dpr', '1.5'], dpr175: ['dpr', '1.75'], dpr2: ['dpr', '2'], fullrate: ['fps', '0'], nofx: ['fx', '0']
};
const fromSearch = new Set(QS.keys()); let fromHash: string[] = [];
function readHash(): void {
  for (const k of fromHash) QS.delete(k); fromHash = [];
  if (/^projects?(-|$)/i.test(location.hash.slice(1))) return;   // 프로젝트 주소(core/route.ts)는 시험용 낱말로 읽지 않는다
  for (const w of location.hash.slice(1).toLowerCase().split('-')) { const o = HASH_WORDS[w] ?? []; for (let i = 0; i < o.length; i += 2) if (!fromSearch.has(o[i])) { QS.set(o[i], o[i + 1]); fromHash.push(o[i]); } }
}
readHash(); addEventListener('hashchange', readHash);
/** 실패 화면 시험용 (?fail=room|gl|mac|lost|stop). 배포 빌드에서는 늘 null이다 */
export const FAIL: string | null = import.meta.env.MODE !== 'production' ? QS.get('fail') : null;
export { reduce } from './preferences';
export const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector(s) as T;

/* 방이 가려진 동안 보이지 않는 단추가 Tab에 잡히지 않게 inert로 둔다. 이유별로 걸고, 하나라도 남아 있으면 유지한다 */
const roomHolds = new Set<string>();
export function holdRoomUI(why: string, on: boolean): void {
  if (on) roomHolds.add(why); else roomHolds.delete(why);
  const off = roomHolds.size > 0;
  for (const s of ['.kb', '#hud']) { const el = document.querySelector<HTMLElement>(s); if (el && el.inert !== off) el.inert = off; }
}
export const setLoad = (t: string): void => { $('#load').textContent = t; };
export function flashLoad(t: string, ms = 6000): void { setLoad(t); setTimeout(() => { if ($('#load').textContent === t) setLoad(''); }, ms); }
