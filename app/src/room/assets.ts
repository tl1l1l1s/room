import { modelBytes, STALL_MS, stallWatch } from '../core/net';

/* 모델은 저장소에 없다. public/에 두면 빌드가 페이지 옆에 .pack(gzip)으로 넣는다 (tools/packed-models.mjs).
   *-plain 파일은 압축을 풀지 못하는 브라우저용 사본이다.
   방 파일의 창과 벽걸이 위치는 winGeom.ts와 같아야 한다. */
export const places = (n: string): string[] => {
  const local = new URL('./' + n, document.baseURI).href;
  return import.meta.env.PROD ? [local + '.pack', local] : [local];
};

/** index.html의 스크립트가 미리 받기 시작한 파일(주소 -> 내용). 한 번 쓰면 비운다.
    한동안 아무것도 오지 않으면 끊고 null을 돌려주어, 부른 쪽이 직접 다시 받게 한다 */
declare global { interface Window { __pre?: Record<string, Promise<ArrayBuffer | null>>; __preInfo?: Record<string, { at: number; stop: () => void }> } }
export async function takePre(url: string, stallMs = STALL_MS): Promise<ArrayBuffer | null> {
  const bytes = await preloaded(url,stallMs);
  return bytes ? modelBytes(url,bytes) : null;
}
async function preloaded(url: string, stallMs: number): Promise<ArrayBuffer | null> {
  const P = window.__pre; if (!P) return null;
  let path = url; try { path = new URL(url, document.baseURI).pathname; } catch { }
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
