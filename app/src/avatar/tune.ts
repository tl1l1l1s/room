import { QS } from '../core/env';

/* ?old=hair,skirt 처럼 적으면 그 방문에서만 해당 보정을 반대로 볼 수 있다 (비교용) */
const old = new Set((QS.get('old') ?? '').split(',').map(s => s.trim()).filter(Boolean));
export const TUNE = {
  hair: !old.has('hair'),
  skirt: !old.has('skirt'),
  sit: !old.has('sit'),
  neck: !old.has('neck'),
  smile: old.has('smile'),
  desk: !old.has('desk'),
  yawn: !old.has('yawn'),
  stay: !old.has('stay'),
  upright: !old.has('upright'),
  chin: !old.has('chin'),
  hands: !old.has('hands'),
  reach: !old.has('reach'),
  roll: !old.has('roll'),
  keys: !old.has('keys'),
  wrist: !old.has('wrist'),
  nap: !old.has('nap')
};
