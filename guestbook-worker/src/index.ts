/* 공개 엔드포인트: GET /drawings (?limit=, ?before=), GET /img/<id>.jpg, POST /drawings, GET /works, GET /works/img/<이름>.
   관리자 삭제는 별도 서비스 바인딩으로만 받는다. */

import { cleanWorks } from '../../app/src/data/work-schema.ts';
import { authorize } from '../../limits/budget.ts';

type PublicKind = 'post' | 'media' | 'list';
function charge(env: Env, kind: PublicKind) {
  return authorize(() => env.BUDGET.get(env.BUDGET.idFromName('guest')).take(kind));
}

export interface Env {
  BUDGET: { idFromName(name:string): DurableObjectId; get(id: DurableObjectId): { take(kind:PublicKind):Promise<boolean> } };
  DB: D1Database;
  BUCKET: R2Bucket;
  LIMITER?: RateLimit;               // 운영 배포 전 두 바인딩 모두 검사한다
  READ_LIMITER?: RateLimit;
  ALLOWED_ORIGINS: string;           // 쉼표로 구분한 출처. 예: "https://<account>.github.io"
  TURNSTILE_HOSTNAMES: string;       // 쉼표로 구분한 호스트. 비우면 ALLOWED_ORIGINS의 호스트로 검사한다
  REQUIRE_APPROVAL: string;          // "0"이면 바로 공개, 그 밖에는 승인 뒤 공개
  DAILY_PER_IP: string;              // 하루(UTC) 기준
  DAILY_TOTAL: string;               // 하루(UTC) 기준
  MAX_STORED?: string;               // 승인 대기 포함. 없으면 2000
  TURNSTILE_SECRET?: string;         // secret
  IP_SALT?: string;                  // secret. IP를 그대로 저장하지 않으려고 해시에 섞는 값
  TURNSTILE_VERIFY_URL?: string;     // 로컬 시험 전용. 비밀 값이 다른 곳으로 가지 않게 127.0.0.1, localhost 주소만 쓴다
}

const MAX_BYTES = 600_000;
const IMG_SIZES: [number, number][] = [[800, 600], [480, 360]];
const TITLE_MAX = 40;
const LIST_MAX = 60;
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const WORKS_KEY = 'site/works.json';  // /img는 d/ 아래만 읽으므로 이 파일은 /works로만 나간다
const EDITED = 'site/portfolio.json';
const WORKS_IMG = 'site/img/';
const WORKS_IMG_PATH = /^\/works\/img\/([A-Za-z0-9][A-Za-z0-9_.-]{0,99}\.(png|jpe?g|webp|gif))$/i;
const IMG_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const BASE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Referrer-Policy': 'no-referrer',
};

const list = (s: string | undefined): string[] => (s ?? '').split(',').map(x => x.trim()).filter(Boolean);
const int = (s: string | undefined, d: number): number => { const n = Number.parseInt(s ?? '', 10); return Number.isFinite(n) && n >= 0 ? n : d; };

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin');
  const h: Record<string, string> = { Vary: 'Origin' };
  if (origin && list(env.ALLOWED_ORIGINS).includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}
function json(req: Request, env: Env, status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...cors(req, env), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}
const fail = (req: Request, env: Env, status: number, error: string): Response => json(req, env, status, { error });

