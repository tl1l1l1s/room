import { translate as tr } from './i18n/desktop';
import { countRoom } from './core/stats';
import * as THREE from 'three';
import { beh } from './avatar/behave';
import { avatar, loadFirstAvatar, poseVRM } from './avatar/vrm';
import { $, FAIL, flashLoad, QS, reduce, setLoad } from './core/env';
import { bootBusy, bootDone, bootFail, frameError, frameOk, halt, noteUp, TEXT } from './core/fail';
import { HttpError, within } from './core/net';
import { plainOn, screen } from './core/plain';
import { current, onNav } from './core/route';
import { makePacer } from './core/pace';
import { rest } from './core/rest';
import { perfBegin, perfEnd } from './core/perf';
import { cam, cssR, cssScene, hits, renderer, scene, view } from './core/stage';
import { focusPose, resize, updateCam } from './interact/camera';
import { hintDone, onHint, placeHint } from './interact/hint';
import { closeMac, cssCam, mac, macPoint, offsetInMac, openMac, setMacLive, showView, syncMacObj, to3D } from './interact/mac';
import { act, actions, pick, syncKb } from './interact/picking';
import { amb, stepAmbience } from './room/ambience';
import { blindHit, blindInfo, poseBlind, prepBlind, pullBlind, stepBlind } from './room/blind';
import { finishRainSet } from './room/rainSet';
import { cupInfo, icedNow, prepCup, shakeCup } from './room/cupshake';
import { fx, fxOff, renderFrame } from './room/fx';
import { warm, warmOutside } from './room/prime';
import { finishBlossomChime } from './room/blossomChime';
import { applyState, now, setLamp } from './room/light';
import { finishMiniHeater } from './room/miniHeater';
import { loadRoom, RoomBuildError } from './room/loader';
import { fallU, outside } from './room/outside';
import { fetchExtras, placeExtras, refetchExtras } from './room/extras';
import { chair, chime as chimeG, cup, cupIn, gInner, guitar as guitarG, lamp as lampG, laptop as laptopG, puffSteam, scr } from './room/props';
import { prepWallDetails } from './room/wallDetails';
import { SILL_TOP } from './room/winGeom';
import { prepSeason, seasonCupTap, seasonWarm, stepSeason, stepSeasonFirst } from './room/season';
import { startWeather, wantState, WX } from './room/seoul';
import { EMIT, MIX, OWNM, room, SHOW } from './room/shared';
import { click, clink, strum } from './room/sound';
import { prepWallpaper } from './ui/wallpaper';
import { bridge, getUI, type ViewName, setUI, type WxInfo } from './ui/store';

declare global { interface Window { __room?: boolean; __roomInfo?: unknown; __dbg?: unknown } }
window.__room = true;
bootBusy();
const sleep = (ms: number): Promise<void> => new Promise(ok => setTimeout(ok, ms));

Object.assign(bridge, { showView, closeMac, macPoint, offsetInMac });
/* 실패한 import 결과를 그대로 돌려주는 브라우저가 있어, 다시 받을 때는 주소 끝에 표시를 붙인다. */
type Mount = (el: HTMLElement) => void;
const mountOf = (m: unknown): Mount | undefined => { const o = (m ?? {}) as Record<string, unknown>; return (typeof o.mountUI === 'function' ? o.mountUI : Object.values(o).find(v => typeof v === 'function')) as Mount | undefined; };
const uiChunkURL = (): string | null => document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href*="mount"]')?.href ?? null;
async function importUI(tries: number): Promise<Mount> {
  let err: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      if (FAIL === 'mac') throw new Error('test: screen code');
      const u = i > 0 || ui === 'missing' ? uiChunkURL() : null;
      const f = mountOf(u ? await import(/* @vite-ignore */ u + (u.includes('?') ? '&' : '?') + 'again=' + Date.now().toString(36)) : await import('./ui/mount'));
      if (!f) throw new Error('screen code has no mount');
      return f;
    } catch (e) { err = e; if (i < tries - 1) await sleep(1200 * (i + 1)); }
  }
  throw err;
}
let ui: 'none' | 'ok' | 'missing' | 'broken' = 'none', uiJob: Promise<boolean> | null = null;
function loadUI(tries: number): Promise<boolean> {
  if (screen.mounted) ui = 'ok';
  if (ui === 'ok' || ui === 'broken') return Promise.resolve(ui === 'ok');
  return uiJob ??= Promise.all([importUI(tries), prepWallpaper()]).then(([mount]) => rest().then(() => mount)).then(
    mount => { try { if (!screen.mounted) { mount($('#mac-root')); screen.mounted = true; } ui = 'ok'; } catch (e) { console.error(e); ui = 'broken'; } return ui === 'ok'; },
    (e: unknown) => { console.error(e); ui = 'missing'; return false; }
  ).finally(() => { uiJob = null; });
}
const uiReady = loadUI(3);

