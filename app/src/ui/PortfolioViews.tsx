import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { md, ytId } from '../data/markdown';
import { type Pic } from '../data/works';
import { shareUrl } from '../core/route';
import { copyText } from './clip';
import { type Lang, type Theme } from '../core/preferences';
import { UI } from '../i18n';
import { type Shot, type Card, type Item, linkName, shotName } from './portfolioData';

export const ic = (body: ReactNode, size = 16, cls = ''): ReactNode => <svg className={'fi ' + cls} aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">{body}</svg>;
export const I = {
  back: <path d="M10 3L5 8l5 5" />, fwd: <path d="M6 3l5 5-5 5" />, down: <path d="M3 6l5 5 5-5" />, close: <path d="M4 4l8 8M12 4l-8 8" />,
  folder: <path d="M1.5 4A1.5 1.5 0 0 1 3 2.5h3l1.500 1.5H13A1.5 1.5 0 0 1 14.5 5.500v6A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.500-1.500z" />,
  cols: <><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M6 2.500v11M10 2.500v11" /></>,
  gal: <><rect x="2" y="2" width="12" height="7.5" rx="1.5" /><path d="M3 12.500h2M7 12.500h2M11 12.500h2" /></>,
  link: <><path d="M6.700 9.300a3 3 0 0 0 4.200 0l2.300-2.300a3 3 0 0 0-4.200-4.200l-.900.900" /><path d="M9.300 6.700a3 3 0 0 0-4.200 0L2.800 9a3 3 0 0 0 4.200 4.200l.900-.900" /></>,
  video: <><rect x="1.5" y="3" width="13" height="10" rx="1.5" /><path d="M6.500 6v4l3.500-2z" /></>,
  doc: <><path d="M4 1.500h5l3 3v10H4z" /><path d="M9 1.500v3h3" /></>,
  globe: <><circle cx="8" cy="8" r="6.3" /><path d="M1.700 8h12.600M8 1.700c2.200 2 2.200 10.600 0 12.600M8 1.700c-2.200 2-2.200 10.600 0 12.600" /></>,
  image: <><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M2.500 11.500l3.500-3.500 3 3 2-2 2.500 2.500" /><circle cx="10.500" cy="6" r="1" /></>,
  sun: <><circle cx="8" cy="8" r="2.800" /><path d="M8 1.500v1.600M8 12.900v1.600M1.500 8h1.600M12.900 8h1.600M3.400 3.400l1.100 1.100M11.500 11.500l1.100 1.100M3.400 12.600l1.100-1.100M11.500 4.500l1.100-1.100" /></>,
  moon: <path d="M13.200 9.800A5.600 5.600 0 0 1 6.200 2.800a5.600 5.600 0 1 0 7 7z" />,
  out: <path d="M5 11L11 5M6 5h5v5" />,
  plus: <path d="M8 3.500v9M3.500 8h9" />, minus: <path d="M3.500 8h9" />,
  play: <path d="M5 3.200v9.600L12.500 8z" />, code: <path d="M5.500 4.500L2 8l3.500 3.500M10.500 4.500L14 8l-3.500 3.500" />,
};
export const Folder = ({ w = 16 }: { w?: number }) => <svg className="ff" aria-hidden="true" width={w} height={Math.round(w * 0.8)} viewBox="0 0 20 16"><path d="M1 3a2 2 0 0 1 2-2h4.200l2 2H17a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2z" /></svg>;
export const fileIcon = (k: Item['kind'] | 'image' | 'video'): ReactNode => (k === 'folder' ? <Folder /> : ic(k === 'video' ? I.video : k === 'doc' ? I.doc : k === 'image' ? I.image : I.globe));
export const TAG_COLORS = ['blue', 'orange', 'purple', 'green'];

