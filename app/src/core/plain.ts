/* WebGL이 없는 브라우저에서도 돌아야 하므로 three를 불러오지 않는다. */
import { $ } from './env';
import { current, onNav } from './route';
import { bridge, flushUI, getUI, leaveApp, setUI, type ViewName } from '../ui/store';

export const screen = { mounted: false };
let on = false, busy: Promise<boolean> | null = null;
export const plainOn = (): boolean => on;

function show(name: ViewName): void {
  const s = getUI();
  let open = s.open;
  if (s.leaving && s.leaving.how === 'close' && s.leaving.app !== name) open = open.filter(a => a !== s.leaving!.app);
  if (name !== 'home' && !open.includes(name)) open = [...open, name];
  flushUI(() => setUI({ view: name, shown: s.shown + 1, leaving: null, menu: null, ask: null, open, compact: false, full: true }));
  const v = document.getElementById('v-' + name);
  const f = name === 'home' ? document.querySelector<HTMLElement>('.dk') : v?.querySelector<HTMLElement>('.wbody button, .wbody a, .wbody input') ?? v?.querySelector<HTMLElement>('.wx');
  f?.focus({ preventScroll: true });
}
export const onPlainLeft: (() => void)[] = [];
function leave(): void {
  if (!on) return; on = false;
  document.body.classList.remove('full', 'plain');
  $('#macw').hidden = true;
  setUI({ view: 'home', menu: null, ask: null, leaving: null });
  for (const f of onPlainLeft) { try { f(); } catch (e) { console.error(e); } }
  document.getElementById('boot-p')?.focus({ preventScroll: true });
}
export function openPlain(name: ViewName = 'port'): Promise<boolean> {
  if (on) { show(name); return Promise.resolve(true); }
  return busy ??= (async (): Promise<boolean> => {
    try {
      if (!screen.mounted) { const m = await import('../ui/mount'); if (!screen.mounted) { m.mountUI($('#mac-root')); screen.mounted = true; } }
      const macw = $('#macw'), mac = macw.querySelector<HTMLElement>('.mac') ?? document.querySelector<HTMLElement>('.mac');
      if (!mac) return false;
      /* 3D 층으로 옮겨져 있었다면 되돌리고, 그 층이 남긴 위치와 변형을 지운다 */
      mac.style.cssText = ''; mac.classList.remove('compact'); mac.classList.add('full'); mac.inert = false; mac.setAttribute('aria-hidden', 'false');
      macw.append(mac); macw.hidden = false;
      document.body.classList.remove('oncss'); document.body.classList.add('full', 'plain');
      bridge.showView = show; bridge.closeMac = leave; bridge.macPoint = () => null; bridge.offsetInMac = () => ({ x: 0, y: 0 });
      on = true; show(name);
      return true;
    } catch (e) { console.error(e); return false; }
    finally { busy = null; }
  })();
}
onNav((t, external) => {
  if (!on || !external) return;
  if (t.kind === 'home') { if (getUI().view === 'port') leaveApp('port', 'min'); }
  else if (getUI().view !== 'port') show('port');
});
export const cameForProject = (): boolean => current().kind !== 'home';
