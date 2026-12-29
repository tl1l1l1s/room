/* Node 서버(app/tools/character-server.mjs)에서 쓰는 이음매. 저장소는 SQLite 파일 하나, 횟수 제한은 메모리다. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { countModel, hourCap, keepDays, purge, HOUR_MS, type Db, type ModelResult, type Stmt } from '../src/core.ts';
import { handle, type Limiter, type StatsEnv } from '../src/handler.ts';

export function openDb(file: string, schema: string): Db & { raw: DatabaseSync } {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA secure_delete = ON; PRAGMA busy_timeout = 2000;');             // 지운 줄이 파일의 빈자리에 남지 않게 한다
  raw.exec(schema);
  const stmt = (sql: string, a: unknown[] = []): Stmt => ({
    bind: (...v) => stmt(sql, v),
    run: async () => raw.prepare(sql).run(...a as []),
    all: async <T>() => ({ results: raw.prepare(sql).all(...a as []) as T[] }),
  });
  return { raw, prepare: sql => stmt(sql) };
}
export function memoryLimiter(max: number, ms = 60_000): Limiter {
  const seen = new Map<string, number>(); let timer: ReturnType<typeof setTimeout> | undefined;
  return { limit: async ({ key }) => {
    timer ??= setTimeout(() => { seen.clear(); timer = undefined; }, ms).unref();      // IP를 1분 넘게 들고 있지 않는다
    const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); return { success: n <= max };
  } };
}

export interface NodeStats {
  /** /stats/ 아래의 요청에 답한다 */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
  /** 모델 서버가 결과를 알린다. 저장에 실패해도 모델 응답에는 영향을 주지 않는다 */
  model(r: ModelResult): void;
  close(): void;
}
export interface NodeOptions { file: string; schema: string; token: string; origins: string; projects: string; keep?: string; cap?: string; base?: string }

async function body(req: IncomingMessage, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Buffer[] = []; let n = 0;
  for await (const c of req) { n += (c as Buffer).length; parts.push(c as Buffer); if (n > max) break; }
  return new Uint8Array(Buffer.concat(parts));
}
export function createStats(o: NodeOptions): NodeStats {
  if (o.token.length < 32) throw new Error('STATS_ADMIN_TOKEN must be 32 characters or longer');
  const db = openDb(o.file, o.schema), cap = hourCap(o.cap), keep = keepDays(o.keep), base = o.base ?? '/stats';
  const env: StatsEnv = { DB: db, ALLOWED_ORIGINS: o.origins, PROJECTS: o.projects, KEEP_DAYS: o.keep, HOUR_CAP: o.cap, ADMIN_TOKEN: o.token, HIT_LIMITER: memoryLimiter(30), ADMIN_LIMITER: memoryLimiter(10) };
  const clean = (): void => { purge(db, Date.now(), keep).catch(() => console.error('stats purge failed')); };
  clean(); const timer = setInterval(clean, HOUR_MS); timer.unref();
  return {
    async handle(req, res) {
      try {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !k.startsWith('cf-')) headers.set(k, v);
        headers.set('CF-Connecting-IP', req.socket.remoteAddress ?? 'unknown');
        const method = req.method ?? 'GET', url = new URL(req.url ?? '/', 'http://localhost');
        const r = await handle(new Request(url, { method, headers, ...(method === 'POST' ? { body: await body(req, 1024) } : {}) }), env, { base });
        res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
      } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
    },
    model(r) { countModel(db, Date.now(), r, cap).catch(() => console.error('stats write failed')); },
    close() { clearInterval(timer); db.raw.close(); },
  };
}

/** 환경 변수에 STATS_ADMIN_TOKEN이 없으면 null: 아무것도 세지 않고 /stats/ 주소도 없다 */
export function statsFromEnv(origin: string): NodeStats | null {
  const e = process.env; if (!e.STATS_ADMIN_TOKEN) return null;
  return createStats({ file: e.STATS_DB || 'private-stats/stats.sqlite', schema: readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'), token: e.STATS_ADMIN_TOKEN,
    origins: e.STATS_ORIGINS || [origin, 'http://localhost:5173', 'http://localhost:4173'].join(','), projects: e.STATS_PROJECTS || 'sample-1,sample-2,sample-3,sample-4,sample-5', keep: e.STATS_KEEP_DAYS, cap: e.STATS_HOUR_CAP });
}
