import * as THREE from 'three';

export type M4 = THREE.Matrix4;
export const T = (x: number, y: number, z: number): M4 => new THREE.Matrix4().makeTranslation(x, y, z);
export const RX = (a: number): M4 => new THREE.Matrix4().makeRotationX(a);
export const RY = (a: number): M4 => new THREE.Matrix4().makeRotationY(a);
export const RZ = (a: number): M4 => new THREE.Matrix4().makeRotationZ(a);
export const S = (x: number, y = x, z = x): M4 => new THREE.Matrix4().makeScale(x, y, z);
/** mul(T, RY, S)는 크기, 회전, 이동 순으로 적용된다 */
export const mul = (...m: M4[]): M4 => m.reduce((a, b) => a.multiply(b), new THREE.Matrix4());

/** 함수는 조각의 로컬 좌표를 받고, 그 색은 파스텔로 누르지 않는다 */
export type Tint = string | [string, string] | ((p: THREE.Vector3) => THREE.Color);

const _h = { h: 0, s: 0, l: 0 };
export function pastel(c: THREE.Color, k = 1): THREE.Color {
  c.getHSL(_h); if (_h.l < 0.2) return c;
  return c.setHSL(_h.h, _h.s * (1 - 0.4 * k), _h.l + (0.93 - _h.l) * 0.24 * k);
}

/** [반사광의 세기, 매끈함 0~1, 결]. 주지 않으면 무광 */
export type Surf = [number, number, number];
export const SURF = {
  ceramic: [0.5, 0.72, 0] as Surf, liquid: [0.75, 0.9, 0] as Surf, cream: [0.16, 0.25, 0] as Surf,
  bread: [0.05, 0.12, 1] as Surf, wood: [0.06, 0.2, 0.45] as Surf, leaf: [0.14, 0.4, 0] as Surf, plastic: [0.3, 0.55, 0] as Surf,
  /* 셋째 값: 0~1 빵의 결, 2~3 잔 구멍, 4~5 얼음 알갱이, 6~7 과육의 얼룩 (정수부를 뺀 값이 세기).
     첫째 값이 1을 넘으면 금속이고, 세기는 1을 뺀 값이다 */
  berry: [0.4, 0.7, 2.75] as Surf, melon: [0.15, 0.2, 6.6] as Surf, seed: [0.09, 0.3, 0] as Surf, cutberry: [0.2, 0.45, 0] as Surf, citrus: [0.26, 0.5, 2.7] as Surf,
  rind: [0.24, 0.55, 0] as Surf, choco: [0.3, 0.6, 0] as Surf, paste: [0.1, 0.12, 0] as Surf, syrup: [0.6, 0.82, 0] as Surf,
  ice: [0.22, 0.6, 4.75] as Surf, sponge: [0.03, 0.1, 0.5] as Surf, roast: [0.05, 0.2, 0.95] as Surf, moist: [0.2, 0.45, 0.4] as Surf,
  wax: [0.2, 0.4, 0] as Surf, satin: [0.28, 0.3, 0] as Surf, brass: [1.55, 0.6, 0] as Surf, steel: [1.5, 0.74, 0] as Surf, card: [0.1, 0.35, 0] as Surf
};

export class Kit {
  constructor(private soft = 1) {}
  private P: number[] = []; private N: number[] = []; private C: number[] = []; private G: number[] = []; private U: number[] = []; private I: number[] = [];
  add(g: THREE.BufferGeometry, m: M4 | null, tint: Tint, glow = 0, surf?: Surf): this {
    const M = m ?? new THREE.Matrix4(), nm = new THREE.Matrix3().getNormalMatrix(M), flip = M.determinant() < 0;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, o = this.P.length / 3, v = new THREE.Vector3();
    const fn = typeof tint === 'function' ? tint : null;
    const c0 = new THREE.Color(fn ? 0 : typeof tint === 'string' ? tint : (tint as [string, string])[0]), c1 = fn || typeof tint === 'string' ? null : new THREE.Color((tint as [string, string])[1]), c = new THREE.Color();
    if (!glow && !fn) { pastel(c0, this.soft); if (c1) pastel(c1, this.soft); }
    let y0 = 0, y1 = 1;
    if (c1) { g.computeBoundingBox(); y0 = g.boundingBox!.min.y; y1 = Math.max(y0 + 1e-6, g.boundingBox!.max.y); }
    const sh = g.attributes.aShade as THREE.BufferAttribute | undefined;
    for (let i = 0; i < p.count; i++) {
      if (fn) c.copy(fn(v.fromBufferAttribute(p, i))); else if (c1) c.copy(c0).lerp(c1, (p.getY(i) - y0) / (y1 - y0)); else c.copy(c0);
      if (sh) c.multiplyScalar(1 - sh.getX(i));
      v.fromBufferAttribute(p, i).applyMatrix4(M); this.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.N.push(v.x, v.y, v.z);
      this.C.push(c.r, c.g, c.b); this.G.push(glow); if (surf) this.U.push(surf[0], surf[1], surf[2]); else this.U.push(0, 0, 0);
    }
    const ix = g.index, cnt = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < cnt; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2;
      if (flip) this.I.push(o + a, o + d, o + b); else this.I.push(o + a, o + b, o + d);
    }
    g.dispose(); return this;
  }
  build(mutableGlow = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.C, 3));
    // 정수 값만 바이트로 저장하고, 실수와 바뀌는 값은 원래 정밀도를 유지한다.
    const attr = (v:number[], size:number, mutable=false) =>
      !mutable && v.every(x=>Number.isInteger(x) && x>=0 && x<=255)
        ? new THREE.Uint8BufferAttribute(v,size) : new THREE.Float32BufferAttribute(v,size);
    g.setAttribute('aGlow',attr(this.G,1,mutableGlow));
    g.setAttribute('aSurf',attr(this.U,3));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

