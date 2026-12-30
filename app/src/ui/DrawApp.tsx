import { translate as tr } from '../i18n/desktop';
import { useEffect, useRef, useState } from 'react';
import { floodFill, hasInk } from './ink';
import { addDrawing } from '../data/drawings';
import { gbErr, gbOn, prepareGuest, saveGuest } from '../data/guestbook';
import { useCmd, useUI } from './hooks';
import { bridge, getUI, setCloseGuard } from './store';
import { hideToast, showToast } from './toast';

const colors = ['#2b2438', '#ff6b4a', '#f2b544', '#2f9e8f', '#3d7bd9', '#e86fa8', '#8a5a3c', '#ffffff'];
const names = ['Navy', 'Orange', 'Yellow', 'Teal', 'Blue', 'Pink', 'Brown', 'White'];
interface P { x: number; y: number }
const ic = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
/* 메모리를 줄이려고 최근 단계만 종이 전체(full)를 들고, 아래 단계는 바로 위와 다른 영역의 픽셀(px)만 남긴다. */
interface Step { full: ImageData | null; x: number; y: number; w: number; h: number; px: Uint8ClampedArray | null }
function shrink(st: Step, next: ImageData): void {
  const a = st.full; if (!a) return;
  const W = a.width, H = a.height, n = W * H;
  if (next.width !== W || next.height !== H || a.data.byteOffset % 4 || next.data.byteOffset % 4 || a.data.length !== n * 4 || next.data.length !== n * 4) return;
  const p = new Uint32Array(a.data.buffer, a.data.byteOffset, n), q = new Uint32Array(next.data.buffer, next.data.byteOffset, n);
  let i = 0; while (i < n && p[i] === q[i]) i++;
  if (i === n) { st.x = st.y = st.w = st.h = 0; st.px = null; st.full = null; return; }
  let j = n - 1; while (p[j] === q[j]) j--;
  const y0 = (i / W) | 0, y1 = ((j / W) | 0) + 1; let x0 = W, x1 = 0;
  for (let y = y0; y < y1; y++) {
    const o = y * W; let x = 0; while (x < x0 && p[o + x] === q[o + x]) x++; x0 = x;
    x = W - 1; while (x >= x1 && p[o + x] === q[o + x]) x--; if (x + 1 > x1) x1 = x + 1;
  }
  const w = x1 - x0, h = y1 - y0, px = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) { const o = ((y0 + r) * W + x0) * 4; px.set(a.data.subarray(o, o + w * 4), r * w * 4); }
  st.x = x0; st.y = y0; st.w = w; st.h = h; st.px = px; st.full = null;
}

