declare global {
  interface Window {
    __bootFail?: (text: string, go?: (() => void) | null, label?: string) => boolean;
    __failed?: number;
    __roomErrors?: { at: number; kind: string; text: string }[];
  }
}

export const TEXT = {
  busy: 'Getting the room ready',
  load: 'Could not load the room.',
  noGL: 'This browser cannot show the 3D room.',
  stopped: 'The room stopped drawing.'
};
interface Note { text: string; go?: () => void; label?: string }
const st = { loading: true, lost: false, note: null as Note | null };
const reload = (): void => { location.reload(); };

function coverEl(make: boolean): HTMLElement | null {
  let b = document.getElementById('boot');
  if (!b && make) {
    b = document.createElement('div'); b.id = 'boot'; b.setAttribute('role', 'status');
    b.innerHTML = '<div class="bt"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><p id="boot-t"></p><button type="button" id="boot-b" hidden></button></div>';
    const hud = document.getElementById('hud');
    if (hud?.parentNode) hud.parentNode.insertBefore(b, hud); else document.body.appendChild(b);
  }
  return b;
}
function paint(): void {
  const show = st.loading || !!st.note || (st.lost && !document.body.classList.contains('full'));
  const b = coverEl(show); if (!b) return;
  if (!show) { if (!b.classList.contains('out')) { b.classList.add('out'); setTimeout(() => { if (b.classList.contains('out')) b.remove(); }, 700); } return; }
  const t = b.querySelector<HTMLElement>('#boot-t'), k = b.querySelector<HTMLButtonElement>('#boot-b'), n = st.note;
  b.classList.remove('out'); b.classList.toggle('fail', !!n);
  const text = n ? n.text : TEXT.busy; if (t && t.textContent !== text) t.textContent = text;
  if (k) { k.hidden = !n?.go; if (n?.go) { k.textContent = n.label ?? 'Try again'; k.onclick = () => { n.go?.(); }; } else k.onclick = null; }
  if (n) window.__failed = 1;
}

export function bootDone(): void { st.loading = false; paint(); }
export function bootBusy(): void { st.note = null; window.__failed = 0; paint(); }
export function bootFail(text: string, go?: () => void, label?: string): void { st.note = { text, go, label }; paint(); }
export function halt(): void { bootFail(TEXT.stopped, reload); }
export const failing = (): boolean => !!st.note;

const LOST_WAIT_MS = 8000;
export function watchContext(canvas: HTMLCanvasElement, onRestore: () => void): void {
  let timer = 0, poll = 0; const lostNote: Note = { text: TEXT.stopped, go: reload };
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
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

let bad = 0, logged = 0;
export function frameOk(): void { bad = 0; }
export function frameError(e: unknown, fxOn: boolean): 'go' | 'nofx' | 'stop' {
  if (logged < 2) { logged++; console.error(e); note('frame', e); }
  if (++bad < 5) return 'go';
  if (fxOn) { bad = 0; return 'nofx'; }
  return bad < 20 ? 'go' : 'stop';
}

function note(kind: string, e: unknown): void {
  const text = e instanceof Error ? e.message : typeof e === 'string' ? e : (() => { try { return String(e); } catch { return '?'; } })();
  const log = (window.__roomErrors ||= []); log.push({ at: Date.now(), kind, text: text.slice(0, 200) }); if (log.length > 20) log.shift();
}
export const errorCount = (): number => window.__roomErrors?.length ?? 0;
addEventListener('error', e => { if (e.target === window || !(e.target instanceof Element)) note('error', e.error ?? e.message); });
addEventListener('unhandledrejection', e => { note('promise', e.reason); });