export function Img({ p, alt, eager, gone, cls = '' }: { p: Pic; alt: string; eager?: boolean; gone?: () => void; cls?: string }) {
  const [ok, setOk] = useState(false);                  // 부르는 곳에서 key가 주소라, 한 번 만들어진 Img는 다른 주소를 받지 않는다
  return <img className={cls + (ok ? '' : ' wait')} src={p.url} crossOrigin={p.cors ? 'anonymous' : undefined} alt={alt} loading={eager ? undefined : 'lazy'} decoding="async" onLoad={() => setOk(true)} onError={gone} />;
}
export function Slot({ c, shots, eager, gone, cls }: { c: Card; shots: Shot[]; eager?: boolean; gone: (u: string) => void; cls: string }) {
  const p = shots[0];
  return (
    <span className={'slot ' + cls}>
      {p ? <Img key={p.url} p={p} alt="" eager={eager} gone={() => gone(p.url)} /> : c.icon ? <Img key={c.icon.url} p={c.icon} alt="" eager={eager} cls="icon" /> : null}
    </span>
  );
}
export function useBox<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const f = (): void => setBox(b => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, box];
}
export const ratio = (s: Shot): number => (s.w && s.h ? s.w / s.h : 1.6);
export const tall = (s: Shot): boolean => !!s.w && !!s.h && s.h > s.w * 1.2;
export function leadTall(shots: Shot[]): Shot[] {
  const out: Shot[] = [];
  for (const s of shots) { if (out.length === 3 || !tall(s)) break; out.push(s); }
  return out;
}
const TRIO_GAP = 16, TRIO_KEEP = 0.85;
export function Trio({ shots, lang, gone }: { shots: Shot[]; lang: Lang; gone: (u: string) => void }) {
  const [ref, box] = useBox<HTMLDivElement>();
  let n = 0, h = 0;
  if (box.w > 0 && box.h > 0) for (n = shots.length; n >= 1; n--) {
    const sum = shots.slice(0, n).reduce((a, s) => a + ratio(s), 0);
    h = Math.min(box.h, (box.w - TRIO_GAP * (n - 1)) / sum);
    if (n === 1 || h >= box.h * TRIO_KEEP) break;
  }
  return (
    <div className="trio" data-part="trio" data-n={n} ref={ref}>
      {shots.slice(0, n).map((s, i) => <span key={s.url} className="shot" style={{ width: Math.floor(h * ratio(s)), height: Math.floor(h) }}><Img p={s} alt={shotName(s, i, lang)} eager gone={() => gone(s.url)} /></span>)}
    </div>
  );
}
export function TallShot({ shot, label, open, gone }: { shot: Shot; label: string; open: () => void; gone: () => void }) {
  const [ref, box] = useBox<HTMLDivElement>(), r = ratio(shot), h = Math.min(box.h, box.w / r);
  return (
    <div className="tallbox" ref={ref}>
      {box.w > 0 && box.h > 0 && <button type="button" className="slot big tall" data-act="look" aria-label={label} style={{ width: Math.floor(h * r), height: Math.floor(h) }} onClick={open}><Img key={shot.url} p={shot} alt="" eager gone={gone} /></button>}
    </div>
  );
}
export function LangPick({ lang, set }: { lang: Lang; set: (l: Lang) => void }) {
  return (
    <span className="seg lang2" id="port-lang" role="group" aria-label={UI[lang].language}>
      <button type="button" data-lang="ko" aria-label={UI[lang].korean} aria-pressed={lang === 'ko'} onClick={() => set('ko')}>KO</button>
      <button type="button" data-lang="en" aria-label={UI[lang].english} aria-pressed={lang === 'en'} onClick={() => set('en')}>EN</button>
    </span>
  );
}
export function ThemePick({ theme, set, lang }: { theme: Theme; set: (t: Theme) => void; lang: Lang }) {
  const t = UI[lang];
  return (
    <span className="seg" id="port-theme" role="group" aria-label={t.theme} lang={lang}>
      <button type="button" data-theme="light" aria-label={t.light} title={t.light} aria-pressed={theme === 'light'} onClick={() => set('light')}>{ic(I.sun, 15)}</button>
      <button type="button" data-theme="dark" aria-label={t.dark} title={t.dark} aria-pressed={theme === 'dark'} onClick={() => set('dark')}>{ic(I.moon, 15)}</button>
    </span>
  );
}
export function Info({ rows, lang, cardLang, head }: { rows: [string, string][]; lang: Lang; cardLang: Lang; head?: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="inf2" data-part="info">
      {head && <div className="cap" lang={lang}>{UI[lang].info}</div>}
      <dl lang={cardLang}>{rows.map(r => <div key={r[0]}><dt lang={lang}>{r[0]}</dt><dd>{r[1]}</dd></div>)}</dl>
    </div>
  );
}
export function Actions({ c, lang, video }: { c: Card; lang: Lang; video: () => void }) {
  const t = UI[lang], yt = ytId(c.youtube_url), links = c.links || [];
  if (!yt && !links.length) return null;
  return (
    <div className="acts" data-part="actions" lang={lang}>
      {yt && <button type="button" data-act="video" onClick={video}><span>{ic(I.play)}</span>{t.watch}</button>}
      {links.map(l => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" title={lang === 'en' ? l.label_en : l.label}><span>{ic(I.code)}</span>{linkName(l, lang)}</a>)}
    </div>
  );
}
export function Doc({ name, body, lang }: { name: string; body: string; lang: Lang }) {
  const html = useMemo(() => md(body), [body]);
  return <div className="doc" data-part="doc" lang={lang}><h3>{name}</h3><div className="md2" dangerouslySetInnerHTML={{ __html: html }} /></div>;
}
export function Video({ yt, title, live, lang, link }: { yt: string; title: string; live: boolean; lang: Lang; link?: boolean }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (!live) setOk(false); }, [live]);
  return (
    <>
      <div className={'vid' + (ok ? '' : ' sk')} data-part="video">
        {live && <iframe src={'https://www.youtube-nocookie.com/embed/' + yt + '?rel=0'} title={title} onLoad={() => setOk(true)}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}
      </div>
      {link && <a className="tlink" href={'https://www.youtube.com/watch?v=' + yt} target="_blank" rel="noopener noreferrer" lang={lang}>{UI[lang].youtube}</a>}
    </>
  );
}

export function CopyLink({ slug, lang }: { slug: string; lang: Lang }) {
  const t = UI[lang], url = shareUrl(slug), [said, setSaid] = useState('');
  useEffect(() => { if (!said) return; const x = setTimeout(() => setSaid(''), 1800); return () => clearTimeout(x); }, [said]);
  if (!url) return null;
  return <button type="button" className="ctl sm" id="port-copy" data-url={url} lang={lang} onClick={() => { void copyText(url).then(ok => setSaid(ok ? t.copied : t.copyFail)); }}>{ic(I.link, 13)}<span aria-live="polite">{said || t.copy}</span></button>;
}
export function SubDoc({ body, lang }: { body: string; lang: Lang }) {
  const html = useMemo(() => md(body), [body]);
  return <div className="md2 sec" data-part="doc" lang={lang} dangerouslySetInnerHTML={{ __html: html }} />;
}
