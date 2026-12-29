import * as THREE from 'three';

/* 넓은 색 변화는 꼭짓점 색으로 넣고, 재질(clay.ts)이 잔 결과 윤기를 더한다. */

const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise1 = (x: number): number => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
export const noise2 = (x: number, y: number): number => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), h = (a: number, b: number): number => hash(a * 57.3 + b * 131.9);
  return (h(i, j) * (1 - ux) + h(i + 1, j) * ux) * (1 - uy) + (h(i, j + 1) * (1 - ux) + h(i + 1, j + 1) * ux) * uy;
};
const C = (h: string): THREE.Color => new THREE.Color(h);
const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type Stops = [number, THREE.Color][];
function ramp(stops: Stops, t: number, out: THREE.Color): THREE.Color {
  if (t <= stops[0][0]) return out.copy(stops[0][1]);
  for (let i = 0; i < stops.length - 1; i++) { const [a, ca] = stops[i], [b, cb] = stops[i + 1]; if (t <= b) return out.copy(ca).lerp(cb, (t - a) / Math.max(1e-9, b - a)); }
  return out.copy(stops[stops.length - 1][1]);
}
function face(pos: number[], idx: number[], rows: number[][][], nx: number, ny: number, nz: number): void {
  const o = pos.length / 3, nr = rows.length, nc = rows[0].length, tri: number[] = [];
  for (const r of rows) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = o + i * nc + j, b = a + nc; tri.push(a, b, b + 1, a, b + 1, a + 1); }
  const P = (k: number): THREE.Vector3 => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  let flip = false;
  for (let t = 0; t < tri.length; t += 3) { const A = P(tri[t]), n = P(tri[t + 1]).sub(A).cross(P(tri[t + 2]).sub(A)); if (n.lengthSq() > 1e-14) { flip = n.x * nx + n.y * ny + n.z * nz < 0; break; } }
  for (let t = 0; t < tri.length; t += 3) idx.push(tri[t], flip ? tri[t + 2] : tri[t + 1], flip ? tri[t + 1] : tri[t + 2]);
}
function finish(pos: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* 원점이 뾰족한 끝, +x가 껍질, 두께는 y 0~H, 각도는 -A~A */
export const MELON = { R: 0.19, H: 0.042, A: 0.5 };
const RINGS = [0, 0.02, 0.042, 0.066, 0.09, 0.112, 0.132, 0.146, 0.1515, 0.157, 0.166, 0.1702, MELON.R];
const FLESH: Stops = [[0, C('#D95150')], [0.03, C('#D95150')], [0.075, C('#E66860')], [0.115, C('#E66860')], [0.146, C('#EF9180')], [0.1515, C('#EF9180')], [0.157, C('#E8EBCB')], [0.166, C('#E8EBCB')], [0.1702, C('#679258')], [0.19, C('#679258')]];
const RIND_G = C('#679258'), RIND_D = C('#406B42');
export function melonFlesh(): THREE.BufferGeometry {
  const { H, A } = MELON, NA = 24, pos: number[] = [], idx: number[] = [];
  const pt = (r: number, a: number, y: number): number[] => [Math.cos(a) * r, y, -Math.sin(a) * r], ang = Array.from({ length: NA + 1 }, (_, j) => -A + 2 * A * j / NA);
  face(pos, idx, RINGS.map(r => ang.map(a => pt(r, a, H))), 0, 1, 0);
  face(pos, idx, RINGS.map(r => ang.map(a => pt(r, a, 0))), 0, -1, 0);
  for (const s of [-1, 1]) face(pos, idx, RINGS.map(r => [0, H / 2, H].map(y => pt(r, s * A, y))), -Math.sin(A), 0, -s * Math.cos(A));
  return finish(pos, idx);
}
export function melonRind(): THREE.BufferGeometry {
  const { R, H, A } = MELON, NA = 44, pos: number[] = [], idx: number[] = [];
  face(pos, idx, [0, H / 2, H].map(y => Array.from({ length: NA + 1 }, (_, j) => { const a = -A + 2 * A * j / NA; return [Math.cos(a) * R, y, -Math.sin(a) * R]; })), 1, 0, 0);
  return finish(pos, idx);
}
export function melonTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color(), pale = C('#F2A08F');
  return p => {
    const r = Math.hypot(p.x, p.z); ramp(FLESH, r, c);
    if (r < 0.154) {
      const th = Math.atan2(-p.z, p.x), far = sstep(0.012, 0.05, r), fibre = noise1(th * 60 + seed * 13.7), blot = noise2(p.x * 46 + seed * 7.3, p.z * 46 + seed * 3.1), fine = noise2(p.x * 120 + seed, p.z * 120 - seed);
      c.lerp(pale, 0.2 * far * sstep(0.6, 0.95, fibre) * (0.45 + 0.55 * noise2(th * 31 + seed, r * 42)));
      c.multiplyScalar(1 + far * 0.1 * (fibre - 0.5) + 0.1 * (blot - 0.5) + 0.05 * (fine - 0.5));
    }
    return c;
  };
}
export function rindTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => {
    const a = Math.atan2(-p.z, p.x) + 0.012 * Math.sin(p.y * 260 + seed), v = Math.sin(a * 42 + seed * 2.1 + 1.1 * Math.sin(a * 13 + seed));
    return c.copy(RIND_G).lerp(RIND_D, sstep(0.05, 0.5, v)).multiplyScalar(0.96 + 0.08 * noise1(a * 90 + seed));
  };
}

