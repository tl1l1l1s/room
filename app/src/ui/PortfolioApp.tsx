import { translate as tr, actionLabel } from '../i18n/desktop';
import { useCallback, useEffectEvent, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKey, type ReactNode } from 'react';
import { md, ytId } from '../data/markdown';
import { loadWorks } from '../data/works';
import { back as navBack, cameFrom, cameFromList, canBack, canForward, current, forward as navForward, go as navGo, index as navIndex, LIST_T, onNav, same, setTitle, type Target } from '../core/route';
import { countProject } from '../core/stats';
import { useCmd, useOnShow, useUI } from './hooks';
import { leaveApp } from './store';
import { setLanguage, setTheme } from '../core/preferences';
import { useLanguage, useTheme } from './preferences';
import { useWide } from './useWide';
import { UI } from '../i18n';
import { type Shot, type Card, toCard, NONE, textOf, langOf, lead, partsOf, type Item, itemsOf, mediaOf, shotNote, CORE_STACK, infoOf } from './portfolioData';
import { ic, I, Folder, fileIcon, TAG_COLORS, Img, Slot, tall, leadTall, Trio, TallShot, LangPick, ThemePick, Info, Actions, Doc, Video, CopyLink, SubDoc } from './PortfolioViews';
import { type Look, QuickLook } from './QuickLook';

/* 폭에 따라 단계 보기(940px 미만), 계층 보기, 사이드바 보기(1140px부터)로 바뀌고 고른 것은 유지된다.
   주소와 뒤로, 앞으로는 core/route.ts의 기록 하나를 쓴다. */
