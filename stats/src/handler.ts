import { countVisit, bump, hourCap, keepDays, purge, read, type Db } from './core.ts';
import { page } from './page.ts';

/* POST /hit         페이지가 보내는 집계. 방문자나 세션을 가리키는 값은 받지 않는다
   GET  /admin       소유자용 화면의 틀. 숫자는 들어 있지 않다
   GET  /admin/data  숫자. ADMIN_TOKEN이 맞을 때만 준다 */
export interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
export interface StatsEnv {
  guest?: (request: Request) => Promise<Response>;
  authorizeRead?: () => Promise<Response|null>;
  scheduledCleanup?: boolean;
  DB: Db;
  HIT_LIMITER?: Limiter;
  MODERATION_LIMITER?: Limiter;
  PREVIEW_LIMITER?: Limiter;
  ADMIN_LIMITER?: Limiter;
  ALLOWED_ORIGINS: string;
  PROJECTS: string;                  // 셀 수 있는 프로젝트 이름. 여기에 없는 이름은 저장하지 않는다
  KEEP_DAYS?: string;
  HOUR_CAP?: string;
  MOCK?: boolean;                    // 모의 데이터 화면(node/demo.ts)에 표시를 단다
  ADMIN_TOKEN?: string;              // secret. 32자보다 짧으면 관리자 화면을 열지 않는다
}

const BODY_MAX = 128;
const BASE: Record<string, string> = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const list = (s: string | undefined): string[] => (s ?? '').split(',').map(x => x.trim()).filter(Boolean);
const reply = (status: number, extra: Record<string, string> = {}): Response => new Response(null, { status, headers: { ...BASE, ...extra } });
const json = (status: number, body: unknown, extra: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...BASE, 'Content-Type': 'application/json; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; sandbox", ...extra } });

/** 스스로 봇이라고 밝히는 프로그램만 알아본다. User-Agent는 여기서 보고 버린다 */
const BOT = /bot\b|bot[/;)]|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|curl\/|wget\/|python|okhttp|axios|node-fetch|go-http/i;
export const looksBot = (ua: string | null): boolean => !ua || BOT.test(ua);

/** IPv6은 한 사람이 뒤 64비트를 바꿀 수 있어 앞 64비트로 묶는다. 제한에만 쓰고 저장하지 않는다 */
export function ipKey(req: Request): string {
  const ip = (req.headers.get('CF-Connecting-IP') ?? 'unknown').toLowerCase();
  if (!ip.includes(':')) return ip;
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1);
  const [head, tail] = ip.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  return [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}
const passes = async (l: Limiter | undefined, key: string): Promise<boolean> => !l || (await l.limit({ key })).success;

async function readCapped(req: Request): Promise<string | null> {
  if (!req.body) return '';
  const rd = req.body.getReader(), dec = new TextDecoder(); let n = 0, out = '';
  for (;;) {
    const { done, value } = await rd.read();
    if (done) return out + dec.decode();
    n += value.byteLength;
    if (n > BODY_MAX) { await rd.cancel(); return null; }
    out += dec.decode(value, { stream: true });
  }
}

const channels = new Set(['github','google','naver','linkedin','x','instagram','blog','search','youtube','direct','other']);
function deviceType(ua:string){
  if(/ipad|tablet|kindle|silk|macintosh.*mobile/i.test(ua)||(/android/i.test(ua)&&!/mobile/i.test(ua)))return 'tablet';
  if(/mobile|iphone|ipod|windows phone/i.test(ua))return 'phone';
  return /windows|macintosh|linux|cros/i.test(ua)?'desktop':'unknown';
}
async function hit(req: Request, env: StatsEnv, now: number, later: (p: Promise<unknown>) => void): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (!origin || !list(env.ALLOWED_ORIGINS).includes(origin)) return reply(403);
  const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  if (req.headers.get('Sec-GPC') === '1' || req.headers.get('DNT') === '1') return reply(204, cors);
  if (!(await passes(env.HIT_LIMITER, ipKey(req)))) return reply(429, cors);
  const text = await readCapped(req);
  if (text === null) return reply(413, cors);
  let b: unknown; try { b = JSON.parse(text); } catch { return reply(400, cors); }
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : {}) as Record<string, unknown>, e = o.e, p = o.p, size = Object.keys(o).length;
  const project = e === 'project' && size === 2 && typeof p === 'string' && list(env.PROJECTS).includes(p);
  const categorized=e==='visit' && size===2 && typeof o.source==='string' && channels.has(o.source);
  if (!project && !categorized && !((e === 'visit' || e === 'room') && size === 1)) return reply(400, cors);
  const cap = hourCap(env.HOUR_CAP);
  if (looksBot(req.headers.get('User-Agent'))) { if (e === 'visit') await bump(env.DB, now, 'bot', '', cap); return reply(204, cors); }
  if(categorized){
    const region=(req as Request & {cf?:{country?:string}}).cf?.country;
    const country=region && /^[A-Z]{2}$/.test(region) && region!=='XX' ? region : 'unknown';
    await countVisit(env.DB,now,cap,o.source as string,deviceType(req.headers.get('User-Agent')??''),country);
  }else await bump(env.DB, now, e as 'visit' | 'room' | 'project', project ? p as string : '', cap);
  if (!env.scheduledCleanup && e === 'visit') later(purge(env.DB, now, keepDays(env.KEEP_DAYS)));
  return reply(204, cors);
}

