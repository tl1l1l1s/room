import { QS } from '../../core/env';
import type { WantState } from '../seoul';

/* 시험: ?date=1111 (월일), ?dessert=bingsu, ?bird=1, ?cat=1, ?star=1, ?bday=1, 또는 core/env.ts의 # 낱말 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Dessert = '' | 'berrycake' | 'bingsu' | 'melon' | 'fishbun' | 'yam' | 'birthday';
export interface Plan {
  season: Season; md: number;
  petals: boolean; leaves: boolean;
  frost: boolean; runs: boolean;
  fan: boolean; pumpkin: boolean; jack: boolean; dessert: Dessert; tangerine: boolean; tree: boolean; gift: '' | 'pepero' | 'valentine';
  spooky: boolean;
  birds: boolean; stars: boolean; catOk: boolean; force: { bird: boolean; cat: boolean; star: boolean };
}

/** config.js의 birthday('MM-DD'). 비어 있으면 생일 케이크가 나오지 않는다. 매 프레임 불리므로 값이 그대로면 앞서 읽은 것을 쓴다 */
const BDAY_RE = /^(\d{1,2})\D(\d{1,2})$/, DATE_RE = /^(\d{1,2})(\d{2})$/;
let bdayOf: unknown = BDAY_RE, bdayMd = 0;
function birthday(): number {
  const raw: unknown = (window as unknown as { SITE_CONFIG?: { birthday?: string } }).SITE_CONFIG?.birthday;
  if (raw !== bdayOf) { const m = BDAY_RE.exec(String(raw ?? '').trim()); bdayMd = m ? +m[1] * 100 + +m[2] : 0; bdayOf = raw; }
  return bdayMd;
}
const DESSERTS: readonly Dessert[] = ['berrycake', 'bingsu', 'melon', 'fishbun', 'yam', 'birthday'];
/* [낮, 저녁]. 빈칸은 방 파일의 간식을 쓴다 */
const TABLE: Record<Season, [Dessert, Dessert]> = { spring: ['berrycake', ''], summer: ['bingsu', 'melon'], autumn: ['', ''], winter: ['fishbun', 'yam'] };

export function makePlan(w: WantState): Plan {
  const qd = DATE_RE.exec(QS.get('date') ?? '');
  const md = qd ? +qd[1] * 100 + +qd[2] : QS.get('month') !== null ? w.month * 100 + w.now.day : (w.now.mon + 1) * 100 + w.now.day;
  const month = qd ? +qd[1] : w.month;
  const season: Season = month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
  const wet = !!(w.rain || w.snow), day = w.dom === 'day';
  const bday = QS.get('bday') === '1' || (birthday() > 0 && birthday() === md);
  const qs = QS.get('dessert') as Dessert | null;
  const dessert: Dessert = bday ? 'birthday' : qs && DESSERTS.includes(qs) ? qs : qs === ('none' as Dessert) ? '' : TABLE[season][day ? 0 : 1];
  const dawn = w.h > w.sr - 0.4 && w.h < w.sr + 1.0;
  const force = { bird: QS.get('bird') === '1', cat: QS.get('cat') === '1', star: QS.get('star') === '1' };
  return {
    season, md,
    petals: (md >= 401 && md <= 420 && !wet) || QS.get('fall') === 'petals', leaves: (md >= 1015 && md <= 1130 && !wet) || QS.get('fall') === 'leaves',
    frost: season === 'winter' && (w.temp == null || w.temp <= 5), runs: !!w.rain && md >= 620 && md <= 731,
    fan: season === 'summer', pumpkin: season === 'autumn', jack: w.holiday === 'halloween', dessert, tangerine: season === 'winter', tree: md >= 1201 && md <= 1231,
    gift: md === 1111 ? 'pepero' : md === 214 ? 'valentine' : '',
    /* 10월 31일 저녁부터 이튿날 새벽까지 */
    spooky: w.dom === 'night' && ((md === 1031 && w.h >= 12) || (md === 1101 && w.h < 12) || QS.get('holiday') === 'halloween'),
    birds: force.bird || (dawn && !wet), stars: force.star || (w.night > 0.6 && w.cloud < 0.5), catOk: force.cat || (!wet && !dawn), force
  };
}
