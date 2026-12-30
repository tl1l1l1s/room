/* 주소 형태는 둘이다. path: <root>/projects/<slug>/, hash: #project-<slug>[--<item>].
   틀 안이나 file:에서는 경로를 바꿀 수 없어 hash를 쓴다. WebGL 없이도 쓰므로 three와 react를 불러오지 않는다. */

type Desktop = { kind: 'home'; app?: 'home' | 'guest' | 'draw'; pic?: string; restored?: boolean };
export type Target = Desktop | { kind: 'list' } | { kind: 'project'; slug: string; item?: string };
export const HOME_T: Target = { kind: 'home' }, LIST_T: Target = { kind: 'list' };
export const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const ITEM = /^[a-z0-9]{1,12}$/;
export const same = (a: Target, b: Target): boolean =>
  a.kind === b.kind && (a.kind !== 'home' || (b.kind === 'home' && a.app === b.app && a.pic === b.pic)) &&
  (a.kind !== 'project' || (a.slug === (b as { slug: string }).slug && (a.item ?? '') === ((b as { item?: string }).item ?? '')));

const framed = ((): boolean => { try { return window.top !== window.self; } catch { return true; } })();
export const mode: 'path' | 'hash' = !framed && /^https?:$/.test(location.protocol) ? 'path' : 'hash';
/** 시작 페이지에 <base>가 있으면 그 주소가 뿌리다 */
export const root: string = ((): string => { try { return new URL('.', document.baseURI).pathname; } catch { return '/'; } })();
const cfg = (window as unknown as { SITE_CONFIG?: { siteUrl?: unknown } }).SITE_CONFIG;
const rawSite = cfg && typeof cfg === 'object' && typeof cfg.siteUrl === 'string' ? cfg.siteUrl.trim() : '';
const site: string = /^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~/-]*)?$/.test(rawSite) ? rawSite.replace(/\/*$/, '/') : '';

interface Mark { rk?: unknown; it?: unknown; app?: unknown; pic?: unknown }
const mark = (): Mark | null => { try { const s = history.state as unknown; return s && typeof s === 'object' ? s as Mark : null; } catch { return null; } };
const rkOf = (m: Mark | null): number => (m && typeof m.rk === 'number' && m.rk >= 0 && m.rk < 500 ? m.rk : -1);

function fromHash(): Target | null {
  const h = location.hash.slice(1).toLowerCase();
  if (h === 'projects' || h === 'project') return LIST_T;
  const m = /^project-(.+?)(?:--([a-z0-9]{1,12}))?$/.exec(h);
  return m ? (m[2] ? { kind: 'project', slug: m[1], item: m[2] } : { kind: 'project', slug: m[1] }) : null;
}
function fromPath(): Target | null {
  const p = location.pathname;
  if (!p.startsWith(root)) return null;
  const m = /^projects(?:\/([^/]+))?\/?(?:index\.html)?$/.exec(p.slice(root.length));
  if (!m) return null;
  let slug = m[1] ?? ''; try { slug = decodeURIComponent(slug); } catch { }
  if (!slug || slug === 'index.html') return LIST_T;
  const it = mark()?.it;
  return typeof it === 'string' && ITEM.test(it) ? { kind: 'project', slug: slug.toLowerCase(), item: it } : { kind: 'project', slug: slug.toLowerCase() };
}
const read = (): Target => (mode === 'path' ? fromPath() : null) ?? fromHash() ?? HOME_T;
const homeHash = fromHash() ? '' : location.hash.slice(1);
const hashOf = (t: Target): string => (t.kind === 'home' ? homeHash : t.kind === 'list' ? 'projects' : 'project-' + t.slug + (t.item ? '--' + t.item : ''));
const hashNow = (): string => location.hash.slice(1).toLowerCase();
/* 다른 코드가 나중에도 location.search를 읽으므로 ? 옵션을 보존한다 */
const keepQ = location.search;
const pathOf = (t: Target): string => root + (t.kind === 'home' ? '' : t.kind === 'list' ? 'projects/' : 'projects/' + encodeURIComponent(t.slug) + '/') + keepQ + (t.kind === 'home' && homeHash ? '#' + homeHash : '');
const markOf = (i: number, t: Target): Mark => t.kind === 'home' && t.app ? { rk: i, app: t.app, pic: t.pic } : (t.kind === 'project' && t.item ? { rk: i, it: t.item } : { rk: i });
const keyOf = (t: Target): string => (t.kind === 'home' ? 'h' : t.kind === 'list' ? 'l' : 'p:' + t.slug + (t.item ? ':' + t.item : ''));

/* 주소만으로는 뒤로인지 앞으로인지 가릴 수 없어 칸 번호를 history.state에 적는다. 칸의 내용은 sessionStorage에 둔다 */
const KEY = 'room.nav.v2';
let cur: Target = read(), idx = 0, trail: (string | undefined)[] = [keyOf(cur)];
/** history.state를 쓸 수 없으면 이웃 칸의 #과 견주어 방향을 어림한다 */
let canMark = true;
const hashAt: (string | undefined)[] = [];
const keep = (): void => { try { sessionStorage.setItem(KEY, JSON.stringify(trail.map(k => k ?? null))); } catch { } };
const stamp = (t: Target, url?: string): void => {
  hashAt[idx] = hashNow();
  if (!canMark) return;
  try { if (url === undefined) history.replaceState(markOf(idx, t), ''); else history.replaceState(markOf(idx, t), '', url); } catch { canMark = false; }
};
{
  const at = rkOf(mark());
  if (at >= 0) {
    let saved: unknown = null; try { saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { }
    idx = at; trail = Array.isArray(saved) ? saved.slice(0, 500).map(k => (typeof k === 'string' ? k : undefined)) : [];
    trail[idx] = keyOf(cur);
  }
  stamp(cur, mode === 'path' ? pathOf(cur) : undefined);
  keep();
}

type Fn = (t: Target, external: boolean) => void;
const subs = new Set<Fn>();
export function onNav(f: Fn): () => void { subs.add(f); return () => { subs.delete(f); }; }
const tell = (external: boolean): void => { for (const f of [...subs]) { try { f(cur, external); } catch (e) { console.error(e); } } };
export const current = (): Target => cur;
export const index = (): number => idx;

let busy = false;                                          // 이 파일이 주소를 바꾸는 동안의 popstate, hashchange는 외부 이동이 아니다
export function visitApp(app: NonNullable<Desktop['app']> | 'port'): void {
  if (app !== 'port' && !(cur.kind === 'home' && cur.app === app)) go({ kind: 'home', app });
}
export function go(t: Target, replace = false, repeat = false): void {
  if (same(t, cur) && !replace && !repeat) return;
  cur = t;
  if (!replace) { idx++; trail.length = idx; hashAt.length = idx; }
  trail[idx] = keyOf(t);
  busy = true;
  try {
    if (mode === 'path') {
      if (replace) history.replaceState(markOf(idx, t), '', pathOf(t)); else history.pushState(markOf(idx, t), '', pathOf(t));
      hashAt[idx] = hashNow();
    } else {
      const h = hashOf(t);
      /* '#x'만 주면 <base>가 있는 문서에서는 다른 주소로 풀린다 */
      if (hashNow() !== h) { if (replace) location.replace(location.href.replace(/#.*$/, '') + '#' + h); else location.hash = h; }
      else if (!replace) history.pushState(markOf(idx, t), '');
      stamp(t);
    }
  } catch (e) { console.error(e); }
  busy = false;
  keep(); tell(false);
}
const known = (i: number): boolean => i >= 0 && i < trail.length && trail[i] !== undefined && trail[i] !== 'h';
export const canBack = (): boolean => known(idx - 1);
export const canForward = (): boolean => known(idx + 1);
export const cameFromList = (): boolean => idx > 0 && trail[idx - 1] === 'l';
export const cameFrom = (t: Target): boolean => idx > 0 && trail[idx - 1] === keyOf(t);
export function back(): void { if (canBack()) history.back(); }
export function forward(): void { if (canForward()) history.forward(); }

function moved(): void {
  if (busy) return;
  const m = mark(), at = rkOf(m);
  let next = read();
  if (next.kind === 'home' && (m?.app === 'guest' || m?.app === 'draw' || m?.app === 'home')) {
    next = { kind: 'home', app: m.app, restored: true, pic: typeof m.pic === 'string' ? m.pic : undefined };
  }
  if (at >= 0) {
    if (at === idx && same(next, cur)) return;             // 같은 이동에 popstate와 hashchange가 둘 다 온다
    idx = at;
  } else if (canMark) {                                    // 표식이 없으면 주소창이나 바깥에서 새로 생긴 칸이다
    idx++; trail.length = idx; hashAt.length = idx;
  } else {
    const h = hashNow();
    if (same(next, cur) && hashAt[idx] === h) return;
    if (idx > 0 && hashAt[idx - 1] === h) idx--;
    else if (idx < hashAt.length - 1 && hashAt[idx + 1] === h) idx++;
    else { idx++; trail.length = idx; hashAt.length = idx; }
  }
  trail[idx] = keyOf(next); cur = next;
  if (at < 0) stamp(next); else hashAt[idx] = hashNow();
  keep(); tell(true);
}
addEventListener('popstate', moved);
addEventListener('hashchange', moved);

/** 틀 안이고 공개 사이트의 주소도 모르면 null */
export function shareUrl(slug: string): string | null {
  if (!SLUG.test(slug)) return null;
  if (site) return site + 'projects/' + slug + '/';
  if (mode === 'path') return location.origin + root + 'projects/' + slug + '/';
  return framed ? null : location.href.split('#')[0] + '#project-' + slug;
}

/* 시작 페이지는 제목이 이미 프로젝트 이름이라 원래 제목을 <html data-title>에서 읽는다 */
const baseTitle = document.documentElement.dataset.title || document.title;
export function setTitle(name?: string | null): void {
  const t = name || baseTitle;
  if (document.title !== t) document.title = t;
}
