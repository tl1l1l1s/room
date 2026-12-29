/* 양력 공휴일과 대체공휴일은 규칙으로 계산하고, 음력 공휴일과 선거일은 아래 표에 있는 해만 안다. */

/** [설날, 부처님오신날, 추석] (월*100+일). 한국천문연구원 달력자료 기준 */
const LUNAR: Record<number, [number, number, number]> = { 2027: [207, 513, 915], 2028: [127, 502, 1003] };
/** 그해에만 쉬는 날 (월*100+일). 2028년 4월 12일: 국회의원선거 */
const ONCE: Record<number, number[]> = { 2028: [412] };
/** [월*100+일, 대체공휴일이 붙는가]. 노동절과 제헌절은 2026년부터 공휴일이다 */
const FIXED: [number, boolean][] = [[101, false], [301, true], [501, true], [505, true], [606, false], [717, true], [815, true], [1003, true], [1009, true], [1225, true]];

const dayNo = (y: number, md: number): number => Date.UTC(y, Math.floor(md / 100) - 1, md % 100) / 864e5;
const weekday = (n: number): number => (((n + 4) % 7) + 7) % 7;      // 1970년 1월 1일은 목요일
const cache = new Map<number, Set<number>>();
/** 대체공휴일: 설과 추석 연휴는 일요일이나 다른 공휴일과, 그 밖의 날은 토요일까지 겹칠 때 그 뒤의 첫 평일을 쉰다 */
function holidaysOf(y: number): Set<number> {
  const hit = cache.get(y); if (hit) return hit;
  const days = new Map<number, { n: number; sub: boolean; sat: boolean; end: number }>();
  const put = (n: number, sub: boolean, sat: boolean, end: number): void => {
    const d = days.get(n) ?? { n: 0, sub: false, sat: false, end: n };
    d.n++; d.sub ||= sub; d.sat ||= sat; d.end = Math.max(d.end, end); days.set(n, d);
  };
  for (const [md, sub] of FIXED) { const n = dayNo(y, md); put(n, sub, sub, n); }
  const lunar = LUNAR[y];
  if (lunar) {
    for (const md of [lunar[0], lunar[2]]) { const n = dayNo(y, md); for (const k of [-1, 0, 1]) put(n + k, true, false, n + 1); }
    const b = dayNo(y, lunar[1]); put(b, true, true, b);
  }
  for (const md of ONCE[y] ?? []) { const n = dayNo(y, md); put(n, false, false, n); }
  const out = new Set(days.keys());
  for (const n of [...days.keys()].sort((a, b) => a - b)) {
    const d = days.get(n)!; if (!d.sub) continue;
    const wd = weekday(n);
    let need = d.n - 1 + +(wd === 0 || (wd === 6 && d.sat));
    for (let k = d.end + 1; need > 0; k++) {
      const w = weekday(k); if (w === 0 || w === 6 || out.has(k)) continue;
      out.add(k); need--;
    }
  }
  cache.set(y, out); return out;
}
/** 일요일은 치지 않는다. days: 1970년부터 센 날수 */
export function isHoliday(days: number): boolean {
  const y = new Date(days * 864e5).getUTCFullYear();
  /* 표에 있는 해에는 해를 넘기는 연휴나 대체공휴일이 없다 */
  return holidaysOf(y).has(days);
}