const sha = async (s: string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
/** 해시끼리 끝까지 견주어, 걸린 시간으로 값을 짐작하지 못하게 한다 */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function authenticate(req: Request, env: StatsEnv, scope = 'admin:'): Promise<Response | null> {
  if (!(await passes(env.ADMIN_LIMITER, scope + ipKey(req)))) return json(429, { error: 'slow down' });
  const got = /^Bearer (\S{1,256})$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  if (!got || !(await sameSecret(got, env.ADMIN_TOKEN!))) return json(401, { error: 'unauthorized' }, { 'WWW-Authenticate': 'Bearer' });
  return null;
}
async function data(req: Request, env: StatsEnv, now: number): Promise<Response> {
  const denied = await env.authorizeRead?.();
  if (denied) return denied;
  const keep = keepDays(env.KEEP_DAYS);
  if (!env.scheduledCleanup) await purge(env.DB, now, keep);
  const rows=[], audience=[];
  const all = await read(env.DB,now,keep);
  if (all.length > 140000) return json(503,{error:'report too large'});
  for(const r of all){
    if(r.metric==='visit' && r.key.includes(':')){
      const [group,label]=r.key.split(':');
      audience.push({hour:r.hour,group,label,n:r.n});
    }else rows.push(r);
  }
  return json(200,{now,keep,cap:hourCap(env.HOUR_CAP),projects:list(env.PROJECTS),rows,audience});
}

/** base: 다른 서버의 한 폴더 아래에 붙일 때 그 앞부분 (예: /stats) */
export async function handle(req: Request, env: StatsEnv, o: { base?: string; now?: number; later?: (p: Promise<unknown>) => void } = {}): Promise<Response> {
  const url = new URL(req.url), base = o.base ?? '', now = o.now ?? Date.now(), later = o.later ?? (p => { p.catch(() => undefined); });
  const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : '';
  try {
    if (path === '/hit') return req.method === 'POST' ? await hit(req, env, now, later) : reply(405, { Allow: 'POST' });
    if (path === '/admin/portfolio' && env.guest) {
      if (!['GET','POST'].includes(req.method)) return reply(405);
      if ((env.ADMIN_TOKEN ?? '').length < 32) return reply(503);
      const preview = req.method === 'GET' && url.searchParams.has('image');
      const limiter = preview ? env.PREVIEW_LIMITER : env.MODERATION_LIMITER;
      const denied = await authenticate(req,{...env,ADMIN_LIMITER:limiter ?? env.ADMIN_LIMITER},'portfolio:');
      if (denied) return denied;
      if (req.method === 'POST' && req.headers.get('Origin') !== url.origin) return reply(403);
      const target = new URL('https://guest.internal/portfolio');
      const image = url.searchParams.get('image');
      if (image !== null) target.searchParams.set('image',image);
      const init = {method:req.method,body:req.body,duplex:'half',headers:{'X-Projects':env.PROJECTS ?? ''}};
      const res = await env.guest(new Request(target,init));
      return new Response(res.body,{status:res.status,headers:{...BASE,'Content-Type':res.headers.get('Content-Type') ?? 'application/json'}});
    }
    const guest = path === '/admin/guest' && env.guest;
    if (guest) {
      if (!['GET','POST','DELETE'].includes(req.method)) return reply(405);
      if ((env.ADMIN_TOKEN ?? '').length < 32) return reply(503);
      const preview = req.method === 'GET' && url.searchParams.has('id');
      const limiter = preview ? env.PREVIEW_LIMITER : env.MODERATION_LIMITER;
      const settings = req.method === 'POST' && !url.searchParams.has('id') && ['lock','unlock'].includes(url.searchParams.get('action') ?? '');
      const denied = await authenticate(req, {...env, ADMIN_LIMITER:limiter ?? env.ADMIN_LIMITER}, settings ? 'settings:' : 'admin:');
      if (denied) return denied;
      const id = url.searchParams.get('id');
      if (id !== null && !/^[0-9a-f-]{36}$/.test(id)) return reply(400);
      const action = url.searchParams.get('action') ?? '';
      if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) return reply(403);
      if (req.method === 'DELETE' && (!id || action)) return reply(400);
      if (req.method === 'POST' && !(id ? ['block','unblock','publish','hide','rename'] : ['lock','unlock','upload']).includes(action)) return reply(400);
      if (req.method === 'GET' && action && (action !== 'status' || id)) return reply(400);
      const upload = req.method === 'POST' && action === 'upload';
      const target = new URL('https://guest.internal/' + (id ?? (action==='status'?'status':settings?'settings':'drawings')));
      if(upload || action==='rename')target.searchParams.set('title',url.searchParams.get('title') ?? '');
      if(action)target.searchParams.set('action',action);
      target.searchParams.set('days',url.searchParams.get('days') ?? '30');
      target.searchParams.set('limit','12');
      const before = url.searchParams.get('before');
      if (before) target.searchParams.set('before',before);
      const init = {method:req.method,body:upload?req.body:null,duplex:'half'};
      const res = await guest(new Request(target, init));
      return new Response(res.body, {status:res.status, headers: {...BASE,'Content-Type':res.headers.get('Content-Type') ?? 'application/json'}});
    }
    if (path !== '/admin' && path !== '/admin/data') return reply(404);
    if (req.method !== 'GET') return reply(405, { Allow: 'GET' });
    if ((env.ADMIN_TOKEN ?? '').length < 32) return json(503, { error: 'not configured' });
    if (path === '/admin/data') return await authenticate(req, env) ?? await data(req, env, now);
    const nonce = crypto.randomUUID().replaceAll('-', '');
    return new Response(page(nonce, base + '/admin/data', env.MOCK === true, !!env.guest), { headers: { ...BASE, 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'` } });
  } catch (e) {
    console.error('stats error', e instanceof Error ? e.name : 'unknown');      // 요청의 값은 기록에 남기지 않는다
    return json(500, { error: 'server error' });
  }
}
