import { STALL_MS, stallWatch } from '../core/net';

export const ASSET: Record<string, string> = {
  'room.glb': '/_blob/5a548fbb75db55b9c86b2383e3de8c69',
  'room-plain.glb': '/_blob/375066458a34c7e654d50a93dab613a9',
  'avatar.vrm': '/_blob/a592cf04bfff6694a3f98a46604473ca',
  'avatar-plain.vrm': '/_blob/0c37c5b015c18ab060aaeca813e2a1fb'
};
export const DEFAULT_VRM = '/_blob/7e74bc79e9d65157b8e0c2da28ab5a3f';

const fileURL = (n: string): string => new URL(n, document.baseURI).href;
export const places = (n: string): string[] => [fileURL(ASSET[n]), fileURL(n)];

declare global { interface Window { __pre?: Record<string, Promise<ArrayBuffer | null>>; __preInfo?: Record<string, { at: number; stop: () => void }> } }
export async function takePre(url: string, stallMs = STALL_MS): Promise<ArrayBuffer | null> {
  const P = window.__pre; if (!P) return null;
  let path = url; try { path = new URL(url, document.baseURI).pathname; } catch {}
  const key = Object.keys(P).find(k => { try { return new URL(k, document.baseURI).pathname === path; } catch { return false; } });
  if (!key) return null;
  const p = P[key]; delete P[key];
  const info = window.__preInfo?.[key];
  if (!info) { try { return await p; } catch { return null; } }
  let quit!: () => void; const gaveUp = new Promise<null>(ok => { quit = () => ok(null); });
  const watch = stallWatch(stallMs, () => { try { info.stop(); } catch {} quit(); });
  let last = info.at;
  const beatT = window.setInterval(() => { if (info.at !== last) { last = info.at; watch.beat(); } }, 500);
  try { return await Promise.race([p, gaveUp]); } catch { return null; }
  finally { watch.stop(); clearInterval(beatT); }
}
