import { translate as tr } from '../i18n/desktop';
import { useSyncExternalStore } from 'react';
import { useUI } from './hooks';
import { getToast, hideToast, subscribeToast } from './toast';

const ic = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
export function Toasts() {
  const t = useSyncExternalStore(subscribeToast, getToast), view = useUI(s => s.view);
  if (!t || t.app !== view) return null;
  return (
    <div className="toasts">
      <div key={t.n} className={'toast' + (t.bad ? ' bad' : '')} role={t.bad ? 'alert' : 'status'}>
        {t.bad
          ? <svg {...ic}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></svg>
          : <svg {...ic}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.8 2.8L16 9.8" /></svg>}
        <span>{t.text}</span>
        {t.action && <button type="button" className="ta" onClick={() => { const run = t.action!.run; hideToast(); run(); }}>{t.action.label}</button>}
        <button type="button" className="tx" aria-label={tr('Dismiss')} title={tr('Dismiss')} onClick={() => hideToast()}>
          <svg {...ic}><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </div>
  );
}
