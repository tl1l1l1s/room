import { translate as tr, actionLabel } from '../i18n/desktop';
import { current, go, onNav } from '../core/route';
import { language } from '../core/preferences';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getList, type LocalDrawing } from '../data/drawings';
import { gbErr, gbOn, guestUrl, listGuest, type GuestItem } from '../data/guestbook';
import { useCmd, useOnShow, useUI } from './hooks';
import { bridge } from './store';

const PAGE = 60;
type Remote = { kind: 'note'; text: string; retry?: boolean } | { kind: 'list'; rows: GuestItem[]; next: string | null; more?: 'busy' | 'fail' };
interface Pic { id: string; title: string; src: string; day: string }
const dayFormat = (locale: string) => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
const dates = { ko: dayFormat("ko-KR"), en: dayFormat("en-US") };
const day = (t: number | string): string => { const d = new Date(t); return Number.isNaN(d.getTime()) ? 'Invalid Date' : dates[language()].format(d); };
const chev = (d: string) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

function Viewer({ pics, at, go, close }: { pics: Pic[]; at: number; go: (i: number) => void; close: () => void }) {
  const p = pics[at], x0 = useRef<number | null>(null), shut = useRef<HTMLButtonElement>(null);
  const step = (d: number): void => { const n = at + d; if (n >= 0 && n < pics.length) go(n); };
  const keep = useRef({ step, close }); keep.current = { step, close };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    shut.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); keep.current.close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); keep.current.step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); keep.current.step(-1); }
      else if (e.key === 'Tab') {
        const f = [...document.querySelectorAll<HTMLElement>('#guest-viewer button:not([hidden])')]; if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
        e.preventDefault(); f[n].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('keydown', onKey, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="pv" id="guest-viewer" role="dialog" aria-modal="true" aria-label={p.title}
      onClick={e => { if (e.target === e.currentTarget) close(); }}
      onPointerDown={e => { x0.current = e.clientX; }}
      onPointerUp={e => { const d = e.clientX - (x0.current ?? e.clientX); x0.current = null; if (Math.abs(d) > 56) step(d < 0 ? 1 : -1); }}>
      <figure onClick={e => { if (e.target === e.currentTarget) close(); }}>
        <img key={p.id} src={p.src} alt={p.title} draggable={false} onError={close} />
        <figcaption>{p.title}<small>{p.day}</small></figcaption>
      </figure>
      <span className="pvn" aria-live="polite">{at + 1} / {pics.length}</span>
      <button ref={shut} type="button" className="pvx" aria-label={tr('Close')} onClick={close}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <button type="button" className="cnav prev" aria-label={tr('Previous drawing')} hidden={at === 0} onClick={() => step(-1)}>{chev('M15 5l-7 7 7 7')}</button>
      <button type="button" className="cnav next" aria-label={tr('Next drawing')} hidden={at === pics.length - 1} onClick={() => step(1)}>{chev('M9 5l7 7-7 7')}</button>
    </div>
  );
}

const setZoom = (pic?: string): void => go({ kind: 'home', app: 'guest', pic });

function GuestViewer({ pics }: { pics: Pic[] }) {
  const route = useSyncExternalStore(onNav, current);
  const zoom = route.kind === 'home' && route.app === 'guest' ? route.pic : undefined;
  const at = zoom ? pics.findIndex(p => p.id === zoom) : -1;
  return at < 0 ? null : <Viewer pics={pics} at={at} go={i => setZoom(pics[i].id)} close={() => setZoom()} />;
}

