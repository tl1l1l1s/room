import * as THREE from 'three';
import { canvasOf, ctex } from '../core/canvas';
import { AV_ROT, LAP_AT, LAP_YAW, SEAT } from '../core/constants';
import { reduce } from '../core/env';
import { hot, scene } from '../core/stage';
import { paintWallpaper } from '../ui/wallpaper';
import type { SeoulNow } from './seoul';

export const laptop = new THREE.Group(); laptop.position.copy(LAP_AT); laptop.rotation.y = Math.PI - LAP_YAW; scene.add(laptop);
export const lid = new THREE.Group(); lid.position.set(0, 0.05, 0.41); lid.rotation.x = 0.26; laptop.add(lid);
function drawDesk(g: CanvasRenderingContext2D, w: number, h: number): void {
  const k = w / 880, top = 28 * k, rr = (x: number, y: number, ww: number, hh: number, r: number): void => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, hh, r); else g.rect(x, y, ww, hh); g.fill(); };
  paintWallpaper(g, w, h);
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, w, top);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(18 * k, top / 2, 6.5 * k, 0, Math.PI * 2); g.fill();
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `700 ${Math.round(13.5 * k)}px "Pretendard Variable", Pretendard, sans-serif`; g.fillText('My Room', 34 * k, top / 2 + k);
  g.font = `${Math.round(13.5 * k)}px "Pretendard Variable", Pretendard, sans-serif`; g.fillText('Go   Window   Contact', 92 * k, top / 2 + k);
  const apps = ['#f1eee8', '#f0b693', '#86a2dc'];
  for (let i = 0; i < 2; i++) {
    const x = (14 + i * 148) * k, y = top + 14 * k;
    g.fillStyle = 'rgba(255,255,255,.2)'; rr(x, y, 136 * k, 128 * k, 22 * k);
    g.fillStyle = 'rgba(255,255,255,.75)'; rr(x + 13 * k, y + 16 * k, 34 * k, 7 * k, 3 * k);
    g.fillStyle = '#fff'; rr(x + 13 * k, y + 36 * k, (i ? 46 : 78) * k, 24 * k, 6 * k);
    g.fillStyle = 'rgba(255,255,255,.75)'; rr(x + 13 * k, y + 100 * k, 70 * k, 8 * k, 3 * k);
  }
  const dw = (apps.length * 48 + (apps.length - 1) * 10 + 16) * k, dx = (w - dw) / 2, dy = h - (8 + 60) * k;
  g.fillStyle = 'rgba(255,255,255,.28)'; rr(dx, dy, dw, 60 * k, 20 * k);
  apps.forEach((c, i) => {
    const x = dx + (8 + i * 58) * k, y = dy + 6 * k;
    g.fillStyle = c; rr(x, y, 48 * k, 48 * k, 11 * k);
    if (i === 0) { g.fillStyle = '#5f84cc'; rr(x + 10 * k, y + 30 * k, 28 * k, 5 * k, 2.5 * k); }
    else { g.fillStyle = '#fff'; rr(x + 11 * k, y + (i === 1 ? 9 : 16) * k, 26 * k, (i === 1 ? 30 : 22) * k, 3 * k); }
  });
}
const screenTex = ctex(640, 384, drawDesk);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { drawDesk(canvasOf(screenTex).getContext('2d')!, 640, 384); screenTex.needsUpdate = true; });
export const scrTexMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
export const scrHoleMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, transparent: true, opacity: 0, blending: THREE.NoBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
export const SCR_W = 1.1, SCR_H = 0.66;
export const scr = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(SCR_W, SCR_H), scrTexMat);
scr.position.set(0, 0.4, -0.019); scr.rotation.y = Math.PI; lid.add(scr);
hot(laptop, 'laptop', 'Open the MacBook');

export const chair = new THREE.Group(); chair.position.set(SEAT.x, 0, SEAT.z); chair.rotation.y = AV_ROT; scene.add(chair);
export const cup = new THREE.Group(); cup.position.set(0.72, 1.618, -2.5); cup.rotation.y = -0.6; scene.add(cup);
export const cupIn = new THREE.Group(); cup.add(cupIn);
hot(cup, 'cup', 'Tap the cup');
export const chime = new THREE.Group(); chime.position.set(-0.62, 3.995, -3.962); scene.add(chime);

const dollCam = new THREE.Vector3(0.63, 3.47, 1.58);
function dollGroup(pos: THREE.Vector3): THREE.Group {
  const gp = new THREE.Group(); gp.position.copy(pos);
  gp.rotation.y = Math.atan2(dollCam.x - pos.x, dollCam.z - pos.z); scene.add(gp); return gp;
}
export interface Doll { name: string; color: string; pos: THREE.Vector3; base: THREE.Group; custom: THREE.Group | null }
export const DOLLS: Doll[] = ([
  ['Baby moon bear plush', '#8b6247', [-1.595, 1.6, -2.93]],
  ['Black bear plush', '#25242a', [-1.47, 1.6, -3.19]]
] as [string, string, [number, number, number]][]).map(([name, color, p]) => { const pos = new THREE.Vector3(...p); return { name, color, pos, base: dollGroup(pos), custom: null }; });

