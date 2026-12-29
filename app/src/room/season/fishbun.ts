/* three를 쓰지 않는 계산만 둔다. x: 머리 0 ~ 꼬리 1, +z: 등 쪽. 단위는 몸길이. */
export type P2 = [number, number];
function curve(pts: P2[]): (s: number) => number {
  const n = pts.length, m: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i > 0 ? (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0]) : 0, b = i < n - 1 ? (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]) : 0;
    m.push(i === 0 ? b : i === n - 1 ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  return (s: number): number => {
    if (s <= pts[0][0]) return pts[0][1]; if (s >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (s > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (s - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const FISH_L = 0.2;
export const FISH_VSPAN = 0.66;
export const wTop = curve([[0, 0.05], [0.04, 0.122], [0.11, 0.186], [0.2, 0.232], [0.3, 0.254], [0.38, 0.288], [0.47, 0.304], [0.55, 0.276], [0.62, 0.2], [0.7, 0.132], [0.76, 0.112], [0.83, 0.152], [0.92, 0.236], [1, 0.278]]);
export const wBot = curve([[0, 0.05], [0.04, 0.118], [0.11, 0.18], [0.2, 0.224], [0.3, 0.246], [0.4, 0.244], [0.47, 0.262], [0.53, 0.252], [0.62, 0.19], [0.7, 0.132], [0.76, 0.112], [0.83, 0.152], [0.92, 0.236], [1, 0.278]]);
export const wBody = curve([[0, 0.05], [0.04, 0.118], [0.11, 0.18], [0.2, 0.224], [0.3, 0.246], [0.4, 0.25], [0.47, 0.244], [0.55, 0.224], [0.62, 0.186], [0.7, 0.132], [0.76, 0.112], [0.83, 0.152], [0.92, 0.236], [1, 0.278]]);
const hMid = curve([[0, 0.07], [0.07, 0.15], [0.2, 0.196], [0.34, 0.21], [0.5, 0.192], [0.62, 0.142], [0.71, 0.088], [0.79, 0.056], [0.9, 0.04], [1, 0.03]]);
export const RIM = 0.014;
export const BODY_EDGE = 0.88;

/** s: 길이 0~1, t: 배 -1 ~ 등 +1 */
export function plan(s: number, t: number): P2 {
  const a = Math.abs(t), x = s + 0.045 * (1 - sstep(0, 0.12, s)) * a * a - 0.085 * sstep(0.8, 1, s) * (1 - Math.pow(a, 1.6)) - 0.022 * sstep(0.9, 1, s) * Math.pow(a, 6);
  return [x, t >= 0 ? t * wTop(s) : t * wBot(s)];
}
export function half(s: number, t: number): number {
  const z = Math.abs(plan(s, t)[1]), r = z / (BODY_EDGE * wBody(s));
  const dome = r < 1 ? Math.pow(1 - Math.pow(r, 2.3), 0.62) : 0;
  return RIM + (hMid(s) - RIM) * dome * sstep(-0.01, 0.07, s);
}

export interface FishMesh { pos: number[]; uv: number[]; col: number[]; idx: number[]; top: number }
/* 선형 값 */
const GOLD = [0.651, 0.296, 0.042], LIGHT = [0.761, 0.445, 0.102], CARAMEL = [0.254, 0.068, 0.01];
/** 원점은 몸의 가운데, 머리는 -x, 등은 +z, 윗면은 +y */
export function fishMesh(NS = 46, NT = 18): FishMesh {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], L = FISH_L;
  const at = (i: number, j: number): [number, number, number, number, number] => { const s = i / NS, t = j / NT * 2 - 1, [x, z] = plan(s, t), h = half(s, t); return [x, z, h, s, t]; };
  const push = (x: number, y: number, z: number, h: number, s: number, t: number): void => {
    pos.push((x - 0.5) * L, y * L, z * L); uv.push(x, 0.5 + z / FISH_VSPAN);
    const edge = Math.max(sstep(0.8, 1, Math.abs(t)), 1 - sstep(0, 0.035, s), sstep(0.95, 1, s)), thin = 1 - sstep(RIM * 1.4, 0.1, h), toast = Math.min(1, 0.72 * edge + 0.34 * thin), lift = sstep(0.1, 0.2, h) * 0.5;
    for (let k = 0; k < 3; k++) { const base = GOLD[k] + (LIGHT[k] - GOLD[k]) * lift; col.push(base + (CARAMEL[k] - base) * toast); }
  };
  const W = NT + 1;
  for (let side = 0; side < 2; side++) for (let i = 0; i <= NS; i++) for (let j = 0; j <= NT; j++) { const [x, z, h, s, t] = at(i, j); push(x, side ? -h * 0.9 : h, z, h, s, t); }
  const top = (NS + 1) * W;
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    const a = i * W + j, b = a + W;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
    idx.push(top + a, top + b, top + a + 1, top + b, top + b + 1, top + a + 1);
  }
  /* 윗면의 법선이 흐려지지 않게 꼭짓점을 따로 둔다 */
  const ring: [number, number][] = [];
  for (let i = 0; i <= NS; i++) ring.push([i, NT]); for (let j = NT - 1; j >= 0; j--) ring.push([NS, j]); for (let i = NS - 1; i >= 0; i--) ring.push([i, 0]); for (let j = 1; j < NT; j++) ring.push([0, j]);
  const w0 = pos.length / 3;
  for (const [i, j] of ring) { const [x, z, h, s, t] = at(i, j); push(x, h, z, h, s, t); push(x, -h * 0.9, z, h, s, t); }
  for (let k = 0; k < ring.length; k++) { const a = w0 + k * 2, b = w0 + ((k + 1) % ring.length) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  return { pos, uv, col, idx, top };
}

type Ctx = CanvasRenderingContext2D;
/** 채널: R 돋은 곳, G 진하게 구워진 곳, B 파인 곳 */
export function reliefDraw(g: Ctx, W: number, H: number): void {
  const X = (x: number): number => x * W, Y = (z: number): number => (0.5 - z / FISH_VSPAN) * H, U = W;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  const soft = (path: () => void, w: number, rgb: [number, number, number], n = 5): void => {
    for (let k = 0; k < n; k++) { const u = k / (n - 1), a = 0.2 + 0.12 * u; g.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; g.lineWidth = w * U * (2.3 - 1.75 * u); g.beginPath(); path(); g.stroke(); }
  };
  const softDot = (x: number, z: number, r: number, rgb: [number, number, number], a = 1): void => {
    const gr = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), r * U); gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`); gr.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.6})`); gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(X(x), Y(z), r * U, 0, Math.PI * 2); g.fill();
  };
  const poly = (pts: P2[]) => (): void => { pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)))); };
  const arc = (cx: number, cz: number, rx: number, rz: number, a0: number, a1: number, n = 14): P2[] => { const o: P2[] = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]); } return o; };
  const UP: [number, number, number] = [255, 70, 0], DOWN: [number, number, number] = [0, 0, 255], TOAST: [number, number, number] = [0, 255, 0];
  const outline: P2[] = [], inner: P2[] = [];
  for (let i = 0; i <= 60; i++) { const s = i / 60; outline.push(plan(s, 1)); const p = plan(s, 1); inner.push([p[0], Math.min(p[1], BODY_EDGE * wBody(s) + 0.006)]); }
  for (let i = 0; i <= 12; i++) outline.push(plan(1, 1 - i / 6));
  for (let i = 60; i >= 0; i--) { const s = i / 60; outline.push(plan(s, -1)); }
  for (let i = 0; i <= 12; i++) outline.push(plan(0, -1 + i / 6));
  soft(poly(outline), 0.03, TOAST, 4);
  const innerB: P2[] = []; for (let i = 0; i <= 60; i++) { const s = i / 60, p = plan(s, -1); innerB.push([p[0], Math.max(p[1], -(BODY_EDGE * wBody(s) + 0.006))]); }
  soft(poly(inner.filter(p => p[0] > 0.05 && p[0] < 0.74)), 0.006, DOWN, 4); soft(poly(innerB.filter(p => p[0] > 0.05 && p[0] < 0.74)), 0.006, DOWN, 4);
  soft(poly(arc(0.135, 0.078, 0.036, 0.036, 0, Math.PI * 2, 24)), 0.0075, UP); softDot(0.135, 0.078, 0.02, UP, 0.95);
  soft(poly(arc(0.135, 0.078, 0.036, 0.036, 0, Math.PI * 2, 24)), 0.008, TOAST, 3); softDot(0.135, 0.078, 0.018, TOAST, 0.8);
  soft(poly([[0.004, -0.018], [0.03, -0.03], [0.062, -0.034]]), 0.0055, DOWN, 4);
  const gill = arc(0.196, 0.004, 0.066, 0.196, -1.32, 1.3, 20); soft(poly(gill), 0.0085, UP); soft(poly(gill), 0.01, TOAST, 3);
  for (let c = 0; c < 5; c++) {
    const cx = 0.292 + c * 0.082, lim = BODY_EDGE * wBody(cx + 0.03) - 0.05;
    for (let r = -3; r <= 3; r++) { const cz = r * 0.098 + (c % 2 ? 0.049 : 0); if (Math.abs(cz) > lim || cx > 0.66) continue; const sc = arc(cx, cz, 0.05, 0.052, -1.25, 1.25, 12); soft(poly(sc), 0.0065, UP); soft(poly(sc), 0.008, TOAST, 3); }
  }
  for (let i = 0; i < 6; i++) { const x = 0.35 + i * 0.04, r: P2[] = [[x, BODY_EDGE * wBody(x) + 0.012], [x + 0.022, wTop(x + 0.022) - 0.016]]; if (r[1][1] - r[0][1] > 0.012) { soft(poly(r), 0.005, UP, 4); soft(poly(r), 0.006, TOAST, 3); } }
  for (let i = 0; i < 3; i++) { const x = 0.44 + i * 0.035, r: P2[] = [[x, -(BODY_EDGE * wBody(x) + 0.01)], [x + 0.016, -(wBot(x + 0.016) - 0.014)]]; if (r[0][1] - r[1][1] > 0.01) soft(poly(r), 0.005, UP, 4); }
  soft(poly(arc(0.725, 0, 0.03, 0.105, -1.2, 1.2, 12)), 0.007, DOWN, 4);
  for (let k = -3; k <= 3; k++) { if (k === 0) continue; const r: P2[] = [[0.775, k * 0.027], [0.87, k * 0.058], [0.955, k * 0.083]]; soft(poly(r), 0.006, UP, 4); soft(poly(r), 0.0075, TOAST, 3); }
  soft(poly([[0.775, 0], [0.86, 0]]), 0.006, UP, 4);
  let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 26; i++) softDot(0.06 + rnd() * 0.88, (rnd() - 0.5) * 0.5, 0.03 + rnd() * 0.06, TOAST, 0.1 + rnd() * 0.16);
  softDot(0.34, 0.02, 0.15, TOAST, 0.16);
  g.globalCompositeOperation = 'source-over';
}
