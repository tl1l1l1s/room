import './styles.css';
import { setLoad } from './core/env';
import './core/stats';
import { cameForProject, onPlainLeft, openPlain } from './core/plain';
import { go, HOME_T } from './core/route';
import { within } from './core/net';
import { bootDone, bootFail, reload, TEXT } from './core/fail';
import { canRender } from './core/graphics';
import { wantState } from './room/seoul';
import { installCat } from './branding/cat.js';

installCat(() => wantState().slots);

declare global { interface Window { __startRoomPreload?: () => void } }

if (cameForProject()) {
  window.__room = true;
  onPlainLeft.push(() => { go(HOME_T, true); reload(); });
  void within(openPlain('port'), 15000).then(ok => {
    if (ok) { setLoad(''); bootDone(); }
    else bootFail(TEXT.load, reload);
  }, () => bootFail(TEXT.load, reload));
} else if (!canRender) {
  bootFail(TEXT.noGL, reload);
} else {
  window.__startRoomPreload?.();
  void import('./main').catch(error => {
    console.error(error);
    bootFail(TEXT.load, reload);
  });
}
