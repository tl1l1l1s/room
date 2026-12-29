import './styles.css';
import './core/stats';
import { bootFail, reload, TEXT } from './core/fail';
import { canRender } from './core/graphics';

if (!canRender) {
  bootFail(TEXT.noGL, reload);
} else {
  void import('./main').catch(error => {
    console.error(error);
    bootFail(TEXT.load, reload);
  });
}
