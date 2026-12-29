/* 세션과 횟수. app/tools/character-server.mjs와 같은 규칙이고, 메모리에만 있다: IP와 세션 번호를 저장장치에 쓰지 않는다. */
export const SESSION_MS = 45_000, SESSION_USES = 6, SESSIONS_PER_IP = 24, WINDOW_MS = 60_000;
const SESSIONS_MAX = 5000, KEYS_MAX = 20_000;

export class Gate {
  private sessions = new Map<string, { until: number; left: number }>();
  private counts = new Map<string, { until: number; n: number }>();
  /** key가 1분에 max번 안쪽인지 */
  allow(key: string, max: number, now: number): boolean {
    let c = this.counts.get(key);
    if (!c || c.until <= now) {
      if (!c && this.counts.size >= KEYS_MAX) return false;
      this.counts.set(key, c = { until: now + WINDOW_MS, n: 0 });
    }
    return ++c.n <= max;
  }
  start(ip: string, id: string, now: number): boolean {
    if (!this.allow('s:' + ip, SESSIONS_PER_IP, now) || this.sessions.size >= SESSIONS_MAX) return false;
    this.sessions.set(id, { until: now + SESSION_MS, left: SESSION_USES });
    return true;
  }
  take(id: string, now: number): 'ok' | 'no_session' | 'used_up' {
    const s = this.sessions.get(id);
    if (!s || s.until <= now) return 'no_session';
    if (s.left <= 0) return 'used_up';
    s.left--; return 'ok';
  }
  /** 지난 것을 지운다. 남은 것이 있으면 true */
  sweep(now: number): boolean {
    for (const m of [this.sessions, this.counts]) for (const [k, v] of m) if (v.until <= now) m.delete(k);
    return this.sessions.size + this.counts.size > 0;
  }
}
