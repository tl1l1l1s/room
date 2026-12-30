/* config.js의 두 값은 공개 값이다 (Turnstile의 secret key는 넣지 않는다).
   하나라도 비어 있거나 형식이 다르면 그림을 이 브라우저에만 저장한다. */

import { timed } from '../core/net';

type Cfg = { guestbookApi?: unknown; turnstileSiteKey?: unknown };
interface TurnstileOptions {
  sitekey: string; action?: string; size?: 'normal' | 'flexible' | 'compact'; appearance?: 'always' | 'execute' | 'interaction-only'; theme?: 'auto' | 'light' | 'dark';
  callback: (token: string) => void;
  'error-callback'?: (code?: string) => void; 'timeout-callback'?: () => void; 'unsupported-callback'?: () => void; 'expired-callback'?: () => void;
}
interface Turnstile { render(el: HTMLElement, o: TurnstileOptions): string | null | undefined; remove(id: string): void }
const W = window as unknown as { SITE_CONFIG?: Cfg; turnstile?: Turnstile };
const CFG: Cfg = W.SITE_CONFIG && typeof W.SITE_CONFIG === 'object' ? W.SITE_CONFIG : {};
const API = typeof CFG.guestbookApi === 'string' ? CFG.guestbookApi.trim().replace(/\/+$/, '') : '';
const SITEKEY = typeof CFG.turnstileSiteKey === 'string' ? CFG.turnstileSiteKey.trim() : '';
export const gbOn = /^https:\/\/[A-Za-z0-9.-]+$/.test(API) && /^[A-Za-z0-9_-]{10,80}$/.test(SITEKEY);

export interface GuestItem { id: string; title: string; created_at: string; image: string }
export const guestUrl = (it: GuestItem): string => API + it.image;

class GbError extends Error { constructor(public status: number, message: string) { super(message); } }
export function gbErr(e: unknown): string {
  const s = e instanceof GbError ? e.status : 0;
  if (s === 423) return 'Posting is currently unavailable.';
  if (s === 429) return 'Too many drawings for now. Please try again later.';
  if (s === 413 || s === 400 || s === 415) return 'That drawing could not be accepted.';
  if (s === 403) return 'The human check did not pass. Please try again.';
  if (s === 503) return 'The guestbook is temporarily unavailable.';
  if (s) return 'Something went wrong (' + s + ').';
  return 'Could not reach the guestbook server.';
}

/** next: 다음 쪽을 받을 때 쓸 값. 더 없으면 null */
export interface GuestPage { items: GuestItem[]; next: string | null }
const CURSOR = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z\|[0-9a-f-]{36}$/;
export async function listGuest(limit: number, before?: string | null): Promise<GuestPage> {
  const j = await timed(15000, async signal => {
    const r = await fetch(API + '/drawings?limit=' + encodeURIComponent(String(limit)) + (before ? '&before=' + encodeURIComponent(before) : ''), signal ? { signal } : undefined);
    if (!r.ok) throw new GbError(r.status, 'list failed');
    return await r.json() as { items?: GuestItem[]; next?: unknown };
  });
  const items = Array.isArray(j.items)
    ? j.items.filter(i => i && typeof i.id === 'string' && typeof i.title === 'string' && typeof i.image === 'string' && /^\/img\/[0-9a-f-]{36}\.jpg$/.test(i.image))
    : [];
  return { items, next: typeof j.next === 'string' && CURSOR.test(j.next) ? j.next : null };
}

let script: Promise<Turnstile> | null = null;
function turnstile(): Promise<Turnstile> {
  return script || (script = new Promise<Turnstile>((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
    const fail = (why: string): void => { clearTimeout(timer); script = null; s.remove(); rej(new GbError(403, why)); };
    const timer = setTimeout(() => fail('turnstile did not load'), 20000);       // 받다가 멈춘 스크립트를 끝없이 기다리지 않는다
    s.onload = () => { if (W.turnstile) { clearTimeout(timer); res(W.turnstile); } else fail('turnstile missing'); };
    s.onerror = () => fail('turnstile blocked');
    document.head.appendChild(s);
  }));
}
export function prepareGuest(): void {
  if (gbOn) void turnstile().catch(() => {}); // 올릴 때 다시 시도한다
}
export const HUMAN_WAIT_MS = 120000;
/** 토큰은 한 번만 쓸 수 있고 5분 동안만 유효하다 */
export async function humanToken(host: HTMLElement): Promise<string> {
  const t = await turnstile();
  const dialog = host.closest('dialog')!;
  if (!host.isConnected || host.closest('[hidden]')) throw new DOMException('Cancelled', 'AbortError');
  dialog.showModal();
  return new Promise<string>((res, rej) => {
    let id: string | null | undefined, done = false;
    const end = (fn: () => void): void => {
      if (done) return; done = true; clearTimeout(timer);
      if (id) { try { t.remove(id); } catch { } }
      dialog.removeEventListener('close', cancel);
      dialog.close();
      host.replaceChildren();
      fn();
    };
    const cancel = (): void => end(() => rej(new DOMException('Cancelled', 'AbortError')));
    dialog.addEventListener('close', cancel);
    const no = (): void => end(() => rej(new GbError(403, 'human check failed')));
    const timer = setTimeout(no, HUMAN_WAIT_MS);
    try {
      id = t.render(host, {
        sitekey: SITEKEY, action: 'guestbook', size: 'compact', appearance: 'always', theme: 'light',
        callback: token => end(() => res(token)),
        'error-callback': no, 'timeout-callback': no, 'unsupported-callback': no, 'expired-callback': no,
      });
      if (done && id) { try { t.remove(id); } catch { } host.replaceChildren(); }
      else if (!id) no();                                    // 위젯을 그리지 못하면 render가 id를 돌려주지 않는다
    } catch { no(); }
  });
}

export async function saveGuest(canvas: HTMLCanvasElement, title: string, host: HTMLElement): Promise<{ id: string; pending: boolean }> {
  const [blob, token] = await Promise.all([
    new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.86)),
    humanToken(host)
  ]);
  if (!blob) throw new GbError(400, 'could not turn the drawing into a file');
  const j = await timed(30000, async signal => {
    const r = await fetch(API + '/drawings?title=' + encodeURIComponent(title), { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'X-Turnstile-Token': token }, body: blob, signal });
    if (!r.ok) throw new GbError(r.status, 'save failed');
    return await r.json() as { id?: unknown; pending?: unknown };
  });
  return { id: String(j.id ?? ''), pending: j.pending === true };
}
