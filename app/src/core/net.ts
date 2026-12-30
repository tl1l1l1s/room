/** p 자체를 멈추지는 못한다 */
export const within = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let timer = 0;
  const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error('timeout')), ms); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
};

/** 이 시간 동안 한 바이트도 오지 않으면 멈춘 요청으로 본다 */
export const STALL_MS = 15000;

/** 가려진 탭이나 멈춘 페이지에서 지난 시간은 세지 않는다 */
export function stallWatch(ms: number, onStall: () => void): { beat: () => void; stop: () => void } {
  let at = Date.now(), seen = Date.now();
  const timer = window.setInterval(() => {
    const now = Date.now();
    if (document.hidden || now - seen > 5000) at = now;
    seen = now;
    if (now - at > ms) { clearInterval(timer); onStall(); }
  }, 1000);
  return { beat: () => { at = Date.now(); }, stop: () => clearInterval(timer) };
}

export class HttpError extends Error {
  readonly status: number; constructor(status: number) { super('HTTP ' + status); this.status = status; }
}

export async function fetchBytes(url: string | Request, onProgress?: (loaded: number, total: number) => void, stallMs = STALL_MS): Promise<ArrayBuffer> {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let fail!: (e: Error) => void;
  const stalled = new Promise<never>((_, no) => { fail = no; });
  const watch = stallWatch(stallMs, () => { try { ac?.abort(); } catch { } fail(new Error('stalled ' + url)); });
  const beat = watch.beat;
  const work = (async (): Promise<ArrayBuffer> => {
    const r = await fetch(url, ac ? { signal: ac.signal } : undefined); beat();
    if (!r.ok) throw new HttpError(r.status);
    const total = +(r.headers?.get?.('content-length') ?? 0) || 0;
    const rd = r.body && typeof r.body.getReader === 'function' ? r.body.getReader() : null;
    if (!rd) return await r.arrayBuffer();
    const parts: Uint8Array[] = []; let n = 0;
    for (;;) {
      const x = await rd.read(); beat();
      if (x.done) break;
      parts.push(x.value); n += x.value.length; onProgress?.(n, total >= n ? total : 0);
    }
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  })();
  work.catch(() => { /* 시간 초과로 먼저 끝난 뒤의 실패를 여기서 받는다 */ });
  try { return await modelBytes(typeof url === 'string' ? url : url.url,await Promise.race([work, stalled])); }
  finally { watch.stop(); }
}

export async function timed<T>(ms: number, run: (signal: AbortSignal | undefined) => Promise<T>): Promise<T> {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const work = run(ac?.signal);
  work.catch(() => { /* 시간 초과로 먼저 끝난 뒤의 실패를 여기서 받는다 */ });
  try { return await within(work, ms); }
  catch (e) { try { ac?.abort(); } catch {} throw e; }
}

export async function modelBytes(url: string, bytes: ArrayBuffer): Promise<ArrayBuffer> {
    if (!url.endsWith('.pack')) return bytes;
    const compressed = new Uint8Array(bytes);
    if (compressed[0] !== 31 || compressed[1] !== 139) throw new Error('Invalid model archive');
    if (typeof DecompressionStream === 'function') {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(stream).arrayBuffer();
    }
    const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
    return new Uint8Array(gunzipSync(compressed)).buffer;
}
