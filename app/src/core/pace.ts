/* 주사율이 높은 화면에서는 호출을 건너뛰어 60~82fps로 그린다. 주사율은 호출 간격으로 어림한다. */
export interface Pace { (now: number): boolean; hz: number; every: number }
export function makePacer(on = true): Pace {
  const gaps: number[] = []; let last = -1, lastDraw = -1e9, gap = 1000 / 60, n = 0;
  const pace = ((now: number): boolean => {
    if (last >= 0) { const d = now - last; if (d > 2 && d < 100) { gaps.push(d); if (gaps.length > 48) gaps.shift(); } }
    last = now;
    if (++n % 24 === 0 && gaps.length >= 24) {
      const s = [...gaps].sort((a, b) => a - b); gap = s[Math.floor(s.length / 4)];   // 아래쪽 4분의 1 지점: 가끔 늘어난 간격에 흔들리지 않는다
      pace.hz = 1000 / gap; pace.every = on ? Math.max(1, Math.floor(pace.hz / 57.5)) : 1;
    }
    if (pace.every > 1 && now - lastDraw < (pace.every - 0.5) * gap) return false;
    lastDraw = now; return true;
  }) as Pace;
  pace.hz = 60; pace.every = 1;
  return pace;
}