export const lamp = new THREE.Group(); lamp.position.set(1.12, 1.6, -3.3); lamp.rotation.y = 1.0; scene.add(lamp);
export const lampHead = new THREE.Group(); lampHead.position.set(-0.3, 0.98, 0); lampHead.rotation.z = -0.55; lamp.add(lampHead);
hot(lamp, 'lamp', 'Turn the lamp on or off');

interface CalPage { mon: number; day: number; wd: number }
const CAL_FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const CAL_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], CAL_WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function drawCalendar(x: CanvasRenderingContext2D, w: number, h: number, d: CalPage = { mon: 11, day: 17, wd: 4 }): void {
  const band = d.wd === 0 ? '#c97c62' : d.wd === 6 ? '#7f93a8' : '#8c9a77', bh = h * 0.25, n = 6, r = w / n / 2;
  x.fillStyle = '#f6efe0'; x.fillRect(0, 0, w, h);
  x.fillStyle = band; x.fillRect(0, 0, w, bh);
  x.beginPath(); for (let i = 0; i < n; i++) x.arc(r + i * 2 * r, bh, r, 0, Math.PI); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineCap = 'round';
  x.fillStyle = '#f6efe0'; x.font = '800 ' + Math.round(h * 0.14) + 'px ' + CAL_FONT; x.fillText(CAL_MON[d.mon], w / 2, bh * 0.56);
  const ink = d.wd === 0 ? '#b5604a' : '#2b3147';
  x.fillStyle = ink; x.strokeStyle = ink; x.lineWidth = h * 0.022; x.font = '800 ' + Math.round(h * 0.42) + 'px ' + CAL_FONT;
  x.strokeText(String(d.day), w / 2, h * 0.6); x.fillText(String(d.day), w / 2, h * 0.6);
  x.fillStyle = '#7d5c42'; x.font = '700 ' + Math.round(h * 0.085) + 'px ' + CAL_FONT; x.fillText(CAL_WD[d.wd], w / 2, h * 0.895);
}
export const TEX: Record<string, THREE.CanvasTexture> = {
  calendar: ctex(246, 318, (g, w, h) => drawCalendar(g, w, h))
};
let calKey = '';
export function setCalendar(now: SeoulNow): void {
  const k = now.mon + '/' + now.day; if (k === calKey) return; calKey = k;
  const c = canvasOf(TEX.calendar);
  drawCalendar(c.getContext('2d')!, c.width, c.height, { mon: now.mon, day: now.day, wd: now.wd });
  TEX.calendar.needsUpdate = true;
}

const steamTex = ctex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.5, 'rgba(255,255,255,.3)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
export const steam = new THREE.Group(); steam.position.set(0.72, 1.8, -2.5); scene.add(steam);
const puffs = [0, 1, 2, 3, 4].map(i => { const m = new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }); const sp = new THREE.Sprite(m); sp.userData.ph = i / 5; sp.renderOrder = 5; steam.add(sp); return sp; });
let puffHold = 0, puffLv = 0, steamT = 0, steamLast = 0, steamIn = 0;
export function puffSteam(): void { puffHold = 1.1; }
export function updateSteam(t: number, amt: number, tint: THREE.Color): void {
  const dt = Math.min(0.1, Math.max(0, t - steamLast)); steamLast = t;
  puffHold = Math.max(0, puffHold - dt);
  puffLv = puffHold > 0 ? Math.min(1, puffLv + dt / 1.1) : Math.max(0, puffLv - dt / 3.4);
  const up = puffLv * puffLv * (3 - 2 * puffLv);
  steamT += dt * (1 + up * 0.9);
  steamIn = amt > 0.01 ? Math.min(1, steamIn + dt / 2.2) : 0;
  const inK = reduce ? 1 : steamIn * steamIn * (3 - 2 * steamIn);
  steam.visible = amt > 0.01; if (!steam.visible) return;
  for (const sp of puffs) {
    const ph = sp.userData.ph as number;
    const k = reduce ? ph : (steamT * 0.22 + ph) % 1, sw = Math.sin((k * 2.2 + ph * 5) * Math.PI);
    sp.position.set(sw * 0.022 * (0.4 + k) * (1 + up * 0.6), k * (0.3 + up * 0.12), Math.cos(k * 5 + ph * 9) * 0.012);
    const sc = (0.07 + k * 0.13) * (1 + up * 0.45); sp.scale.set(sc, sc * 1.25, 1);
    sp.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5 * 0.42 * amt * inK * (1 + up * 0.7); sp.material.color.copy(tint);
  }
}

export const guitar = new THREE.Group(); guitar.position.set(-2.38, 0.02, -3.55); guitar.rotation.x = -0.18; scene.add(guitar);
export const gInner = new THREE.Group(); gInner.rotation.y = 0.35; guitar.add(gInner);
hot(guitar, 'guitar', 'Play the guitar');