/** 제어 문자, 방향 바꿈 문자, 너비 0 문자를 지운다. 길이는 D1의 length()처럼 코드 포인트로 센다 */
function cleanTitle(raw: string | null): string | null {
  if (raw === null) return null;
  const t = raw.normalize('NFC').replace(/[\p{Cc}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu, ' ').replace(/\s+/g, ' ').trim();
  const n = [...t].length;
  return n >= 1 && n <= TITLE_MAX ? t : null;
}

/** Content-Length가 없거나 거짓이어도 상한을 넘는 순간 멈춘다 */
async function readCapped(req: Request, max: number): Promise<Uint8Array | null> {
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader(); const parts: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(total); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

/** 디코드하지 않고 조각 단위로 검사해, 그림을 푸는 데 필요한 조각만 남긴다 (EXIF, 주석, 색 프로필, 끝 표시 뒤의 데이터는 뺀다).
    크기 정보가 둘 이상이면 검사를 속일 수 있으므로 null */
export function safeJpeg(b: Uint8Array): { w: number; h: number; bytes: Uint8Array<ArrayBuffer> } | null {
  const n = b.length;
  if (n < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[n - 2] !== 0xff || b[n - 1] !== 0xd9) return null;
  const keep: Uint8Array[] = [b.subarray(0, 2)]; let i = 2, w = 0, h = 0, scans = 0;
  const tag = (at: number, t: string): boolean => [...t].every((c, k) => b[at + k] === c.charCodeAt(0));
  while (i + 1 < n) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i += 1; continue; }                                   // 채움 바이트
    if (m === 0xd9) {                                                       // 끝 표시
      if (!w || !scans) return null;
      keep.push(b.subarray(i, i + 2));
      const bytes = new Uint8Array(keep.reduce((t, p) => t + p.byteLength, 0)); let o = 0;
      for (const p of keep) { bytes.set(p, o); o += p.byteLength; }
      return { w, h, bytes };
    }
    if (i + 3 >= n) return null;
    const len = (b[i + 2] << 8) | b[i + 3]; let end = i + 2 + len;
    if (len < 2 || end > n) return null;
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) {                           // 크기 정보: 하나뿐이고, 8비트이고, 흑백이나 3색
      const parts = b[i + 9];
      if (w || len < 11 || b[i + 4] !== 8 || (parts !== 1 && parts !== 3) || len !== 8 + 3 * parts) return null;
      h = (b[i + 5] << 8) | b[i + 6]; w = (b[i + 7] << 8) | b[i + 8];
      if (!w || !h) return null;
    } else if (m === 0xda) {                                                // 그림 데이터: 다음 표시가 나올 때까지
      if (!w) return null;
      scans++;
      for (;;) {
        end = b.indexOf(0xff, end);
        if (end < 0 || end + 1 >= n) return null;
        const x = b[end + 1];
        if (x === 0x00 || (x >= 0xd0 && x <= 0xd7)) { end += 2; continue; }
        if (x === 0xff) { end += 1; continue; }
        break;
      }
    } else if (m === 0xfe || (m >= 0xe0 && m <= 0xef)) {                    // 부가 정보: 색을 푸는 데 쓰이는 짧은 둘만 남긴다
      if (!(m === 0xe0 && len === 16 && tag(i + 4, 'JFIF\0')) && !(m === 0xee && len === 14 && tag(i + 4, 'Adobe'))) { i = end; continue; }
    } else if (m !== 0xdb && m !== 0xc4 && m !== 0xdd) return null;          // 표와 간격 말고 다른 조각은 받지 않는다
    keep.push(b.subarray(i, end));
    i = end;
  }
  return null;
}

/** IPv6은 한 사람이 뒤 64비트를 마음대로 바꿀 수 있어 앞 64비트로 묶는다 */
export function ipKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const v4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip); if (v4) return v4[1];
  const [head, tail] = ip.toLowerCase().split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const all = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

async function ipHash(ip: string, salt: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + ip));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}

