import { translate as tr, actionLabel } from '../i18n/desktop';
import { useLanguage } from './preferences';
import { read, write } from '../core/preferences';
import { Component, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DrawApp } from './DrawApp';
import { GuestApp } from './GuestApp';
import { PortfolioApp } from './PortfolioApp';
import { Toasts } from './Toasts';
import { useUI } from './hooks';
import { bridge, leaveApp, sendCmd, setUI, VIEW_TITLE, type AppName, type ViewName, type WxInfo } from './store';
import { CONTACT_EMAIL } from '../data/site';
import { noticeUrl, statsOn } from '../core/stats';
import { copyText } from './clip';
import { wallpaperURL } from './wallpaper';

/* 창은 접어도 내용이 남도록 늘 그려 두고 hidden으로 가린다. 닫으면 key(gen)를 바꿔 처음 상태로 만든다. */

const svgProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const ICONS: { go: AppName; a: string; b: string; label: string; art: ReactNode }[] = [
  { go: 'port', a: '#a3bcec', b: '#6c8bd0', label: 'Portfolio', art: <>
    <rect x="13" y="9.5" width="24" height="18" rx="3.2" fill="#fff" opacity=".5" transform="rotate(-7 25 18.5)" />
    <rect x="9.5" y="16.5" width="29" height="22" rx="3.6" fill="#fff" />
    <rect x="12.8" y="19.8" width="10.5" height="9.5" rx="2" fill="#8fabdf" />
    <rect x="26" y="20.4" width="9.5" height="2.5" rx="1.25" fill="#c3c8d4" /><rect x="26" y="25.2" width="7" height="2.5" rx="1.25" fill="#dcdfe7" /><rect x="12.8" y="32.2" width="22.7" height="2.5" rx="1.25" fill="#dcdfe7" /></> },
  { go: 'draw', a: '#fdfcfa', b: '#e6e3dc', label: 'Paint', art: <>
    <path d="M10 34c5-7 9 3 14-2s8-5 13-2" fill="none" stroke="#5f84cc" strokeWidth="4.6" strokeLinecap="round" />
    <g transform="rotate(45 25 20)">
      <rect x="21.5" y="6" width="7" height="20" rx="1.3" fill="#f0b65e" /><rect x="21.5" y="6" width="7" height="4.6" rx="1.3" fill="#e79283" /><rect x="21.5" y="10.2" width="7" height="1.6" fill="#c9ccd4" />
      <path d="M21.5 26h7L25 32.2z" fill="#f3dfc4" /><path d="M23.7 29.8h2.6L25 32.2z" fill="#3a3d46" />
    </g></> },
  { go: 'guest', a: '#f7cfae', b: '#eba27c', label: 'Guestbook', art: <g transform="rotate(-5 24 24)">
    <rect x="11" y="8.5" width="26" height="31" rx="3" fill="#fff" />
    <rect x="14" y="11.5" width="20" height="17" rx="1.6" fill="#dce8f6" />
    <circle cx="19.6" cy="17.2" r="2.6" fill="#f2b85c" /><path d="M14 28.5l6.2-7 4 4.2 3-3.2 6.8 6z" fill="#7fb092" />
    <path d="M16.5 34h11" fill="none" stroke="#c9ccd4" strokeWidth="2.2" strokeLinecap="round" /></g> },
];
const useApps = () => ICONS.map(icon => ({ ...icon, label: tr(icon.label) }));

