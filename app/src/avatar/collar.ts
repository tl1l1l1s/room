import * as THREE from 'three';
import type { VRM } from '@pixiv/three-vrm';

/* 칼라(Collar) 재질에서 가운데에 걸친 좁은 조각을 가슴받이로 본다. 없으면 모델을 바꾸지 않는다.
   값은 가슴받이의 높이와 반폭에 대한 비율이다. */
const RAISE = 0.28, BACK = 0.22, WIDEN = 0.10, NARROW = 0.09;
const COLLAR = /^collar$/i, LINE = /^garnet$/i, MOVE = /^(collar|garnet|scarf)$/i;
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Part = { verts: number[]; min: THREE.Vector3; max: THREE.Vector3 };
function parts(m: THREE.SkinnedMesh): Part[] {
  const g = m.geometry, index = g.index, pos = g.getAttribute('position'); if (!index || !pos) return [];
  const idx = index.array, n = pos.count, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const root = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i + 2 < idx.length; i += 3) { const a = root(idx[i]); par[root(idx[i + 1])] = a; par[root(idx[i + 2])] = a; }
  const used = new Uint8Array(n); for (let i = 0; i < idx.length; i++) used[idx[i]] = 1;
  const out = new Map<number, Part>(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { if (!used[i]) continue;
    const r = root(i); let e = out.get(r); if (!e) out.set(r, e = { verts: [], min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) });
    p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); e.verts.push(i); e.min.min(p); e.max.max(p); }
  return [...out.values()];
}

export function neckline(v: VRM): boolean {
  const found: { m: THREE.SkinnedMesh; name: string }[] = [];
  v.scene.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material], hit = mats.find(x => MOVE.test(x.name));
    if (hit && !m.geometry.userData.necked) found.push({ m, name: hit.name });
  });
  const collar = found.find(x => COLLAR.test(x.name)); if (!collar) return false;
  const cp = parts(collar.m), wide = Math.max(...cp.map(e => Math.max(-e.min.x, e.max.x)));
  const mid = (e: Part): boolean => e.min.x < -0.2 * wide && e.max.x > 0.2 * wide && Math.max(-e.min.x, e.max.x) < 0.5 * wide && e.min.z > 0;
  const panel = cp.filter(mid).sort((a, b) => b.verts.length - a.verts.length)[0]; if (!panel) return false;
  const y0 = panel.min.y, y1 = panel.max.y, hgt = y1 - y0, half = Math.max(-panel.min.x, panel.max.x); if (hgt < 1e-4 || half < 1e-4) return false;
  const pivot = y0 + 0.25 * hgt, p = new THREE.Vector3();
  const lift = (m: THREE.SkinnedMesh, e: Part): void => {
    const pos = m.geometry.getAttribute('position');
    for (const i of e.verts) { p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
      const s = sm(pivot, y1, p.y); if (s <= 0) continue;
      p.set(p.x * (1 + WIDEN * s), p.y + RAISE * hgt * s, p.z - BACK * hgt * s).applyMatrix4(m.bindMatrixInverse); pos.setXYZ(i, p.x, p.y, p.z); }
    pos.needsUpdate = true;
  };
  const moved = new Map<THREE.SkinnedMesh, Set<number>>([[collar.m, new Set(panel.verts)]]);
  lift(collar.m, panel);
  for (const f of found) { if (!LINE.test(f.name)) continue;
    const line = parts(f.m).filter(e => mid(e) && e.max.y - e.min.y < 0.2 * hgt && e.min.y > pivot && e.max.y < y1 + 0.1 * hgt)[0];
    if (line) { lift(f.m, line); moved.set(f.m, new Set(line.verts)); } }
  for (const f of found) {
    const pos = f.m.geometry.getAttribute('position'), skip = moved.get(f.m), index = f.m.geometry.index; if (!index) continue;
    const used = new Uint8Array(pos.count); for (let i = 0; i < index.count; i++) used[index.getX(i)] = 1;
    for (let i = 0; i < pos.count; i++) { if (!used[i] || skip?.has(i)) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(f.m.bindMatrix);
      const a = Math.abs(p.x), k = sm(y1 - 0.42 * hgt, y1 + 0.07 * hgt, p.y) * (1 - sm(1.1 * half, 2.2 * half, a)) * sm(0, 0.6 * half, p.z) * sm(0, 0.3 * half, a);
      if (k <= 0) continue;
      p.x -= Math.sign(p.x) * NARROW * half * k; p.applyMatrix4(f.m.bindMatrixInverse); pos.setXYZ(i, p.x, p.y, p.z); }
    pos.needsUpdate = true; f.m.geometry.userData.necked = true; f.m.geometry.computeBoundingSphere();
  }
  return true;
}