/* 방을 장면에 넣다가 실패하면(RoomBuildError) 방이 겹치므로 같은 페이지에서 다시 하지 않는다. */
let roomBroken = false, failTest = FAIL === 'room';
let extrasReady = Promise.resolve();
let building = false, primed = false;
async function getRoom(): Promise<boolean> {
  for (let i = 0; i < 2 && !roomBroken; i++) {
    try {
      if (failTest) throw new Error('test: room');
      /* 덜 지은 방을 그리면 그 상태의 셰이더가 남으므로 짓는 동안 그리지 않는다(building). 사이사이 쉬어 로딩 화면이 멈추지 않게 한다 */
      try {
        window.__roomInfo = await loadRoom(() => { building = true; });
        await rest();
        try { await finishMiniHeater(); } catch (e) { console.error(e); }
        await rest();
        try { await finishRainSet(); } catch (e) { console.error(e); }
        await rest();
        try { prepCup(); prepBlind(((room.info as unknown as { window?: number[] })?.window ?? [])[2] ?? SILL_TOP); } catch (e) { console.error(e); }
        await rest();
        try { await finishBlossomChime(); } catch (e) { console.error(e); }
        await rest();
        try { await prepSeason(); } catch (e) { console.error(e); }
        await rest();
        try { prepWallDetails(); } catch (e) { console.error(e); }
      } finally { building = false; }
      extrasReady = placeExtras().catch(e => { console.warn(e); });
      return true;
    } catch (e) {
      console.error(e); window.__roomInfo = { error: true };
      if (e instanceof RoomBuildError) roomBroken = true; else if (i === 0) await sleep(1500);
    }
  }
  return false;
}
fetchExtras();
const roomReady = getRoom();

let wobble = 0, cupWob = 0, cupAt = 0, cupIced = false;
function openLaptop(name: ViewName, instant = false): void {
  hintDone();
  /* 받는 요청이 답 없이 멈춰 있을 수 있어 8초 뒤에는 알린다 */
  void Promise.race([uiReady.then(ok => ok || loadUI(1)), sleep(8000).then(() => false)]).then(ok => { if (plainOn()) return; if (ok) openMac(name, instant); else flashLoad(tr('Could not open the MacBook. Please reload.')); });
}
actions.laptop = () => { openLaptop('home'); };
onHint(() => { openLaptop('port'); });
onNav((t, external) => {
  if (!external || plainOn()) return;
  if (t.kind === 'home' && !t.app) { closeMac(); return; }
  const name = t.kind === 'home' ? t.app! : 'port';
  if (!view.focused || !view.toMac) openLaptop(name, true);
  else if (getUI().view !== name) showView(name);
});
if (current().kind !== 'home') openLaptop('port', true);
actions.lamp = () => { click(); setLamp(!now.lampOn); };
actions.guitar = () => { strum(); wobble = 1; };
actions.cup = () => {
  const warm = (SHOW.cup_tea?.cur ?? 0) > 0.5 || (SHOW.cup_choco?.cur ?? 0) > 0.5 || seasonWarm() > 0.5;
  cupWob = beh.act==='drink' && warm ? 0 : 1; cupAt = simT; cupIced = !warm && icedNow(); if (warm) puffSteam(); else clink();
  seasonCupTap();
};
actions.blind = pullBlind;

