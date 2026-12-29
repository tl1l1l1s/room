import { reduce } from '../core/env';
import { beh } from './behave';
import { TUNE } from './tune';

/* 동작 줄이기가 켜져 있으면 하지 않는다. 
   포즈는 vrm.ts의 poseVRM이 fid를 읽어 만든다. */
interface Beat { first: [number, number]; every: [number, number]; up: number; hold: number; down: number }
export const YAWN: Beat = { first: [20, 45], every: [50, 90], up: 1.16, hold: 1.2, down: 1.28 };
export const fid = { yawn: 0 };

const rnd = (r: [number, number]): number => r[0] + Math.random() * (r[1] - r[0]);
const ss = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const len = (b: Beat): number => b.up + b.hold + b.down;
const env = (t: number, b: Beat): number => t < 0 ? 0 : t < b.up ? ss(t / b.up) : t < b.up + b.hold ? 1 : ss(1 - (t - b.up - b.hold) / b.down);
/** 멈출 때 끊기지 않게 지금 높이에서 내려오는 구간으로 넘어간다 */
const wind = (t: number, b: Beat): number => t < 0 || t >= b.up + b.hold ? t : b.up + b.hold + (1 - env(t, b)) * b.down;

let yT = -1, dark = 0, nextY = rnd(YAWN.first);

export function cue(kind: 'yawn'): void { if(kind==='yawn') yT=0; }

export function stepFidget(dt: number, night: boolean): void {
  if (reduce) { yT = -1; fid.yawn = 0; return; }
  const awake = beh.here > 0.9 && beh.sleep < 0.2 && beh.act !== 'away' && beh.act !== 'sleep';
  if (yT >= 0) { if (!awake) yT = wind(yT, YAWN); yT += dt; if (yT >= len(YAWN)) yT = -1; }
  else if (TUNE.yawn && awake && night) { dark += dt; if (dark > nextY) { yT = 0; dark = 0; nextY = rnd(YAWN.every); } }
  fid.yawn = env(yT, YAWN);
}