export function DrawApp() {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const humanRef = useRef<HTMLDivElement>(null);
  /* sure: 종이에 무언가 남은 것이 확실한지. 확실하면 전체 픽셀을 읽지 않는다 */
  const pen = useRef({ color: colors[0], eraser: false, size: 8, drawing: false, last: null as P | null, undo: [] as Step[], sure: false });
  const [color, setColor] = useState(colors[0]);
  const [tool, setTool] = useState<'pen' | 'eraser' | 'fill'>('pen');
  const eraser = tool === 'eraser';
  const [size, setSize] = useState(8);
  const [undoN, setUndoN] = useState(0);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [ink, setInk] = useState(false);
  const shown = useUI(s => s.view === 'draw');
  useEffect(() => { if (ink) prepareGuest(); }, [ink]);
  useEffect(() => { if (!shown) humanRef.current?.closest('dialog')?.close(); }, [shown]);
  const busyRef = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  pen.current.color = color; pen.current.eraser = eraser; pen.current.size = size;

  const ctx = (): CanvasRenderingContext2D => cvRef.current!.getContext('2d')!;
  const blank = (): void => { const cv = cvRef.current!, g = ctx(); g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); pen.current.sure = false; };
  useEffect(blank, []);
  const inkNow = (): boolean => { const cv = cvRef.current!; return hasInk(ctx().getImageData(0, 0, cv.width, cv.height).data); };
  const check = (): void => setInk(inkNow());
  const white = (): boolean => pen.current.eraser || pen.current.color === '#ffffff';
  const checkStroke = (): void => { if (pen.current.sure) setInk(true); else check(); };
  /* Closing asks first only while an unposted drawing would be lost */
  const kept = useRef(true);
  useEffect(() => {
    setCloseGuard('draw', () => {
      const cv = cvRef.current; if (!cv || kept.current) return false;
      return hasInk(cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data);
    });
    return () => setCloseGuard('draw', null);
  }, []);
  /* 탭을 닫거나 새로 고칠 때도 올리지 않은 그림을 지킨다 */
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent): void => {
      const cv = cvRef.current; if (!cv || kept.current) return;
      if (!hasInk(cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data)) return;
      e.preventDefault(); e.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);

  /* 기울어진 3D 화면에서는 이벤트의 요소 좌표를 그대로 쓸 수 없어 화면 픽셀로 바꿔 받는다 */
  function pt(e: React.PointerEvent): P {
    const cv = cvRef.current!, m = bridge.macPoint(e);
    if (m) { const o = bridge.offsetInMac(cv); return { x: (m.x - o.x) / cv.offsetWidth * cv.width, y: (m.y - o.y) / cv.offsetHeight * cv.height }; }
    const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * cv.width, y: (e.clientY - r.top) / r.height * cv.height };
  }
  function stroke(a: P, b: P): void {
    const g = ctx(), s = pen.current;
    g.strokeStyle = s.eraser ? '#ffffff' : s.color; g.lineWidth = s.size * (s.eraser ? 2 : 1);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  function remember(): void {
    const cv = cvRef.current!, u = pen.current.undo, now = ctx().getImageData(0, 0, cv.width, cv.height), top = u[u.length - 1];
    if (top) shrink(top, now);
    u.push({ full: now, x: 0, y: 0, w: 0, h: 0, px: null }); if (u.length > 25) u.shift();
    kept.current = false;
    setUndoN(u.length);
    hideToast('draw');
  }
  function undo(): void {
    if (busyRef.current) return;
    const u = pen.current.undo, d = u.pop(), f = d?.full;
    if (f) {
      ctx().putImageData(f, 0, 0); kept.current = false; pen.current.sure = false;
      const b = u[u.length - 1];
      if (b && !b.full) {
        const px = b.px; if (px) for (let r = 0; r < b.h; r++) f.data.set(px.subarray(r * b.w * 4, (r + 1) * b.w * 4), ((b.y + r) * f.width + b.x) * 4);
        b.full = f; b.px = null;
      }
    }
    setUndoN(u.length); check();
  }
  function fresh(): void { blank(); pen.current.undo = []; pen.current.drawing = false; setUndoN(0); setTitle(''); setInk(false); kept.current = true; }
  function posted(pending: boolean): void {
    if (!alive.current) return;
    fresh();
    if (pending) { showToast({ app: 'draw', text: tr('Sent. It shows up once approved.') }); return; }
    const u = getUI();
    if (u.view === 'draw' && !u.leaving) { hideToast('draw'); bridge.showView('guest'); }
    else showToast({ app: 'draw', text: tr('Posted to the guestbook.'), keep: true });   // 올리는 사이 다른 창으로 갔으면 방명록을 열지 않고 알림만 남긴다
  }
  const again = useRef<() => void>(() => {});
  const failed = (why: string): void => { if (alive.current) showToast({ app: 'draw', text: tr('Not posted. ') + why, bad: true, action: { label: tr('Try again'), run: () => again.current() } }); };

  function save(): void {
    if (busyRef.current) return;
    if (!inkNow()) { setInk(false); return; }
    const c = cvRef.current!;
    const t = title.trim() || tr('Untitled');
    hideToast('draw');
    if (gbOn) {
      busyRef.current = true; pen.current.drawing = false; setBusy(true);
      saveGuest(c, t, humanRef.current!).then(r => posted(r.pending), (e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) failed(tr(gbErr(e))); })
        .finally(() => { busyRef.current = false; if (alive.current) setBusy(false); });
      return;
    }
    const ok = addDrawing({ id: Date.now().toString(36), title: t, src: c.toDataURL('image/jpeg', 0.86), at: Date.now() });
    if (ok) posted(false); else failed(tr('This browser could not save it.'));
  }

  again.current = save;
  const clear = (): void => { if (busyRef.current) return; remember(); blank(); setInk(false); };
  /* 제목 칸 안에서는 글의 되돌리기를 그대로 둔다 */
  const undoRef = useRef(undo); undoRef.current = undo;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || getUI().view !== 'draw' || getUI().ask) return;
      const t = e.target as Element | null; if (t && typeof t.closest === 'function' && t.closest('input, textarea')) return;
      e.preventDefault(); undoRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); hideToast('draw'); };
  }, []);
  useCmd('draw', name => {
    if (name === 'undo') undo(); else if (name === 'clear') clear(); else if (name === 'save') save();
    else if (name === 'pen' || name === 'eraser' || name === 'fill') setTool(name);
  });

  return (
    <div className="paint">
      <div className="prail" role="toolbar" aria-label={tr('Tools')}>
        <button type="button" className="tool" id="pen" aria-label={tr('Pen')} title={tr('Pen')} aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>
          <svg {...ic}><path d="M14 4l6 6L9 21H3v-6z" /><path d="M12 6l6 6" /></svg>
        </button>
        <button type="button" className="tool" id="eraser" aria-label={tr('Eraser')} title={tr('Eraser')} aria-pressed={eraser} onClick={() => setTool(eraser ? 'pen' : 'eraser')}>
          <svg {...ic}><path d="M8.5 20L3 14.5a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0l6.5 6.5a2 2 0 0 1 0 2.8L13.3 20z" /><path d="M7.5 8l8.5 8.5" /><path d="M8.5 20H21" /></svg>
        </button>
        <button type="button" className="tool" id="fill" aria-label={tr('Fill')} title={tr('Fill')} aria-pressed={tool === 'fill'} onClick={() => setTool('fill')}>
          <svg {...ic}><path d="m3 12 9-9 8 8-9 9a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3ZM5 3l7 7M4 12h15" /><path d="M20 15q-4 6 0 6t0-6Z" fill="currentColor" /></svg>
        </button>
        <i className="sep" aria-hidden="true" />
        <button type="button" className="tool" id="undo" aria-label={tr('Undo')} title={tr('Undo')} disabled={!undoN || busy} onClick={undo}>
          <svg {...ic}><path d="M8 5L3 10l5 5" /><path d="M3 10h11a6 6 0 0 1 0 12h-3" /></svg>
        </button>
        <button type="button" className="tool" id="clear" aria-label={tr('Clear all')} title={tr('Clear all')} disabled={busy} onClick={clear}>
          <svg {...ic}><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></svg>
        </button>
      </div>
      <div className="pmain">
        <div className="ptop">
        <input type="text" id="d-title" ref={titleRef} aria-label={tr('Title')} maxLength={40} placeholder={tr('Title')} autoComplete="off" enterKeyHint="done" readOnly={busy} value={title}
          onChange={e => setTitle(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }} />
        <button type="button" className="btn main" id="save" disabled={busy || !ink} aria-busy={busy} onClick={save}>{busy ? tr('Posting...') : tr('Post to guestbook')}</button>
        </div>
        <div className="pstage">
        <canvas id="cv" ref={cvRef} width={800} height={600} aria-label={tr('Canvas')}
          onPointerDown={e => {
            if (!e.isPrimary || busyRef.current) return;
            titleRef.current?.blur();
            const s = pen.current, cv = e.currentTarget, p = pt(e);
            if (tool === 'fill') {
              const image = ctx().getImageData(0, 0, cv.width, cv.height);
              if (!floodFill(image, p.x, p.y, color)) return;
              remember(); ctx().putImageData(image, 0, 0);
              s.sure = hasInk(image.data); setInk(s.sure);
              return;
            }
            try { cv.setPointerCapture(e.pointerId); } catch { }
            s.drawing = true; remember(); s.last = p; stroke(p, { x: p.x + 0.01, y: p.y });
            s.sure = !white() && s.size >= 2 && p.x >= 0 && p.x <= cv.width && p.y >= 0 && p.y <= cv.height;
            checkStroke();
          }}
          onPointerMove={e => { const s = pen.current; if (!e.isPrimary || !s.drawing || !s.last) return; const p = pt(e); stroke(s.last, p); s.last = p; if (white()) s.sure = false; }}
          onPointerUp={() => { if (pen.current.drawing) { pen.current.drawing = false; checkStroke(); } }} onPointerCancel={() => { if (pen.current.drawing) { pen.current.drawing = false; checkStroke(); } }} />
        </div>
      </div>
      <div className="pside">
        <div className="sw" id="sw" role="group" aria-label={tr('Colors')}>
          {colors.map((c, i) => <button key={c} type="button" style={{ backgroundColor: c }} aria-label={tr(names[i])} title={tr(names[i])} aria-pressed={!eraser ? c === color : false} data-c={c}
            onClick={() => { setColor(c); if (eraser) setTool('pen'); }} />)}
        </div>
        <div className="psize">
          <span className="dot" aria-hidden="true"><i style={{ '--s': size * (eraser ? 2 : 1), background: eraser ? '#ffffff' : color } as React.CSSProperties} /></span>
          <input type="range" id="size" aria-label={tr('Brush size')} min={2} max={40} value={size} onChange={e => setSize(+e.currentTarget.value)} />
        </div>
        <p className="pnote" id="d-note">{gbOn ? tr('Posted drawings are public: every visitor can see them.') : tr('Drawings stay in this browser only.')}</p>
        <dialog className="human" aria-label={tr('Human check')} onKeyDown={e => e.stopPropagation()}>
          <strong>{tr('Human check')}</strong>
          <div id="human" ref={humanRef} />
          <button type="button" className="btn" onClick={e => e.currentTarget.closest('dialog')?.close()}>{tr('Cancel')}</button>
        </dialog>
      </div>
    </div>
  );
}