const clock = new THREE.Clock();
/** 프레임 간격을 최대 0.05초로 더해, 탭을 떠났다 돌아와도 움직임이 튀지 않게 한다 */
let simT = 0;
/** 로딩 화면 뒤에서 첫 프레임을 준비한다. 순서와 결과는 draw()와 같고, 그리지 않고 사이사이 쉰다 */
async function firstStep(): Promise<void> {
  const dt = 1 / 60, t = simT += dt;
  if (wantState().rain) { try { await warmOutside(outside, 3000); } catch (e) { console.warn(e); } }
  await rest(); updateCam(dt);
  if (avatar.vrm) { poseVRM(t, dt, now.want.night > 0.5, !!now.want.winter); await rest(); avatar.vrm.update(dt); await rest(); }
  stepAmbience(dt, now.want); applyState(dt, t); await rest();
  await stepSeasonFirst(dt, t); await rest();
  move(t, 0);
}
function move(t: number, dt: number): void {
  stepAmbience(dt, now.want);
  applyState(dt, t); stepSeason(dt, t); stepBlind(dt); fallU.uT.value = reduce ? t * 0.4 : t; fallU.uTs.value = reduce ? t * 0.45 : t; fallU.uSway.value = reduce ? 0 : 1;
}
function frame(t: number, dt: number): void { move(t, dt); renderFrame(t, dt); }
/* ?fps=0 또는 #fullrate로 끈다 */
const pace = makePacer(QS.get('fps') !== '0');
let lastMove = -1e9, kbTick = 0;
addEventListener('pointermove', () => { lastMove = performance.now(); }, { passive: true });
let stopped = false;
let revealed = false;
/* 앱이 창 전체를 덮은 동안에는 방을 그리지 않고 날씨 소리만 이어 간다 */
let fullAt = 0;
function covered(at: number): boolean {
  if (mac.mode !== 'full' || view.tween || getUI().leaving) { fullAt = 0; return false; }
  if (!fullAt) fullAt = at;
  return at - fullAt > 700;
}
function loop(at = performance.now()): void {
  if (stopped) return;
  requestAnimationFrame(loop);
  if (building) return;
  /* 로딩 화면이 덮고 있는 동안 그리면 셰이더 준비가 한 프레임에 몰려 로딩 그림이 멈춘다. 맥북을 여닫는 움직임만 예외로 그린다 */
  if (!primed && !view.tween && !getUI().leaving) { clock.getDelta(); return; }
  if (!view.sized) { clock.getDelta(); return; }
  const due = pace(at);
  if (!due && !view.tween && at - lastMove > 600) return;
  if (covered(at) || noteUp()) { try { stepAmbience(Math.min(clock.getDelta(), 0.05), now.want); } catch (e) { console.error(e); } return; }
  try { draw(at); frameOk(); }
  catch (e) { const r = frameError(e, fx.on); if (r === 'nofx') fxOff(); else if (r === 'stop') { stopped = true; halt(); } }
}
function draw(at: number): void {
  perfBegin();
  const dt = Math.min(clock.getDelta(), 0.05), t = simT += dt;
  updateCam(dt);
  if (wobble > 0) { wobble = Math.max(0, wobble - dt * 1.2); gInner.rotation.z = Math.sin(t * 28) * 0.025 * wobble; }
  if (cupWob > 0) {
    /* 직접 누른 동작은 동작 줄이기가 켜져 있어도 움직인다 */
    cupWob = reduce && !cupIced ? 0 : Math.max(0, cupWob - dt / (cupIced ? 1.5 : 1.1)); const w = cupWob * cupWob, u = t - cupAt;
    if (cupIced) shakeCup(u, w, beh.act==='drink');
    else if(beh.act!=='drink') { cupIn.rotation.z = Math.sin(u * 17) * 0.075 * w; cupIn.rotation.x = Math.sin(u * 13 + 1) * 0.04 * w; }
  }
  if (avatar.vrm) { poseVRM(t, dt, now.want.night > 0.5, !!now.want.winter); avatar.vrm.update(dt); }
  frame(t, dt);
  if (mac.mode === '3d') { syncMacObj(); cssR.render(cssScene, cssCam); }
  placeHint(revealed);
  if (revealed && !view.focused && !view.tween) countRoom();
  if (revealed && ++kbTick >= 30) { kbTick = 0; try { syncKb(); } catch (e) { console.error(e); } }
  perfEnd(at, pace, fx.on);
}

