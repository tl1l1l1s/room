import { ytId } from './markdown.ts';

export interface WorkFacts { role?: string; team?: string; period?: string; award?: string }
export interface WorkText { title: string; category: string; body_md: string; facts?: WorkFacts; tagline?: string }
export interface WorkLink { label: string; label_en: string; short?: string; url: string }
export interface WorkImage { src: string; name?: string; name_en?: string; caption?: string; caption_en?: string; w?: number; h?: number }
export interface Work extends WorkText { sort: number; slug?: string; en?: WorkText; links?: WorkLink[]; icon?: string; image?: string | null; images?: WorkImage[]; youtube_url?: string }

const str = (v: unknown): v is string => typeof v === 'string';
const FACTS = ['role', 'team', 'period', 'award'] as const, MAX_FACT = 60;
const facts = (v: unknown): WorkFacts | null => {
  if (!v || typeof v !== 'object') return null;
  const out: WorkFacts = {};
  for (const k of FACTS) { const x = (v as Record<string, unknown>)[k]; if (str(x) && x.trim()) out[k] = x.trim().slice(0, MAX_FACT); }
  return Object.keys(out).length ? out : null;
};
const text = (v: unknown): WorkText | null => {
  const o = v as Partial<WorkText> | null;
  if (!o || typeof o !== 'object' || !str(o.title) || !str(o.category) || !str(o.body_md)) return null;
  const t: WorkText = { title: o.title, category: o.category, body_md: o.body_md }, f = facts(o.facts);
  if (f) t.facts = f;
  if (str(o.tagline) && o.tagline.trim()) t.tagline = o.tagline.trim().slice(0, 60);
  return t;
};
const px = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 20000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const GH = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)?$/;
const IMG = /^(\.\/work\/[A-Za-z0-9_.-]+|https:\/\/[^\s"'<>]+)$/;
export const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\.(png|jpe?g|webp|gif)$/i;
const MAX_IMAGES = 12, MAX_CAPTION = 200;
export const src = (v: unknown): v is string => str(v) && v.length <= 400 && !v.includes('..') && (IMG.test(v) || NAME.test(v));

/** same rules as tools/make-works.py */
export function cleanWorks(v: unknown): Work[] {
  if (!Array.isArray(v)) return [];
  const out: Work[] = [];
  for (const x of v) {
    const t = text(x), o = x as Record<string, unknown>;
    if (!t || typeof o.sort !== 'number' || !Number.isFinite(o.sort)) continue;
    const w: Work = { sort: o.sort, ...t };
    if (str(o.slug) && SLUG.test(o.slug)) w.slug = o.slug;
    const en = text(o.en); if (en) w.en = en;
    const links = Array.isArray(o.links)
      ? (o.links as Partial<WorkLink>[]).filter(l => l && str(l.label) && str(l.url) && GH.test(l.url)).map(l => ({ label: l.label!, label_en: str(l.label_en) ? l.label_en : l.label!, ...(str(l.short) && l.short.length <= 12 ? { short: l.short } : {}), url: l.url! }))
      : [];
    if (links.length) w.links = links;
    if (src(o.icon)) w.icon = o.icon;
    if (src(o.image)) w.image = o.image;
    if (Array.isArray(o.images)) {
      const images: WorkImage[] = [];
      for (const i of o.images as unknown[]) {
        const io = (str(i) ? { src: i } : i) as Partial<WorkImage> | null;
        if (!io || typeof io !== 'object' || !src(io.src) || images.length >= MAX_IMAGES) continue;
        const im: WorkImage = { src: io.src };
        if (px(io.w) && px(io.h)) { im.w = io.w; im.h = io.h; }
        if (str(io.name) && io.name.trim()) im.name = io.name.trim().slice(0, 40);
        if (str(io.name_en) && io.name_en.trim()) im.name_en = io.name_en.trim().slice(0, 40);
        if (str(io.caption) && io.caption.trim()) im.caption = io.caption.trim().slice(0, MAX_CAPTION);
        if (str(io.caption_en) && io.caption_en.trim()) im.caption_en = io.caption_en.trim().slice(0, MAX_CAPTION);
        images.push(im);
      }
      if (images.length) w.images = images;
    }
    if (str(o.youtube_url) && ytId(o.youtube_url)) w.youtube_url = o.youtube_url;
    out.push(w);
  }
  return out.sort((a, b) => a.sort - b.sort);
}
