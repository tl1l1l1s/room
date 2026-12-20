import * as THREE from 'three';
import type { RoomMesh } from './shared';

export interface Piece { verts: number[]; tris: number[]; min: THREE.Vector3; max: THREE.Vector3; size: THREE.Vector3; mid: THREE.Vector3;  pale: number }

export function pieces(g: THREE.BufferGeometry): Piece[] {
  const idx = g.index, P = g.attributes.position as THREE.BufferAttribute | undefined; if (!idx || !P) return [];
  const n = P.count, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i + 2 < idx.count; i += 3) { const a = find(idx.getX(i)); par[find(idx.getX(i + 1))] = a; par[find(idx.getX(i + 2))] = a; }
  const by = new Map<number, Piece>(), A = g.attributes.aAlb as THREE.BufferAttribute | undefined;
  const of = (r: number): Piece => { let p = by.get(r); if (!p) { p = { verts: [], tris: [], min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), size: new THREE.Vector3(), mid: new THREE.Vector3(), pale: 0 }; by.set(r, p); } return p; };
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const p = of(find(i)); p.verts.push(i); v.fromBufferAttribute(P, i); p.min.min(v); p.max.max(v); if (A) p.pale += Math.min(A.getX(i), A.getY(i), A.getZ(i)); }
  for (let i = 0; i + 2 < idx.count; i += 3) of(find(idx.getX(i))).tris.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  const out = [...by.values()].filter(p => p.tris.length > 0);
  for (const p of out) { p.size.subVectors(p.max, p.min); p.mid.addVectors(p.min, p.max).multiplyScalar(0.5); p.pale /= p.verts.length; }
  return out;
}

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