if (import.meta.env.MODE !== 'production')           // 배포 빌드에는 들어가지 않는다
  window.__dbg = { pick, OWNM, EMIT, hits, now, cupIn, cup, gInner, chimeG, lampG, laptopG, guitarG, mac, actions, chair, roomReady, cam, scene, scr, fx, MIX, SHOW, wantState, act, renderer, view, beh, amb, avatar, poseVRM, QS, blindHit, blindInfo, cupInfo, poseBlind, pullBlind, shakeCup, tick: (t: number, dt: number) => { applyState(dt, t); stepSeason(dt, t); stepBlind(dt); }, frame: (t: number, dt: number) => { applyState(dt, t); stepSeason(dt, t); stepBlind(dt); fallU.uT.value = t; fallU.uTs.value = t; renderFrame(t, dt); } };

to3D(); setMacLive(false); showView('home', false);
resize(); view.camPos.copy(view.homePos); applyState(0, 0); startWeather();
setLoad('');
let wxKey = '';
function pushWx(): void {
  const w = wantState();
  const wx: WxInfo = { temp: w.temp == null ? null : Math.round(w.temp), kind: w.thunder ? 'thunder' : w.weather === 'clear' && w.cloud > 0 ? 'partly' : w.weather, night: w.dom === 'night', known: WX.live || QS.get('weather') !== null };
  const k = JSON.stringify(wx); if (k !== wxKey) { wxKey = k; setUI({ wx }); }
}
setTimeout(pushWx, 1500); setInterval(pushWx, 5000);
loop();

const avatarReady = loadFirstAvatar().then(ok => {
  if (!ok || !avatar.vrm) throw new Error('Avatar unavailable');
});
async function reveal(): Promise<void> {
  try {
    await firstStep();
    await Promise.race([extrasReady, sleep(120)]);
    try { await within(warm(12000), 13000); } catch (e) { console.warn(e); }
  } catch (error) {
    console.error(error);
    bootFail(TEXT.load, () => location.reload());
    return;
  }
  primed = true;
  if (view.focused && !view.tween) { try { const [p, t] = focusPose(); view.camPos.copy(p); view.camTgt.copy(t); } catch (e) { console.error(e); } }
  requestAnimationFrame(() => requestAnimationFrame(() => { bootDone(); revealed = true; }));
  const f = FAIL;
  if (f === 'lost' || f === 'stop') setTimeout(() => { const x = renderer.getContext().getExtension('WEBGL_lose_context'); x?.loseContext(); if (f === 'lost') setTimeout(() => { x?.restoreContext(); }, 4000); }, 3000);
}
let trying = false;
function tryRoom(): void {
  if (trying) return; trying = true; failTest = false; bootBusy();
  refetchExtras();
  void finishRoom(getRoom());
}
function roomFailed(): void {
  if (roomBroken) { bootFail(TEXT.load, () => { location.reload(); }); return; }
  bootFail(TEXT.load, tryRoom);
  addEventListener('online', () => { if (window.__roomInfo && (window.__roomInfo as { error?: boolean }).error) tryRoom(); }, { once: true });
}
const roomUnavailable = Symbol('room unavailable');
async function finishRoom(room: Promise<boolean>): Promise<void> {
  const ready = room.then(ok => {
    if (!ok) throw roomUnavailable;
  });
  // 두 작업이 모두 끝나야 입장할 수 있지만 실패는 먼저 끝난 쪽에서 바로 알린다.
  try {
    await Promise.all([ready, avatarReady]);
  } catch (error) {
    if (error === roomUnavailable) roomFailed();
    else {
      const retry = () => location.reload();
      bootFail(TEXT.load, retry, undefined, error instanceof HttpError ? error.status : undefined);
      if (!navigator.onLine) window.addEventListener('online', () => {
        if (document.querySelector('#boot.fail .boot-cat[data-kind="offline"]') && !plainOn()) retry();
      }, { once: true });
    }
    return;
  } finally {
    trying = false;
  }
  void reveal();
}
void finishRoom(roomReady);
