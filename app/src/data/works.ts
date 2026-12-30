import { root } from '../core/route';
import { read, write } from '../core/preferences';
/* Card text and pictures are not in this repository. They come from the Worker (GET <guestbookApi>/works),
   or from WORKS_JSON at build time. A picture is a bare file name (served by the Worker), ./work/<name>, or a whole https address. */
import { timed } from '../core/net';
import { cleanWorks, src, NAME, type Work } from './work-schema';
export { cleanWorks } from './work-schema';
export type { Work, WorkImage, WorkLink, WorkText, WorkFacts } from './work-schema';

declare const __WORKS__: unknown;
const BAKED: unknown = typeof __WORKS__ !== 'undefined' ? __WORKS__ : null;

const CFG = (window as unknown as { SITE_CONFIG?: { guestbookApi?: unknown } }).SITE_CONFIG;
const RAW = CFG && typeof CFG === 'object' && typeof CFG.guestbookApi === 'string' ? CFG.guestbookApi.trim().replace(/\/+$/, '') : '';
const API = /^https:\/\/[A-Za-z0-9.-]+$/.test(RAW) ? RAW : '';

/** cors: the Worker serves pictures only to requests that carry an allowed Origin */
export interface Pic { url: string; cors: boolean }
export function imgUrl(s: string | null | undefined): Pic | null {
  if (!src(s)) return null;
  if (s.startsWith('./work/')) return { url: root + s.slice(2), cors: false };
  if (!NAME.test(s)) return { url: s, cors: false };
  if (BAKED !== null && !/^upload-[0-9a-f-]{36}\.jpg$/.test(s)) return { url: root + 'work/' + s, cors: false };
  return API ? { url: API + '/works/img/' + s, cors: true } : null;
}

let cached: Promise<Work[]> | null = null;
/* The last cards are kept in this browser so that returning visitors can read them while the Worker is unreachable. */
const KEEP = 'room.works.v1';
function kept(): Work[] { try { return cleanWorks(JSON.parse(read(KEEP) || 'null')); } catch { return []; } }
export function loadWorks(): Promise<Work[]> {
  if (!API && BAKED !== null) return Promise.resolve(cleanWorks(BAKED));
  if (!API) return Promise.reject(new Error('no works address'));
  return cached || (cached = timed(BAKED !== null ? 3000 : 15000, async signal => {
    const r = await fetch(API + (BAKED !== null ? '/works?edited=1' : '/works'), { signal, cache: 'no-cache' });
    if (r.status === 204 && BAKED !== null) return cleanWorks(BAKED);
    if (!r.ok) throw new Error('works ' + r.status);
    const raw: unknown = await r.json(), list = cleanWorks(raw);
    if (list.length) { try { write(KEEP, JSON.stringify(list)); } catch { } }
    return list;
  }).catch((e: unknown) => { cached = null; if (BAKED !== null) return cleanWorks(BAKED); const old = kept(); if (old.length) return old; throw e; }));
}
