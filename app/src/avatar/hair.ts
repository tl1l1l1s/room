import * as THREE from 'three';
import type { VRM } from '@pixiv/three-vrm';

/* 정수리 덮개가 긴 가닥 위에 얇게 겹쳐 층과 톱니가 보이므로 그 덩어리만 그리지 않는다.
   유난히 큰 덩어리가 없는 모델은 바꾸지 않는다. */
const NAME = /^locks$/i;

export function tidyHair(v: VRM): number {
  let done = 0;
  v.scene.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(x => NAME.test(x.name))) return;
    const g = m.geometry, index = g.index, pos = g.getAttribute('position');
    if (!index || !pos || g.userData.tidied) return;
    const idx = index.array, n = pos.count, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const root = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let i = 0; i + 2 < idx.length; i += 3) { const a = root(idx[i]); par[root(idx[i + 1])] = a; par[root(idx[i + 2])] = a; }
    const size = new Map<number, number>(); for (let i = 0; i < idx.length; i += 3) { const r = root(idx[i]); size.set(r, (size.get(r) ?? 0) + 1); }
    let big = -1, bigN = 0, nextN = 0;
    for (const [r, c] of size) { if (c > bigN) { nextN = bigN; bigN = c; big = r; } else if (c > nextN) nextN = c; }
    if (size.size < 2 || bigN < nextN * 3) return;
    const keep: number[] = []; for (let i = 0; i + 2 < idx.length; i += 3) if (root(idx[i]) !== big) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    const Arr = idx.constructor as Uint16ArrayConstructor | Uint32ArrayConstructor;
    const groups = [...new Set(g.groups.map(x => x.materialIndex ?? 0))];
    g.setIndex(new THREE.BufferAttribute(new Arr(keep), 1));
    g.clearGroups(); for (const mi of groups) g.addGroup(0, keep.length, mi);   // 외곽선용 재질도 같은 범위로 맞춘다
    g.userData.tidied = true;
    done++;
  });
  if (done) stagger(v);
  return done;
}

/* 판들이 같은 높이에서 시작해 가로선이 보이지 않게 윗부분을 서로 다른 깊이로 넣는다. 값은 머리에서 골반까지의 길이에 대한 비율이다. */
const LONG = /^long layers$/i;
const STAGGER = [0.004, 0.022, 0.010, 0.026, 0.015], TOP_TIER = 0.13, FROM = 0.47, FULL = 0.13;
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function stagger(v: VRM): void {
  const H = v.humanoid; if (!H || !STAGGER.length) return;
  const head = H.getRawBoneNode('head'), hips = H.getRawBoneNode('hips'); if (!head || !hips) return;
  v.scene.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || !m.skeleton) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(x => LONG.test(x.name))) return;
    const g = m.geometry, index = g.index, pos = g.getAttribute('position');
    const iHead = m.skeleton.bones.indexOf(head as THREE.Bone), iHips = m.skeleton.bones.indexOf(hips as THREE.Bone);
    if (!index || !pos || iHead < 0 || iHips < 0 || g.userData.staggered) return;
    const rest = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(m.skeleton.boneInverses[i]).invert());
    const hd = rest(iHead), up = hd.clone().sub(rest(iHips)), len = up.length(); if (len < 1e-4) return; up.normalize();
    const c = hd.clone().addScaledVector(up, 0.15 * len);
    const idx = index.array, n = pos.count, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const root = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let i = 0; i + 2 < idx.length; i += 3) { const a = root(idx[i]); par[root(idx[i + 1])] = a; par[root(idx[i + 2])] = a; }
    const p = new THREE.Vector3(), hgt = new Float32Array(n), top = new Map<number, { h: number; az: number }>(), used = new Uint8Array(n);
    for (let i = 0; i < idx.length; i++) used[idx[i]] = 1;
    let all = -Infinity;
    for (let i = 0; i < n; i++) { if (!used[i]) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).sub(c); const h = p.dot(up); hgt[i] = h; if (h > all) all = h;
      const r = root(i), e = top.get(r); if (!e || h > e.h) top.set(r, { h, az: Math.atan2(p.x, p.z) }); }
    const tier = [...top.entries()].filter(([, e]) => e.h > all - TOP_TIER * len).sort((a, b) => a[1].az - b[1].az);
    if (tier.length < 2) return;
    const sink = new Map<number, number>(); tier.forEach(([r], k) => sink.set(r, STAGGER[k % STAGGER.length] * len));
    for (let i = 0; i < n; i++) { if (!used[i]) continue;
      const r = root(i), s = sink.get(r); if (!s) continue;
      const t = top.get(r)!.h, w = sm(t - FROM * len, t - FULL * len, hgt[i]); if (w <= 0) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).sub(c); const d = p.length(); if (d < 1e-5) continue;
      p.multiplyScalar(Math.max(0.2, (d - s * w) / d)).add(c).applyMatrix4(m.bindMatrixInverse); pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true; g.userData.staggered = true; g.computeBoundingSphere();
  });
}