function clockFormats(locale: string) {
  const seoulTime = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit', hour12: true });
  const seoulDate = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
  const fmtDate = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', weekday: 'short' });
  const fmtTime = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
  return { seoulDate, seoulTime, fmtTime, fmtDate };
}
const clocks = { ko: clockFormats("ko-KR"), en: clockFormats("en-US") };
function useTick(ms: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
const WX_LABEL: Record<WxInfo['kind'], string> = { clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow', thunder: 'Thunderstorm' };
const cloudPath = 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.2 3.5 3.5 0 0 0 7 18z';
function WxArt({ wx }: { wx: WxInfo }) {
  const sun = <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>;
  const moon = <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />;
  let art: ReactNode;
  if (wx.kind === 'clear') art = wx.night ? moon : sun;
  else if (wx.kind === 'partly') art = <>{wx.night ? <path d="M20 8.5A5 5 0 0 1 14.5 3a5 5 0 0 0-2.2 6" /> : <><circle cx="16.5" cy="7.5" r="3" /><path d="M16.5 2v1M21 7.5h1M20 4l-.7.7" /></>}<path d="M6 20h9a3.5 3.5 0 0 0 .5-6.96A5.2 5.2 0 0 0 5.3 14 3 3 0 0 0 6 20z" /></>;
  else if (wx.kind === 'cloudy') art = <path d={cloudPath} />;
  else if (wx.kind === 'rain') art = <><path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 8.2 3.5 3.5 0 0 0 7 15z" /><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3" /></>;
  else if (wx.kind === 'snow') art = <><path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 8.2 3.5 3.5 0 0 0 7 15z" /><path d="M8 19h.01M12 20.5h.01M16 19h.01" strokeWidth="2.6" /></>;
  else art = <><path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 8.2 3.5 3.5 0 0 0 7 15z" /><path d="M12.5 15l-2 3.5h3L11.5 22" /></>;
  return <svg {...svgProps} strokeWidth={1.8} aria-hidden="true">{art}</svg>;
}
function Widgets() {
  const { seoulTime, seoulDate } = clocks[useLanguage()];
  const now = useTick(15000), wx = useUI(s => s.wx);
  const [ampm, hm] = (() => { const ps = seoulTime.formatToParts(now), get = (k: string): string => ps.find(p => p.type === k)?.value ?? ''; return [get('dayPeriod'), get('hour') + ':' + get('minute')]; })();
  return (
    <div className="wgs">
      <div className="wg" id="wg-clock" role="group" aria-label={tr('Seoul clock')}>
        <span className="wk">{tr('Seoul')}<i>{ampm}</i></span>
        <span className="wv">{hm}</span>
        <span className="ws">{seoulDate.format(now)}</span>
      </div>
      {wx && wx.known && (
        <div className="wg" id="wg-wx" role="group" aria-label={tr('Seoul weather')}>
          <span className="wk">{tr('Seoul weather')}</span>
          <span className="wv">{wx.temp == null ? '' : wx.temp + '°'}<WxArt wx={wx} /></span><span className="ws">{wx.kind === 'clear' && wx.night ? tr('Clear night') : tr(WX_LABEL[wx.kind])}</span>
        </div>
      )}
    </div>
  );
}

const SEEN_KEY = 'room.port.seen';
function usePortSeen(): boolean {
  const view = useUI(s => s.view);
  const [seen, setSeen] = useState(() => read(SEEN_KEY) === '1');
  useEffect(() => { if (view === 'port' && !seen) { setSeen(true); write(SEEN_KEY, '1'); } }, [view, seen]);
  return seen;
}
function Desktop() {
  const view = useUI(s => s.view), open = useUI(s => s.open), apps = useApps(), seen = usePortSeen();
  /* 배경 주소가 100KB쯤 되는 글자라, 매번 새로 만들면 React가 전체를 견준다 */
  const [wpStyle] = useState(() => { const wp = wallpaperURL(); return wp ? { backgroundImage: `url(${wp})` } : undefined; });
  return (
    /* 방 없이 여는 평면 화면(core/plain.ts)에서는 바탕화면이 창 뒤에 남아 있어 Dock이 Tab에 잡히지 않게 한다 */
    <section className="desk" id="v-home" data-t={tr(VIEW_TITLE.home)} aria-label={tr('Desktop')} style={wpStyle} inert={view !== 'home'}>
      <Widgets />
      <div className="dock" role="toolbar" aria-label={tr('Dock')}>
        {apps.map(ic => {
          const on = open.includes(ic.go);
          return (
            <button key={ic.go} type="button" className={'dk' + (on ? ' on' : '') + (view === ic.go ? ' cur' : '') + (ic.go === 'port' && !seen ? ' first' : '')} data-go={ic.go}
              aria-label={ic.label + (on ? tr(' (open)') : '')} title={ic.label} onClick={() => bridge.showView(ic.go)}>
              <span className="ic" style={{ '--a': ic.a, '--b': ic.b } as CSSProperties}><svg viewBox="0 0 48 48" aria-hidden="true">{ic.art}</svg></span>
              <span className="tipl" aria-hidden="true">{ic.label}</span>
              <span className="dkn" aria-hidden="true">{ic.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* 오류가 난 부분만 막아 화면 속 전체가 비지 않게 한다. quiet는 안내를 띄우지 않는다. */
class Guard extends Component<{ children: ReactNode; quiet?: boolean }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError(): { bad: boolean } { return { bad: true }; }
  componentDidCatch(e: unknown): void { console.error(e); }
  render(): ReactNode {
    if (!this.state.bad) return this.props.children;
    return this.props.quiet ? null : <p className="empty" role="alert">{tr('Something went wrong. Close this window and open it again.')}</p>;
  }
}

function Win({ name, di, gen, children }: { name: AppName; di: number; gen: number; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [gen]);
  const view = useUI(s => s.view), out = useUI(s => s.leaving?.app === name), compact = useUI(s => s.compact || s.full);
  const ask = useUI(s => s.ask === name && s.view === name), keep = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (ask) keep.current?.focus({ preventScroll: true }); }, [ask]);
  const title = tr(VIEW_TITLE[name]);
  return (
    <section className={'view win' + (out ? ' out' : '')} id={'v-' + name} data-t={title} role="region" aria-label={title} hidden={view !== name}
      style={{ '--di': di } as CSSProperties}>
      <div className="wbar">
        <button type="button" className="wx" data-go="home" aria-label={actionLabel('Close', title)} title={tr('Close')} onClick={() => leaveApp(name, 'close')} />
        <button type="button" className="tl y" aria-label={actionLabel('Minimize', title)} title={tr('Minimize')} onClick={() => leaveApp(name, 'min')} />
        <button type="button" className="tl g" aria-label={actionLabel('Zoom', title)} title={tr('Zoom')} aria-pressed={false} disabled={compact} />
        <b>{title}</b>
      </div>
      <div className="wbody" ref={body}>{children}</div>
      {ask && (
        <div className="ask" role="alertdialog" aria-modal="true" aria-labelledby={'ask-' + name}>
          <div className="askbox">
            <b id={'ask-' + name}>{tr('Discard drawing?')}</b>
            <div className="askrow">
              <button type="button" className="btn" data-ask="keep" ref={keep} onClick={() => setUI({ ask: null })}>{tr('Cancel')}</button>
              <button type="button" className="btn main" data-ask="drop" onClick={() => leaveApp(name, 'close', true)}>{tr('Discard')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

type Item = { label: string; run: () => void; off?: boolean; href?: string; note?: boolean; copy?: string } | null;      // null: 구분선, note: 누를 수 없는 글, copy: 클립보드에 넣을 글
interface Menu { id: string; label: string; items: Item[] }
function menusFor(v: ViewName, open: AppName[], apps: typeof ICONS): Menu[] {
  const toRoom: Item = { label: tr('Back to Room'), run: () => bridge.closeMac() };
  const mail = 'mailto:' + CONTACT_EMAIL;
  const contact: Menu = { id: 'contact', label: CONTACT_EMAIL ? tr('Contact') : tr('Privacy'), items: [...(CONTACT_EMAIL ? [{ label: CONTACT_EMAIL, run: () => {}, note: true }, { label: tr('New Message'), run: () => {}, href: mail }, { label: tr('Copy Address'), run: () => {}, copy: CONTACT_EMAIL }] : []),
    ...(statsOn ? [...(CONTACT_EMAIL ? [null] : []), { label: tr('Visitor Statistics'), run: () => { window.open(noticeUrl, '_blank', 'noopener'); } }] : [])] };
  const goApp = (a: typeof ICONS[number]): Item => ({ label: a.label + (open.includes(a.go) ? tr(' (open)') : ''), run: () => bridge.showView(a.go) });
  if (v === 'home') {
    const opened = apps.filter(a => open.includes(a.go));
    return [
      { id: 'app', label: tr(VIEW_TITLE.home), items: [toRoom] },
      { id: 'go', label: tr('Go'), items: apps.map(a => ({ label: a.label, run: () => bridge.showView(a.go) })) },
      { id: 'win', label: tr('Window'), items: opened.length ? opened.map(a => ({ label: a.label, run: () => bridge.showView(a.go) })) : [{ label: tr('No Open Windows'), run: () => {}, off: true }] },
      ...(CONTACT_EMAIL || statsOn ? [contact] : [])
    ];
  }
  const cmd = (label: string, name: string): Item => ({ label, run: () => sendCmd(v, name) });
  const mid: Menu[] =
    v === 'draw' ? [
      { id: 'file', label: tr('File'), items: [cmd(tr('New Canvas'), 'clear'), cmd(tr('Post to Guestbook'), 'save'), null, { label: tr('Open Guestbook'), run: () => bridge.showView('guest') }] },
      { id: 'edit', label: tr('Edit'), items: [cmd(tr('Undo'), 'undo')] },
      { id: 'tool', label: tr('Tools'), items: [cmd(tr('Pen'), 'pen'), cmd(tr('Eraser'), 'eraser')] }
    ] : v === 'guest' ? [
      { id: 'file', label: tr('File'), items: [cmd(tr('Reload'), 'reload'), null, { label: tr('Open Paint'), run: () => bridge.showView('draw') }] }
    ] : v === 'port' ? [
      { id: 'view', label: tr('View'), items: [cmd(tr('All Projects'), 'list')] }
    ] : [];
  return [
    { id: 'app', label: tr(VIEW_TITLE[v]), items: [{ label: actionLabel('Close', tr(VIEW_TITLE[v])), run: () => leaveApp(v, 'close') }, null, toRoom] },
    ...mid,
    { id: 'win', label: tr('Window'), items: [
      { label: tr('Minimize'), run: () => leaveApp(v, 'min') },
      null, ...apps.filter(a => a.go !== v).map(goApp)
    ] },
    ...(CONTACT_EMAIL || statsOn ? [contact] : [])
  ];
}



function Clock() {
  const { fmtDate, fmtTime } = clocks[useLanguage()];
  const now = useTick(20000);
  return <span id="clock" className="clock"><span className="cd">{fmtDate.format(now)} </span>{fmtTime.format(now)}</span>;
}

function Status() {
  return (
    <span className="stat" aria-hidden="true">
      <svg viewBox="0 0 28 14" width="24" height="12"><rect x="1" y="1.5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".55" /><rect x="2.8" y="3.3" width="15" height="7.4" rx="1.8" fill="currentColor" /><rect x="24.4" y="5" width="1.8" height="4" rx=".9" fill="currentColor" opacity=".6" /></svg>
      <svg viewBox="0 0 20 14" width="17" height="12"><path d="M1.5 5.2a12 12 0 0 1 17 0M4.3 8a8 8 0 0 1 11.4 0M7.2 10.7a4 4 0 0 1 5.6 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
      <svg viewBox="0 0 14 14" width="12" height="12"><circle cx="6" cy="6" r="4.3" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M9.3 9.3l3.4 3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
    </span>
  );
}

function CopyItem({ label, text }: { label: string; text: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 1800); return () => clearTimeout(t); }, [said]);
  return <button type="button" role="menuitem" className="mi" data-copy="" onClick={() => { void copyText(text).then(ok => setSaid(ok ? tr('Copied') : tr('Could not copy'))); }}><span aria-live="polite">{said || label}</span></button>;
}

function MenuBar() {
  const view = useUI(x => x.view), opened = useUI(x => x.open), menu = useUI(x => x.menu), apps = useApps(), menus = menusFor(view, opened, apps);
  useEffect(() => {
    if (!menu) return;
    const off = (e: Event): void => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('.mbar')) return;
      /* 3D 화면에서는 누름의 대상이 화면 밖으로 잡힐 수 있어, 누른 자리가 메뉴 위면 닫지 않는다 (interact/mac.ts) */
      if (!t?.closest('.mac') && e instanceof MouseEvent) {
        const p = bridge.macPoint(e);
        if (p) for (const el of document.querySelectorAll<HTMLElement>('.mbar .mdrop, .mbar .mb')) {
          const o = bridge.offsetInMac(el);
          if (p.x >= o.x && p.y >= o.y && p.x <= o.x + el.offsetWidth && p.y <= o.y + el.offsetHeight) return;
        }
      }
      setUI({ menu: null });
    };
    document.addEventListener('pointerdown', off, true);
    return () => document.removeEventListener('pointerdown', off, true);
  }, [menu]);
  return (
    <div className="menubar">
      <span className="mark" aria-hidden="true" />
      <div className="mbar" role="menubar" aria-label={tr('Menu bar')}>
        {menus.map(m => {
          const open = menu === m.id;
          return (
            <div key={m.id} className={'mwrap' + (m.id === 'contact' ? ' end' : '')}>
              <button type="button" className={'mb' + (open ? ' on' : '')} data-menu={m.id} role="menuitem" aria-haspopup="menu" aria-expanded={open}
                onClick={() => setUI({ menu: open ? null : m.id })}
                onPointerEnter={e => { if (e.pointerType === 'mouse' && menu && !open) setUI({ menu: m.id }); }}>
                {m.id === 'app' ? <b id="mac-t">{m.label}</b> : m.label}
              </button>
              {open && (
                <div className="mdrop" role="menu" aria-label={m.label}>
                  {m.items.map((it, i) => !it ? <hr key={i} />
                    : it.note ? <p key={i} className="mnote">{it.label}</p>
                    : it.copy ? <CopyItem key={i} label={it.label} text={it.copy} />
                    : it.href ? <a key={i} role="menuitem" className="mi" href={it.href} onClick={() => setUI({ menu: null })}>{it.label}</a>
                    : <button key={i} type="button" role="menuitem" className="mi" disabled={it.off} onClick={() => { setUI({ menu: null }); it.run(); }}>{it.label}</button>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <span className="grow" />
      <Status />
      <Clock />
    </div>
  );
}

export function MacApp() {
  useLanguage();
  const apps = useApps(), gen = useUI(s => s.gen);
  const di = (name: AppName): number => { const i = apps.findIndex(a => a.go === name); return i < 0 ? 0 : i - (apps.length - 1) / 2; };
  const g = (name: AppName): number => gen[name] ?? 0;
  return (
    <>
      <Guard quiet><MenuBar /></Guard>
      <Guard quiet><Desktop /></Guard>
      <Win name="draw" di={di('draw')} gen={g('draw')}><Guard key={g('draw')}><DrawApp /></Guard></Win>
      <Win name="guest" di={di('guest')} gen={g('guest')}><Guard key={g('guest')}><GuestApp /></Guard></Win>
      <Win name="port" di={di('port')} gen={g('port')}><Guard key={g('port')}><PortfolioApp /></Guard></Win>
      <Guard quiet><Toasts /></Guard>
    </>
  );
}
