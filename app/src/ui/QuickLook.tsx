import { useCallback, useEffect, useRef, useState, type KeyboardEvent as RKey, type PointerEvent as RPointer } from 'react';
import { ytId } from '../data/markdown';
import { type Lang } from '../core/preferences';
import { UI } from '../i18n';
import { type Shot, type Card, textOf, langOf, type Item, shotName, shotNote } from './portfolioData';
import { ic, I, Img, useBox, ratio, Doc, Video } from './PortfolioViews';

export type Look = { kind: 'shots'; at: number } | { kind: 'video' } | { kind: 'doc'; id: string };
/* s: 배율(1이면 그림 전체), x, y: 가운데에서 벗어난 거리(px), url: 어느 그림의 것인지 */
interface Zoom { url: string; s: number; x: number; y: number }
const Z_MAX = 4, Z_STEPS = [1, 1.5, 2, 3, 4], Z_CLICK = 2;
const zStep = (s: number, d: 1 | -1): number => (d > 0 ? Z_STEPS.find(v => v > s + 0.01) ?? Z_MAX : [...Z_STEPS].reverse().find(v => v < s - 0.01) ?? 1);
const zClamp = (s: number): number => Math.max(1, Math.min(Z_MAX, s));
function ZoomPic({ shot, alt, z, set, gone }: { shot: Shot; alt: string; z: Zoom; set: (f: (z: Zoom) => Zoom) => void; gone: () => void }) {
  const [ref, box] = useBox<HTMLDivElement>(), r = ratio(shot);
  const bw = Math.max(1, Math.min(box.w, box.h * r)), bh = bw / r;
  const lim = (v: Zoom): Zoom => {
    const mx = Math.max(0, (bw * v.s - box.w) / 2), my = Math.max(0, (bh * v.s - box.h) / 2);
    return { ...v, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) };
  };
  const c = lim(z), ready = box.w > 0 && box.h > 0;
  useEffect(() => { if (ready && (c.x !== z.x || c.y !== z.y)) set(lim); });
  const live = useRef({ c, lim, set }); live.current = { c, lim, set };
  const rel = useCallback((e: { clientX: number; clientY: number }): { x: number; y: number } => { const b = ref.current!.getBoundingClientRect(); return { x: e.clientX - b.left - b.width / 2, y: e.clientY - b.top - b.height / 2 }; }, [ref]);
  const zoomAt = (s2: number, px: number, py: number): void => { const { c: v, lim: l, set: st } = live.current, k = s2 / v.s; st(() => l({ ...v, s: s2, x: px - (px - v.x) * k, y: py - (py - v.y) * k })); };
  const pts = useRef(new Map<number, { x: number; y: number }>()), multi = useRef(false);
  const act = useRef<{ kind: 'drag'; px: number; py: number; x: number; y: number; moved: boolean; onPic: boolean } | { kind: 'pinch'; d: number; mx: number; my: number; s: number; x: number; y: number } | null>(null);
  const begin = (onPic: boolean): void => {
    const p = [...pts.current.values()], v = live.current.c;
    if (p.length === 1) act.current = { kind: 'drag', px: p[0].x, py: p[0].y, x: v.x, y: v.y, moved: false, onPic };
    else if (p.length >= 2) { multi.current = true; act.current = { kind: 'pinch', d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2, s: v.s, x: v.x, y: v.y }; }
    else act.current = null;
  };
  const down = (e: RPointer<HTMLDivElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
    pts.current.set(e.pointerId, rel(e));
    begin(!!(e.target as HTMLElement).closest('.zi'));
  };
  const move = (e: RPointer<HTMLDivElement>): void => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, rel(e));
    const p = [...pts.current.values()], a = act.current;
    if (!a) return;
    if (a.kind === 'pinch') {
      if (p.length < 2) return;
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2, s2 = zClamp(a.s * d / a.d), k = s2 / a.s;
      set(v => lim({ ...v, s: s2, x: mx - (a.mx - a.x) * k, y: my - (a.my - a.y) * k }));
    } else {
      const dx = p[0].x - a.px, dy = p[0].y - a.py;
      if (!a.moved && Math.hypot(dx, dy) > 5) a.moved = true;
      if (a.moved && live.current.c.s > 1) set(v => lim({ ...v, x: a.x + dx, y: a.y + dy }));
    }
  };
  const up = (e: RPointer<HTMLDivElement>): void => {
    const at = pts.current.get(e.pointerId);
    if (!at) return;
    pts.current.delete(e.pointerId);
    if (pts.current.size > 0) { begin(false); return; }
    const a = act.current, tap = e.type === 'pointerup' && !!a && a.kind === 'drag' && !a.moved && a.onPic && !multi.current;
    act.current = null; multi.current = false;
    if (tap) { if (live.current.c.s > 1) set(v => ({ ...v, s: 1, x: 0, y: 0 })); else zoomAt(Z_CLICK, at.x, at.y); }
  };
  useEffect(() => {                                              // React의 휠 이벤트로는 기본 동작을 막을 수 없어 직접 건다
    const el = ref.current; if (!el) return;
    const f = (e: WheelEvent): void => {
      const { c: v, lim: l, set: st } = live.current;
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); const p = rel(e); zoomAt(zClamp(v.s * Math.exp(-e.deltaY * 0.01)), p.x, p.y); }
      else if (v.s > 1) { e.preventDefault(); st(x => l({ ...x, x: x.x - e.deltaX, y: x.y - e.deltaY })); }
    };
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f);
  }, [ref, rel]);
  return (
    <div className={'zv' + (c.s > 1 ? ' in' : '')} data-part="picture" data-scale={Math.round(c.s * 100)} ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {ready && <span className="zi" style={{ width: bw * c.s, height: bh * c.s, transform: 'translate(calc(-50% + ' + c.x + 'px),calc(-50% + ' + c.y + 'px))' }}><Img key={shot.url} p={shot} alt={alt} eager gone={gone} /></span>}
    </div>
  );
}
export function QuickLook({ c, look, shots, items, lang, narrow, live, set, close, gone }:
  { c: Card; look: Look; shots: Shot[]; items: Item[]; lang: Lang; narrow: boolean; live: boolean; set: (l: Look) => void; close: () => void; gone: (u: string) => void }) {
  const t = UI[lang], box = useRef<HTMLDivElement>(null), x = useRef<HTMLButtonElement>(null), title = textOf(c, lang).title;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    x.current?.focus({ preventScroll: true });
    return () => { if (before && document.contains(before)) before.focus({ preventScroll: true }); };
  }, []);
  const n = shots.length, at = look.kind === 'shots' ? Math.min(look.at, n - 1) : 0;
  const cur = look.kind === 'shots' ? shots[at] || null : null;
  const [zRaw, setZRaw] = useState<Zoom>({ url: '', s: 1, x: 0, y: 0 });
  const url = cur ? cur.url : '', fresh = (v: Zoom): Zoom => (v.url === url ? v : { url, s: 1, x: 0, y: 0 });
  const z = fresh(zRaw), setZ = (f: (v: Zoom) => Zoom): void => setZRaw(v => f(fresh(v)));
  const zoomBy = (d: 1 | -1): void => setZ(v => { const s = zStep(v.s, d), k = s / v.s; return { ...v, s, x: v.x * k, y: v.y * k }; });
  const zoomReset = (): void => setZ(v => ({ ...v, s: 1, x: 0, y: 0 }));
  const step = (d: number): void => { if (look.kind === 'shots' && at + d >= 0 && at + d < n) set({ kind: 'shots', at: at + d }); };
  const onKey = (e: RKey): void => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (cur && (e.key === '+' || e.key === '=')) { e.preventDefault(); zoomBy(1); }
    else if (cur && (e.key === '-' || e.key === '_')) { e.preventDefault(); zoomBy(-1); }
    else if (cur && e.key === '0') { e.preventDefault(); zoomReset(); }
    else if (e.key === ' ' && !(e.target as HTMLElement).closest('button,a')) { e.preventDefault(); close(); }
    else if (e.key === 'Tab') {
      const f = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]') || [])].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const a = document.activeElement, first = f[0], last = f[f.length - 1];
      if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }
  };
  const yt = look.kind === 'video' ? ytId(c.youtube_url) : null;
  const doc = look.kind === 'doc' ? items.find(i => i.id === look.id && i.kind === 'doc') as Extract<Item, { kind: 'doc' }> | undefined : undefined;
  if (!cur && !yt && !doc) return null;
  const name = cur ? shotName(cur, at, lang) : yt ? t.demo : doc!.name;
  const sub = cur ? t.nth(title, n, at) : title + ', ' + (yt ? t.video : t.doc);
  const pic = cur
    ? <ZoomPic shot={cur} alt={name} z={z} set={setZ} gone={() => gone(cur.url)} />
    : yt ? <span className="pic v"><Video yt={yt} title={title + ' ' + t.demo} live={live} lang={lang} /></span>
      : <div className="pic d"><Doc name={doc!.name} body={doc!.body} lang={langOf(c, lang)} /></div>;
  const note = cur ? shotNote(cur, lang) : '';
  /* disabled로 두면 누르던 단추에서 초점이 빠지므로 흐리게만 한다 */
  const zoomUi = cur && (
    <div className="zc" role="group" aria-label={t.zoom} data-part="zoom">
      <button type="button" className="ib" data-act="zoom-out" aria-label={t.zoomOut} title={t.zoomOut} aria-disabled={z.s <= 1} onClick={() => zoomBy(-1)}>{ic(I.minus, 14)}</button>
      <output data-part="scale" aria-live="polite">{Math.round(z.s * 100)}%</output>
      <button type="button" className="ib" data-act="zoom-in" aria-label={t.zoomIn} title={t.zoomIn} aria-disabled={z.s >= Z_MAX} onClick={() => zoomBy(1)}>{ic(I.plus, 14)}</button>
      <button type="button" className="zr" data-act="zoom-reset" aria-disabled={z.s === 1 && z.x === 0 && z.y === 0} onClick={zoomReset}>{t.zoomReset}</button>
    </div>
  );
  return (
    <div className={'ql' + (narrow ? ' m' : '') + (cur ? ' s' : '')} id="port-look" onClick={e => { if (e.target === e.currentTarget) close(); }} onKeyDown={onKey}>
      {/* tabIndex -1: 빈 곳을 눌러도 초점이 이 창 안에 남는다 */}
      <div className="qlw" role="dialog" aria-modal="true" aria-label={t.quick + ', ' + name} ref={box} lang={lang} tabIndex={-1}>
        <div className="qlh">
          {!narrow && <button type="button" className="ib" ref={x} data-act="close" aria-label={t.close} onClick={close}>{ic(I.close, 14)}</button>}
          <div className="qlt"><h2>{name}</h2><span data-part="where">{sub}</span></div>
          {!narrow && zoomUi}
          {narrow && <button type="button" className="done" ref={x} data-act="close" onClick={close}>{t.done}</button>}
        </div>
        {narrow && zoomUi && <div className="qlz">{zoomUi}</div>}
        <div className="qlb">
          {!narrow && cur && <button type="button" className="rb" data-act="prev" aria-label={t.prevShot} aria-disabled={at === 0} onClick={() => step(-1)}>{ic(I.back)}</button>}
          <div className="qlp">{pic}{note && <p className="note">{note}</p>}</div>
          {!narrow && cur && <button type="button" className="rb" data-act="next" aria-label={t.nextShot} aria-disabled={at === n - 1} onClick={() => step(1)}>{ic(I.fwd)}</button>}
        </div>
        {narrow && cur && n > 1 && <div className="qls" role="listbox" aria-label={t.screens} aria-orientation="horizontal">
          {shots.map((s, i) => <button key={s.url} type="button" role="option" aria-selected={i === at} className={i === at ? 'hit' : ''} onClick={() => { if (i !== at) set({ kind: 'shots', at: i }); }}>
            <span className="slot t"><Img p={s} alt="" gone={() => gone(s.url)} /></span><span className="nm">{shotName(s, i, lang)}</span></button>)}
        </div>}
      </div>
    </div>
  );
}
