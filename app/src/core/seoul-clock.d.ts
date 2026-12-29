import type { Slot } from '../room/envcfg';
import type { SeoulNow } from '../room/seoul';

export declare const SEOUL: {lat: number; lon: number};
export function seoulNow(ms?: number): SeoulNow;
export function sunTimes(doy: number): [number, number];
export function slotWeights(h: number, sr: number, ss: number): Record<Slot, number>;
