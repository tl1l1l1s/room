import * as THREE from 'three';
import { WIN_CX, WIN_RECT } from './winGeom';
import { canvasOf, ctex } from '../core/canvas';
import { AV_ROT, LAP_AT, LAP_YAW, SEAT } from '../core/constants';
import { reduce } from '../core/env';
import { hot, scene } from '../core/stage';
import { paintWallpaper } from '../ui/wallpaper';
import { isHoliday } from './holidays';
import type { SeoulNow } from './seoul';

/* Models come from room.glb. This file only makes their groups and the parts drawn live on the page. */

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
/** transparent hole: the real page content shows through it */
export const scrHoleMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, transparent: true, opacity: 0, blending: THREE.NoBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
export const SCR_W = 1.1, SCR_H = 0.66;
export const scr = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(SCR_W, SCR_H), scrTexMat);
scr.position.set(0, 0.4, -0.019); scr.rotation.y = Math.PI; lid.add(scr);
hot(laptop, 'laptop', 'Open the MacBook');

export const chair = new THREE.Group(); chair.position.set(SEAT.x, 0, SEAT.z); chair.rotation.y = AV_ROT; scene.add(chair);
export const cup = new THREE.Group(); cup.position.set(0.72, 1.618, -2.5); cup.rotation.y = -0.6; scene.add(cup);
export const cupIn = new THREE.Group(); cup.add(cupIn);
hot(cup, 'cup', 'Tap the cup');
export const chime = new THREE.Group(); chime.position.set(WIN_CX - 0.32, WIN_RECT.y1 - 0.065, -3.962); scene.add(chime);

/* DOLL_K: scale against the room file, from the left-back corner of the desk top (DOLL_A). The baked desk shadows assume the same value. */
const DOLL_K = 1, DOLL_A = new THREE.Vector3(-1.756, 1.6, -3.6);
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

/** Safe to call again: it starts from the room file's position each time. */
export function growDolls(): void {
  for (const d of DOLLS) { d.base.position.copy(d.pos).sub(DOLL_A).multiplyScalar(DOLL_K).add(DOLL_A); d.base.scale.setScalar(DOLL_K); d.base.updateMatrixWorld(true); }
}

export const lamp = new THREE.Group(); lamp.position.set(1.12, 1.6, -3.3); lamp.rotation.y = 1.0; scene.add(lamp);
export const lampHead = new THREE.Group(); lampHead.position.set(-0.3, 0.98, 0); lampHead.rotation.z = -0.55; lamp.add(lampHead);
hot(lamp, 'lamp', 'Turn the lamp on or off');

