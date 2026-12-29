import { read, subscribe, language } from './preferences';
import {referral} from './referral';
/* 유입 주소는 브라우저에서 분류하고 코드만 보낸다.
   중복은 이 탭의 sessionStorage로 가린다: 같은 탭에서 30분 안에 이어진 새로고침과 이동은 방문 하나이고, 방 진입과 프로젝트마다의 열람은 방문에서 한 번씩만 보낸다.
   three를 불러오지 않는다: WebGL이 없는 브라우저의 방문도 세기 위해서다. */
import { translate as tr } from '../i18n/desktop';

const KEY = 'room.visit.v1', OFF = 'room.stats.off', IDLE_MS = 30 * 60e3;
const cfg = (window as unknown as { SITE_CONFIG?: { statsApi?: unknown } }).SITE_CONFIG;
/** 같은 사이트의 /stats로만 보낸다 (site-worker, 또는 serve.mjs) */
const api = cfg && cfg.statsApi === '/stats' ? '/stats' : '';
export const statsOn = api !== '';
export const noticeUrl = new URL('./privacy.html', document.baseURI).href;

interface Visit { at: number; seen: string[] }
/** 이 브라우저가 집계를 거절했는지: 안내 페이지의 단추, 또는 브라우저의 GPC, DNT 설정 */
function refused(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (read(OFF, '1') === '1') return true;
  return n.globalPrivacyControl === true || n.doNotTrack === '1' || n.webdriver === true;
}
function load(): Visit | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Visit | null;
    return v && typeof v.at === 'number' && Array.isArray(v.seen) && Math.abs(Date.now() - v.at) < IDLE_MS ? v : null;
  } catch { return null; }
}
/** 적어 두지 못하면 false. 그러면 새로고침을 가려낼 수 없으므로 세지 않는다 */
function save(v: Visit): boolean { try { sessionStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } }
function send(body: { e: 'visit' | 'room' | 'project'; p?: string; source?:string }): void {
  /* text/plain이면 사전 요청(preflight)이 없다. 쿠키와 주소(Referer)는 보내지 않는다 */
  fetch(api + '/hit', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', keepalive: true }).catch(() => { });
}
/** 지금의 방문. 처음이거나 30분 넘게 쉬었으면 새 방문으로 센다 */
let firstEntry=true;
function visit(): Visit | null {
  if (!statsOn || document.visibilityState !== 'visible' || refused()) return null;
  const old = load(), v: Visit = old ?? { at: 0, seen: [] };
  v.at = Date.now();
  if (!save(v)) return null;
  if (!old) {
    send({ e: 'visit', source: firstEntry ? referral(location.href,document.referrer) : 'direct' });
  }
  firstEntry=false;
  return v;
}
function once(mark: string, body: Parameters<typeof send>[0]): void {
  const v = visit(); if (!v || v.seen.includes(mark)) return;
  v.seen.push(mark); if (save(v)) send(body);
}
let roomAt = 0;
/** 방이 실제로 보이는 동안 불린다. 1분에 한 번만 살핀다 */
export function countRoom(): void {
  if (!statsOn) return;
  const now = Date.now(); if (now - roomAt < 60e3) return;
  roomAt = now; once('room', { e: 'room' });
}
export function countProject(slug: string): void { once('p:' + slug, { e: 'project', p: slug }); }

if (statsOn) {
  const el = document.getElementById('note');
  const updateNote = () => {
    if (!el) return;
    el.hidden = false;
    el.textContent = tr('Visitor statistics');
    el.lang = language();
  };
  subscribe(updateNote);
  updateNote();
  visit();
  document.addEventListener('visibilitychange', () => { roomAt = 0; visit(); });
  addEventListener('pageshow', e => { if (e.persisted) visit(); });
}
