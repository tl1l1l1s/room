import * as THREE from 'three';
import type { VRM } from '@pixiv/three-vrm';
import { LAP_AT } from '../core/constants';
import { beh } from './behave';

/* 앞가닥이 가슴 뼈에 붙은 모델은 책상 앞 자세에서 가닥이 상판과 겹친다.
   책상 앞에서만 꼭짓점을 다시 계산해 상판 위에 눕히거나 모서리 앞에 건다. */
const HAIR = /hair|^long layers$|^locks|^temple layers/i, SPRING = /^J_Sec_/i;
/** 책상 위치가 바뀌면 EDGE_Z도 다시 재야 한다 */
const TOP = LAP_AT.y, EDGE_Z = -2.34;
const FRONT_Z = -2.302, OFF = 0.022, BELLY = 0.10;
const CLEAR = 0.014, RHO = 0.022, ABOVE = 0.22, REACH = 0.15, FAN = 0.55, FMAX = 0.43;
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Part {
  mesh: THREE.SkinnedMesh; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute | null;
  idx: Uint32Array; pb: Float32Array; nb: Float32Array; p0: Float32Array; n0: Float32Array; bi: Uint16Array; bw: Float32Array;
  used: number[]; on: boolean;
  /** moved는 같은 배열을 쓰는 조각끼리 공유한다. pu, nu는 값이 실제로 바뀌었는지 비트로 비교할 때 쓴다 */
  moved: Uint8Array; pa: Float32Array; pu: Uint32Array; na: Float32Array | null; nu: Uint32Array | null;
}
let parts: Part[] = [];
/** 찾는 비용이 있어 책상 앞에 처음 앉을 때까지 미룬다 */
let owner: VRM | null = null;
const _post = new THREE.Matrix4(), _s = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _bindInv = new THREE.Matrix4();
const _w = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();
const mats: THREE.Matrix4[] = [];
let MT = new Float64Array(0);

export function prepDeskHair(v: VRM): number {
  parts = []; owner = v;
  const H = v.humanoid; if (!H) return 0;
  const skip = new Set<THREE.Object3D>(); for (const n of ['head', 'neck'] as const) { const b = H.getRawBoneNode(n); if (b) skip.add(b); }
  let total = 0; const flags = new Map<THREE.BufferAttribute, Uint8Array>();
  v.scene.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || !m.skeleton) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(x => HAIR.test(x.name))) return;
    const g = m.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = (g.getAttribute('normal') as THREE.BufferAttribute | undefined) ?? null;
    const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    if (!pos || !si || !sw || !(pos.array instanceof Float32Array) || (pos as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) return;
    const bones = m.skeleton.bones, rigid = bones.map(b => !SPRING.test(b.name) && !skip.has(b));
    const pick: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      let best = 0, bwt = -1; for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > bwt) { bwt = w; best = si.getComponent(i, c); } }
      if (rigid[best]) pick.push(i);
    }
    if (!pick.length) return;
    const pa = pos.array, na = nor && nor.array instanceof Float32Array && nor.itemSize === 3 && !(nor as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute ? nor.array : null;
    const bits = (f: Float32Array): Uint32Array => new Uint32Array(f.buffer, f.byteOffset, f.length);
    let moved = flags.get(pos); if (!moved) flags.set(pos, moved = new Uint8Array(pos.count));
    const n = pick.length, part: Part = { mesh: m, pos, nor, idx: Uint32Array.from(pick), pb: new Float32Array(n * 3), nb: new Float32Array(n * 3), p0: new Float32Array(n * 3), n0: new Float32Array(n * 3),
      bi: new Uint16Array(n * 4), bw: new Float32Array(n * 4), used: [], on: false, moved, pa, pu: bits(pa), na, nu: na && bits(na) };
    const used = new Set<number>(), nm = new THREE.Matrix3().getNormalMatrix(m.bindMatrix);
    for (let j = 0; j < n; j++) { const i = pick[j];
      _w.fromBufferAttribute(pos, i); part.p0.set([_w.x, _w.y, _w.z], j * 3); _w.applyMatrix4(m.bindMatrix); part.pb.set([_w.x, _w.y, _w.z], j * 3);
      if (nor) { _n.fromBufferAttribute(nor, i); part.n0.set([_n.x, _n.y, _n.z], j * 3); _n.applyMatrix3(nm).normalize(); part.nb.set([_n.x, _n.y, _n.z], j * 3); }
      let sum = 0; for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c), b = si.getComponent(i, c); part.bi[j * 4 + c] = b; part.bw[j * 4 + c] = w; sum += w; if (w > 0) used.add(b); }
      if (sum > 0) for (let c = 0; c < 4; c++) part.bw[j * 4 + c] /= sum; }
    part.used = [...used]; parts.push(part); total += n;
  });
  return total;
}

