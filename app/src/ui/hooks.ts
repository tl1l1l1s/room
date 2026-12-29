import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getUI, subscribe, type AppName, type UIState, type ViewName } from './store';

export function useUI<T>(pick: (s: UIState) => T): T { return useSyncExternalStore(subscribe, () => pick(getUI())); }

export function useOnShow(name: ViewName, load: () => void, opt: { atStart?: boolean } = {}): void {
  const tick = useUI(s => (s.view === name ? s.shown : -1));
  const first = useRef(true), fn = useRef(load); fn.current = load;
  useEffect(() => {
    if (first.current) { first.current = false; if (opt.atStart) fn.current(); if (tick < 0 || opt.atStart) return; }
    if (tick >= 0) fn.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);
}

export function useCmd(to: AppName, fn: (name: string) => void): void {
  const c = useUI(s => s.cmd), f = useRef(fn); f.current = fn;
  useEffect(() => { if (c && c.to === to) f.current(c.name); }, [c, to]);
}