/** styles.css의 .fd[data-accent]: blue, purple, pink, red, orange, yellow, green, graphite */
const ACCENT = 'blue';
interface Loc { view: 'gallery' | 'folder'; proj: string | null; item: string | null; shot: number | null }
const HOME: Loc = { view: 'gallery', proj: null, item: null, shot: null };
export function PortfolioApp() {
  const lang = useLanguage();
  const [got, setGot] = useState<Card[] | 'wait' | 'fail'>('wait');
  const have = useRef(false);
  const read = (): void => {
    if (have.current) return;
    setGot(g => (g === 'fail' ? 'wait' : g));
    loadWorks().then(w => { have.current = true; setGot(w.map(toCard)); }, () => setGot('fail'));
  };
  useOnShow('port', read);
  const cards = Array.isArray(got) ? got : NONE;
  const wide = useWide(), steps = wide === 'steps', t = UI[lang], theme = useTheme();
  const active = useUI(s => s.view === 'port'), onScreen = useUI(s => s.view === 'port' && !s.leaving);
  const [loc, setLoc] = useState<Loc>(HOME);
  /* 주소가 가리키지만 카드를 아직 읽지 못해 찾지 못한 프로젝트(slug) */
  const [want, setWant] = useState<string | null>(() => { const c = current(); return c.kind === 'project' ? c.slug : null; });
  const wantItem = useRef<string | null>(((): string | null => { const c = current(); return c.kind === 'project' ? c.item ?? null : null; })());
  const [missing, setMissing] = useState(false);
  const [, setNavTick] = useState(0);
  const go = (l: Loc): void => { setMissing(false); setLoc(l); };
  const [tag, setTag] = useState(''), [look, setLook] = useState<Look | null>(null), [bad, setBad] = useState<string[]>([]);
  const gone = (u: string): void => setBad(b => (b.includes(u) ? b : [...b, u]));
  const liveShots = useCallback((c: Card): Shot[] => c.shots.filter(s => !bad.includes(s.url)), [bad]);
  const cats = useMemo(() => { const out: string[] = []; for (const c of cards) if (c.cat && !out.includes(c.cat)) out.push(c.cat); return out; }, [cards]);
  const catName = (c: string): string => (lang === 'en' && cards.find(x => x.cat === c && x.en?.category)?.en?.category) || c;
  const curTag = cats.includes(tag) ? tag : '';
  const shown = useMemo(() => cards.filter(c => !curTag || c.cat === curTag), [cards, curTag]);
  const byKey = (k: string | null): Card | null => (k ? cards.find(c => c.key === k) || null : null);
  const picked = loc.view === 'folder' ? byKey(loc.proj) : (steps ? null : shown.find(c => c.key === loc.proj) || shown[0] || null);
  const cur = loc.view === 'folder' ? picked : null;
  const shots = useMemo(() => (picked ? liveShots(picked) : []), [picked, liveShots]);
  const items = useMemo(() => (picked ? itemsOf(picked, lang, shots) : []), [picked, lang, shots]);
  const media = useMemo(() => (picked ? mediaOf(picked, lang, shots) : []), [picked, lang, shots]);
  const parts = useMemo(() => (picked ? partsOf(textOf(picked, lang).body_md) : null), [picked, lang]);
  const aboutHtml = useMemo(() => (parts?.about ? md(parts.about) : ''), [parts]);
  const pLead = useMemo(() => (picked ? lead(textOf(picked, lang).body_md) : ''), [picked, lang]);
  const pInfo = useMemo(() => (picked ? infoOf(picked, lang) : []), [picked, lang]);
  const gInfo = useMemo(() => (picked ? infoOf(picked, lang, CORE_STACK) : []), [picked, lang]);
  /* 바로 아래 주요 기여에 같은 글이 있는 문장은 뺀다 */
  const gLead = useMemo(() => {
    const bare = (x: string): string => x.replace(/[.!?。\s]+$/, '').trim().toLowerCase();
    const res = new Set((parts?.results ?? []).map(bare));
    if (!res.size) return pLead;
    const kept = (pLead.match(/[^.!?。]+[.!?。]*\s*/g) ?? [pLead]).filter(x => !res.has(bare(x))).join('').trim();
    return kept || pLead;
  }, [pLead, parts]);
  const item = cur ? items.find(i => i.id === loc.item) || (steps ? null : items[0] || null) : null;
  const mAt = item?.id === 'media' && loc.shot !== null && media[loc.shot] ? loc.shot : null;
  const subId = steps && cur && item && item.kind !== 'link' && item.id !== 'about' ? item.id : null;

  useEffect(() => { if (loc.view === 'folder' && cards.length && !picked) setLoc(HOME); }, [loc.view, cards.length, picked]);
  useEffect(() => { if (!active) setLook(null); }, [active]);
  useEffect(() => setLook(null), [loc.view, loc.proj]);
  /* 없는 이름이면 주소도 목록으로 고쳐 기록에 남지 않게 한다 */
  useEffect(() => {
    if (want === null || !Array.isArray(got)) return;
    const c = cards.find(x => x.slug === want);
    setWant(null);
    const it = wantItem.current; wantItem.current = null;
    if (c) setLoc({ view: 'folder', proj: c.key, item: it, shot: null });
    else { setLoc(HOME); setMissing(true); if (current().kind === 'project') navGo(LIST_T, true); }
  }, [want, got, cards]);
  /* 기록의 칸마다 그때의 화면을 적어 두고, 뒤로나 앞으로 돌아오면 되살린다 */
  const snaps = useRef(new Map<number, { tag: string; loc: Loc; top: number; look: Look | null }>());
  const comeTop = useRef<{ at: number; top: number } | null>(null);
  const cardsRef = useRef(cards); cardsRef.current = cards;
  const stepsRef = useRef(steps); stepsRef.current = steps;
  useEffect(() => onNav((to, external) => {
    setNavTick(n => n + 1);
    if (!external) return;
    setLook(null);
    if (to.kind === 'home') return;
    const at = navIndex(), snap = snaps.current.get(at);
    const card = snap && snap.loc.view === 'folder' ? cardsRef.current.find(c => c.key === snap.loc.proj) : undefined;
    const fits = !!snap && (to.kind === 'list' ? snap.loc.view === 'gallery' : !!card && card.slug === to.slug);
    if (snap && fits) {
      /* 넓은 화면에서 적어 둔 칸을 좁은 화면에서 되살려도 단계가 어긋나지 않게 주소를 따른다 */
      const item = to.kind === 'project' && stepsRef.current ? to.item ?? null : snap.loc.item;
      setMissing(false); setWant(null); setLook(snap.look); setTag(snap.tag); setLoc({ ...snap.loc, item, shot: item === snap.loc.item ? snap.loc.shot : null });
      comeTop.current = { at, top: snap.top };
    } else if (to.kind === 'project') { setMissing(false); wantItem.current = to.item ?? null; setWant(to.slug); }
    else setLoc(l => ({ view: 'gallery', proj: l.proj, item: null, shot: null }));
  }), []);
  const wasOn = useRef(false), title = cur ? textOf(cur, lang).title : null;
  const target = useCallback((): Target => (cur ? (subId ? { kind: 'project', slug: cur.slug, item: subId } : { kind: 'project', slug: cur.slug }) : LIST_T), [cur, subId]);
  useEffect(() => {
    if (!onScreen) { if (wasOn.current) { wasOn.current = false; setTitle(null); } return; }
    wasOn.current = true;
    if (want !== null) return;
    const to = target();
    if (!same(to, current())) {
      const c = current();
      navGo(to, !steps && c.kind === 'project' && to.kind === 'project' && c.slug === to.slug);
    } else {
      const snap = snaps.current.get(navIndex());
      if (snap && (snap.look !== look || snap.loc.item !== loc.item || snap.loc.shot !== loc.shot ||
        snap.loc.proj !== loc.proj || snap.tag !== curTag)) navGo(to, false, true);
    }
    setTitle(title ?? UI[lang].projects);
  }, [onScreen, loc, curTag, steps, want, title, lang, target, look]);
  const slug = cur?.slug;
  useEffect(() => {
    if (!onScreen || !slug) return;
    const track = () => { if (document.visibilityState === 'visible') countProject(slug); };
    track();
    document.addEventListener('visibilitychange', track);
    return () => document.removeEventListener('visibilitychange', track);
  }, [onScreen, slug]);
  /* 위의 주소 맞추기보다 뒤에 있어야 새 칸에 적힌다 */
  useEffect(() => {
    if (!onScreen || want !== null || !same(target(), current())) return;
    const at = navIndex(), was = snaps.current.get(at), come = comeTop.current;
    snaps.current.set(at, { tag: curTag, loc, look, top: come && come.at === at ? come.top : was && was.loc.view === loc.view && was.loc.proj === loc.proj && was.loc.item === loc.item ? was.top : 0 });
  });
  useCmd('port', name => { if (name === 'list') { setTag(''); setLook(null); go(HOME); } });
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = pane.current?.closest('.wbody'), come = comeTop.current; comeTop.current = null;
    if (b && steps) b.scrollTop = come && come.at === navIndex() ? come.top : 0;
  }, [loc.view, loc.proj, loc.item, steps]);
  useEffect(() => {
    const b = pane.current?.closest('.wbody'); if (!b || !steps) return;
    const f = (): void => { const s = snaps.current.get(navIndex()); if (s) s.top = b.scrollTop; };
    b.addEventListener('scroll', f, { passive: true }); return () => b.removeEventListener('scroll', f);
  }, [steps, got]);
  useEffect(() => { comeTop.current = null; });
  const focusId = useRef<string | null>(null);
  useLayoutEffect(() => { if (focusId.current) { const el = document.getElementById(focusId.current); focusId.current = null; el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } });
  const openFolder = (c: Card, focus = false): void => { if (focus) focusId.current = 'fd-p-' + c.key; go({ view: 'folder', proj: c.key, item: null, shot: null }); };
  /* 바로 앞 칸이 목록이면 그 칸으로 돌아가 기록이 늘지 않게 한다 */
  const toGallery = (): void => {
    if (cur && !steps) focusId.current = 'fd-g-' + cur.key;
    if (cameFromList() && canBack()) navBack(); else go({ view: 'gallery', proj: loc.proj, item: null, shot: null });
  };
  const toOverview = (): void => {
    if (cur && cameFrom({ kind: 'project', slug: cur.slug }) && canBack()) navBack(); else go({ ...loc, item: null, shot: null });
  };
  const lookAt = (c: Card, it: Item | null, at: number | null): Look | null => {
    if (it && it.kind === 'doc') return it.body ? { kind: 'doc', id: it.id } : null;
    if (it && it.kind === 'link') return null;
    const m = at !== null ? media[at] : null;
    if (m && m.kind === 'video') return { kind: 'video' };
    return liveShots(c).length ? { kind: 'shots', at: m && m.kind === 'shot' ? m.at : 0 } : ytId(c.youtube_url) ? { kind: 'video' } : null;
  };
  const sub = subId ? item : null;
  /* 단계가 바뀌면 눌렀던 줄이 사라지므로, 초점을 뒤로 단추나 떠났던 줄로 옮긴다 */
  const lastStep = useRef<{ proj: string | null; item: string | null; n: number } | null>(null);
  useLayoutEffect(() => {
    const n = !steps ? -1 : loc.view !== 'folder' || !cur ? 0 : sub ? 2 : 1;
    const was = lastStep.current; lastStep.current = { proj: loc.proj, item: loc.item, n };
    if (!was || n < 0 || was.n < 0 || was.n === n || !active) return;
    const a = document.activeElement, root = pane.current;
    if (!root || (a && a !== document.body && !root.contains(a))) return;
    const to = n > was.n ? root.querySelector<HTMLElement>('#port-back')
      : n === 1 && was.item ? root.querySelector<HTMLElement>('#port-files [data-id="' + CSS.escape(was.item) + '"]')
      : n === 0 && was.proj ? root.querySelector<HTMLElement>('#cards [data-key="' + CSS.escape(was.proj) + '"]') : null;
    to?.focus({ preventScroll: true });
  });
  const escape = useEffectEvent(() => {
    if (look) setLook(null); else if (sub) toOverview(); else toGallery();
  });
  const handlesEscape = active && (!!look || loc.view === 'folder');
  useEffect(() => {
    if (!handlesEscape) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); e.preventDefault();
      escape();
    };
    document.addEventListener('keydown', onKey, true); return () => document.removeEventListener('keydown', onKey, true);
  }, [handlesEscape]);

  const pick = cards.some(c => c.en);
  const langOnly = pick ? <LangPick lang={lang} set={setLanguage} /> : got === 'wait' ? <span className="seg lang2 sk" aria-hidden="true" /> : null;
  const langPick = <span className="tools"><ThemePick theme={theme} set={setTheme} lang={lang} />{langOnly}</span>;
  const pickTag = (c: string): void => { setTag(c); go({ view: 'gallery', proj: loc.proj, item: null, shot: null }); };
  const tagBar = cats.length > 1 ? (
    <div className="tagbar" id="port-tags" role="group" aria-label={t.tags} lang={lang}>
      <button type="button" className="chip" aria-pressed={!curTag} onClick={() => pickTag('')}>{t.all}</button>
      {cats.map((c, i) => <button key={c} type="button" className="chip" data-tag={c} aria-pressed={curTag === c} lang={catName(c) === c ? 'ko' : 'en'} onClick={() => pickTag(curTag === c ? '' : c)}>
        <span className={'tdot ' + TAG_COLORS[i % TAG_COLORS.length]} aria-hidden="true" />{catName(c)}</button>)}
    </div>
  ) : null;
  const tagOf = (c: Card): ReactNode => (cats.length > 1
    ? <div data-part="tags"><div className="cap" lang={lang}>{t.tags}</div><span className="chip" lang={langOf(c, lang)}><span className={'tdot ' + TAG_COLORS[Math.max(0, cats.indexOf(c.cat)) % TAG_COLORS.length]} aria-hidden="true" />{textOf(c, lang).category}</span></div>
    : null);
  const crumbs: string[] = [tr('Portfolio'), t.projects];
  if (cur || (picked && !steps)) crumbs.push(textOf(picked!, lang).title);
  if (cur && item && (!steps || sub)) crumbs.push(item.name);
  if (mAt !== null) crumbs.push(media[mAt].name);
  const path = (
    <div className="path" id="port-path" lang={lang}>
      <div className="crumbs" aria-label={t.path}>{crumbs.map((c, i) => <span key={i} className={i === crumbs.length - 1 ? 'on' : ''}>{i > 0 && ic(I.fwd, 9)}{c}</span>)}</div>
      {cur && !steps && <CopyLink slug={cur.slug} lang={lang} />}
    </div>
  );
  const wait = got === 'wait', fail = got === 'fail' && (
    <div className="fail" role="alert" lang={lang}><p>{t.failed}</p><button type="button" className="ctl" id="port-retry" onClick={read}>{t.retry}</button></div>
  );
  const miss = missing && <p className="miss" id="port-missing" role="status" lang={lang}>{t.missing}</p>;
  const quick = look && picked ? <QuickLook c={picked} look={look} shots={shots} items={items} lang={lang} narrow={steps} live={active} set={setLook} close={() => setLook(null)} gone={gone} /> : null;
  const head = (c: Card, n: number): ReactNode => (
    <div className="fhead" data-part="head"><Folder w={44} /><div><h3 lang={langOf(c, lang)}>{textOf(c, lang).title}</h3><small lang={lang}>{t.count(n)}</small></div></div>
  );
  const galleryHead = (c: Card): ReactNode => (
    <div className="phead" data-part="head">
      <Folder w={36} />
      <div className="gt"><h3 lang={langOf(c, lang)}>{textOf(c, lang).title}</h3>
        {cats.length > 1 && <small className="kind" data-part="kind" lang={langOf(c, lang)}><span className={'tdot ' + TAG_COLORS[Math.max(0, cats.indexOf(c.cat)) % TAG_COLORS.length]} aria-hidden="true" />{textOf(c, lang).category}</small>}
      </div>
      <button type="button" className="more" data-act="detail" onClick={() => openFolder(c, true)} lang={lang}>{t.detail}<span aria-hidden="true"> →</span></button>
    </div>
  );
  const video = (): void => setLook({ kind: 'video' });
  const overview = (c: Card): ReactNode => (
    <>
      <p className="lead" lang={langOf(c, lang)}>{pLead}</p>
      <Info rows={pInfo} lang={lang} cardLang={langOf(c, lang)} head />
      {tagOf(c)}
      {aboutHtml && <div className="md2 sec" data-part="about" lang={langOf(c, lang)} dangerouslySetInnerHTML={{ __html: aboutHtml }} />}
    </>
  );

  if (steps) {
    if (cur && sub) {
      return (
        <div className="fd m" id="port-finder" data-view="folder" data-step="sub" data-accent={ACCENT} data-theme={theme} ref={pane}>
          <div className="mtop">
            <div className="row"><button type="button" className="mback" id="port-back" onClick={toOverview} lang={langOf(cur, lang)}>{ic(I.back, 18)}<span className="nm">{textOf(cur, lang).title}</span></button>{langPick}</div>
            <h2 className="big sm" lang={lang}>{sub.name}</h2>
          </div>
          <div className="mbody" id="port-sub">
            {sub.kind === 'doc'
              ? <SubDoc body={sub.body} lang={langOf(cur, lang)} />
              : <div className="mshots" id="port-shots">
                  {media.map(m => (m.kind === 'shot'
                    ? <button key={shots[m.at].url} type="button" className="mshot" data-at={m.at} onClick={() => setLook({ kind: 'shots', at: m.at })}>
                        <span className="slot t"><Img p={shots[m.at]} alt="" gone={() => gone(shots[m.at].url)} /></span><span className="nm">{m.name}</span></button>
                    : <button key="video" type="button" className="mshot" data-at="video" onClick={video}><span className="slot t vd">{ic(I.play, 22)}</span><span className="nm">{m.name}</span></button>))}
                </div>}
          </div>
          {path}
          {quick}
        </div>
      );
    }
    if (cur) {
      const tx = textOf(cur, lang);
      return (
        <div className="fd m" id="port-finder" data-view="folder" data-step="detail" data-accent={ACCENT} data-theme={theme} ref={pane}>
          <div className="mtop">
            <div className="row"><button type="button" className="mback" id="port-back" onClick={toGallery} lang={lang}>{ic(I.back, 18)}{t.projects}</button>{langPick}</div>
            <div className="row hd"><div className="fhead" data-part="head"><Folder w={36} /><div><h2 lang={langOf(cur, lang)}>{tx.title}</h2>{tx.tagline && <small lang={langOf(cur, lang)}>{tx.tagline}</small>}</div></div><CopyLink slug={cur.slug} lang={lang} /></div>
          </div>
          <div className="mbody" id="port-detail">{overview(cur)}</div>
          <div className="mlist" id="port-files" aria-label={t.files(tx.title)}>
            {items.filter(it => it.id !== 'about').map(it => {
              if (it.kind === 'link') return <a key={it.id} className="mrow" data-id={it.id} href={it.url} target="_blank" rel="noopener noreferrer" title={it.full}>{fileIcon(it.kind)}<span className="nm"><b>{it.name}</b></span><span className="kd" lang={lang}>{t.link}</span>{ic(I.out, 12)}</a>;
              return <button key={it.id} type="button" className="mrow" data-id={it.id} onClick={() => go({ ...loc, item: it.id, shot: null })}>{fileIcon(it.kind)}<span className="nm"><b>{it.name}</b></span>{ic(I.fwd, 12)}</button>;
            })}
          </div>
          {path}
          {quick}
        </div>
      );
    }
    return (
      <div className="fd m" id="port-finder" data-view="gallery" data-step="list" data-accent={ACCENT} data-theme={theme} ref={pane}>
        <div className="mtop">
          <div className="row"><h2 className="big" lang={lang}>{t.projects}</h2>{langPick}</div>
          {tagBar}
        </div>
        {miss}
        <div className="mlist" id="cards" aria-busy={wait}>
          {wait && <><span className="vh" role="status" lang={lang}>{t.loading}</span>{[0, 1, 2, 3, 4].map(i => <div key={i} className="mrow skc" aria-hidden="true"><span className="ph sk" style={{ width: 20, height: 16 }} /><span className="nm"><i className="ph sk" style={{ width: 90 + i * 14 }} /><i className="ph sk" style={{ width: 150 }} /></span></div>)}</>}
          {fail}
          {shown.map(c => {
            const tx = textOf(c, lang);
            return (
              <button key={c.key} type="button" className="mrow" data-key={c.key} lang={langOf(c, lang)} onClick={() => openFolder(c)}>
                <Folder w={20} /><span className="nm"><b>{tx.title}</b>{tx.tagline && <small>{tx.tagline}</small>}</span>{ic(I.fwd, 12)}
              </button>
            );
          })}
        </div>
        {path}
        {quick}
      </div>
    );
  }

  const galleryKey = (e: RKey): void => {
    const i = picked ? shown.indexOf(picked) : -1, to = (j: number): void => { const c = shown[j]; if (c) { e.preventDefault(); focusId.current = 'fd-g-' + c.key; go({ view: 'gallery', proj: c.key, item: null, shot: null }); } };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to(i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to(i - 1);
    else if (e.key === 'Home') to(0); else if (e.key === 'End') to(shown.length - 1);
    else if (e.key === 'Enter' && picked) { e.preventDefault(); openFolder(picked, true); }
    else if (e.key === ' ' && picked) { e.preventDefault(); setLook(l => (l ? null : lookAt(picked, null, null))); }
  };
  const colKey = (col: 0 | 1 | 2) => (e: RKey): void => {
    if (!cur) return;
    const sel = (l: Partial<Loc>, id: string): void => { e.preventDefault(); focusId.current = id; go({ ...loc, ...l }); };
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (col === 0) {
      const list = shown.includes(cur) ? shown : cards, c = list[list.indexOf(cur) + d];
      if (d && c) { e.preventDefault(); focusId.current = 'fd-p-' + c.key; go({ view: 'folder', proj: c.key, item: null, shot: null }); }
      else if ((e.key === 'ArrowRight' || e.key === 'Enter') && item) sel({ item: item.id, shot: null }, 'fd-i-' + item.id);
      else if (e.key === ' ') { e.preventDefault(); setLook(l => (l ? null : lookAt(cur, null, null))); }
    } else if (col === 1) {
      const i = item ? items.indexOf(item) : -1, n = items[i + d];
      if (d && n) sel({ item: n.id, shot: null }, 'fd-i-' + n.id);
      else if (e.key === 'ArrowLeft') { e.preventDefault(); focusId.current = 'fd-p-' + cur.key; }
      else if (item && (e.key === 'ArrowRight' || e.key === 'Enter') && item.kind === 'folder' && media.length) sel({ item: item.id, shot: 0 }, 'fd-s-0');
      else if (item && e.key === 'Enter' && item.kind === 'link') { e.preventDefault(); window.open(item.url, '_blank', 'noopener,noreferrer'); }
      else if (item && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setLook(l => (l ? null : lookAt(cur, item, null))); }
    } else {
      const i = mAt ?? -1;
      if (d && media[i + d]) sel({ shot: i + d }, 'fd-s-' + (i + d));
      else if (e.key === 'ArrowLeft') sel({ shot: null }, 'fd-i-media');
      else if ((e.key === ' ' || e.key === 'Enter') && mAt !== null) { e.preventDefault(); setLook(l => (l ? null : lookAt(cur, item, mAt))); }
    }
  };
  const sidebar = wide === 'wide' && (
    <nav className="side" id="port-side" aria-label={t.sidebar} lang={lang}>
      <div className="lights">
        <button type="button" className="r" aria-label={actionLabel('Close', tr('Portfolio'))} title={tr('Close')} onClick={() => leaveApp('port', 'close')} />
        <button type="button" className="y" aria-label={actionLabel('Minimize', tr('Portfolio'))} title={tr('Minimize')} onClick={() => leaveApp('port', 'min')} />
        <span className="g" aria-hidden="true" />
      </div>
      <div className="cap">{t.favorites}</div>
      <button type="button" className={'srow' + (curTag ? '' : ' was')} data-side="projects" aria-current={curTag ? undefined : 'page'} onClick={() => { setTag(''); toGalleryIfFolder(); }}>{ic(I.folder, 16, 'ac')}{t.projects}</button>
      {cats.length > 1 && <>
        <div className="cap">{t.tags}</div>
        {cats.map((c, i) => <button key={c} type="button" className={'srow' + (curTag === c ? ' was' : '')} data-tag={c} aria-pressed={curTag === c} lang={catName(c) === c ? 'ko' : 'en'}
          onClick={() => pickTag(curTag === c ? '' : c)}><span className={'tdot ' + TAG_COLORS[i % TAG_COLORS.length]} aria-hidden="true" />{catName(c)}</button>)}
      </>}
    </nav>
  );
  function toGalleryIfFolder(): void { if (cur) toGallery(); else go({ view: 'gallery', proj: loc.proj, item: null, shot: null }); }
  const toolbar = (
    <div className="bar" id="port-bar">
      <div className="nav">
        <button type="button" className="ib" id="port-back" aria-label={t.back} disabled={!canBack()} onClick={navBack}>{ic(I.back, 15)}</button>
        <button type="button" className="ib" id="port-fwd" aria-label={t.forward} disabled={!canForward()} onClick={navForward}>{ic(I.fwd, 15)}</button>
      </div>
      <h2 id="port-title" lang={cur ? langOf(cur, lang) : lang}>{cur ? textOf(cur, lang).title : curTag ? catName(curTag) : t.projects}</h2>
      {wide === 'cols' && tagBar}
      <span className="seg" id="port-views" role="group" aria-label={t.views}>
        <button type="button" data-view="folder" aria-label={t.columns} title={t.columns} aria-pressed={!!cur} disabled={!picked} onClick={() => { if (!cur && picked) openFolder(picked); }}>{ic(I.cols, 15)}</button>
        <button type="button" data-view="gallery" aria-label={t.gallery} title={t.gallery} aria-pressed={!cur} onClick={() => { if (cur) toGallery(); }}>{ic(I.gal, 15)}</button>
      </span>
      {langPick}
    </div>
  );
  let body: ReactNode;
  if (cur) {
    const list = shown.includes(cur) ? shown : cards, tx = textOf(cur, lang);
    const m = mAt !== null ? media[mAt] : null, shot = m && m.kind === 'shot' ? shots[m.at] : null;
    body = (
      <div className="cols" id="port-cols">
        <div className="col" id="port-col-projects" role="listbox" aria-label={t.projects} onKeyDown={colKey(0)}>
          {list.map(c => <div key={c.key} id={'fd-p-' + c.key} role="option" aria-selected={c === cur} tabIndex={c === cur ? 0 : -1} className={'crow' + (c === cur ? ' was' : '')} lang={langOf(c, lang)}
            onClick={() => go({ view: 'folder', proj: c.key, item: null, shot: null })}><Folder /><span className="nm">{textOf(c, lang).title}</span>{ic(I.fwd, 10, 'mu')}</div>)}
        </div>
        <div className="col" id="port-col-files" role="listbox" aria-label={t.files(tx.title)} onKeyDown={colKey(1)}>
          {items.map(it => <div key={it.id} id={'fd-i-' + it.id} role="option" aria-selected={it === item} tabIndex={it === item ? 0 : -1} className={'crow' + (it === item ? (mAt !== null ? ' was' : ' hit') : '')} title={it.kind === 'link' ? it.full : undefined}
            onClick={() => go({ ...loc, item: it.id, shot: null })}
            onDoubleClick={() => { if (it.kind === 'link') window.open(it.url, '_blank', 'noopener,noreferrer'); else if (it.kind === 'folder') { if (media.length) { focusId.current = 'fd-s-0'; go({ ...loc, item: it.id, shot: 0 }); } } else setLook(lookAt(cur, it, null)); }}>
            {fileIcon(it.kind)}<span className="nm">{it.name}</span>{it.kind === 'folder' && ic(I.fwd, 10, 'mu')}{it.kind === 'link' && ic(I.out, 10, 'mu')}</div>)}
        </div>
        {item?.kind === 'folder' && <div className="col" id="port-col-screens" role="listbox" aria-label={item.name} onKeyDown={colKey(2)}>
          {media.map((x, i) => <div key={x.kind === 'shot' ? shots[x.at].url : 'video'} id={'fd-s-' + i} role="option" aria-selected={i === mAt} tabIndex={i === mAt || (mAt === null && i === 0) ? 0 : -1} className={'crow' + (i === mAt ? ' hit' : '')}
            onClick={() => go({ ...loc, item: item.id, shot: i })} onDoubleClick={() => setLook(lookAt(cur, item, i))}>{fileIcon(x.kind === 'shot' ? 'image' : 'video')}<span className="nm">{x.name}</span></div>)}
        </div>}
        <div className="prev" id="port-preview">
          {shot ? <>
            {tall(shot)
              ? <TallShot shot={shot} label={t.quick + ', ' + m!.name} open={() => setLook(lookAt(cur, item, mAt))} gone={() => gone(shot.url)} />
              : <button type="button" className="slot big" data-act="look" aria-label={t.quick + ', ' + m!.name} onClick={() => setLook(lookAt(cur, item, mAt))}><Img key={shot.url} p={shot} alt="" eager gone={() => gone(shot.url)} /></button>}
            <div className="ttl"><h3>{m!.name}</h3><small>{t.image}{shotNote(shot, lang) ? ', ' + shotNote(shot, lang) : ''}</small></div>
          </> : m && m.kind === 'video' ? <>
            <Video yt={m.yt} title={tx.title + ' ' + t.demo} live={active && !look} lang={lang} link />
            <div className="ttl"><h3>{m.name}</h3><small>{t.video}</small></div>
          </> : item?.id === 'about' ? <>
            {head(cur, items.length)}
            {overview(cur)}
          </> : item?.kind === 'doc' ? <>
            <Doc name={item.name} body={item.body} lang={langOf(cur, lang)} />
          </> : item?.kind === 'link' ? <>
            <div className="ttl web">{ic(I.globe, 28, 'mu')}<div><h3>{item.name}</h3><small>{t.link}</small></div></div>
            <a className="tlink" href={item.url} target="_blank" rel="noopener noreferrer">{item.url.replace(/^https:\/\//, '')}</a>
          </> : item?.kind === 'folder' ? <>
            <div className="fhead"><Folder w={44} /><div><h3>{item.name}</h3><small>{t.count(media.length)}</small></div></div>
          </> : null}
        </div>
      </div>
    );
  } else {
    const c = picked, trio = c ? leadTall(shots) : [];
    body = (
      <div className="gal2" id="port-gallery">
        <div className="stage">
          <div className="herobox" data-part="hero">
            {wait ? <span className="slot hero sk" /> : c ? (trio.length ? <Trio key={c.key} shots={trio} lang={lang} gone={gone} /> : <Slot c={c} shots={shots} eager gone={gone} cls="hero" />) : <div className="slot hero">{fail}</div>}
          </div>
          <div className="strip" id="cards" role="listbox" aria-label={t.projects} aria-orientation="horizontal" aria-busy={wait} onKeyDown={galleryKey}>
            {wait && <><span className="vh" role="status" lang={lang}>{t.loading}</span>{[0, 1, 2, 3, 4].map(i => <div key={i} className="cell skc" aria-hidden="true"><span className="slot t sk" /><i className="ph sk" style={{ width: 54 + (i % 3) * 14 }} /></div>)}</>}
            {shown.map(x => <div key={x.key} id={'fd-g-' + x.key} data-key={x.key} role="option" aria-selected={x === c} tabIndex={x === c ? 0 : -1} className={'cell' + (x === c ? ' hit' : '')} lang={langOf(x, lang)}
              onClick={() => go({ view: 'gallery', proj: x.key, item: null, shot: null })} onDoubleClick={() => openFolder(x)}>
              <Slot c={x} shots={x === c ? shots : liveShots(x)} gone={gone} cls="t" /><span className="nm">{textOf(x, lang).title}</span></div>)}
          </div>
        </div>
        <aside className="panel" id="port-info" aria-busy={wait}>
          {wait && <div aria-hidden="true"><i className="ph sk" style={{ width: '60%', height: 22 }} /><i className="ph sk" style={{ width: '90%' }} /><i className="ph sk" style={{ width: '75%' }} /><i className="ph sk" style={{ width: '100%', height: 150, marginTop: 14 }} /></div>}
          {c && <>
            {miss}
            {galleryHead(c)}
            <p className="lead" lang={langOf(c, lang)}>{gLead}</p>
            {parts && parts.results.length > 0 && <div className="res" data-part="results" lang={langOf(c, lang)}><div className="cap" lang={lang}>{t.results}</div><ul>{parts.results.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
            <Info rows={gInfo} lang={lang} cardLang={langOf(c, lang)} head />
            <div className="foot"><Actions c={c} lang={lang} video={video} /></div>
          </>}
        </aside>
      </div>
    );
  }
  return (
    <div className="fd" id="port-finder" data-view={cur ? 'folder' : 'gallery'} data-wide={wide} data-accent={ACCENT} data-theme={theme} ref={pane}>
      {sidebar}
      <div className="main">{toolbar}{body}{path}</div>
      {quick}
    </div>
  );
}
