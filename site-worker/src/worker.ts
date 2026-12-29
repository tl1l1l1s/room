/* 사이트 전체를 맡는 Worker. 페이지와 공개 파일은 정적 자산이 바로 내보내고, 여기는 /character/ 와 /stats/ 만 답한다. */
import { initBudget, reserve, authorize, type Kind } from '../../limits/budget.ts';
import { DurableObject } from 'cloudflare:workers';
import { countModel, hourCap, keepDays, purge } from '../../stats/src/core.ts';
import { handle, ipKey } from '../../stats/src/handler.ts';
import { character } from './character.ts';
import { Gate } from './gate.ts';

export interface Env {
  PAUSE?: string;
  GUEST_ADMIN?: Fetcher;
  ASSETS: Fetcher;
  MODELS: R2Bucket;
  GATE: DurableObjectNamespace<RoomGate>;
  DB: D1Database;
  PROJECTS: string;
  KEEP_DAYS?: string;
  HOUR_CAP?: string;
  ADMIN_TOKEN?: string;
}

/** 일일 총량만 SQLite에 저장하고 IP와 세션은 메모리에서 만료시킨다. */
export class RoomGate extends DurableObject<Env> {
  private budget = initBudget(this.ctx.storage.sql);
  reserve(kind:Kind):boolean {
    const now = Date.now();
    return reserve(this.budget, kind, now, () => {
      // 예약 누락에 대비해 UTC 날짜별 첫 통계 요청에서도 보관 기간을 확인한다.
      if (kind === 'hit') this.ctx.waitUntil(purge(this.env.DB, now, keepDays(this.env.KEEP_DAYS)));
    });
  }
  private gate = new Gate();
  private timer: ReturnType<typeof setInterval> | undefined;
  /* 타이머가 있는 동안에는 메모리가 비워지지 않는다. 10초만 쉬어도 세션이 사라지는 것을 막고, 남은 것이 없으면 멈춘다 */
  private hold(): number {
    this.timer ??= setInterval(() => { if (!this.gate.sweep(Date.now())) { clearInterval(this.timer!); this.timer = undefined; } }, 15_000);
    return Date.now();
  }
  start(ip: string, id: string): boolean { return this.gate.start(ip, id, this.hold()); }
  take(id: string): 'ok' | 'no_session' | 'used_up' { return this.gate.take(id, Date.now()); }
  allow(key: string, max: number): boolean { return this.gate.allow(key, max, this.hold()); }
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    if (env.PAUSE === '1') return new Response(null,{status:503});
    const url = new URL(req.url), at = url.pathname;
    /* 위치는 처음 만들어질 때의 귀띔일 뿐이다. 방문이 많은 서울에 가깝게 둔다 */
    const gate = () => env.GATE.get(env.GATE.idFromName('room'), { locationHint: 'apac-ne' });
    const take = (kind:Kind) => authorize(()=>gate().reserve(kind));
    if (at.startsWith('/character/')) return character(req, {
      reserve: () => take('character'),
      start: id => gate().start(ipKey(req), id),
      take: id => gate().take(id),
      part: async name => await env.MODELS.get(name + '.bin'),
      count: r => { ctx.waitUntil((async () => {
        if (!('ok' in r) && await take('rejected')) return;
        await countModel(env.DB, Date.now(), r, hourCap(env.HOUR_CAP));
      })().catch(() => console.error('stats write failed'))); },
    });
    if (at.startsWith('/stats/')) {
      const limit = (kind: string, max: number) => ({ limit: async ({ key }: { key: string }) => ({ success: await gate().allow(kind + key, max) && (kind !== 'h:' || await gate().reserve('hit')) }) });
      return handle(req, { guest: env.GUEST_ADMIN ? request => env.GUEST_ADMIN!.fetch(request) : undefined,
        scheduledCleanup: true, authorizeRead: () => take('admin'), DB: env.DB, ALLOWED_ORIGINS: url.origin, PROJECTS: env.PROJECTS, KEEP_DAYS: env.KEEP_DAYS, HOUR_CAP: env.HOUR_CAP, ADMIN_TOKEN: env.ADMIN_TOKEN, HIT_LIMITER: limit('h:', 30), ADMIN_LIMITER: limit('a:', 10), PREVIEW_LIMITER: limit('p:', 120), MODERATION_LIMITER: limit('m:', 40) },
        { base: '/stats', later: p => ctx.waitUntil(p.catch(() => undefined)) });
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(_c, env) { if(env.PAUSE !== "1") await purge(env.DB, Date.now(), keepDays(env.KEEP_DAYS)); },
} satisfies ExportedHandler<Env>;
