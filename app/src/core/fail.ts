import { illustration, messages, type ErrorKind } from '../branding/errors.js';
import { language, subscribe } from './preferences';
import { translate as tr } from '../i18n/desktop';
/* WebGL이 없는 브라우저에서도 동작해야 하므로 three와 react를 불러오지 않는다. */

import { holdRoomUI } from './env';
import { cameForProject, onPlainLeft, openPlain, plainOn } from './plain';

declare global {
  interface Window {
    __bootFail?: (text: string, go?: (() => void) | null, label?: string) => boolean;
    __failed?: number;
    __bootArt?: { el: Element; done: (cb: () => void) => void; show: () => void; wake?: () => void };
  }
}

export const TEXT = {
  busy: 'Getting the room ready',
  load: 'Could not load the room.',
  noGL: 'This browser cannot show the 3D room.',
  stopped: 'The room stopped drawing.'
};
const RETRY = 'Try again', PROJECTS = 'View projects \u2197', NO_OPEN = 'Could not open. Try again';
interface Note { kind?: ErrorKind; text: string; go?: () => void; label?: string }
const st = { loading: true, lost: false, note: null as Note | null, noOpen: false };
/** 그래픽 가속이 잠깐 막힌 경우에는 페이지를 새로 열면 풀릴 수 있다 */
export const reload = (): void => { location.reload(); };
export const noteUp = (): boolean => !!st.note;

function coverEl(make: boolean): HTMLElement | null {
  let b = document.getElementById('boot');
  if (!b && make) {
    b = document.createElement('div'); b.id = 'boot'; b.setAttribute('role', 'status');
    b.innerHTML = '<div class="bt"><p id="boot-t"></p><button type="button" id="boot-b" hidden></button></div>';
    const art = window.__bootArt;
    if (art) { try { b.firstElementChild?.insertBefore(art.el, b.firstElementChild.firstChild); art.show(); } catch (e) { console.error(e); } }
    const hud = document.getElementById('hud');
    if (hud?.parentNode) hud.parentNode.insertBefore(b, hud); else document.body.appendChild(b);
  }
  return b;
}
function paint(): void {
  /* 앱을 창 전체로 읽는 중에는 방이 보이지 않으므로 그래픽이 끊겨도 덮지 않는다 */
  const show = st.loading || !!st.note || (st.lost && !document.body.classList.contains('full'));
  const b = coverEl(show);
  holdRoomUI('cover', show);
  if (!b) return;
  if (!show) { if (!b.classList.contains('out')) { b.classList.add('out'); setTimeout(() => { if (b.classList.contains('out')) b.remove(); }, 700); } return; }
  const t = b.querySelector<HTMLElement>('#boot-t'), k = b.querySelector<HTMLButtonElement>('#boot-b'), n = st.note, lang = language();
  b.classList.remove('out'); b.classList.toggle('fail', !!n);
  const text = n?.kind ? messages[n.kind][lang === 'ko' ? 0 : 1] : tr(n ? n.text : TEXT.busy); if (t) { if (t.textContent !== text) t.textContent = text; if (t.lang !== lang) t.lang = lang; }
  if (k) { k.hidden = !n?.go; if (n?.go) { const l = tr(n.label ?? RETRY); if (k.textContent !== l) k.textContent = l; k.lang = lang; k.onclick = () => { n.go?.(); }; } else k.onclick = null; }
  const previous = b.querySelector<HTMLElement>('.boot-cat');
  const kind = n?.kind ?? 'avatar';
  if (!n || previous?.dataset.kind !== kind) {
    previous?.remove();
    if (n && t) {
      const cat = document.createElement('span');
      cat.className = 'boot-cat';
      cat.dataset.kind = kind;
      cat.innerHTML = illustration(kind);
      if (/^\d+$/.test(kind)) {
        const code = document.createElement('span');
        code.className = 'error-code';
        code.textContent = kind;
        cat.append(code);
      }
      t.before(cat);
    }
  }
  let pb = b.querySelector<HTMLButtonElement>('#boot-p');
  if (n && !pb) {
    pb = document.createElement('button'); pb.type = 'button'; pb.id = 'boot-p';
    pb.onclick = () => { void plainOr(); };
    (k?.parentElement ?? b.querySelector('.bt') ?? b).append(pb);
  } else if (!n && pb) { pb.remove(); pb = null; }
  if (pb) { const l = tr(st.noOpen ? NO_OPEN : PROJECTS); if (pb.textContent !== l) pb.textContent = l; pb.lang = lang; }
  if (n) {
    window.__failed = 1;
    const l = document.getElementById('load'); if (l && l.textContent) l.textContent = '';
  } else { try { window.__bootArt?.wake?.(); } catch (e) { console.error(e); } }
}
subscribe(() => { if (st.loading || st.note || st.lost) paint(); });
onPlainLeft.push(() => { if (st.note) paint(); });
/** 받는 동안 단추를 disabled로 두면 초점을 잃으므로 그대로 둔다 */
let opening = false;
async function plainOr(): Promise<void> {
  if (opening) return; opening = true;
  let ok = false;
  try { ok = await openPlain('port'); } finally { opening = false; }
  if (st.noOpen !== !ok) { st.noOpen = !ok; paint(); }
}

