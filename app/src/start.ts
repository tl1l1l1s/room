import './styles.css';
import './core/stats';
import { bootFail, reload, TEXT } from './core/fail';
import { canRender } from './core/graphics';
import { wantState } from './room/seoul';
import { installCat } from '../public/room-cat.js';

installCat(() => wantState().slots);

if (!canRender) {
  bootFail(TEXT.noGL, reload);
} else {
  void import('./main').catch(error => {
    console.error(error);
    bootFail(TEXT.load, reload);
  });
}