/* 약 2.2단위가 1m */
export const ball = (r: number, seg = 12): THREE.BufferGeometry => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)));
export const cyl = (rBot: number, rTop: number, h: number, seg = 12, open = false): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open); g.translate(0, h / 2, 0); return g; };
export const cone = (r: number, h: number, seg = 10): THREE.BufferGeometry => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return g; };
export const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
// Kit은 UV를 쓰지 않으므로 위치와 법선이 같은 점은 한 번만 만든다.
const roundedGrid = (() => {
  const grid = new THREE.BoxGeometry(1,1,1,7,7,7);
  const ids = new Map<string,number>(), corners: THREE.Vector3[] = [], normals: THREE.Vector3[] = [];
  const index = Array.from(grid.index!.array, i => {
    const p = new THREE.Vector3().fromBufferAttribute(grid.attributes.position,i);
    const key = p.toArray().join(',');
    const cached = ids.get(key);
    if (cached !== undefined) return cached;
    const id = corners.length;
    const sign = new THREE.Vector3(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z));
    corners.push(sign);
    normals.push(p.addScaledVector(sign,-.5/7).normalize());
    ids.set(key,id);
    return id;
  });
  grid.dispose();
  return { corners, normals, index };
})();
export function rbox(w:number,h:number,d:number,r=Math.min(w,h,d)*.3): THREE.BufferGeometry {
  const { corners, normals, index } = roundedGrid;
  const radius = Math.min(w/2,h/2,d/2,r);
  const half = new THREE.Vector3(w/2,h/2,d/2).subScalar(radius);
  const g = new THREE.BufferGeometry(), pt = new THREE.Vector3();
  const pos = new THREE.BufferAttribute(new Float32Array(corners.length*3),3);
  const normal = new THREE.BufferAttribute(new Float32Array(corners.length*3),3);
  for (let i=0;i<corners.length;i++) {
    const n=normals[i];
    pt.copy(half).multiply(corners[i]).addScaledVector(n,radius);
    pos.setXYZ(i,pt.x,pt.y,pt.z);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return g.setAttribute('position',pos).setAttribute('normal',normal).setIndex(index);
}
export const lathe = (pts: [number, number][], seg = 16): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg);
export const torus = (R: number, r: number, seg = 14, tubeSeg = 7, arc = Math.PI * 2): THREE.BufferGeometry => new THREE.TorusGeometry(R, r, tubeSeg, seg, arc);
export const tube = (pts: [number, number, number][], r: number, seg = 6): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), Math.max(6, pts.length * 4), r, seg, false);
export const disc = (r: number, seg = 14): THREE.BufferGeometry => { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); return g; };

export function ribbed(pts: [number, number][], seg: number, ribs: number, depth: number): THREE.BufferGeometry {
  const P: number[] = [], I: number[] = [], D: number[] = [], n = pts.length;
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, groove = Math.pow(0.5 + 0.5 * Math.cos(a * ribs), 3), k = 1 - depth * groove;
    for (let j = 0; j < n; j++) { const edge = Math.sin(Math.PI * j / (n - 1)), r = pts[j][0] * (1 - (1 - k) * (0.35 + 0.65 * edge)); P.push(Math.sin(a) * r, pts[j][1], Math.cos(a) * r); D.push(groove * 0.3 * (0.4 + 0.6 * edge)); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = (i + 1) * n + j; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aShade', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j < n; j++) { const a = j, b = seg * n + j, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
export function wedge(R: number, h: number, a0: number, a1: number, r0 = 0): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (r0 > 0) { s.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0); s.lineTo(Math.cos(a0) * R, Math.sin(a0) * R); s.absarc(0, 0, R, a0, a1, false); s.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0); s.absarc(0, 0, r0, a1, a0, true); }
  else { s.moveTo(0, 0); s.lineTo(Math.cos(a0) * R, Math.sin(a0) * R); s.absarc(0, 0, R, a0, a1, false); s.lineTo(0, 0); }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); return g;
}
export function heart(r: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), k = r;
  s.moveTo(0, -k * 0.9); s.bezierCurveTo(-k * 1.5, k * 0.1, -k * 0.9, k * 1.2, 0, k * 0.45); s.bezierCurveTo(k * 0.9, k * 1.2, k * 1.5, k * 0.1, 0, -k * 0.9);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 18 });
  g.rotateX(-Math.PI / 2); return g;
}
export function star(r1: number, r0: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r0 : r1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.translate(0, 0, -h / 2); return g;
}
export function rng(seed: number): () => number { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