interface CalPage { mon: number; day: number; wd: number; holiday?: boolean }
const CAL_FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const CAL_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], CAL_WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
/** 한 번만 바꿔 보려면 ?calendar=gingham 또는 ?calendar=bold */
const CAL_STYLE: 'bold' | 'gingham' = 'bold';
const calStyle = (): 'bold' | 'gingham' => { const q = new URLSearchParams(location.search).get('calendar'); return q === 'bold' || q === 'gingham' ? q : CAL_STYLE; };
const CAL_DIGITS = [
  'M38 0 C-13 0 -13 116 38 116 C89 116 89 0 38 0',
  'M13 23 L42 0 V116',
  'M3 26 C14 -13 76 -8 73 31 C72 57 26 79 2 115 H76',
  'M5 15 C31 -11 71 -2 70 26 Q69 53 35 55 C91 55 87 118 36 116 Q16 116 1 101',
  'M61 116 V0 L0 79 H79',
  'M70 1 H12 L7 51 C43 30 78 49 75 81 C72 116 28 128 2 103',
  'M67 7 C16 -23 -9 53 6 94 C20 132 78 118 75 78 C73 41 23 34 4 67',
  'M1 1 H75 L25 116',
  'M38 54 C-8 54 -8 116 38 116 C86 116 86 54 38 54 C-3 54 -3 0 38 0 C80 0 80 54 38 54',
  'M9 108 C60 138 85 62 70 22 C56 -16 -2 -2 1 38 C3 75 53 82 72 49'
];
/** 획이 실제로 차지하는 가로 범위. 칸 너비로 맞추면 1로 끝나는 날짜가 왼쪽으로 치우친다 */
const CAL_INK: [number, number][] = [[0, 76], [13, 42], [2, 76], [1, 76], [0, 79], [2, 75], [2, 75], [1, 75], [4, 74], [1, 74]];
/** Path2D.addPath의 변환에 기대지 않도록 좌표를 직접 고친다. 절대 좌표 명령 M L C Q H V만 지원한다 */
function digitPath(d: string, sy: number, dx: number, dy: number): Path2D {
  return new Path2D(d.replace(/([MLCQHV])([^MLCQHV]*)/g, (_m: string, c: string, rest: string) => {
    const n = rest.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    return c + (c === 'H' ? n.map(v => v + dx) : c === 'V' ? n.map(v => v * sy + dy) : n.map((v, i) => i % 2 ? v * sy + dy : v + dx)).join(' ');
  }));
}
function drawCalendar(x: CanvasRenderingContext2D, w: number, h: number, d: CalPage = { mon: 11, day: 17, wd: 4 }): void {
  if (calStyle() === 'gingham') { drawCalendarGingham(x, w, h, d); return; }
  const red = d.wd === 0 || !!d.holiday, sat = d.wd === 6 && !red;
  const band = '#4a4f6a', ink = red ? '#e4423a' : sat ? '#2f62a8' : '#2b2d42';
  x.save();
  x.scale(w / 246, h / 318);
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 246, 318);
  x.fillStyle = band; x.fillRect(0, 0, 246, 74);
  const spaced = (text: string, gap: number, y: number): void => {
    const ls = 'letterSpacing' in x; if (ls) x.letterSpacing = gap + 'px';
    x.fillText(text, 123 + (ls ? gap / 2 : 0), y);
    if (ls) x.letterSpacing = '0px';
  };
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#fffaf0'; x.font = '800 46px ' + CAL_FONT;
  spaced(CAL_MON[d.mon], 3, 42);
  const nums = [...String(d.day)].map(c => Number(c)), adv = 104, last = nums.length - 1;
  let px = 123 - (CAL_INK[nums[0]][0] + adv * last + CAL_INK[nums[last]][1]) / 2;
  x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 27; x.strokeStyle = ink;
  for (const n of nums) { x.stroke(digitPath(CAL_DIGITS[n], 1.2, px, 98)); px += adv; }
  x.fillStyle = '#2b2d42'; x.font = '800 38px ' + CAL_FONT;
  spaced(CAL_WD[d.wd], 4, 282);
  x.restore();
}
function drawCalendarGingham(x: CanvasRenderingContext2D, w: number, h: number, d: CalPage = { mon: 11, day: 17, wd: 4 }): void {
  const [accent, ink] = d.wd === 0 || d.holiday ? ['#db9285', '#b45351'] :
    d.wd === 6 ? ['#86a8c6', '#385d83'] : ['#9eafc7', '#45465c'];
  x.save();
  x.scale(w / 246, h / 318);
  const paper = x.createLinearGradient(0, 0, 0, 318);
  paper.addColorStop(0, '#f7e8d2'); paper.addColorStop(.4, '#fffdf4'); paper.addColorStop(1, '#fff3df');
  x.fillStyle = paper; x.fillRect(0, 0, 246, 318);
  x.fillStyle = '#fff8ea'; x.fillRect(0, 0, 246, 68);
  x.fillStyle = accent; x.globalAlpha = .48;
  for (let i = 0; i < 246; i += 36) x.fillRect(i + 6, 0, 18, 68);
  for (let i = 0; i < 68; i += 36) x.fillRect(0, i, 246, 18);
  x.globalAlpha = 1;
  function capsule(y: number, width: number, height: number, color: string) {
    x.fillStyle = color; x.beginPath();
    x.roundRect(123 - width / 2, y - height / 2, width, height, height / 2);
    x.fill();
  }
  capsule(58, 142, 56, '#fffaf0');

  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = ink; x.font = '800 42px ' + CAL_FONT;
  x.fillText(CAL_MON[d.mon], 123, 61);
  const day = String(d.day);
  x.save();
  x.translate(day.length === 1 ? 85 : 30, 117);
  x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 24; x.strokeStyle = ink;
  for (const digit of day) {
    x.stroke(new Path2D(CAL_DIGITS[Number(digit)]));
    x.translate(110, 0);
  }
  x.restore();
  x.globalAlpha = .42; capsule(280, 126, 44, accent); x.globalAlpha = 1;
  x.font = '800 31px ' + CAL_FONT; x.fillStyle = ink;
  x.fillText(CAL_WD[d.wd], 123, 282);
  x.restore();
}
export const TEX: Record<string, THREE.CanvasTexture> = {
  calendar: ctex(492, 636, (g, w, h) => drawCalendar(g, w, h))
};
let calKey = -1;
export function setCalendar(now: SeoulNow): void {
  const k = now.mon * 100 + now.day; if (k === calKey) return; calKey = k;   // 달 0~11, 날 1~31이라 숫자 하나로 구별된다
  const c = canvasOf(TEX.calendar);
  drawCalendar(c.getContext('2d')!, c.width, c.height, { mon: now.mon, day: now.day, wd: now.wd, holiday: isHoliday(now.days) });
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

/* room.glb is lit with the guitar at this position. */
export const guitar = new THREE.Group(); guitar.position.set(-2.30, 0.02, -3.25); guitar.rotation.x = -0.324; scene.add(guitar);
export const gInner = new THREE.Group(); gInner.rotation.y = 0.35; guitar.add(gInner);
hot(guitar, 'guitar', 'Play the guitar');
