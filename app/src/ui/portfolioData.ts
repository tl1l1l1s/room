import { ytId } from '../data/markdown';
import { imgUrl, type Pic, type Work, type WorkFacts, type WorkLink, type WorkText } from '../data/works';
import { type Lang } from '../core/preferences';
import { UI } from '../i18n';

export interface Shot extends Pic { name?: string; name_en?: string; caption?: string; caption_en?: string; w?: number; h?: number }
export interface Card { key: string; slug: string; title: string; body_md: string; cat: string; facts?: WorkFacts; tagline?: string; en?: WorkText; links?: WorkLink[]; youtube_url?: string | null; icon?: Pic; shots: Shot[] }
export function toCard(w: Work): Card {
  const shots: Shot[] = [];
  for (const i of w.images || []) { const p = imgUrl(i.src); if (p) shots.push({ ...p, name: i.name, name_en: i.name_en, caption: i.caption, caption_en: i.caption_en, w: i.w, h: i.h }); }
  const lead = imgUrl(w.image);
  if (lead && !shots.some(s => s.url === lead.url)) shots.unshift(lead);
  else if (lead) shots.sort((a, b) => Number(b.url === lead.url) - Number(a.url === lead.url));
  return { key: 'w' + w.sort, slug: w.slug || 'w' + w.sort, title: w.title, body_md: w.body_md, cat: w.category, facts: w.facts, tagline: w.tagline, en: w.en, links: w.links, youtube_url: w.youtube_url, icon: imgUrl(w.icon) || undefined, shots };
}
export const NONE: Card[] = [];
export const textOf = (c: Card, l: Lang): WorkText => (l === 'en' && c.en ? c.en : { title: c.title, category: c.cat, body_md: c.body_md, facts: c.facts, tagline: c.tagline });
export const langOf = (c: Card, l: Lang): Lang => (l === 'en' && c.en ? 'en' : 'ko');
const paras = (src: string): string[] => String(src || '').split(/\r?\n\s*\r?\n/).map(s => s.trim()).filter(Boolean);
function tagsOf(src: string): string[] {
  for (const t of paras(src)) if (/^(`[^`]+`\s*)+$/.test(t)) return [...t.matchAll(/`([^`]+)`/g)].map(m => m[1]);
  return [];
}
export function lead(src: string): string {
  const first = paras(src).find(s => !/^#{1,3}\s/.test(s)) || '';
  return first.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/^\s*[-*]\s+/gm, '').replace(/\s+/g, ' ').trim();
}
interface Sec { level: number; title: string; body: string }
function sectionsOf(src: string): Sec[] {
  const lines = String(src || '').split(/\r?\n/), at = lines.flatMap((l, i) => (/^#{1,3}\s/.test(l) ? [i] : []));
  return at.map((a, k) => ({ level: /^#+/.exec(lines[a])![0].length, title: lines[a].replace(/^#{1,3}\s+/, '').trim(), body: lines.slice(a + 1, at[k + 1]).join('\n').trim() }));
}
/* 개요에 실을 절은 제목으로 알아본다. 주요 기여는 갤러리의 정보 패널만 쓰고, 나머지는 모두 기술적 기여에 싣는다 */
const ABOUT = new Set(['프로젝트 소개', '주요 기능', 'about the project', 'features']);
const RESULTS = new Set(['주요 기여', 'key contributions']);
const joinSecs = (list: Sec[]): string => list.filter(x => x.body).map(x => '#'.repeat(x.level) + ' ' + x.title + '\n\n' + x.body).join('\n\n');
export function partsOf(src: string): { about: string; tech: string; results: string[] } {
  const all = sectionsOf(src), isAbout = (x: Sec): boolean => x.level <= 2 && ABOUT.has(x.title.toLowerCase());
  const res = all.find(x => RESULTS.has(x.title.toLowerCase()));
  const results = res ? res.body.split(/\r?\n/).flatMap(l => { const m = /^\s*[-*]\s+(.*)$/.exec(l); return m ? [m[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').trim()] : []; }) : [];
  return { about: joinSecs(all.filter(isAbout)), tech: joinSecs(all.filter(x => !isAbout(x) && x !== res)), results };
}
export type Item =
  | { id: 'about' | 'tech'; kind: 'doc'; name: string; body: string }
  | { id: 'media'; kind: 'folder'; name: string }
  | { id: string; kind: 'link'; name: string; full: string; url: string };
export function itemsOf(c: Card, lang: Lang, shots: Shot[]): Item[] {
  const t = UI[lang], tx = textOf(c, lang), p = partsOf(tx.body_md), out: Item[] = [];
  out.push({ id: 'about', kind: 'doc', name: t.overview, body: p.about });
  if (p.tech) out.push({ id: 'tech', kind: 'doc', name: t.tech, body: p.tech });
  if (shots.length || ytId(c.youtube_url)) out.push({ id: 'media', kind: 'folder', name: t.media });
  (c.links || []).forEach((l, i) => out.push({ id: 'l' + i, kind: 'link', name: linkName(l, lang), full: lang === 'en' ? l.label_en : l.label, url: l.url }));
  return out;
}
type Media = { kind: 'shot'; at: number; name: string } | { kind: 'video'; yt: string; name: string };
export function mediaOf(c: Card, lang: Lang, shots: Shot[]): Media[] {
  const out: Media[] = shots.map((x, i) => ({ kind: 'shot', at: i, name: shotName(x, i, lang) })), yt = ytId(c.youtube_url);
  if (yt) out.push({ kind: 'video', yt, name: UI[lang].demo });
  return out;
}
export const linkName = (l: WorkLink, lang: Lang): string => (!l.short ? (lang === 'en' ? l.label_en : l.label) : /^github$/i.test(l.short) ? 'GitHub' : 'GitHub ' + l.short);
export const shotName = (s: Shot, i: number, lang: Lang): string => (lang === 'en' ? s.name_en || s.name : s.name || s.name_en) || UI[lang].screen + ' ' + (i + 1);
export const shotNote = (s: Shot, lang: Lang): string => (lang === 'en' ? s.caption_en || s.caption : s.caption || s.caption_en) || '';
export const CORE_STACK = 4;
export function infoOf(c: Card, lang: Lang, core?: number): [string, string][] {
  const t = UI[lang], tx = textOf(c, lang), f = tx.facts || {}, tags = tagsOf(tx.body_md), out: [string, string][] = [];
  if (f.period) out.push([t.period, f.period]);
  if (f.team) out.push([t.team, f.team]);
  if (f.role) out.push([t.role, f.role]);
  if (f.award) out.push([t.award, f.award]);
  if (tags.length) out.push([t.stack, (core ? tags.slice(0, core) : tags).join(', ')]);
  return out;
}

