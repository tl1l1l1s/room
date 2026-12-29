import { translate as tr } from '../i18n/desktop';
import { read, write, subscribe, language } from '../core/preferences';
import * as THREE from 'three';
import { $ } from '../core/env';
import { cam, stage, view } from '../core/stage';
import { scr, SCR_H } from '../room/props';

const el = $<HTMLButtonElement>('#hint');
const KEY = 'room.hint.v1';
let done = read(KEY) === '1';
const actions = Array.from(document.querySelectorAll<HTMLButtonElement>('.kb button'), button => ({
  button, label: button.textContent || ''
}));
function updateHint() {
  document.querySelector('.kb')?.setAttribute('aria-label', tr('Things in the room'));
  const heading = document.querySelector('.top h1');
  if (heading) heading.textContent = tr('My Room');
  for (const { button, label } of actions) button.textContent = tr(label);
  if (el) { el.textContent = tr('View projects ↗'); el.lang = language(); }
}
subscribe(updateHint);
updateHint();

export function hintDone(): void {
  if (el && !el.hidden) {
    /* 숨기기 전에 초점을 옮긴다. 그러지 않으면 초점이 문서 맨 앞으로 떨어진다 */
    if (document.activeElement === el) document.querySelector<HTMLElement>('.kb button[data-act="laptop"]')?.focus({ preventScroll: true });
    el.hidden = true;
  }
  if (done) return; done = true;
  write(KEY, '1');
}
export function onHint(run: () => void): void { el?.addEventListener('click', () => { run(); }); }

const peek = { hover: false, focus: false, over: false, self: false };
export function hintPeek(on: boolean): void { peek.hover = on; }
const kbLaptop = document.querySelector<HTMLButtonElement>('.kb button[data-act="laptop"]');
kbLaptop?.addEventListener('focus', () => { peek.focus = true; });
kbLaptop?.addEventListener('blur', () => { peek.focus = false; });
el?.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') peek.over = true; });
el?.addEventListener('pointerleave', () => { peek.over = false; });
el?.addEventListener('focus', () => { peek.self = true; });
el?.addEventListener('blur', () => { peek.self = false; });

const _v = new THREE.Vector3();
let lx = -1, ly = -1;
/* 프레임마다 재면 레이아웃을 다시 계산하게 되므로 크기가 바뀔 때만 잰다 */
let sw = 0, sh = 0, bw = 0, bh = 0, stale = true;
new ResizeObserver(() => { stale = true; }).observe(stage);
if (el && 'fonts' in document) void document.fonts.ready.then(() => { stale = true; });   // 글꼴이 늦게 오면 단추의 너비가 달라진다
export function placeHint(ready: boolean): void {
  if (!el) return;
  const room = !view.focused && !view.toMac && !view.tween;
  if (!room) peek.hover = peek.over = false;
  const show = ready && room && (!done || peek.hover || peek.focus || peek.over || peek.self);
  if (!show) { if (!el.hidden) { el.hidden = true; lx = ly = -1; } return; }
  _v.set(0, SCR_H / 2, 0).applyMatrix4(scr.matrixWorld).project(cam);
  if (!(_v.z > -1 && _v.z < 1)) { if (!el.hidden) el.hidden = true; return; }
  if (el.hidden) { el.hidden = false; stale = true; }
  if (stale) { sw = stage.clientWidth; sh = stage.clientHeight; bw = el.offsetWidth; bh = el.offsetHeight; stale = false; }
  const half = bw / 2 + 8;
  const x = Math.round(Math.min(Math.max((_v.x + 1) / 2 * sw, half), Math.max(half, sw - half))), y = Math.round(Math.max((1 - _v.y) / 2 * sh, bh + 16));
  if (x !== lx || y !== ly) { lx = x; ly = y; el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%) translateY(-10px)'; }
}