export const ICE_P: [number, number][] = [[0.139, 0.094], [0.136, 0.118], [0.118, 0.158], [0.088, 0.2], [0.05, 0.232], [0.018, 0.246], [0, 0.248]];
export const iceR = (h: number): number => { for (let i = 0; i < ICE_P.length - 1; i++) { const [r0, y0] = ICE_P[i], [r1, y1] = ICE_P[i + 1]; if (h >= y0 && h <= y1) return r0 + (r1 - r0) * (h - y0) / (y1 - y0); } return 0; };
export const iceY = (r: number): number => { for (let i = ICE_P.length - 1; i > 0; i--) { const [r1, y1] = ICE_P[i], [r0, y0] = ICE_P[i - 1]; if (r <= r0) return y1 + (y0 - y1) * (r - r1) / Math.max(1e-9, r0 - r1); } return ICE_P[0][1]; };

const PASTE_T = 0.026, P_DARK = C('#592E30'), P_BASE = C('#783D3B'), P_LIGHT = C('#94534C');
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const pasteRim = (th: number): number => 0.056 + 0.024 * Math.exp(-Math.pow(wrap(th - 1.72) / 0.27, 2)) + 0.0055 * Math.sin(3 * th + 1) + 0.004 * Math.sin(5 * th + 2.3);
const pasteLump = (rho: number, th: number): number => { const x = Math.cos(th) * rho, z = Math.sin(th) * rho; return 1 + 0.62 * (noise2(x * 1.9 + 5, z * 1.9 + 9) - 0.5) + 0.3 * (noise2(x * 4.6 + 31, z * 4.6 + 17) - 0.5); };
const pasteGrit = (rho: number, th: number): number => { const x = Math.cos(th) * rho, z = Math.sin(th) * rho; return 0.0042 * (noise2(x * 11 + 3, z * 11 + 8) - 0.5) * (1 - rho * rho * rho); };
const pasteThick = (rho: number, th: number): number => PASTE_T * Math.pow(Math.max(0, 1 - Math.pow(rho, 2.6)), 0.55) * pasteLump(rho, th) + pasteGrit(rho, th);
export function pasteAt(rho: number, th: number): THREE.Vector3 { const r = rho * pasteRim(th); return new THREE.Vector3(Math.cos(th) * r, iceY(r) - 0.0025 + pasteThick(rho, th), Math.sin(th) * r); }
export function pasteNormal(rho: number, th: number): THREE.Vector3 {
  const e = 0.02, a = pasteAt(Math.max(0.02, rho - e), th), b = pasteAt(Math.min(1, rho + e), th), c = pasteAt(rho, th - e), d = pasteAt(rho, th + e);
  const n = d.sub(c).cross(b.sub(a)).normalize(); return n.y < 0 ? n.negate() : n;
}
export function beanPaste(): THREE.BufferGeometry {
  const NR = 20, NT = 64, pos: number[] = [], idx: number[] = [];
  face(pos, idx, Array.from({ length: NR + 1 }, (_, i) => Array.from({ length: NT + 1 }, (_, j) => pasteAt(i / NR, j / NT * Math.PI * 2).toArray())), 0, 1, 0);
  const g = finish(pos, idx), N = g.attributes.normal as THREE.BufferAttribute, nc = NT + 1;
  for (let i = 0; i <= NR; i++) {                            // 이음매와 가운데 점의 법선을 맞춘다
    const a = i * nc, b = a + NT, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  for (let j = 0; j <= NT; j++) N.setXYZ(j, 0, 1, 0);
  return g;
}
export function pasteTint(): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => {
    const th = Math.atan2(p.z, p.x), rho = Math.min(1, Math.hypot(p.x, p.z) / pasteRim(th)), x = Math.cos(th) * rho, z = Math.sin(th) * rho;
    const v = 0.5 + 1.5 * (noise2(x * 2.6 + 2, z * 2.6 + 4) - 0.5) + 0.7 * (noise2(x * 7.5 + 11, z * 7.5 + 23) - 0.5) + 0.45 * (pasteThick(rho, th) / PASTE_T - 0.62) + 0.5 * pasteGrit(rho, th) / 0.0042;
    return v < 0.5 ? c.copy(P_DARK).lerp(P_BASE, Math.max(0, v) * 2) : c.copy(P_BASE).lerp(P_LIGHT, Math.min(1, (v - 0.5) * 2));
  };
}

