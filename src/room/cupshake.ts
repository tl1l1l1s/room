import * as THREE from 'three';
import { cup, cupIn } from './props';
import { SHOW, type RoomMesh } from './shared';
import { cut, keep, pieces, type Piece } from './split';

interface Bits { ice: THREE.Group[]; straw: THREE.Group | null; lemon: THREE.Group | null }
const ICED = ['cup_icedtea', 'cup_americano'];
const bits: Record<string, Bits> = {};
const BASE_R = 0.082;
export const cupInfo: Record<string, string> = {};

function foot(m: RoomMesh, p: Piece): THREE.Vector3 {
  const P = m.geometry.attributes.position as THREE.BufferAttribute, o = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
  for (const i of p.verts) { v.fromBufferAttribute(P, i); if (v.y < p.min.y + 0.02) { o.add(v); n++; } }
  return n ? o.multiplyScalar(1 / n) : p.mid.clone();
}
export function prepCup(): void {
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), new THREE.MeshBasicMaterial({ visible: false })); pad.position.y = 0.21; pad.name = 'trial_cup_pad'; cup.add(pad);
  for (const st of ICED) {
    const s = SHOW[st]; if (!s) continue;
    const b: Bits = bits[st] = { ice: [], straw: null, lemon: null };
    for (const m of [...s.meshes]) {
      if (m.material.transparent || m.parent !== cupIn) continue;
      const ps = pieces(m.geometry), rest = [...ps];
      const take = (p: Piece, pivot: THREE.Vector3): THREE.Group => {
        rest.splice(rest.indexOf(p), 1);
        const g = new THREE.Group(); g.position.copy(pivot);
        const part: RoomMesh = new THREE.Mesh(cut(m.geometry, [p], pivot), m.material); part.name = m.name + '_part'; part.visible = m.visible;
        g.add(part); cupIn.add(g); s.meshes.push(part); return g;
      };
      for (const p of ps) {
        if (p.size.y > 0.25 && Math.max(p.size.x, p.size.z) < 0.12) b.straw = take(p, foot(m, p));
        else if (p.min.y > 0.15 && p.size.y < 0.09 && Math.max(p.size.x, p.size.z) < 0.09 && p.pale > 0.8) b.ice.push(take(p, p.mid));
        else if (p.min.y > 0.15 && p.size.y < 0.12 && Math.max(p.size.x, p.size.z) < 0.09) b.lemon = take(p, new THREE.Vector3(p.mid.x, p.min.y, p.mid.z));
      }
      if (rest.length !== ps.length) keep(m, rest);
      cupInfo[st] = `pieces ${ps.length}, ice ${b.ice.length}, straw ${b.straw ? 1 : 0}, lemon ${b.lemon ? 1 : 0}`;
    }
  }
}
export const icedNow = (): boolean => ICED.some(st => (SHOW[st]?.cur ?? 0) > 0.5);

export function shakeCup(u: number, w: number): void {
  const a = Math.sin(u * 19) * 0.2 * w, c = Math.sin(u * 14 + 1) * 0.07 * w;
  cupIn.rotation.z = a; cupIn.rotation.x = c;
  cupIn.position.y = BASE_R * (Math.abs(Math.sin(a)) + Math.abs(Math.sin(c)));
  for (const st of ICED) {
    const b = bits[st]; if (!b) continue;
    b.ice.forEach((g, k) => {
      const home = g.userData.home as THREE.Vector3 | undefined ?? (g.userData.home = g.position.clone()) as THREE.Vector3;
      g.position.set(home.x - Math.sin(u * 19 - 0.7 - k * 0.5) * 0.011 * w, home.y + Math.abs(Math.sin(u * 19 - k * 0.9)) * 0.02 * w, home.z + Math.sin(u * 14 + 0.4 - k * 0.6) * 0.006 * w);
      g.rotation.set(Math.sin(u * 17 + k) * 0.35 * w, Math.sin(u * 9 + k * 1.7) * 0.6 * w, Math.sin(u * 23 + k * 2.1) * 0.45 * w);
    });
    if (b.straw) b.straw.rotation.set(Math.sin(u * 14 - 0.6) * 0.07 * w, 0, -Math.sin(u * 19 - 1.0) * 0.13 * w);
    if (b.lemon) b.lemon.rotation.set(0, 0, Math.sin(u * 19 - 0.5) * 0.14 * w);
  }
}
