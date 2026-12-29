import { $, QS } from './env';
import { errorCount } from './fail';
import { renderer } from './stage';
import type { Pace } from './pace';

/* ?perf=1 또는 #perf일 때만 켜진다. */
export const perfOn = QS.has('perf');
let box: HTMLElement | null = null, t0 = 0, frames = 0, worst = 0, sum = 0, lastDraw = 0;
export function perfBegin(): void { if (perfOn) renderer.info.reset(); }
export function perfEnd(now: number, pace: Pace, fxOn: boolean): void {
  if (!perfOn) return;
  if (!box) {
    renderer.info.autoReset = false;                     // 한 프레임의 여러 패스를 합쳐서 센다
    box = document.createElement('pre'); box.id = 'perf';
    Object.assign(box.style, { position: 'fixed', left: '8px', top: '8px', zIndex: '99', margin: '0', padding: '6px 8px', font: '11px/1.35 ui-monospace, Menlo, monospace', color: '#fff', background: 'rgba(0,0,0,.62)', borderRadius: '6px', pointerEvents: 'none', whiteSpace: 'pre' });
    document.body.appendChild(box); t0 = now; lastDraw = now; return;
  }
  const d = now - lastDraw; lastDraw = now; frames++; sum += d; if (d > worst) worst = d;
  if (now - t0 < 1000) return;
  const i = renderer.info.render, c = renderer.domElement;
  box.textContent = `${(frames * 1000 / (now - t0)).toFixed(1)} fps   avg ${(sum / frames).toFixed(1)} ms   worst ${worst.toFixed(1)} ms\n`
    + `screen ${pace.hz.toFixed(0)} Hz, drawing 1 of ${pace.every} when still\n`
    + `${i.calls} calls   ${i.triangles.toLocaleString('en')} tris\n`
    + `buffer ${c.width}x${c.height}   ratio ${renderer.getPixelRatio()} (device ${devicePixelRatio})\n`
    + `${$('#stage').clientWidth}x${$('#stage').clientHeight} css px   camera effects ${fxOn ? 'on' : 'off'}`
    + (errorCount() ? `\n${errorCount()} unexpected errors` : '');
  t0 = now; frames = 0; worst = 0; sum = 0;
}
