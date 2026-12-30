import type { ModelResult } from '../../stats/src/core.ts';
import { SESSION_MS } from './gate.ts';

/* 08 모델 주소 (app/tools/character-server.mjs와 같은 답을 한다)
   POST /character/session            45초 쿠키
   GET  /character/rig, mesh, maps    세션마다 6번까지 */
export interface Doors {
  reserve(): Promise<Response | null>;
  start(id: string): Promise<boolean>;
  take(id: string): Promise<'ok' | 'no_session' | 'used_up'>;
  part(name: string): Promise<{ body: ReadableStream | Uint8Array<ArrayBuffer>; size: number } | null>;
  count(r: ModelResult): void;
}
const PART = /^\/character\/(rig|mesh|maps)$/, COOKIE = /(?:^|; *)room08=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:;|$)/;
const HEAD: Record<string, string> = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-origin' };

export async function character(req: Request, d: Doors): Promise<Response> {
  const url = new URL(req.url), h = req.headers, origin = h.get('Origin'), tls = url.protocol === 'https:';
  const end = (status: number, extra: Record<string, string> = {}): Response => new Response(null, { status, headers: { ...HEAD, ...extra } });
  const deny = (no: Extract<ModelResult, { no: unknown }>['no'], status = 403): Response => { d.count({ no }); return end(status); };
  if (!tls && !['localhost', '127.0.0.1'].includes(url.hostname)) return deny('origin');
  // 일부 WebView는 Fetch Metadata가 없다. X-Room은 다른 출처에서 사전 요청 없이 보낼 수 없다.
  const site = h.get('Sec-Fetch-Site');
  if ((site === null ? h.get('X-Room') !== '08' : site !== 'same-origin') || (origin !== null && origin !== url.origin)) return deny('origin');
  try {
    if (url.pathname === '/character/session') {
      if (req.method !== 'POST' || origin !== url.origin || h.get('X-Room') !== '08') return deny(origin !== url.origin ? 'origin' : 'other');
      const id = crypto.randomUUID();
      if (!(await d.start(id))) return deny('rate', 429);
      const denied = await d.reserve();
      if (denied) return denied;
      d.count({ ok: 'session' });
      return end(204, { 'Set-Cookie': `room08=${id}; Path=/character/; Max-Age=${SESSION_MS / 1000}; HttpOnly; SameSite=Strict${tls ? '; Secure' : ''}` });
    }
    const name = PART.exec(url.pathname)?.[1];
    if (req.method !== 'GET' || !name) return deny('other');
    const id = COOKIE.exec(h.get('Cookie') ?? '')?.[1], got = id ? await d.take(id) : 'no_session';
    if (got !== 'ok') return deny(got);
    const denied = await d.reserve();
    if (denied) return denied;
    const file = await d.part(name);
    if (!file) { d.count({ err: true }); return end(503); }
    d.count({ ok: 'file' });
    return new Response(file.body, { headers: { ...HEAD, 'Content-Type': 'application/octet-stream', 'Content-Length': String(file.size) } });
  } catch (e) {
    console.error('character error', e instanceof Error ? e.name : 'unknown');
    d.count({ err: true }); return end(503);
  }
}
