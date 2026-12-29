import { useState, useEffect } from 'react';
import { Q_STEPS, Q_COLS } from '../core/breakpoints';
type Wide = 'steps' | 'cols' | 'wide';
const wideNow = (): Wide => (typeof matchMedia !== 'function' ? 'wide' : matchMedia(Q_STEPS).matches ? 'steps' : matchMedia(Q_COLS).matches ? 'cols' : 'wide');
export function useWide(): Wide {
  const [w, setW] = useState<Wide>(wideNow);
  useEffect(() => {
    const a = matchMedia(Q_STEPS), b = matchMedia(Q_COLS), f = (): void => setW(wideNow());
    f(); a.addEventListener('change', f); b.addEventListener('change', f);
    return () => { a.removeEventListener('change', f); b.removeEventListener('change', f); };
  }, []);
  return w;
}
