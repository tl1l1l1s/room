import { reduce } from '../core/preferences';
/* 화면 속 코드가 오기 전에도 방이 돌아가야 하므로 three와 react를 불러오지 않는다. */

export type ViewName = 'home' | 'draw' | 'guest' | 'port';
export const VIEW_TITLE: Record<ViewName, string> = { home: 'My Room', draw: 'Paint', guest: 'Guestbook', port: 'Portfolio' };

export type AppName = Exclude<ViewName, 'home'>;
export interface WxInfo { temp: number | null; kind: 'clear' | 'partly' | 'cloudy' | 'rain' | 'snow' | 'thunder'; night: boolean; known: boolean }
/** n: 같은 명령을 다시 보낼 때 구분한다 */
export interface Cmd { to: AppName; name: string; n: number }
export interface Leaving { app: AppName; how: 'close' | 'min' }
export interface UIState {
  view: ViewName;
  open: AppName[];
  leaving: Leaving | null;
  menu: string | null;
  compact: boolean;
  full: boolean;
  cmd: Cmd | null;
  ask: AppName | null;
  /** 닫을 때마다 1씩 올라, 앱을 처음 상태로 다시 만든다 */
  gen: Partial<Record<AppName, number>>;
  wx: WxInfo | null;
  /** 다시 열 때마다 1씩 올라, 목록을 새로 불러오게 한다 */
  shown: number;
}

let state: UIState = {
  view: 'home', open: [], leaving: null, menu: null, compact: false, full: false, cmd: null, ask: null, gen: {}, wx: null, shown: 0
};
const subs = new Set<() => void>();
export const getUI = (): UIState => state;
export function setUI(patch: Partial<UIState>): void { state = { ...state, ...patch }; subs.forEach(f => f()); }
export const subscribe = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** 화면 속 코드가 오면 flushSync로 바뀐다 (ui/mount.tsx) */
let flusher: (f: () => void) => void = f => { f(); };
export function setFlusher(f: (f: () => void) => void): void { flusher = f; }
export function flushUI(f: () => void): void { flusher(f); }

export interface ScreenPoint { x: number; y: number }
export interface Bridge {
  showView(name: ViewName): void;
  closeMac(): void;
  macPoint(e: { clientX: number; clientY: number }): ScreenPoint | null;
  offsetInMac(el: HTMLElement): ScreenPoint;
}
const notReady = (): never => { throw new Error('room is not ready'); };
export const bridge: Bridge = {
  showView: notReady, closeMac: notReady, macPoint: () => null, offsetInMac: () => ({ x: 0, y: 0 })
};

const guards: Partial<Record<AppName, () => boolean>> = {};
export function setCloseGuard(app: AppName, fn: (() => boolean) | null): void { if (fn) guards[app] = fn; else delete guards[app]; }
export function leaveApp(app: AppName, how: 'close' | 'min', force = false): void {
  const s = getUI(); if (s.view !== app || s.leaving) return;
  if (how === 'close' && !force && guards[app]?.()) { setUI({ ask: app, menu: null }); return; }
  if (s.ask) setUI({ ask: null });
  const token: Leaving = { app, how }; setUI({ leaving: token, menu: null });
  const done = (): void => {
    const c = getUI(); if (c.leaving !== token) return;
    // 남아 있던 메뉴 명령도 지워 새로 만들어진 앱이 다시 실행하지 않게 한다
    setUI({ leaving: null, ...(how === 'close' ? { open: c.open.filter(a => a !== app), gen: { ...c.gen, [app]: (c.gen[app] ?? 0) + 1 }, cmd: null } : {}) });
    bridge.showView('home');
  };
  if (reduce) done(); else setTimeout(done, 190);
}
export function sendCmd(to: AppName, name: string): void { setUI({ cmd: { to, name, n: (getUI().cmd?.n ?? 0) + 1 } }); }
