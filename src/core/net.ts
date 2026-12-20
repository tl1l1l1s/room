export const within = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let timer = 0;
  const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error('timeout')), ms); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
};

export const STALL_MS = 15000;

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

export async function fetchBytes(url: string, onProgress?: (loaded: number, total: number) => void, stallMs = STALL_MS): Promise<ArrayBuffer> {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let fail!: (e: Error) => void;
  const stalled = new Promise<never>((_, no) => { fail = no; });
  const watch = stallWatch(stallMs, () => { try { ac?.abort(); } catch {} fail(new Error('stalled ' + url)); });
  const beat = watch.beat;
  const work = (async (): Promise<ArrayBuffer> => {
    const r = await fetch(url, ac ? { signal: ac.signal } : undefined); beat();
    if (!r.ok) throw new Error(r.status + ' ' + url);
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
  work.catch(() => {});
  try { return await Promise.race([work, stalled]); }
  finally { watch.stop(); }
}

export async function timed<T>(ms: number, run: (signal: AbortSignal | undefined) => Promise<T>): Promise<T> {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const work = run(ac?.signal);
  work.catch(() => {});
  try { return await within(work, ms); }
  catch (e) { try { ac?.abort(); } catch {} throw e; }
}