export function GuestApp() {
  const [local, setLocal] = useState<LocalDrawing[]>([]);
  const [remote, setRemote] = useState<Remote>({ kind: 'note', text: 'Loading...' });
  const [gone, setGone] = useState<string[]>([]);
  const [localN, setLocalN] = useState(PAGE);
  const seq = useRef(0), gal = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    const body = gal.current?.closest('.wbody'); if (body) body.scrollTop = 0;
    setGone([]); setLocalN(PAGE);
    if (!gbOn) { setLocal(getList()); return; }
    const mine = ++seq.current;
    setRemote({ kind: 'note', text: 'Loading...' });
    listGuest(PAGE).then(p => { if (mine === seq.current) setRemote(p.items.length ? { kind: 'list', rows: p.items, next: p.next } : { kind: 'note', text: 'No drawings yet.' }); })
      .catch((e: unknown) => { if (mine === seq.current) setRemote({ kind: 'note', text: gbErr(e), retry: true }); });
  }, []);
  /* 그사이 새 그림이 올라와 쪽이 밀렸을 수 있어 이미 있는 그림은 빼고 붙인다 */
  const moreBusy = useRef(false);
  const more = (): void => {
    if (!gbOn) { setLocalN(n => n + PAGE); return; }
    if (moreBusy.current || remote.kind !== 'list' || !remote.next) return;
    const mine = seq.current, cur = remote.next;
    moreBusy.current = true; setRemote(r => (r.kind === 'list' ? { ...r, more: 'busy' } : r));
    listGuest(PAGE, cur).then(
      p => { if (mine === seq.current) setRemote(r => (r.kind !== 'list' ? r : { kind: 'list', rows: [...r.rows, ...p.items.filter(i => !r.rows.some(x => x.id === i.id))], next: p.next })); },
      () => { if (mine === seq.current) setRemote(r => (r.kind === 'list' ? { ...r, more: 'fail' } : r)); }
    ).finally(() => { moreBusy.current = false; });
  };
  useOnShow('guest', () => {
    const route = current();
    if (route.kind === 'home' && route.restored && (gbOn ? remote.kind === 'list' : local.length)) return;
    load();
  });
  /* 열린 채로 두면 보이지 않는 층이 Tab, 화살표, Esc를 계속 가로챈다 */
  const shown = useUI(s => s.view === 'guest');
  useCmd('guest', name => { if (name === 'reload') { setZoom(); load(); } });

  const all: Pic[] = gbOn
    ? remote.kind === 'list' ? remote.rows.map(r => ({ id: r.id, title: r.title, src: guestUrl(r), day: day(r.created_at) })) : []
    : local.filter(it => typeof it.src === 'string' && it.src.startsWith('data:image/')).map(it => ({ id: String(it.id), title: String(it.title), src: it.src, day: day(it.at) }));
  const kept = all.filter(p => !gone.includes(p.id)), pics = gbOn ? kept : kept.slice(0, localN);
  const hasMore = gbOn ? remote.kind === 'list' && !!remote.next : kept.length > pics.length;
  const moreState = gbOn && remote.kind === 'list' ? remote.more : undefined;
  /* 받은 쪽의 그림이 모두 깨졌어도 뒤에 더 있으면 More를 남긴다 */
  const note: { text: string; retry?: boolean } | null = gbOn && remote.kind === 'note' ? remote : !pics.length && !hasMore ? { text: 'No drawings yet.' } : null;
  return (
    <>
      <div className="ghead">
        <button type="button" className="btn main ibtn" id="go-draw" aria-label={tr('Open Paint')} title={tr('Open Paint')} onClick={() => bridge.showView('draw')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4l6 6L9 21H3v-6z" /><path d="M12 6l6 6" /></svg>
        </button>
      </div>
      <div className="gal" id="gal" ref={gal}>
        {note
          ? <div className="gstate" role={note.retry ? 'alert' : undefined}>
              <p className="empty">{tr(note.text)}</p>
              {note.retry && <button type="button" className="btn" id="g-retry" onClick={load}>{tr('Try again')}</button>}
            </div>
          : pics.map(p => (
            <figure key={p.id}>
              <button type="button" className="gopen" aria-label={actionLabel('View', p.title) + ", " + p.day} onClick={() => setZoom(p.id)}>
                <img src={p.src} alt={p.title} loading={gbOn ? 'lazy' : undefined} onError={() => setGone(g => (g.includes(p.id) ? g : [...g, p.id]))} />
                <span><b>{p.title}</b><small>{p.day}</small></span>
              </button>
            </figure>
          ))}
        {!note && hasMore && (
          <div className="gmore" role={moreState === 'fail' ? 'alert' : undefined}>
            {moreState === 'fail' && <p className="empty">{tr('Could not load more drawings.')}</p>}
            <button type="button" className="btn" id="g-more" disabled={moreState === 'busy'} aria-busy={moreState === 'busy'} onClick={more}>{moreState === 'busy' ? tr('Loading...') : moreState === 'fail' ? tr('Try again') : tr('More')}</button>
          </div>
        )}
      </div>
      {shown && <GuestViewer pics={pics} />}
    </>
  );
}