const hostOf = (o: string): string => { try { return new URL(o).hostname; } catch { return ''; } };
async function turnstileOk(env: Env, token: string, ip: string): Promise<boolean> {
  try {
    const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(env.TURNSTILE_VERIFY_URL ?? '');
    const r = await fetch(local ? env.TURNSTILE_VERIFY_URL! : SITEVERIFY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return false;
    const v = await r.json() as { success?: boolean; hostname?: string };
    if (v.success !== true) return false;
    const named = list(env.TURNSTILE_HOSTNAMES), hosts = named.length ? named : list(env.ALLOWED_ORIGINS).map(hostOf).filter(Boolean);
    return typeof v.hostname === 'string' && hosts.includes(v.hostname);
  } catch { return false; }                                                  // 시간 초과나 연결 실패는 통과시키지 않는다
}

/** 동시에 와도 수가 어긋나지 않게 한 문장으로 올리고 읽는다 */
async function bump(env: Env, key: string, day: string, cap: number): Promise<number> {
  const row = await env.DB.prepare('INSERT INTO quota (k, day, n) VALUES (?1, ?2, 1) ON CONFLICT (k, day) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n').bind(key, day, cap).first<{ n: number }>();
  return row ? row.n : Number.MAX_SAFE_INTEGER;
}

/* next는 "<created_at>|<id>". 같은 시각에 올라온 그림은 id로 이어 가서 빠지거나 겹치지 않는다 */
const CURSOR = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z)\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
async function listDrawings(req: Request, env: Env, url: URL, owner = false): Promise<Response> {
  const limit = Math.min(LIST_MAX, Math.max(1, int(url.searchParams.get('limit') ?? undefined, LIST_MAX)));
  const before = url.searchParams.get('before');
  const cur = before === null ? null : CURSOR.exec(before);
  if (before !== null && !cur) return fail(req, env, 400, 'bad cursor');
  if (!owner) {
    const denied = await charge(env, 'list');
    if (denied) return denied;
  }
  type Row = { id: string; title: string; created_at: string; deleting?: number; approved?: number; blockable?: number };
  const selection = owner
    ? 'SELECT id, title, created_at, deleting, approved, moderation_key IS NOT NULL AS blockable FROM drawings WHERE 1=1'
    : 'SELECT id, title, created_at FROM drawings WHERE approved=1';
  /* 한 장을 더 읽어 뒤에 더 있는지 안다 */
  const q = cur
    ? env.DB.prepare(selection + ' AND (created_at < ?2 OR (created_at = ?2 AND id > ?3)) ORDER BY created_at DESC, id LIMIT ?1').bind(limit + 1, cur[1], cur[2])
    : env.DB.prepare(selection + ' ORDER BY created_at DESC, id LIMIT ?1').bind(limit + 1);
  const { results } = await q.all<Row>();
  const rows = results.slice(0, limit), last = rows[rows.length - 1];
  const next = results.length > limit && last ? last.created_at + '|' + last.id : null;
  return json(req, env, 200, { items: rows.map(r => ({ id:r.id,title:r.title,created_at:r.created_at,...(owner && !r.blockable?{noBlock:true}:{}),...(r.deleting?{deleting:true}:r.approved===0?{pending:true}:{}), image: '/img/' + r.id + '.jpg' })), next }, { 'Cache-Control': 'no-store' });
}

async function portfolio(req: Request, env: Env, url: URL): Promise<Response> {
  const name = url.searchParams.get('image');
  if (req.method === 'GET') {
    if (name !== null) {
      const match = WORKS_IMG_PATH.exec('/works/img/' + name);
      if (!match || name.includes('..')) return new Response(null,{status:400});
      const file = await env.BUCKET.get(WORKS_IMG + name);
      return file ? new Response(file.body,{headers:{'Content-Type':IMG_TYPES[match[2].toLowerCase()]}}) : new Response(null,{status:404});
    }
    const edited = await env.BUCKET.get(EDITED);
    const source = edited ?? await env.BUCKET.get(WORKS_KEY);
    return Response.json({version:edited?.etag ?? '', items:source ? cleanWorks(await source.json()) : []});
  }
  if (req.method !== 'POST') return new Response(null,{status:405});
  const bytes = await readCapped(req,name===null?512_000:4_000_000);
  if (!bytes) return new Response(null,{status:413});
  if (name !== null) {
    const pic = safeJpeg(bytes);
    if (!pic || pic.w*pic.h>16_000_000) return new Response(null,{status:400});
    const src = 'upload-'+crypto.randomUUID()+'.jpg';
    await env.BUCKET.put(WORKS_IMG+src,pic.bytes,{httpMetadata:{contentType:'image/jpeg'}});
    return Response.json({src,w:pic.w,h:pic.h});
  }
  let data;
  try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { return new Response(null,{status:400}); }
  const items = cleanWorks(data?.items);
  if (!Array.isArray(data?.items) || typeof data.version !== 'string' || !items.length || items.length !== data.items.length ||
      items.some(w=>!w.title.trim() || !w.slug) || new Set(items.map(w=>w.slug)).size !== items.length ||
      new Set(items.map(w=>w.sort)).size !== items.length ||
      data.items.some((w:{slug:string;images?:unknown[]})=>w.images && (!Array.isArray(w.images) ||
        w.images.length!==(items.find(i=>i.slug===w.slug)?.images?.length ?? 0)))) return new Response(null,{status:400});
  const projects = list(req.headers.get('X-Projects') ?? '');
  if (projects.length && (items.length !== projects.length || items.some(w=>!projects.includes(w.slug!)))) return new Response(null,{status:400});
  const saved = await env.BUCKET.put(EDITED,JSON.stringify(items),{
    onlyIf:data.version ? {etagMatches:data.version} : {etagDoesNotMatch:'*'},
    httpMetadata:{contentType:'application/json'}
  });
  return saved ? Response.json({version:saved.etag,items}) : new Response(null,{status:409});
}