/** 줄마다 첫 점과 끝 점이 같은 자리라 법선을 맞춘다 */
function weld(g: THREE.BufferGeometry, nr: number, nc: number): THREE.BufferGeometry {
  const N = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nr; i++) { const a = i * nc, b = a + nc - 1, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

const BERRY: Stops = [[0, C('#F0AE8E')], [0.1, C('#E8765E')], [0.4, C('#D5403B')], [1, C('#B3272F')]];
export function berryTint(h = 0.0505, seed = 0): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => ramp(BERRY, p.y / h + 0.12 * (noise2(Math.atan2(p.z, p.x) * 1.5 + seed, p.y / h * 3 + seed) - 0.5), c);
}
const CUT: Stops = [[0, C('#FBEADF')], [0.3, C('#F6B9AA')], [0.62, C('#EC8073')], [0.86, C('#D2433F')], [1, C('#BE3237')]];
const CUT_W = C('#FFF4EA');
export function berryCutTint(r: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => { const d = Math.min(1, Math.hypot(p.x, p.y) / r), a = Math.atan2(p.y, p.x); return ramp(CUT, d, c).lerp(CUT_W, 0.5 * sstep(0.45, 0.95, Math.sin(a * 7 + 0.6)) * sstep(0.1, 0.4, d) * (1 - sstep(0.55, 0.85, d))); };
}

const SP_IN = C('#F6E0A6'), SP_DEEP = C('#EBC982'), SP_SKIN = C('#B77D46'), SP_EDGE = C('#D9A561');
/** 뾰족한 끝이 원점, 각도 a0~a1, 높이 y0~y1 */
export function cakeCut(R: number, y0: number, y1: number, a0: number, a1: number): THREE.BufferGeometry {
  const NR = 14, YS = [0, 0.05, 0.13, 0.3, 0.5, 0.7, 0.87, 0.95, 1], pos: number[] = [], idx: number[] = [];
  for (const [a, s] of [[a0, -1], [a1, 1]]) face(pos, idx, YS.map(f => Array.from({ length: NR + 1 }, (_, j) => { const r = R * j / NR; return [Math.cos(a) * r, y0 + (y1 - y0) * f, -Math.sin(a) * r]; })), -s * Math.sin(a), 0, -s * Math.cos(a));
  return finish(pos, idx);
}
export function spongeTint(R: number, y0: number, y1: number, seed = 0): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => {
    const f = (p.y - y0) / (y1 - y0), r = Math.hypot(p.x, p.z) / R, skin = Math.max(1 - sstep(0.03, 0.14, f), sstep(0.86, 0.97, f) * 0.8);
    c.copy(SP_IN).lerp(SP_DEEP, 0.9 * noise2(r * 9 + seed, f * 3.2 + seed * 2.3)).lerp(SP_EDGE, 0.75 * sstep(0.9, 1, r));
    return c.lerp(SP_SKIN, skin);
  };
}

