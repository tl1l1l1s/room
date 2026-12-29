/* 저장과 삭제. D1과 node:sqlite(node/node.ts)가 같은 코드를 쓴다. */
export interface Stmt { bind(...v: unknown[]): Stmt; run(): Promise<unknown>; all<T>(): Promise<{ results: T[] }> }
export interface Db { prepare(sql: string): Stmt }

export type Metric = 'visit' | 'bot' | 'room' | 'project' | 'model_ok' | 'model_no' | 'model_err';
/** 모델 서버가 알리는 결과. ok는 허용, no는 거절, err는 서버 쪽 실패 */
export type ModelResult =
  | { ok: 'session' | 'file' }
  | { no: 'origin' | 'rate' | 'no_session' | 'used_up' | 'other' }
  | { err: true };
export interface Row { hour: number; metric: Metric; key: string; n: number }

export const HOUR_MS = 3600e3;
export const KEEP_DEFAULT = 30, KEEP_MAX = 90, CAP_DEFAULT = 150;
export const hourOf = (ms: number): number => Math.floor(ms / HOUR_MS);
const whole = (s: unknown, d: number, min: number, max: number): number => { const n = Number(s); return s !== undefined && s !== '' && Number.isInteger(n) && n >= min ? Math.min(n, max) : d; };
/** 잘못 적은 값은 기본값으로 읽는다. 90일보다 길게는 둘 수 없다 */
export const keepDays = (s: unknown): number => whole(s, KEEP_DEFAULT, 1, KEEP_MAX);
export const hourCap = (s: unknown): number => whole(s, CAP_DEFAULT, 1, 1e6);

/** 숫자 하나를 올린다. 한 시간에 cap까지만 쓰므로, 요청이 쏟아져도 저장소의 하루 쓰기 한도를 다 쓰지 않는다 */
export async function bump(db: Db, now: number, metric: Metric, key: string, cap: number): Promise<void> {
  await db.prepare('INSERT INTO hourly (hour, metric, key, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (hour, metric, key) DO UPDATE SET n = n + 1 WHERE n < ?4')
    .bind(hourOf(now), metric, key, cap).run();
}
export async function countModel(db: Db, now: number, r: ModelResult, cap: number): Promise<void> {
  if ('ok' in r) await bump(db, now, 'model_ok', r.ok, cap);
  else if ('no' in r) await bump(db, now, 'model_no', r.no, cap);
  else await bump(db, now, 'model_err', '', cap);
}
const oldest = (now: number, days: number): number => hourOf(now) - days * 24 + 1;
export async function purge(db: Db, now: number, days: number): Promise<void> {
  await db.prepare('DELETE FROM hourly WHERE hour < ?1').bind(oldest(now, days)).run();
}
export async function read(db: Db, now: number, days: number): Promise<Row[]> {
  return (await db.prepare('SELECT hour, metric, key, n FROM hourly WHERE hour >= ?1 ORDER BY hour, metric, key LIMIT 140001').bind(oldest(now, days)).all<Row>()).results;
}

// Separate counters share the visit cap. An atomic statement prevents partial updates.
export async function countVisit(db:Db,now:number,cap:number,source:string,device:string,country:string){
  const sql = `WITH labels(k) AS (VALUES (''), (?2), (?3), (?4))
    INSERT INTO hourly(hour,metric,key,n)
    SELECT ?1,'visit',k,1 FROM labels
    WHERE NOT EXISTS(SELECT 1 FROM hourly WHERE hour=?1 AND metric='visit' AND key='' AND n>=?5)
    ON CONFLICT(hour,metric,key) DO UPDATE SET n=n+1`;
  await db.prepare(sql).bind(hourOf(now),'source:'+source,'device:'+device,'country:'+country,cap).run();
}
