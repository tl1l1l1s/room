import * as THREE from 'three';
import { canvasOf, ctex } from '../core/canvas';
import { CITY } from './envcfg';

/* 표시 그림의 채널: R 계절에 따라 색이 바뀌는 나무, G 눈이 쌓일 곳, B 잎의 밝기.
   그림은 한 번만 그리고 시간, 날씨, 계절의 색은 셰이더가 입힌다. */
export interface LayerDef { name: string; z: number; u0: number; u1: number; v0: number; v1: number; w: number; h: number; air: [number, number] }
interface Win { x: number; y: number; w: number; h: number; r: number; c: number; ph: number; per: number; col: string }
export interface CityLayer { def: LayerDef; alb: THREE.CanvasTexture; mask: THREE.CanvasTexture; lights: THREE.CanvasTexture; wins: Win[]; lit: Uint8Array; drawn: boolean }

export const LAYERS: LayerDef[] = [
  { name: 'far', z: -12.5, u0: -0.8, u1: 1.8, v0: -0.4, v1: 0.62, w: 768, h: 304, air: CITY.far },
  { name: 'mid', z: -9.6, u0: -0.7, u1: 1.7, v0: -0.42, v1: 0.6, w: 1280, h: 544, air: CITY.mid },
  { name: 'near', z: -7.7, u0: -0.65, u1: 1.65, v0: -0.42, v1: 0.42, w: 1280, h: 464, air: [0.86, 0.92] }
];

type G2 = CanvasRenderingContext2D;
const rng = (seed: number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const dim = (hex: string, k: number): string => { const n = parseInt(hex.slice(1), 16); return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * k)).join(',') + ')'; };
const withCol = (w: Omit<Win, 'col'>): Win => Object.assign(w, { col: dim(CITY.lights[w.c], 0.5 + 0.5 * ((w.ph * 7.3) % 1)) });
const hsl = (h: number, s: number, l: number): string => 'hsl(' + h.toFixed(1) + ',' + (s * 100).toFixed(1) + '%,' + (Math.min(0.97, Math.max(0.03, l)) * 100).toFixed(1) + '%)';
const WALLS: [number, number, number][] = [[36, 0.2, 0.68], [12, 0.16, 0.64], [105, 0.1, 0.6], [214, 0.14, 0.62], [28, 0.14, 0.56], [220, 0.05, 0.66], [350, 0.12, 0.64], [200, 0.1, 0.54]];
const ROOFS: [number, number, number][] = [[14, 0.26, 0.5], [205, 0.16, 0.46], [130, 0.16, 0.48], [28, 0.14, 0.42], [350, 0.14, 0.52]];