/** 포즈를 다 정한 뒤에 부른다 */
export function drapeHair(v: VRM): void {
  const k = sm(0, 1, beh.desk);
  if (owner !== v) { if (k <= 0.002) { if (owner) { parts = []; owner = null; } return; } prepDeskHair(v); }
  if (!parts.length) return;
  if (k <= 0.002) {
    for (const p of parts) if (p.on) { let lo = p.pa.length, hi = -1; for (let j = 0; j < p.idx.length; j++) { const i = p.idx[j]; if (!p.moved[i]) continue; back(p, j); if (i < lo) lo = i; if (i > hi) hi = i; } flush(p, lo, hi); p.on = false; }
    return;
  }
  v.humanoid?.update();                                // 이번 프레임의 뼈 위치로 재려면 vrm.update보다 먼저 옮겨야 한다
  const cf = beh.cf, cl = beh.cl, seat = beh.seat;
  const gap = (l: number): number => Math.abs(cf.z) < 0.2 ? 0 : sm(0.04, 0.09, (FRONT_Z - seat.z - l * cl.z) / cf.z - BELLY);
  const hangL = gap(0.3), hangR = gap(-0.3), zd = FRONT_Z + OFF;
  /* 숨겨진 동안에도 뼈 행렬은 갱신한다. 뒤따르는 vrm.update의 스프링본이 이 값을 읽는다 */
  const shown = v.scene.visible;
  for (const p of parts) {
    const m = p.mesh, sk = m.skeleton, pa = p.pa, pu = p.pu, na = p.na, nu = p.nu, moved = p.moved;
    let lo = pa.length, hi = -1;
    m.updateWorldMatrix(true, false);
    if (!shown) { for (const b of p.used) sk.bones[b].updateWorldMatrix(true, false); continue; }
    if (m.bindMode === 'attached') _post.identity(); else _post.copy(m.matrixWorld).multiply(m.bindMatrixInverse);
    _bindInv.copy(m.bindMatrix).invert();
    if (MT.length < sk.bones.length * 16) MT = new Float64Array(sk.bones.length * 16);
    for (const b of p.used) { sk.bones[b].updateWorldMatrix(true, false); MT.set((mats[b] ??= new THREE.Matrix4()).copy(_post).multiply(sk.bones[b].matrixWorld).multiply(sk.boneInverses[b]).elements, b * 16); }
    const M = MT, bw = p.bw, bi = p.bi, pb = p.pb;
    for (let j = 0; j < p.idx.length; j++) {
      const i = p.idx[j], o = j * 4, i3 = i * 3, e = _s.elements;
      /* 꼭짓점마다 도는 구간이라 배열이 아닌 지역 변수에 모은다. 배열에 직접 더하면 프레임이 크게 떨어진다 */
      let e0 = 0, e1 = 0, e2 = 0, e3 = 0, e4 = 0, e5 = 0, e6 = 0, e7 = 0, e8 = 0, e9 = 0, e10 = 0, e11 = 0, e12 = 0, e13 = 0, e14 = 0, e15 = 0;
      if (bw[o] > 0.999) { const q = bi[o] * 16; e0 = M[q]; e1 = M[q + 1]; e2 = M[q + 2]; e3 = M[q + 3]; e4 = M[q + 4]; e5 = M[q + 5]; e6 = M[q + 6]; e7 = M[q + 7]; e8 = M[q + 8]; e9 = M[q + 9]; e10 = M[q + 10]; e11 = M[q + 11]; e12 = M[q + 12]; e13 = M[q + 13]; e14 = M[q + 14]; e15 = M[q + 15]; }
      else for (let c = 0; c < 4; c++) { const w = bw[o + c]; if (w <= 0) continue; const q = bi[o + c] * 16; e0 += M[q] * w; e1 += M[q + 1] * w; e2 += M[q + 2] * w; e3 += M[q + 3] * w; e4 += M[q + 4] * w; e5 += M[q + 5] * w; e6 += M[q + 6] * w; e7 += M[q + 7] * w; e8 += M[q + 8] * w; e9 += M[q + 9] * w; e10 += M[q + 10] * w; e11 += M[q + 11] * w; e12 += M[q + 12] * w; e13 += M[q + 13] * w; e14 += M[q + 14] * w; e15 += M[q + 15] * w; }
      const bx = pb[j * 3], by = pb[j * 3 + 1], bz = pb[j * 3 + 2], iw = 1 / (e3 * bx + e7 * by + e11 * bz + e15);
      const wx = (e0 * bx + e4 * by + e8 * bz + e12) * iw, wy = (e1 * bx + e5 * by + e9 * bz + e13) * iw, wz = (e2 * bx + e6 * by + e10 * bz + e14) * iw;
      const f = (wx - seat.x) * cf.x + (wz - seat.z) * cf.z, l = (wx - seat.x) * cl.x + (wz - seat.z) * cl.z;
      const gate = k * sm(0, 0.08, f), yf = TOP + CLEAR + Math.min(0.025, Math.max(0, (f - 0.15) * 0.12)), u = wy - yf;
      if (gate <= 0 || u > ABOVE) { if (moved[i]) { back(p, j); if (i < lo) lo = i; if (i > hi) hi = i; } continue; }
      e[0] = e0; e[1] = e1; e[2] = e2; e[3] = e3; e[4] = e4; e[5] = e5; e[6] = e6; e[7] = e7; e[8] = e8; e[9] = e9; e[10] = e10; e[11] = e11; e[12] = e12; e[13] = e13; e[14] = e14; e[15] = e15;
      _w.set(wx, wy, wz);
      const sp = u / RHO > 20 ? u : RHO * Math.log(1 + Math.exp(u / RHO)), below = sp - u;
      const sig = Math.min(1, Math.max(-1, l / 0.2)); _d.set(cf.x + FAN * sig * cl.x, 0, cf.z + FAN * sig * cl.z).normalize();
      const df = _d.x * cf.x + _d.z * cf.z, push = Math.max(0, _w.z - (EDGE_Z - 0.02)) * (1 - sm(0, ABOVE, u));
      let ext = REACH * (1 - Math.exp(-below / REACH)); const f1 = f + push * -cf.z; if (f1 + ext * df > FMAX) ext = Math.max(0, (FMAX - f1) / Math.max(0.2, df));
      const hang = hangL + (hangR - hangL) * sm(0.1, -0.1, l), over = zd - _w.z;
      const hz = over > 0 ? (over + 0.03 * (1 - Math.exp(-over / 0.06))) * (1 - sm(0.03, ABOVE, _w.y - TOP)) : 0;
      _t.set(_w.x + (1 - hang) * _d.x * ext, _w.y + (1 - hang) * (yf + sp - _w.y), _w.z + hang * hz + (1 - hang) * (_d.z * ext - push)).sub(_w).multiplyScalar(gate).add(_w);
      _inv.copy(_s).invert(); _t.applyMatrix4(_inv).applyMatrix4(_bindInv);
      const a0 = pu[i3], a1 = pu[i3 + 1], a2 = pu[i3 + 2];
      pa[i3] = _t.x; pa[i3 + 1] = _t.y; pa[i3 + 2] = _t.z;
      let ch = pu[i3] !== a0 || pu[i3 + 1] !== a1 || pu[i3 + 2] !== a2;
      if (p.nor) {
        _n.set(p.nb[j * 3], p.nb[j * 3 + 1], p.nb[j * 3 + 2]).transformDirection(_s);
        const c = gate * (1 - hang) * Math.min(1, below / (2 * RHO)), nd = _n.dot(_d), ny = _n.y;
        _n.x += c * (-nd * _d.x - ny * _d.x); _n.z += c * (-nd * _d.z - ny * _d.z); _n.y += c * (nd - ny);
        _n.transformDirection(_inv).transformDirection(_bindInv);
        if (na && nu) { const b0 = nu[i3], b1 = nu[i3 + 1], b2 = nu[i3 + 2]; na[i3] = _n.x; na[i3 + 1] = _n.y; na[i3 + 2] = _n.z; if (nu[i3] !== b0 || nu[i3 + 1] !== b1 || nu[i3 + 2] !== b2) ch = true; }
        else { p.nor.setXYZ(i, _n.x, _n.y, _n.z); ch = true; }
      }
      moved[i] = 1;
      if (ch) { if (i < lo) lo = i; if (i > hi) hi = i; }
    }
    flush(p, lo, hi); p.on = true;
  }
}
function back(p: Part, j: number): void {
  const i = p.idx[j], j3 = j * 3, i3 = i * 3;
  p.pa[i3] = p.p0[j3]; p.pa[i3 + 1] = p.p0[j3 + 1]; p.pa[i3 + 2] = p.p0[j3 + 2];
  if (p.na) { p.na[i3] = p.n0[j3]; p.na[i3 + 1] = p.n0[j3 + 1]; p.na[i3 + 2] = p.n0[j3 + 2]; } else if (p.nor) p.nor.setXYZ(i, p.n0[j3], p.n0[j3 + 1], p.n0[j3 + 2]);
  p.moved[i] = 0;
}
/** three는 범위를 보낸 뒤에 지운다. 남아 있으면 그사이 그리지 않은 것이므로 지우지 않고 넓힌다 */
function flush(p: Part, lo: number, hi: number): void {
  if (hi < lo) return;
  mark(p.pos, lo * 3, (hi + 1) * 3); if (p.nor) mark(p.nor, lo * 3, (hi + 1) * 3);
}
function mark(a: THREE.BufferAttribute, s: number, e: number): void {
  const r = a.updateRanges[0];
  if (r) { const e0 = r.start + r.count; r.start = Math.min(r.start, s); r.count = Math.max(e0, e) - r.start; } else a.addUpdateRange(s, e - s);
  a.needsUpdate = true;
}