/* 축은 y (0~L), 반으로 자른 것은 0~L/2 */
export const YAM = { L: 0.216, R: 0.0535, SKIN: 0.0035 };
const yamLump = (t: number, a: number, seed: number): number => 1 + 0.13 * (noise2(t * 3.4 + Math.cos(a) * 0.9 + seed, Math.sin(a) * 0.9 + seed * 1.7) - 0.5) * Math.sin(Math.PI * Math.min(1, t * 1.15));
const yamRad = (t: number, a: number, seed: number): number => YAM.R * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.94))), 0.78) * yamLump(t, a, seed);
export function yamSkin(t0: number, t1: number, bend: number, seed: number): THREE.BufferGeometry {
  const NT = 26, NA = 30, pos: number[] = [], idx: number[] = [];
  face(pos, idx, Array.from({ length: NT + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / NT; return Array.from({ length: NA + 1 }, (_, j) => { const a = j / NA * Math.PI * 2, r = yamRad(t, a, seed); return [Math.cos(a) * r, t * YAM.L, Math.sin(a) * r + bend * (Math.sin(Math.PI * t) - 0.64)]; }); }), 1, -0.3, 0);
  return weld(finish(pos, idx), NT + 1, NA + 1);
}
const YS_BASE = C('#7C3446'), YS_CHAR = C('#35191F'), YS_DUST = C('#A65C63'), YS_TIP = C('#4A2028');
export function yamSkinTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => {
    const t = p.y / YAM.L, a = Math.atan2(p.z, p.x), n = noise2(t * 5.2 + Math.cos(a) * 1.4 + seed * 3.1, Math.sin(a) * 1.4 + seed), m = noise2(t * 11 + Math.cos(a) * 3 + seed, Math.sin(a) * 3 + seed * 5);
    c.copy(YS_BASE).lerp(YS_DUST, 0.75 * sstep(0.42, 0.14, n)).lerp(YS_CHAR, 0.6 * sstep(0.62, 0.86, n) + 0.22 * sstep(0.6, 0.9, m));
    return c.lerp(YS_TIP, Math.max(1 - sstep(0.02, 0.12, t), sstep(0.88, 0.98, t)) * 0.8);
  };
}
const YF: Stops = [[0, C('#F8D45C')], [0.4, C('#F3BE44')], [0.72, C('#E6A032')], [0.9, C('#CB7B27')], [0.97, C('#A2592A')], [1, C('#6A3A2C')]];
const YF_HONEY = C('#D98A22'), YF_PALE = C('#FBE28A');
const YF_RINGS = [0, 0.12, 0.26, 0.4, 0.54, 0.66, 0.76, 0.84, 0.9, 0.94, 0.97, 1];
export function yamCut(seed: number): THREE.BufferGeometry {
  const NA = 30, y = YAM.L / 2, pos: number[] = [], idx: number[] = [];
  const rows = YF_RINGS.map(f => Array.from({ length: NA + 1 }, (_, j) => { const a = j / NA * Math.PI * 2, r = (yamRad(0.5, a, seed) - YAM.SKIN) * f; return [Math.cos(a) * r, y + 0.0012 + 0.0062 * (1 - f * f) + 0.0016 * (noise2(Math.cos(a) * f * 5 + seed, Math.sin(a) * f * 5 + 7) - 0.5) * (1 - f), Math.sin(a) * r]; }));
  rows.push(Array.from({ length: NA + 1 }, (_, j) => { const a = j / NA * Math.PI * 2, r = yamRad(0.5, a, seed) - YAM.SKIN * 0.35; return [Math.cos(a) * r, y + 0.0018, Math.sin(a) * r]; }));
  rows.push(Array.from({ length: NA + 1 }, (_, j) => { const a = j / NA * Math.PI * 2, r = yamRad(0.5, a, seed); return [Math.cos(a) * r, y, Math.sin(a) * r]; }));
  face(pos, idx, rows, 0, 1, 0);
  const g = weld(finish(pos, idx), rows.length, NA + 1), N = g.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= NA; j++) N.setXYZ(j, 0, 1, 0);
  return g;
}
export function yamCutTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => {
    const a = Math.atan2(p.z, p.x), R = yamRad(0.5, a, seed) - YAM.SKIN, f = Math.hypot(p.x, p.z) / R;
    if (f > 1.02) return c.copy(YS_BASE).lerp(YS_CHAR, 0.35);
    const x = Math.cos(a) * f, z = Math.sin(a) * f;
    ramp(YF, Math.min(1, f + 0.1 * (noise2(a * 2.2 + seed, f * 2 + seed) - 0.5)), c);
    c.lerp(YF_HONEY, 0.55 * sstep(0.55, 0.85, noise2(x * 3.1 + seed * 2, z * 3.1 + 5)) * sstep(0.25, 0.6, f) * (1 - sstep(0.9, 1, f)));
    return c.lerp(YF_PALE, 0.5 * sstep(0.6, 0.9, noise2(a * 6 + seed, f * 1.3)) * (1 - sstep(0.5, 0.8, f)));
  };
}

