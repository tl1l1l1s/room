import { read, write } from '../core/preferences';
const KEY = 'room.drawings.v1';
export interface LocalDrawing { id: string; title: string; src: string; at: number }

export function getList(): LocalDrawing[] {
  /* 깨진 항목 하나 때문에 목록 전체가 멈추지 않게 걸러 낸다 */
  try { const a: unknown = JSON.parse(read(KEY) || '[]'); return Array.isArray(a) ? a.filter((it): it is LocalDrawing => !!it && typeof it === 'object' && typeof (it as LocalDrawing).src === 'string') : []; } catch { return []; }
}
/** 공간이 모자라면 오래된 그림부터 지운다. 끝내 못 넣으면 false */
export function addDrawing(item: LocalDrawing): boolean {
  const list = getList(); list.unshift(item);
  for (;;) {
    if (write(KEY, JSON.stringify(list))) return true;
    if (list.length > 1) list.pop(); else return false;
  }
}