interface Ctx { g: G2; m: G2; def: LayerDef; wins: Win[]; rnd: () => number; X: (u: number) => number; Y: (v: number) => number; pu: number; pv: number }
function snow(c: Ctx, x: number, y: number, w: number, t: number): void { c.m.globalCompositeOperation = 'lighter'; c.m.fillStyle = '#00ff00'; c.m.fillRect(Math.round(x), Math.round(y - t * 0.55), Math.round(w), Math.max(1, Math.round(t))); c.m.globalCompositeOperation = 'source-over'; }
function win(c: Ctx, x: number, y: number, w: number, h: number, glass: string): void {
  x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  c.g.fillStyle = glass; c.g.fillRect(x, y, w, h);
  const r = c.rnd(); c.wins.push(withCol({ x, y, w, h, r, c: Math.floor(c.rnd() * CITY.lights.length), ph: c.rnd() * 6.283, per: CITY.blink[0] + c.rnd() * c.rnd() * (CITY.blink[1] - CITY.blink[0]) }));
}
function building(c: Ctx, x: number, w: number, top: number, base: number, kind: number, small: boolean): void {
  const { g, rnd } = c, wc = WALLS[Math.floor(rnd() * WALLS.length)], l = wc[2] + (rnd() - 0.5) * 0.12;
  const body = hsl(wc[0], wc[1], l), shade = hsl(wc[0], wc[1] * 1.05, l * 0.84), trim = hsl(wc[0], wc[1] * 0.9, l * 0.72), glass = hsl(215, 0.16, l * 0.52);
  const H = base - top, u = small ? 0.6 : 1;
  let bodyTop = top;
  if (kind === 2 || kind === 3) {
    const rc = ROOFS[Math.floor(rnd() * ROOFS.length)], rh = Math.min(H * 0.3, w * (kind === 2 ? 0.3 : 0.2)) * (0.7 + rnd() * 0.5), ov = 3 * u;
    bodyTop = top + rh; g.fillStyle = hsl(rc[0], rc[1], rc[2]); g.beginPath();
    if (kind === 2) { g.moveTo(x - ov, bodyTop); g.lineTo(x + w * (0.4 + rnd() * 0.2), top); g.lineTo(x + w + ov, bodyTop); } else { g.moveTo(x - ov, bodyTop); g.lineTo(x - ov, top + rh * 0.45); g.lineTo(x + w + ov, top); g.lineTo(x + w + ov, bodyTop); }
    g.closePath(); g.fill();
    c.m.globalCompositeOperation = 'lighter'; c.m.fillStyle = '#00ff00'; c.m.beginPath();
    if (kind === 2) { const px = x + w * 0.5; c.m.moveTo(x - ov, bodyTop); c.m.lineTo(px, top - 1); c.m.lineTo(x + w + ov, bodyTop); c.m.lineTo(x + w + ov, bodyTop - rh * 0.34); c.m.lineTo(px, top + rh * 0.1); c.m.lineTo(x - ov, bodyTop - rh * 0.34); } else { c.m.moveTo(x - ov, top + rh * 0.45); c.m.lineTo(x + w + ov, top); c.m.lineTo(x + w + ov, top + rh * 0.3); c.m.lineTo(x - ov, top + rh * 0.75); }
    c.m.closePath(); c.m.fill(); c.m.globalCompositeOperation = 'source-over';
  }
  g.fillStyle = body; g.fillRect(x, bodyTop, w, base - bodyTop);
  g.fillStyle = shade; g.fillRect(x + w * 0.8, bodyTop, w * 0.2, base - bodyTop);
  if (kind === 1) {
    const sw = w * (0.45 + rnd() * 0.25), sx = x + (w - sw) * rnd(), sh = Math.min(H * 0.28, 26 * u + rnd() * 30 * u);
    g.fillStyle = body; g.fillRect(sx, top - sh, sw, sh + 1); g.fillStyle = shade; g.fillRect(sx + sw * 0.8, top - sh, sw * 0.2, sh + 1);
    g.fillStyle = trim; g.fillRect(sx - 1, top - sh, sw + 2, 2 * u); snow(c, sx - 1, top - sh, sw + 2, 4 * u);
    for (let wy = top - sh + 6 * u; wy + 7 * u < top - 2; wy += 12 * u) for (let wx = sx + 5 * u; wx + 6 * u < sx + sw * 0.78; wx += 11 * u) win(c, wx, wy, 6 * u, 7 * u, glass);
  }
  if (kind <= 1) {
    g.fillStyle = trim; g.fillRect(x - 1, top, w + 2, 3 * u); snow(c, x - 1, top, w + 2, 5 * u);
    if (kind === 0 && rnd() < 0.5) { g.fillStyle = hsl(140, 0.14, 0.52); g.fillRect(x + 2, top + 3 * u, w * 0.8 - 2, 2 * u); }
    const n = small ? 1 : 1 + Math.floor(rnd() * 3); let ox = x + 4 * u + rnd() * w * 0.2;
    for (let i = 0; i < n && ox < x + w - 12 * u; i++) {
      const t = rnd();
      if (t < 0.36) { const bw = (10 + rnd() * 14) * u, bh = (8 + rnd() * 10) * u; g.fillStyle = shade; g.fillRect(ox, top - bh, bw, bh); g.fillStyle = trim; g.fillRect(ox - 1, top - bh, bw + 2, 2 * u); snow(c, ox - 1, top - bh, bw + 2, 4 * u); ox += bw + 6 * u; }
      else if (t < 0.62) { const r = (4 + rnd() * 3) * u, ty = top - r * 2.2; g.fillStyle = trim; g.fillRect(ox + r * 0.3, top - r * 0.9, r * 0.3, r * 0.9); g.fillRect(ox + r * 1.4, top - r * 0.9, r * 0.3, r * 0.9); g.fillStyle = rnd() < 0.5 ? hsl(46, 0.4, 0.68) : hsl(205, 0.26, 0.66); g.beginPath(); g.ellipse(ox + r, ty + r * 0.8, r, r * 0.95, 0, 0, 7); g.fill(); snow(c, ox + r * 0.2, ty, r * 1.6, 3 * u); ox += r * 2 + 8 * u; }
      else if (t < 0.82) { g.strokeStyle = trim; g.lineWidth = Math.max(1, u); const ah = (14 + rnd() * 22) * u; g.beginPath(); g.moveTo(ox, top); g.lineTo(ox, top - ah); g.moveTo(ox - 4 * u, top - ah * 0.78); g.lineTo(ox + 4 * u, top - ah * 0.78); g.stroke(); ox += 12 * u; }
      else { const bw = (7 + rnd() * 5) * u; g.fillStyle = hsl(210, 0.05, 0.78); g.fillRect(ox, top - 5 * u, bw, 5 * u); ox += bw + 5 * u; }
    }
  }
  const style = kind >= 2 ? 2 : rnd() < 0.55 ? 0 : 1, fw = w * 0.8, mx = (3 + rnd() * 3) * u;
  const ch = (style === 2 ? 17 : 12 + Math.floor(rnd() * 4)) * u, cw = (style === 1 ? 8 : 10 + Math.floor(rnd() * 5)) * u;
  for (let wy = bodyTop + (kind <= 1 ? 8 : 5) * u; wy + ch * 0.62 < base - 2; wy += ch) {
    if (style === 0) { g.fillStyle = hsl(wc[0], wc[1] * 0.8, Math.min(0.9, l * 1.07)); g.fillRect(x + 1, wy + ch * 0.62, fw - 1, Math.max(1, 1.5 * u)); }
    for (let wx = x + mx; wx + cw * 0.62 < x + fw - 1; wx += cw) {
      if (style === 2 && rnd() < 0.3) continue;
      win(c, wx, wy, cw * (style === 1 ? 0.7 : 0.48), ch * (style === 1 ? 0.36 : 0.44), glass);
    }
  }
}
function tree(c: Ctx, x: number, base: number, r: number, alt: boolean): void {
  const { g, m, rnd } = c, n = 3 + Math.floor(rnd() * 3);
  g.fillStyle = '#6b5f5a'; g.fillRect(x - r * 0.07, base - r * 0.9, r * 0.14, r * 0.9);
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) blobs.push([x + (rnd() - 0.5) * r * 1.3, base - r * (0.95 + rnd() * 0.75), r * (0.5 + rnd() * 0.32)]);
  const put = (dx: number, dy: number, k: number, tone: number, col: string) => {
    for (const [bx, by, br] of blobs) {
      g.fillStyle = col; g.beginPath(); g.arc(bx + br * dx, by + br * dy, br * k, 0, 7); g.fill();
      m.fillStyle = 'rgb(' + (alt ? 255 : 0) + ',0,' + tone + ')'; m.beginPath(); m.arc(bx + br * dx, by + br * dy, br * k, 0, 7); m.fill();
    }
  };
  put(0, 0, 1, 96, '#6f8f6c'); put(-0.14, -0.16, 0.8, 172, '#83a47c'); put(-0.26, -0.3, 0.5, 250, '#9bb88f');
  m.globalCompositeOperation = 'lighter'; m.fillStyle = '#00ff00';
  for (const [bx, by, br] of blobs) { m.beginPath(); m.ellipse(bx - br * 0.08, by - br * 0.52, br * 0.78, br * 0.42, 0, 0, 7); m.fill(); }
  m.globalCompositeOperation = 'source-over';
}
function ridge(c: Ctx, vMid: number, amp: number, col: string, seed: number): void {
  const { g, def, Y } = c, r = rng(seed), k = [r() * 6, r() * 6, r() * 6], f = [1.3 + r(), 2.9 + r() * 1.5, 6.5 + r() * 3];
  g.fillStyle = col; g.beginPath(); g.moveTo(0, def.h);
  for (let x = 0; x <= def.w; x += 4) { const t = x / def.w * (def.u1 - def.u0); g.lineTo(x, Y(vMid + amp * (0.6 * Math.sin(t * f[0] + k[0]) + 0.3 * Math.sin(t * f[1] + k[1]) + 0.1 * Math.sin(t * f[2] + k[2])))); }
  g.lineTo(def.w, def.h); g.closePath(); g.fill();
}

