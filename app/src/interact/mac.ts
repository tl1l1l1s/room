import { go, HOME_T, visitApp } from '../core/route';
import { reduce } from '../core/preferences';
import * as THREE from 'three';
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { $, holdRoomUI } from '../core/env';
import { cam, cssR, cssScene, renderer, stage, view } from '../core/stage';
import { scr, scrHoleMat, scrTexMat, SCR_H, SCR_W } from '../room/props';
import { flushUI, getUI, leaveApp, setUI, type ScreenPoint, type UIState, type ViewName } from '../ui/store';
import { COMPACT_BELOW, easeIn, easeOut, flyTo, focusFill, focusPose } from './camera';
import { clearHover } from './picking';

/* The laptop screen is real page content laid on the 3D screen with CSS3DRenderer; only the camera moves. */
const macw = $('#macw');
const macEl = macw.querySelector<HTMLElement>('.mac')!;
export const MAC = { w: 880, h: 528, compact: false };
const macObj = new CSS3DObject(macEl);
const _ms = new THREE.Vector3();
let lastFocus: Element | null = null;
export const mac = { mode: '' as '' | '3d' | 'full' };

export function fitMac(): void {
  const compact = stage.clientWidth < COMPACT_BELOW;
  /* 화면이 실제로 그려지는 폭에 배치 폭을 맞춰 글자가 너무 작아지지 않게 한다 */
  MAC.compact = compact; MAC.w = compact ? 520 : Math.min(880, Math.max(640, Math.round(focusFill() * stage.clientWidth / 10) * 10)); MAC.h = Math.round(MAC.w * 0.6);
  macEl.classList.toggle('compact', compact);
  if (getUI().compact !== compact) setUI({ compact });
  Object.assign(macEl.style, { width: MAC.w + 'px', height: MAC.h + 'px' });
}
let tf3d = '';
export function to3D(): void {
  if (mac.mode === '3d') return;
  const wasFull = mac.mode === 'full'; mac.mode = '3d';
  /* 걸려 있기만 해도 브라우저의 스크롤이 늦어지므로 3D 화면일 때만 건다 */
  document.addEventListener('wheel', onWheel, WHEEL_OPT); macEl.addEventListener('touchmove', onTouchMove, { passive: false });
  macw.hidden = true; document.body.classList.remove('full'); macEl.classList.remove('full');
  for (const k of ['--fx', '--fy', '--fsx', '--fsy']) macEl.style.removeProperty(k);
  Object.assign(macEl.style, { position: 'absolute', pointerEvents: 'auto', userSelect: 'none' }); if (tf3d) macEl.style.transform = tf3d; fitMac();
  cssScene.add(macObj); scr.material = scrHoleMat;
  if (getUI().full) setUI({ full: false });
  if (wasFull) {                                  // 숨은 채로는 초점을 옮길 수 없어 바로 놓는다
    document.body.classList.toggle('oncss', live);
    try { syncMacObj(); cssR.render(cssScene, cssCam); } catch { }
  }
}
function screenRect(): { cx: number; cy: number; w: number; h: number } {
  const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
  scr.updateWorldMatrix(true, false); cam.updateMatrixWorld();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [sx, sy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
    v.set(sx * SCR_W, sy * SCR_H, 0).applyMatrix4(scr.matrixWorld).project(cam);
    const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
export function toFull(fromDesktop: boolean): void {
  if (mac.mode === 'full') return;
  const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
  let from = { cx: vw / 2, cy: vh / 2, w: vw * 0.5, h: vh * 0.5 };
  try { const q = screenRect(); if (Number.isFinite(q.w) && q.w > 4 && q.h > 4) from = q; } catch { }
  mac.mode = 'full'; fullAt = fromDesktop ? performance.now() : -Infinity;
  document.removeEventListener('wheel', onWheel, WHEEL_OPT); macEl.removeEventListener('touchmove', onTouchMove);
  cssScene.remove(macObj);
  curEl.hidden = true;
  tf3d = macEl.style.transform;                   // 카메라가 그대로면 CSS3D 층이 변형을 다시 쓰지 않으므로 저장해 두었다가 되돌린다
  macEl.style.cssText = '';
  macEl.style.setProperty('--fx', (from.cx - vw / 2).toFixed(1) + 'px'); macEl.style.setProperty('--fy', (from.cy - vh / 2).toFixed(1) + 'px');
  macEl.style.setProperty('--fsx', (from.w / vw).toFixed(4)); macEl.style.setProperty('--fsy', (from.h / vh).toFixed(4));
  macEl.classList.remove('compact'); macEl.classList.add('full');
  macw.append(macEl); macw.hidden = false;
  document.body.classList.remove('oncss'); document.body.classList.add('full');
  scr.material = scrTexMat;
  setUI({ compact: false, full: true });
}
new ResizeObserver(() => { if (mac.mode === '3d') fitMac(); }).observe(stage);
/* 앱이 열리는 동안의 두 번째 누름이 새로 열린 앱에 들어가지 않게 막는다 */
let fullAt = -1e9;
for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend'] as const)
  macEl.addEventListener(type, e => { if (mac.mode === 'full' && performance.now() - fullAt < 450) { e.stopPropagation(); if (e.cancelable && type !== 'touchstart' && type !== 'touchend') e.preventDefault(); } }, { capture: true });
/* 브라우저의 1px 미만 오차가 크게 보이지 않게 장면 1단위 = 화면 속 1px로 키워 그린다. */
export const cssCam = new THREE.PerspectiveCamera();
cssCam.matrixAutoUpdate = false; cssCam.matrixWorldAutoUpdate = false;
export function syncMacObj(): void {
  const K = MAC.w / SCR_W;
  scr.updateWorldMatrix(true, false);
  scr.matrixWorld.decompose(macObj.position, macObj.quaternion, _ms);
  macObj.position.multiplyScalar(K); macObj.scale.setScalar(1);
  cam.updateMatrixWorld();
  cssCam.matrixWorld.copy(cam.matrixWorld);
  const e = cssCam.matrixWorld.elements; e[12] *= K; e[13] *= K; e[14] *= K;
  cssCam.matrixWorldInverse.copy(cssCam.matrixWorld).invert();
  cssCam.projectionMatrix.copy(cam.projectionMatrix);
}

const curEl = document.createElement('div'); curEl.id = 'cur'; curEl.setAttribute('aria-hidden', 'true'); curEl.hidden = true; macEl.append(curEl);
type CursorKind = 'arrow' | 'hand' | 'text' | 'cross';
const CUR: Record<CursorKind, [number, number, string]> = {
  arrow: [0, 0, '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2v19l5-4.6 3.4 7.4 3.2-1.4-3.4-7.3H17z" fill="#fff" stroke="#1d1a17" stroke-width="1.6" stroke-linejoin="round"/></svg>'],
  hand: [7, 1, '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M8 3.2c0-1.3 2.2-1.3 2.2 0V11c0-1.2 2.1-1.2 2.1 0v1c0-1.2 2.1-1.2 2.1 0v1c0-1.2 2.1-1.2 2.1 0v5.2c0 3.2-2.2 5.8-5.4 5.8h-1.4c-2 0-3.3-.9-4.4-2.4L2.4 16c-.8-1.1.8-2.4 1.8-1.5L6 16.2V3.2c0-1.3 2-1.3 2 0z" fill="#fff" stroke="#1d1a17" stroke-width="1.5" stroke-linejoin="round"/></svg>'],
  text: [5, 10, '<svg width="12" height="22" viewBox="0 0 12 22"><path d="M2 2h3l1 1 1-1h3M6 3v16M2 20h3l1-1 1 1h3" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M2 2h3l1 1 1-1h3M6 3v16M2 20h3l1-1 1 1h3" fill="none" stroke="#1d1a17" stroke-width="1.5" stroke-linecap="round"/></svg>'],
  cross: [11, 11, '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 2v7M11 13v7M2 11h7M13 11h7" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M11 2v7M11 13v7M2 11h7M13 11h7" stroke="#1d1a17" stroke-width="1.5" stroke-linecap="round"/></svg>']
};
let curKind: CursorKind | '' = '';
const _cray = new THREE.Raycaster(), _cndc = new THREE.Vector2(), _cpt = new THREE.Vector3();
export function macPoint(e: { clientX: number; clientY: number }): ScreenPoint | null {
  if (mac.mode !== '3d') return null;
  const r = renderer.domElement.getBoundingClientRect();
  _cndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  _cray.setFromCamera(_cndc, cam);
  const h = _cray.intersectObject(scr, false)[0]; if (!h) return null;
  _cpt.copy(h.point); scr.worldToLocal(_cpt);
  return { x: (_cpt.x / SCR_W + 0.5) * MAC.w, y: (0.5 - _cpt.y / SCR_H) * MAC.h };
}
export function offsetInMac(el: HTMLElement): ScreenPoint {
  const root = macEl; let x = 0, y = 0, n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft; y += n.offsetTop; const p = n.offsetParent as HTMLElement | null;
    for (let s: HTMLElement | null = n.parentElement; s && s !== p && s !== root; s = s.parentElement) { x -= s.scrollLeft; y -= s.scrollTop; }
    if (p && p !== root) { x -= p.scrollLeft; y -= p.scrollTop; }
    n = p;
  }
  return { x, y };
}
document.addEventListener('pointermove', e => {
  if (!view.focused || mac.mode !== '3d' || e.pointerType === 'touch') { if (!curEl.hidden) curEl.hidden = true; return; }
  const p = macPoint(e);
  if (!p) { curEl.hidden = true; return; }
  const t0 = document.elementFromPoint(e.clientX, e.clientY);
  const t: Element | null = t0 && macEl.contains(t0) ? t0 : live ? layoutHit(p) : null;   // 브라우저가 3D 층의 요소를 찾지 못하면 배치 좌표로 찾는다
  const kind: CursorKind = !t || !macEl.contains(t) ? 'arrow' : t.closest('#cv') ? 'cross' : t.closest('input[type=text], input[type=email], input[type=password], input[type=url], input[type=number], textarea') ? 'text' : t.closest('button, a, label, input, select, .sw button') ? 'hand' : 'arrow';
  if (kind !== curKind) { curKind = kind; curEl.innerHTML = CUR[kind][2]; }
  curEl.style.transform = `translate(${(p.x - CUR[kind][0]).toFixed(1)}px, ${(p.y - CUR[kind][1]).toFixed(1)}px)`;
  curEl.hidden = false;
}, { passive: true });

/* iOS 등은 3D로 기울인 층의 스크롤을 제대로 처리하지 못해 직접 넘긴다. 그림판과 입력 칸에서 시작한 끌기는 제외한다. */
interface Drag { id: number; el: HTMLElement; y0: number; top0: number; k: number; moved: boolean; ly: number; lt: number; v: number }
let drag: Drag | null = null, glide = 0, ateAt = -1e9;
const DRAG_PX = 6;
function scrollerOf(t: EventTarget | null): HTMLElement | null {
  const el = t as Element | null;
  if (!el || typeof el.closest !== 'function' || !macEl.contains(el) || el.closest('#cv, input, textarea, select')) return null;
  const w = el.closest<HTMLElement>('.wbody');
  return w && w.scrollHeight > w.clientHeight + 1 ? w : null;   // 넘길 것이 없으면 살짝 미끄러진 누르기가 막히지 않게 둔다
}
function pagePerPx(x: number, y: number): number {
  const a = macPoint({ clientX: x, clientY: y - 12 }), b = macPoint({ clientX: x, clientY: y + 12 });
  const k = a && b ? (b.y - a.y) / 24 : 0;
  return k > 0.05 && k < 20 ? k : MAC.h / Math.max(1, stage.clientHeight * 0.5);
}
function endDrag(): void {
  const d = drag; drag = null; if (!d || !d.moved) return;
  ateAt = performance.now();
  let v = performance.now() - d.lt < 80 ? d.v : 0, last = -1;
  const step = (now: number): void => {
    const dt = last < 0 ? 16 : Math.min(40, Math.max(0, now - last)); last = now;
    d.el.scrollTop -= v * dt; v *= Math.pow(0.994, dt);
    glide = Math.abs(v) > 0.02 ? requestAnimationFrame(step) : 0;
  };
  if (Math.abs(v) > 0.05) glide = requestAnimationFrame(step);
}
macEl.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || !e.isPrimary || mac.mode !== '3d') return;
  if (glide) { cancelAnimationFrame(glide); glide = 0; }
  const el = scrollerOf(e.target); drag = null; if (!el) return;
  drag = { id: e.pointerId, el, y0: e.clientY, top0: el.scrollTop, k: pagePerPx(e.clientX, e.clientY), moved: false, ly: e.clientY, lt: performance.now(), v: 0 };
}, true);
document.addEventListener('pointermove', e => {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  if (!d.moved && Math.abs(e.clientY - d.y0) < DRAG_PX) return;
  d.moved = true;
  d.el.scrollTop = d.top0 - (e.clientY - d.y0) * d.k;
  const now = performance.now(), dt = now - d.lt;
  if (dt > 4) { d.v = 0.6 * d.v + 0.4 * ((e.clientY - d.ly) * d.k / dt); d.ly = e.clientY; d.lt = now; }
}, { passive: true });
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) endDrag(); });
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) endDrag(); });
macEl.addEventListener('click', e => { if (performance.now() - ateAt < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
/* 브라우저에 따라 3D 층에 휠이 닿지 않아, 광선으로 위치를 구해 직접 넘긴다. */
function scrollerAt(p: ScreenPoint): HTMLElement | null {
  for (const w of macEl.querySelectorAll<HTMLElement>('.win:not([hidden]) .wbody')) if (boxHas(w, p) && w.scrollHeight > w.clientHeight + 1) return w;
  return null;
}

let whEl: HTMLElement | null = null, whTo = 0, whRaf = 0;
function wheelStep(): void {
  whRaf = 0; const el = whEl; if (!el) return;
  const d = whTo - el.scrollTop;
  if (Math.abs(d) < 0.6) { el.scrollTop = whTo; return; }
  const before = el.scrollTop; el.scrollTop = before + d * 0.34;
  if (Math.abs(el.scrollTop - before) < 0.01) { whTo = el.scrollTop; return; }
  whRaf = requestAnimationFrame(wheelStep);
}
function onWheel(e: WheelEvent): void {
  if (!live || mac.mode !== '3d' || e.ctrlKey) return;
  const t = e.target as Element | null, inside = !!t && macEl.contains(t);
  const p = macPoint(e);
  const el = inside ? (typeof t!.closest === 'function' ? t!.closest<HTMLElement>('.win:not([hidden]) .wbody') : null) : p ? scrollerAt(p) : null;
  if (!inside && !p) return;
  e.preventDefault();
  if (!el || el.scrollHeight <= el.clientHeight + 1) return;
  if (glide) { cancelAnimationFrame(glide); glide = 0; }
  const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? el.clientHeight * 0.9 : Math.min(2.2, Math.max(1, pagePerPx(e.clientX, e.clientY)));
  const max = el.scrollHeight - el.clientHeight;
  if (whEl !== el || !whRaf) { whEl = el; whTo = el.scrollTop; }
  whTo = Math.min(max, Math.max(0, whTo + e.deltaY * unit));
  if (reduce) { el.scrollTop = whTo; return; }
  if (!whRaf) whRaf = requestAnimationFrame(wheelStep);
}
const WHEEL_OPT = { passive: false, capture: true } as const;
/* 3D 층에서 touch-action이 통하지 않는 브라우저가 있어 한 번 더 막는다. */
let tY = 0, tX = 0;
macEl.addEventListener('touchstart', e => { const t = e.touches[0]; if (t) { tX = t.clientX; tY = t.clientY; } }, { passive: true });
function onTouchMove(e: TouchEvent): void {
  if (mac.mode !== '3d' || !e.cancelable || e.touches.length !== 1) return;
  const el = e.target as Element | null, t = e.touches[0];
  if (!el || typeof el.closest !== 'function' || el.closest('input, textarea, select')) return;
  if (el.closest('#cv') || Math.hypot(t.clientX - tX, t.clientY - tY) > 4) e.preventDefault();
}

let live = false;
export function setMacLive(on: boolean): void {
  live = on; macEl.inert = !on; macEl.setAttribute('aria-hidden', on ? 'false' : 'true');
  document.body.classList.toggle('oncss', on && mac.mode === '3d');
}
export function openMac(name: ViewName, instant = false): void {
  if (view.toMac) { if (instant && view.tween) { const tw = view.tween; view.camPos.copy(tw.p1); view.camTgt.copy(tw.t1); view.tween = null; tw.onAt?.(); tw.done?.(); } showView(name); return; }
  view.focused = true; view.toMac = true; lastFocus = document.activeElement;
  holdRoomUI('mac', true);
  clearHover();
  const [p, t] = focusPose();
  to3D();
  showView(name, false);
  /* 움직임의 끝자락까지 기다리면 누르기가 먹지 않으므로 거의 닿았을 때 살린다 */
  let arrived = false;
  const arrive = (): void => { if (arrived) return; arrived = true; setMacLive(true); showView(name); };
  if (instant) { view.tween = null; view.camPos.copy(p); view.camTgt.copy(t); arrive(); return; }
  flyTo(p, t, arrive, 2.0, easeIn, arrive, 0.93);
}
export function closeMac(): void {
  if (!view.focused) return;
  setMacLive(false); curEl.hidden = true; view.toMac = false;
  go(HOME_T);
  showView('home', false);
  flyTo(view.homePos, view.T0, () => { view.focused = false; }, 1.0, easeOut);
  holdRoomUI('mac', false);
  /* 초점을 돌려줄 요소가 사라졌으면 맥북을 여는 단추로 보낸다. 그러지 않으면 문서 맨 앞으로 떨어진다 */
  if (lastFocus instanceof HTMLElement && lastFocus !== document.body) {
    const there = lastFocus.isConnected && lastFocus.getClientRects().length > 0;
    (there ? lastFocus : document.querySelector<HTMLElement>('.kb button[data-act="laptop"]'))?.focus();
  }
  lastFocus = null;
}
export function showView(name: ViewName, move = true): void {
  if (view.toMac) visitApp(name);
  const s = getUI(), patch: Partial<UIState> = { view: name, shown: s.shown + 1, leaving: null, menu: null, ask: null };
  let open = s.open;
  if (s.leaving && s.leaving.how === 'close' && s.leaving.app !== name) open = open.filter(a => a !== s.leaving!.app);
  if (name !== 'home' && !open.includes(name)) open = [...open, name];
  if (open !== s.open) patch.open = open;
  if (name !== 'home' && live && view.focused) toFull(s.view === 'home'); else if (mac.mode === 'full') to3D();
  flushUI(() => setUI(patch));                           // 초점을 옮기기 전에 화면이 먼저 바뀌어야 한다
  if (move && view.focused) {
    const v = $('#v-' + name);
    const f = name === 'home' ? $('.dk') : v.querySelector<HTMLElement>('.wbody button, .wbody a, .wbody input') || v.querySelector<HTMLElement>('.wx');
    if (f) f.focus({ preventScroll: true });
  }
}
/* 누른 요소가 곧바로 사라질 수 있어 누른 순간의 경로로 판단한다 */
cssR.domElement.addEventListener('click', e => { if (view.focused && !e.composedPath().includes(macEl) && !macEl.contains(e.target as Node)) closeMac(); });

/* 브라우저가 기울어진 화면 속 단추를 놓치면 광선과 배치 좌표로 찾아 대신 누른다. */
const HIT_SEL = 'button, a[href], input, select, textarea, label, [role=button], #cv';
function boxHas(el: HTMLElement, p: ScreenPoint): boolean {
  const o = offsetInMac(el);
  return p.x >= o.x && p.y >= o.y && p.x <= o.x + el.offsetWidth && p.y <= o.y + el.offsetHeight;
}
export function layoutHit(p: ScreenPoint): HTMLElement | null {
  const win = macEl.querySelector<HTMLElement>('.win:not([hidden])');
  const inWin = !!win && boxHas(win, p);
  let best: HTMLElement | null = null, bestRank = 0;
  for (const el of macEl.querySelectorAll<HTMLElement>(HIT_SEL)) {
    if ((el as HTMLButtonElement).disabled || el.closest('[hidden]') || !boxHas(el, p)) continue;
    const body = el.closest<HTMLElement>('.wbody'); if (body && !boxHas(body, p)) continue;
    const rank = el.closest('.mdrop') ? 4 : el.closest('.menubar') ? 3 : el.closest('.win') ? 2 : inWin ? 0 : 1;
    if (rank && rank >= bestRank) { best = el; bestRank = rank; }
  }
  return best;
}
let routing = false;                                         // 대신 누르는 동안의 클릭은 다시 넘기지 않는다
function missed(e: MouseEvent): ScreenPoint | null {
  if (!live || routing || mac.mode !== '3d') return null;
  const t = e.target as Element | null;
  if (t && (macEl.contains(t) || (typeof t.closest === 'function' && t.closest('a, button, input')))) return null;
  return macPoint(e);
}
document.addEventListener('click', e => {
  const p = missed(e); if (!p) return;
  e.stopPropagation(); e.preventDefault();
  const el = layoutHit(p); if (!el) return;
  if (el.id === 'cv') return;
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'range') { const r = el as HTMLInputElement;
    const lo = +r.min || 0, hi = +r.max || 100, st = +r.step || 1, f = Math.min(1, Math.max(0, (p.x - offsetInMac(r).x) / Math.max(1, r.offsetWidth)));
    const v = Math.round((lo + f * (hi - lo)) / st) * st;
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(r) as object, 'value')?.set; if (set) set.call(r, String(v)); else r.value = String(v);
    const E = (r.ownerDocument.defaultView ?? window).Event;
    r.dispatchEvent(new E('input', { bubbles: true })); r.dispatchEvent(new E('change', { bubbles: true }));
    return;
  }
  routing = true; try { el.focus({ preventScroll: true }); el.click(); } finally { routing = false; }
}, true);
document.addEventListener('pointerdown', e => {              // 첫 누름만 넘기면 그림판이 setPointerCapture로 나머지 움직임을 직접 받는다
  if (!e.isPrimary) return;
  const p = missed(e); if (!p) return;
  const el = layoutHit(p); if (!el || el.id !== 'cv' || typeof PointerEvent !== 'function') return;
  routing = true; try { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true, clientX: e.clientX, clientY: e.clientY, button: e.button, buttons: e.buttons, pressure: e.pressure })); } finally { routing = false; }
}, true);
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const u = getUI();
  if (view.focused && u.menu) { setUI({ menu: null }); return; }
  if (view.focused && u.ask) { setUI({ ask: null }); return; }
  if (view.focused && u.view !== 'home') leaveApp(u.view, 'min'); else closeMac();
});
