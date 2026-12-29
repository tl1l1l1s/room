import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MacApp } from './MacApp';
import { setFlusher } from './store';

export function mountUI(el: HTMLElement): void {
  flushSync(() => createRoot(el).render(createElement(MacApp)));
  setFlusher(flushSync);
}
