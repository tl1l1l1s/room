import * as THREE from 'three';
import { $, reduce } from '../core/env';
import { cam, hits, renderer, view } from '../core/stage';
import { OWNM } from '../room/shared';
import { hintPeek } from './hint';

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
const tip = $('#tip');
let hover: THREE.Object3D | null = null;
export const actions: Record<string, () => void> = {};

/** 보이지 않는 물건은 제외하고, 계절 소품의 투명한 누름 영역은 뒤에 보이는 물건에 양보한다. */
export function pick(x: number, y: number): THREE.Object3D | null {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ptr, cam);
  let soft: THREE.Object3D | null = null;
  for (const h of ray.intersectObjects(hits, true)) {
    let shown = true; for (let q: THREE.Object3D | null = h.object; q; q = q.parent) if (!q.visible) { shown = false; break; }
    if (!shown) continue;
    let o: THREE.Object3D | null = h.object; while (o && !o.userData.act) o = o.parent;
    if (!o) continue;
    const m = (h.object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (h.object.userData.soft || (m && !Array.isArray(m) && m.visible === false)) { soft ??= o; continue; }
    if (!soft || soft.userData.season || o.userData.season) return o;
    return soft;
  }
  return soft;
}
function glow(o: THREE.Object3D, on: boolean): void { for (const m of OWNM[o.userData.act as string] || []) m.uniforms.uHover.value = on ? 1 : 0; }
export function clearHover(): void { if (hover) { glow(hover, false); hover = null; } }
export function act(a: string | undefined): void { tip.hidden = true; if (a) actions[a]?.(); }

const cv3 = renderer.domElement;
cv3.addEventListener('pointermove', e => {
  if (!reduce) view.parallax.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  if (view.focused) return;
  const o = e.pointerType === 'touch' ? null : pick(e.clientX, e.clientY);
  if (o !== hover) { if (hover) glow(hover, false); hover = o; if (o) glow(o, true); }
  hintPeek(!!o && o.userData.act === 'laptop');
  cv3.style.cursor = o ? 'pointer' : 'default';
  tip.hidden = true;
});
cv3.addEventListener('pointerleave', () => { tip.hidden = true; clearHover(); hintPeek(false); });
cv3.addEventListener('click', e => { if (view.focused) return; const o = pick(e.clientX, e.clientY); if (o) act(o.userData.act as string); });
document.querySelectorAll<HTMLButtonElement>('.kb button').forEach(b => b.addEventListener('click', () => act(b.dataset.act)));
const kbNav = document.querySelector<HTMLElement>('.kb');
const kbSeason = new Map<string, HTMLButtonElement>();
export function syncKb(): void {
  if (!kbNav) return;
  const seen = new Set<string>();
  for (const o of hits) {
    const a = o.userData.act as string | undefined;
    if (!a || !o.userData.season || seen.has(a) || !actions[a]) continue;
    let shown = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) { shown = false; break; }
    if (!shown) continue;
    seen.add(a);
    if (kbSeason.has(a)) continue;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.act = a; b.textContent = String(o.userData.label ?? a);
    b.addEventListener('click', () => act(a));
    kbNav.append(b); kbSeason.set(a, b);
  }
  for (const [a, b] of kbSeason) if (!seen.has(a) && document.activeElement !== b) { b.remove(); kbSeason.delete(a); }   // 초점이 있는 단추는 초점이 떠난 뒤에 뺀다
}