const TG: Stops = [[0, C('#DB6C14')], [0.4, C('#EA8A1C')], [0.78, C('#F2A22A')], [0.93, C('#E2AA38')], [1, C('#B4A548')]];
const TG_LIGHT = C('#F7B741');
export function tangerineTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => { const t = (p.y + 0.0462) / 0.0917, a = Math.atan2(p.z, p.x); return ramp(TG, t, c).lerp(TG_LIGHT, 0.45 * sstep(0.5, 0.85, noise2(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6 + t * 2.2 + seed * 3)) * (1 - sstep(0.85, 0.95, t))); };
}
const PEEL_OUT = C('#E58A22'), PEEL_PITH = C('#F8E7BF'), PEEL_VEIN = C('#EFD197');
export function peelTint(r: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color();
  return p => { const d = Math.hypot(p.x, p.z) / r; if (p.y < -0.12 * r) return c.copy(PEEL_OUT); return c.copy(PEEL_PITH).lerp(PEEL_VEIN, 0.6 * sstep(0.4, 0.9, noise2(p.x / r * 4, p.z / r * 9))).lerp(PEEL_OUT, sstep(0.86, 0.985, d)); };
}
const SEG = { RC: 0.034, PHI: 0.92, W: 0.0125, H: 0.0165 };
export function citrusSegment(): THREE.BufferGeometry {
  const NU = 16, NV = 14, pos: number[] = [], idx: number[] = [], { RC, PHI, W, H } = SEG;
  face(pos, idx, Array.from({ length: NU + 1 }, (_, i) => { const u = -1 + 2 * i / NU, phi = u * PHI, s = Math.pow(Math.max(0, 1 - u * u), 0.42); return Array.from({ length: NV + 1 }, (_, j) => { const v = j / NV * Math.PI * 2, cv = Math.cos(v), k = 1 - 0.5 * Math.max(0, cv), rho = RC - W * s * cv; return [Math.sin(phi) * rho, H * s * Math.sin(v) * k, RC - Math.cos(phi) * rho]; }); }), Math.sin(PHI), 0, Math.cos(PHI));
  return weld(finish(pos, idx), NU + 1, NV + 1);
}
const SG_BASE = C('#F3A036'), SG_DEEP = C('#E8872A'), SG_VEIN = C('#FAD79A'), SG_PITH = C('#FCE9C2');
export function segmentTint(seed: number): (p: THREE.Vector3) => THREE.Color {
  const c = new THREE.Color(), { RC, PHI, W, H } = SEG;
  return p => {
    const phi = Math.atan2(p.x, RC - p.z), u = phi / PHI, rho = Math.hypot(p.x, RC - p.z), v = Math.atan2(p.y / H, (RC - rho) / W);
    c.copy(SG_BASE).lerp(SG_DEEP, 0.8 * noise2(u * 2.5 + seed, v * 1.2 + seed));
    c.lerp(SG_VEIN, 0.7 * sstep(0.5, 0.95, Math.sin(v * 5 + 1.6 * noise1(u * 3 + seed) + seed)));
    return c.lerp(SG_PITH, Math.max(0.85 * sstep(0.55, 0.95, Math.cos(v)), sstep(0.8, 0.98, Math.abs(u))));
  };
}
