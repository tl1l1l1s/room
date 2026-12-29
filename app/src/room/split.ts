import * as THREE from 'three';
import type { RoomMesh } from './shared';

export interface Piece { verts: number[]; tris: number[]; min: THREE.Vector3; max: THREE.Vector3; size: THREE.Vector3; mid: THREE.Vector3; pale: number }

/** 끼워 넣었거나 정규화된 속성만 값을 옮겨 담고, 나머지는 원래 배열을 그대로 쓴다 */
function flat(a: THREE.BufferAttribute, comps: number): [ArrayLike<number>, number] {
  if (a.isBufferAttribute && !a.normalized) return [a.array, a.itemSize];
  const n = a.count, out = new Float64Array(n * comps); for (let i = 0; i < n; i++) for (let k = 0; k < comps; k++) out[i * comps + k] = a.getComponent(i, k);
  return [out, comps];
}
export function pieces(g: THREE.BufferGeometry): Piece[] {
  const idx = g.index, P = g.attributes.position as THREE.BufferAttribute | undefined; if (!idx || !P) return [];
  /* 부팅 때 여러 번 불리므로 getX를 거치지 않고 배열에서 바로 읽는다 */
  const n = P.count, m = idx.count, [ia, is] = flat(idx, 1), [pa, ps] = flat(P, 3), par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i + 2 < m; i += 3) { const a = find(ia[i * is]); par[find(ia[(i + 1) * is])] = a; par[find(ia[(i + 2) * is])] = a; }
  const A = g.attributes.aAlb as THREE.BufferAttribute | undefined, byte = !!A && A.isBufferAttribute && A.normalized && A.array instanceof Uint8Array;   // 0~255 바이트 (getX는 255로 나눠서 준다)
  const [aa, as] = A ? byte ? [A.array, A.itemSize] : flat(A, 3) : [null, 0], ad = byte ? 255 : 1;
  const id = new Int32Array(n).fill(-1), list: Piece[] = [];
  for (let i = 0; i < n; i++) {
    const r = find(i); let p: Piece;
    if (id[r] < 0) { id[r] = list.length; p = { verts: [], tris: [], min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), size: new THREE.Vector3(), mid: new THREE.Vector3(), pale: 0 }; list.push(p); } else p = list[id[r]];
    p.verts.push(i); const x = pa[i * ps], y = pa[i * ps + 1], z = pa[i * ps + 2], lo = p.min, hi = p.max;
    lo.x = Math.min(lo.x, x); lo.y = Math.min(lo.y, y); lo.z = Math.min(lo.z, z); hi.x = Math.max(hi.x, x); hi.y = Math.max(hi.y, y); hi.z = Math.max(hi.z, z);
    if (aa) p.pale += Math.min(aa[i * as] / ad, aa[i * as + 1] / ad, aa[i * as + 2] / ad);
  }
  for (let i = 0; i + 2 < m; i += 3) list[id[find(ia[i * is])]].tris.push(ia[i * is], ia[(i + 1) * is], ia[(i + 2) * is]);
  const out = list.filter(p => p.tris.length > 0);
  for (const p of out) { p.size.subVectors(p.max, p.min); p.mid.addVectors(p.min, p.max).multiplyScalar(0.5); p.pale /= p.verts.length; }
  return out;
}

/** origin을 빼 두면 그 점을 축으로 돌리거나 옮길 수 있다. copies: 같은 조각을 옮겨 가며 여러 번 담을 때 */
export function cut(g: THREE.BufferGeometry, ps: Piece[], origin = new THREE.Vector3(), shift: (i: number) => THREE.Vector3 | null = () => null): THREE.BufferGeometry {
  const total = ps.reduce((s, p) => s + p.verts.length, 0), names = Object.keys(g.attributes), out = new THREE.BufferGeometry(), index: number[] = [];
  const arrays: Record<string, { a: Float32Array | Uint8Array; size: number; norm: boolean }> = {};
  for (const k of names) { const s = g.attributes[k] as THREE.BufferAttribute; arrays[k] = { a: s.array instanceof Uint8Array ? new Uint8Array(total * s.itemSize) : new Float32Array(total * s.itemSize), size: s.itemSize, norm: s.normalized }; }
  let at = 0;
  ps.forEach((p, pi) => {
    const map = new Map<number, number>(), sh = shift(pi);
    for (const vi of p.verts) {
      map.set(vi, at);
      for (const k of names) { const s = g.attributes[k] as THREE.BufferAttribute, d = arrays[k]; for (let c = 0; c < d.size; c++) d.a[at * d.size + c] = (s.array as ArrayLike<number>)[vi * d.size + c]; }
      const pa = arrays.position.a; pa[at * 3] -= origin.x - (sh ? sh.x : 0); pa[at * 3 + 1] -= origin.y - (sh ? sh.y : 0); pa[at * 3 + 2] -= origin.z - (sh ? sh.z : 0);
      at++;
    }
    for (const t of p.tris) index.push(map.get(t)!);
  });
  for (const k of names) out.setAttribute(k, new THREE.BufferAttribute(arrays[k].a, arrays[k].size, arrays[k].norm));
  out.setIndex(index);
  return out;
}

export function keep(m: RoomMesh, ps: Piece[]): void { m.geometry.setIndex(ps.flatMap(p => p.tris)); }
