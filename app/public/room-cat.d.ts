import type { Slot } from '../src/room/envcfg';
import type { SeoulNow } from '../src/room/seoul';

export const SEOUL: {lat: number; lon: number};
export function seoulNow(ms?: number): SeoulNow;
export function sunTimes(doy: number): [number, number];
export function slotWeights(h: number, sr: number, ss: number): Record<Slot, number>;
export function installCat(readSlots?: () => Record<Slot, number>): void;