// Only the private service binding calls this function.
export async function moderate(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/portfolio') return portfolio(req, env, url);
  if (url.pathname === '/drawings' && req.method === 'GET') return listDrawings(req, env, url, true);
  const action = url.searchParams.get('action');
  if (url.pathname === '/drawings' && req.method === 'POST' && action === 'upload') {
    const title = cleanTitle(url.searchParams.get('title'));
    if (!title) return new Response(null,{status:400});
    return saveDrawing(req,env,title,null);
  }
  const now = Math.floor(Date.now()/1000);
  if (url.pathname === '/status' && req.method === 'GET') {
    const locked = await env.DB.prepare("SELECT value FROM guest_settings WHERE name='locked'").first<{value:number}>();
    const [expiry,ticket] = (url.searchParams.get('before') ?? '99999999999:~').split(':');
    if (!Number.isSafeInteger(Number(expiry)) || !ticket) return new Response(null,{status:400});
    const rows = await env.DB.prepare(`SELECT ticket,started,expires FROM restrictions INDEXED BY restriction_expiry
      WHERE expires>?1 AND (expires,ticket)<(?2,?3) ORDER BY expires DESC,ticket DESC LIMIT 51`)
      .bind(now,Number(expiry),ticket).all<{ticket:string; expires:number}>();
    const items = rows.results.slice(0,50);
    const next = rows.results.length>50 ? items[49].expires+':'+items[49].ticket : null;
    return Response.json({locked:!!locked?.value,items,next});
  }
  if (url.pathname === '/settings' && req.method === 'POST' && (action==='lock'||action==='unlock')) {
    await env.DB.prepare("UPDATE guest_settings SET value=?1 WHERE name='locked'").bind(action==='lock'?1:0).run();
    return new Response(null,{status:204});
  }
  const id = url.pathname.slice(1);
  if (!UUID.test(id)) return new Response(null, {status: 400});
  if (req.method === 'GET') return image(req, env, id, true);
  if (req.method === 'POST' && action === 'rename') {
    const title = cleanTitle(url.searchParams.get('title'));
    if (!title) return new Response(null,{status:400});
    const saved = await env.DB.prepare('UPDATE drawings SET title=?2 WHERE id=?1 AND deleting=0 RETURNING title').bind(id,title).first();
    return saved ? Response.json(saved) : new Response(null,{status:404});
  }
  if (req.method === 'POST' && (action === 'publish' || action === 'hide')) {
    const saved = await env.DB.prepare('UPDATE drawings SET approved=?2 WHERE id=?1 AND deleting=0 RETURNING id').bind(id,action==='publish'?1:0).first();
    return new Response(null,{status:saved?204:404});
  }
  if (req.method === 'POST' && action === 'unblock') {
    await env.DB.prepare('DELETE FROM restrictions WHERE ticket=?1').bind(id).run();
    return new Response(null,{status:204});
  }
  if (req.method === 'POST' && action === 'block') {
    const days=Number(url.searchParams.get('days') ?? 30);
    if (![1,7,30].includes(days)) return new Response(null,{status:400});
    const block = await env.DB.prepare(`INSERT INTO restrictions (subject,ticket,started,expires)
      SELECT moderation_key,id,?2,?3 FROM drawings WHERE id=?1 AND deleting=0 AND moderation_key IS NOT NULL
      AND unixepoch(created_at)>?2-2592000
      ON CONFLICT(subject) DO UPDATE SET expires=max(excluded.expires,restrictions.expires),ticket=excluded.ticket,started=excluded.started
      RETURNING expires`).bind(id,now,now+days*86400).first();
    return block?Response.json(block):new Response(null,{status:409});
  }
  if (req.method !== 'DELETE') return new Response(null, {status: 405});
  const row = await env.DB.prepare('UPDATE drawings SET approved=0,deleting=1 WHERE id=?1 RETURNING id').bind(id).first();
  if (!row) return new Response(null, {status: 404});
  // Keep the row available for retry if storage deletion fails.
  try {
    await env.BUCKET.delete('d/' + id + '.jpg');
    await env.DB.prepare('DELETE FROM drawings WHERE id=?1 AND deleting=1').bind(id).run();
  } catch {
    return new Response(null, {status:502});
  }
  return new Response(null, {status: 204});
}