function paint(def: LayerDef, seed: number): CityLayer {
  const wins: Win[] = [], rnd = rng(seed);
  let mctx!: G2;
  const mask = ctex(def.w, def.h, (m, w, h) => { m.fillStyle = '#000'; m.fillRect(0, 0, w, h); mctx = m; });
  const alb = ctex(def.w, def.h, g => {
    const pu = def.w / (def.u1 - def.u0), pv = def.h / (def.v1 - def.v0);
    const c: Ctx = { g, m: mctx, def, wins, rnd, X: u => (u - def.u0) * pu, Y: v => (def.v1 - v) * pv, pu, pv };
    const open = (u: number): number => 0.74 + 0.26 * Math.min(1, Math.pow(Math.abs(u - 0.5) * 1.7, 1.3));
    if (def.name === 'far') {
      ridge(c, 0.4, 0.05, '#93a3ad', seed + 1); ridge(c, 0.345, 0.04, '#8597a0', seed + 2);
      for (let x = -10; x < def.w;) {
        const w = 9 + rnd() * 22, u = def.u0 + x / pu, tall = rnd() < 0.14, v = (0.27 + rnd() * 0.07 + (tall ? 0.05 + rnd() * 0.04 : 0)) * open(u), top = c.Y(v), base = c.Y(0.2);
        const l = 0.62 + rnd() * 0.12; g.fillStyle = hsl(215 + rnd() * 20, 0.08, l); g.fillRect(x, top, w, base - top + 40);
        if (rnd() < 0.3) { g.fillRect(x + w * 0.3, top - 4, w * 0.3, 4); }
        if (tall && rnd() < 0.6) { g.fillRect(x + w * 0.45, top - 10, 1, 10); }
        snow(c, x, top, w, 2);
        for (let wy = top + 3; wy < base; wy += 5) for (let wx = x + 2; wx + 2 < x + w - 1; wx += 4) if (rnd() < 0.55) wins.push(withCol({ x: Math.round(wx), y: Math.round(wy), w: 2, h: 2, r: rnd(), c: Math.floor(rnd() * CITY.lights.length), ph: rnd() * 6.283, per: CITY.blink[0] + rnd() * (CITY.blink[1] - CITY.blink[0]) }));
        x += w + (rnd() < 0.3 ? rnd() * 10 : 0);
      }
      g.fillStyle = '#8c9aa6'; g.fillRect(0, c.Y(0.2), def.w, def.h);
    } else if (def.name === 'mid') {
      for (let row = 0; row < 2; row++) {
        for (let x = -30 + rnd() * 20; x < def.w;) {
          const u = def.u0 + x / pu, w = (row ? 62 : 54) + rnd() * 78, r = rnd(), kind = r < 0.42 ? 0 : r < 0.66 ? 1 : r < 0.86 ? 2 : 3;
          const hv = (row ? 0.2 + rnd() * 0.13 : 0.29 + rnd() * 0.13) * open(u) * (kind >= 2 ? 0.82 : 1), top = c.Y(hv), base = c.Y(row ? 0.02 : 0.12);
          building(c, x, w, top, base + 60, kind, false);
          x += w + (rnd() < 0.45 ? 6 + rnd() * 26 : 1 + rnd() * 3);
          if (!row && rnd() < 0.22) x += 30 + rnd() * 50;
        }
        if (!row) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.2; g.fillStyle = '#b9c4cf'; g.fillRect(0, 0, def.w, def.h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      }
      g.fillStyle = '#7d8a86'; g.fillRect(0, c.Y(0.0), def.w, def.h);
    } else {
      for (let x = -20; x < def.w;) {
        const u = def.u0 + x / pu, w = 60 + rnd() * 70, hv = (0.085 + rnd() * 0.075) * open(u), top = c.Y(hv), base = c.Y(-0.02);
        if (rnd() < 0.72) building(c, x, w, top, base + 80, rnd() < 0.7 ? 2 : rnd() < 0.5 ? 3 : 0, false);
        x += w + 4 + rnd() * 40;
      }
      for (let x = -20; x < def.w;) {
        const u = def.u0 + x / pu, r = (22 + rnd() * 26) * (0.8 + 0.2 * open(u));
        tree(c, x, c.Y(-0.03 + rnd() * 0.035), r, rnd() < 0.3); x += r * (0.7 + rnd() * 1.5);
      }
      g.fillStyle = '#6f8a70'; mctx.fillStyle = 'rgb(0,0,120)'; g.fillRect(0, c.Y(-0.02), def.w, def.h); mctx.fillRect(0, c.Y(-0.02), def.w, def.h);
      mctx.globalCompositeOperation = 'lighter'; mctx.fillStyle = '#00ff00'; mctx.fillRect(0, c.Y(-0.02), def.w, def.h); mctx.globalCompositeOperation = 'source-over';
    }
  });
  mask.colorSpace = THREE.NoColorSpace; mask.needsUpdate = true;
  const lights = ctex(def.w, def.h, () => {});
  for (const t of [alb, mask, lights]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 1; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  return { def, alb, mask, lights, wins, lit: new Uint8Array(wins.length), drawn: false };
}
export function makeCityLayers(): CityLayer[] { return LAYERS.map((d, i) => paint(d, CITY.seed + i * 7919)); }

export function lightCity(L: CityLayer, rate: number, t: number): boolean {
  let changed = !L.drawn;
  for (let i = 0; i < L.wins.length; i++) {
    const w = L.wins[i], on = rate > 0.002 && w.r < rate + 0.09 * Math.sin(t * 6.283 / w.per + w.ph) ? 1 : 0;
    if (on !== L.lit[i]) { L.lit[i] = on; changed = true; }
  }
  if (!changed) return false;
  const g = canvasOf(L.lights).getContext('2d')!; g.clearRect(0, 0, L.def.w, L.def.h);
  for (let i = 0; i < L.wins.length; i++) { const w = L.wins[i]; if (!L.lit[i]) continue; g.fillStyle = w.col; g.fillRect(w.x, w.y, w.w, w.h); }
  L.lights.needsUpdate = true; L.drawn = true; return true;
}
