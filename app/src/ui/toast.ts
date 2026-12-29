import type { AppName } from './store';

/* 실패(bad) 알림은 닫거나 다시 시도할 때까지 남고, 나머지는 몇 초 뒤에 사라진다. */
export interface Toast { app: AppName; text: string; bad?: boolean; keep?: boolean; action?: { label: string; run: () => void } }
type Shown = Toast & { n: number };

let now: Shown | null = null, n = 0, timer = 0;
const subs = new Set<() => void>();
const tell = (): void => { subs.forEach(f => f()); };
export const getToast = (): Shown | null => now;
export const subscribeToast = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const TOAST_MS = 5000;
export function showToast(t: Toast): void {
  clearTimeout(timer);
  now = { ...t, n: ++n }; tell();
  if (!t.bad && !t.keep) { const mine = n; timer = window.setTimeout(() => { if (now?.n === mine) { now = null; tell(); } }, TOAST_MS); }
}
export function hideToast(app?: AppName): void {
  if (!now || (app && now.app !== app)) return;
  clearTimeout(timer); now = null; tell();
}