async function image(req: Request, env: Env, id: string, owner = false): Promise<Response> {
  const ok = await env.DB.prepare('SELECT 1 AS x FROM drawings WHERE id=?1 AND deleting=0 AND (approved=1 OR ?2=1)').bind(id,owner?1:0).first();
  const obj = ok ? await env.BUCKET.get('d/' + id + '.jpg') : null;
  if (!obj) return fail(req, env, 404, 'not found');
  return new Response(obj.body, { status: 200, headers: { ...BASE_HEADERS, ...cors(req, env), 'Content-Type': 'image/jpeg', 'Content-Length': String(obj.size), 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
}

/** 허용한 출처에만 준다. Origin은 브라우저 밖에서 꾸밀 수 있어 완전한 차단은 아니다 */
async function works(req: Request, env: Env): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (!origin || !list(env.ALLOWED_ORIGINS).includes(origin)) return fail(req, env, 403, 'origin not allowed');
  const denied = await charge(env, 'media');
  if (denied) return denied;
  const edited = await env.BUCKET.get(EDITED);
  if (!edited && new URL(req.url).searchParams.has('edited')) return new Response(null,{status:204,headers:{...BASE_HEADERS,...cors(req,env),'Cache-Control':'no-store'}});
  const obj = edited ?? await env.BUCKET.get(WORKS_KEY);
  if (!obj) return fail(req, env, 404, 'not found');
  return new Response(obj.body, { status: 200, headers: { ...BASE_HEADERS, ...cors(req, env), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': edited ? 'no-cache' : 'public, max-age=300', 'X-Robots-Tag': 'noindex, nofollow' } });
}

async function worksImage(req: Request, env: Env, name: string, ext: string): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (!origin || !list(env.ALLOWED_ORIGINS).includes(origin)) return fail(req, env, 403, 'origin not allowed');
  if (name.includes('..')) return fail(req,env,404,'not found');
  const denied = await charge(env, 'media');
  if (denied) return denied;
  const obj = await env.BUCKET.get(WORKS_IMG + name);
  if (!obj) return fail(req, env, 404, 'not found');
  return new Response(obj.body, { status: 200, headers: { ...BASE_HEADERS, ...cors(req, env), 'Content-Type': IMG_TYPES[ext.toLowerCase()], 'Content-Length': String(obj.size), 'Cache-Control': 'public, max-age=3600', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Robots-Tag': 'noindex, nofollow' } });
}

async function post(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  if (!env.TURNSTILE_SECRET || !env.IP_SALT) return fail(req, env, 503, 'not configured');
  const origin = req.headers.get('Origin');
  if (!origin || !list(env.ALLOWED_ORIGINS).includes(origin)) return fail(req, env, 403, 'origin not allowed');
  if ((req.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase() !== 'image/jpeg') return fail(req, env, 415, 'image/jpeg only');
  const declared = req.headers.get('Content-Length');
  if (declared !== null && !(Number(declared) <= MAX_BYTES)) return fail(req, env, 413, 'too large');
  const title = cleanTitle(url.searchParams.get('title'));
  if (!title) return fail(req, env, 400, 'bad title');
  const token = req.headers.get('X-Turnstile-Token') ?? '';
  if (!token || token.length > 2048) return fail(req, env, 400, 'missing token');

  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown', net = ipKey(ip);
  if (env.LIMITER && !(await env.LIMITER.limit({ key: net })).success) return fail(req, env, 429, 'slow down');
  if (!(await turnstileOk(env, token, ip))) return fail(req, env, 403, 'verification failed');

  return saveDrawing(req,env,title,net);
}

// Only the authenticated admin binding can add a drawing without a visitor network.
async function saveDrawing(req: Request, env: Env, title: string, net: string | null): Promise<Response> {
  const body = await readCapped(req, MAX_BYTES);
  if (!body) return fail(req, env, 413, 'too large');
  const pic = safeJpeg(body);
  if (!pic || !IMG_SIZES.some(([w, h]) => pic.w === w && pic.h === h)) return fail(req, env, 400, 'not a ' + IMG_SIZES.map(([w, h]) => w + 'x' + h).join(' or ') + ' jpeg');

  const day = new Date().toISOString().slice(0,10);
  if (net==='unknown') return fail(req,env,503,'network unavailable');
  if (net !== null) {
    const denied = await charge(env, 'post');
    if (denied) return denied;
  }
  const subject = net === null ? null : await ipHash(net,env.IP_SALT + ':guest-moderation');
  const limits = await env.DB.prepare(`SELECT
    EXISTS(SELECT 1 FROM restrictions WHERE subject=?1 AND expires>unixepoch() UNION ALL SELECT 1 FROM guest_settings WHERE name='locked' AND value=1) AS blocked,
    COALESCE((SELECT n FROM quota WHERE k='*' AND day=?2),0) AS total`)
    .bind(subject,day).first<{blocked:number;total:number}>();
  if(!limits) return fail(req,env,503,'limits unavailable');
  if(limits.blocked) return fail(req,env,423,'posting unavailable');

  const perIP=Math.min(100,int(env.DAILY_PER_IP,5)), daily=Math.min(200,int(env.DAILY_TOTAL,200));
  const max=Math.min(2000,int(env.MAX_STORED,2000));
  if(!daily || (net!==null && !perIP) || !max) return fail(req,env,429,'guestbook is full');
  if(limits.total>=daily) return fail(req,env,429,'guestbook is full for today');
  if(net!==null){
    const who = await ipHash(net, env.IP_SALT + ':' + day);
    if(await bump(env,who,day,perIP)>perIP) return fail(req,env,429,'daily limit reached');
  }
  const id=crypto.randomUUID(), key='d/'+id+'.jpg', approved=net===null || env.REQUIRE_APPROVAL==='0'?1:0;
  // Reserve storage atomically. The insert trigger transfers the slot to the drawing.
  const slot=await env.DB.prepare(`INSERT INTO upload_slots(id)
    SELECT ?1 WHERE (SELECT count(*) FROM drawings)+(SELECT count(*) FROM upload_slots) < ?2
    RETURNING id`).bind(id,max).first();
  if(!slot) return fail(req,env,429,'guestbook is full');
  const release=()=>env.DB.prepare('DELETE FROM upload_slots WHERE id=?1').bind(id).run();
  if(await bump(env,'*',day,daily)>daily){
    await release();
    return fail(req,env,429,'guestbook is full for today');
  }
  try {
    await env.BUCKET.put(key,pic.bytes,{httpMetadata:{contentType:'image/jpeg'}});
  } catch {
    // Keep the reservation if the object may still exist.
    await env.BUCKET.delete(key).then(release).catch(()=>undefined);
    return fail(req,env,503,'storage unavailable');
  }
  try {
    const result = await env.DB.prepare(`INSERT INTO drawings (id,title,approved,moderation_key)
      SELECT ?1,?2,?3,?4 FROM upload_slots WHERE id=?1 AND created_at!='recovering'`)
      .bind(id,title,approved,subject).run();
    if (result?.meta?.changes === 0) throw new Error('upload reservation expired');
  } catch(e) {
    // Never remove a committed object if only the acknowledgement was lost.
    const pending=await env.DB.prepare('SELECT id FROM upload_slots WHERE id=?1').bind(id).first();
    if (pending) {
      await env.BUCKET.delete(key).then(release).catch(()=>undefined);
      throw e;
    }
    const saved = await env.DB.prepare('SELECT id FROM drawings WHERE id=?1 AND deleting=0').bind(id).first();
    if (!saved) throw e;
  }
  return json(req, env, 201, { id, pending: approved === 0 });
}

/** 따옴표 안의 값, 주소, 긴 식별자, IP를 가리고 짧게 자른다 */
export function logText(e: unknown): string {
  const t = e instanceof Error ? e.name + ': ' + e.message : 'unknown error';
  return t.replace(/"[^"]*"|'[^']*'|https?:\/\/\S+|[0-9a-f-]{32,}|\d{1,3}(?:\.\d{1,3}){3}|(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}/gi, '[..]').slice(0, 200);
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(req.url), path = url.pathname;
      if (req.method === 'OPTIONS') {
        const c = cors(req, env);
        if (!c['Access-Control-Allow-Origin']) return new Response(null, { status: 403, headers: { ...BASE_HEADERS, ...c } });
        return new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...c, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Turnstile-Token', 'Access-Control-Max-Age': '86400' } });
      }
      if (req.method === 'GET' && env.READ_LIMITER && !(await env.READ_LIMITER.limit({ key: ipKey(req.headers.get('CF-Connecting-IP') ?? 'unknown') })).success) return fail(req, env, 429, 'slow down');
      if (path === '/drawings') {
        if (req.method === 'GET') return await listDrawings(req, env, url);
        if (req.method === 'POST') return await post(req, env, ctx, url);
        return fail(req, env, 405, 'method not allowed');
      }
      if (path === '/works') return req.method === 'GET' ? await works(req, env) : fail(req, env, 405, 'method not allowed');
      const wi = WORKS_IMG_PATH.exec(path);
      if (wi) return req.method === 'GET' ? await worksImage(req, env, wi[1], wi[2]) : fail(req, env, 405, 'method not allowed');
      const m = /^\/img\/([^/]+)\.jpg$/.exec(path);
      if (m && UUID.test(m[1])) {
        if (req.method !== 'GET') return fail(req, env, 405, 'method not allowed');
        const denied = await charge(env, 'media');
        return denied ?? await image(req, env, m[1]);
      }
      return fail(req, env, 404, 'not found');
    } catch (e) {
      console.error('guestbook error', logText(e));
      return fail(req, env, 500, 'server error');
    }
  },
} satisfies ExportedHandler<Env>;

export async function recoverUploads(env: Env): Promise<void> {
  // 등록 완료 트리거와 경쟁하지 않도록 오래된 예약만 원자적으로 인수한다.
  const {results} = await env.DB.prepare(`SELECT id FROM upload_slots
    WHERE created_at='recovering' OR created_at < datetime('now','-1 day')
    ORDER BY created_at LIMIT 20`).all<{id:string}>();
  for (const {id} of results) {
    const claim = await env.DB.prepare(`UPDATE upload_slots SET created_at='recovering'
      WHERE id=?1 AND (created_at='recovering' OR created_at < datetime('now','-1 day'))
      AND NOT EXISTS(SELECT 1 FROM drawings WHERE id=?1) RETURNING id`).bind(id).first();
    if (!claim) continue;
    try {
      await env.BUCKET.delete('d/' + id + '.jpg');
      await env.DB.prepare("DELETE FROM upload_slots WHERE id=?1 AND created_at='recovering'").bind(id).run();
    } catch {
      console.error('upload cleanup deferred');
    }
  }
}