let artDone = false;
export function bootDone(): void {
  st.loading = false;
  const art = window.__bootArt;
  if (art && !artDone && !st.note && !st.lost) { artDone = true; try { art.done(paint); return; } catch (e) { console.error(e); } }
  paint();
}
export function bootBusy(): void { st.note = null; st.noOpen = false; window.__failed = 0; paint(); }
export function bootFail(text: string, go?: () => void, label?: string, status?: number): void {
  const code = String(status) as ErrorKind;
  const kind = text !== TEXT.load ? undefined : !navigator.onLine ? 'offline' :
    Object.hasOwn(messages, code) ? code : 'avatar';
  st.note = { text, go, label, kind }; paint();
  if (!autoPlain && (cameForProject() || text === TEXT.noGL) && !plainOn()) { autoPlain = true; void openPlain('port'); }
}
let autoPlain = false;
export function halt(): void { bootFail(TEXT.stopped, reload); }

/* 브라우저가 그래픽 컨텍스트를 거둬 가면 돌아올 때까지 덮어 두고, 오래 걸리면 다시 열기를 권한다. */
const LOST_WAIT_MS = 8000;
export function watchContext(canvas: HTMLCanvasElement, onRestore: () => void): void {
  let timer = 0, poll = 0; const lostNote: Note = { text: TEXT.stopped, go: reload };
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();                                    // 막지 않으면 컨텍스트를 돌려받지 못한다
    st.lost = true; paint();
    clearTimeout(timer); timer = window.setTimeout(() => { if (st.lost && !st.note) { st.note = lostNote; paint(); } }, LOST_WAIT_MS);
    clearInterval(poll); poll = window.setInterval(paint, 1000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer); clearInterval(poll);
    if (st.note === lostNote) { st.note = null; window.__failed = 0; }
    try { onRestore(); } catch (e) { console.error(e); }
    requestAnimationFrame(() => requestAnimationFrame(() => { st.lost = false; paint(); }));
  });
}

/* 같은 오류가 이어지면 먼저 카메라 효과를 끄고, 그래도 안 되면 그리기를 멈춘다. */
let bad = 0, logged = 0;
export function frameOk(): void { bad = 0; }
export function frameError(e: unknown, fxOn: boolean): 'go' | 'nofx' | 'stop' {
  if (logged < 2) { logged++; console.error(e); errors++; }
  if (++bad < 5) return 'go';
  if (fxOn) { bad = 0; return 'nofx'; }
  return bad < 20 ? 'go' : 'stop';
}

/* 시작한 뒤의 오류는 방을 멈추지 않고 개수만 센다 (#perf 계기판). 오류 내용은 보관하지 않는다. */
let errors = 0;
export const errorCount = (): number => errors;
addEventListener('error', e => { if (e.target === window || !(e.target instanceof Element)) errors++; });
addEventListener('unhandledrejection', () => { errors++; });
