import * as THREE from 'three';
import { cup, cupIn } from './props';
import { SHOW, type RoomMesh } from './shared';
import { cut, keep, pieces, type Piece } from './split';
import { brownCoffee } from './coffee';

/* 얼음, 빨대, 레몬은 음료와 한 메시라 조각으로 떼어 낸다. 떼어 내지 못하면 잔만 흔든다. */
interface Bits { ice: THREE.Group[]; straw: THREE.Group | null; lemon: THREE.Group | null }
const ICED = ['cup_icedtea', 'cup_americano'];
const bits: Record<string, Bits> = {};
const BASE_R = 0.082;
export const cupInfo: Record<string, string> = {};
interface Lean { foot: THREE.Vector3; dir: THREE.Vector3; rimY: number; R: number; phi: number }
const _to = new THREE.Vector3();
function tip(m: RoomMesh, p: Piece): THREE.Vector3 {
  const P = m.geometry.attributes.position as THREE.BufferAttribute, o = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
  for (const i of p.verts) { v.fromBufferAttribute(P, i); if (v.y > p.max.y - 0.02) { o.add(v); n++; } }
  return n ? o.multiplyScalar(1 / n) : p.mid.clone();
}

function foot(m: RoomMesh, p: Piece): THREE.Vector3 {
  const P = m.geometry.attributes.position as THREE.BufferAttribute, o = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
  for (const i of p.verts) { v.fromBufferAttribute(P, i); if (v.y < p.min.y + 0.02) { o.add(v); n++; } }
  return n ? o.multiplyScalar(1 / n) : p.mid.clone();
}
export function prepCup(): void {
  brownCoffee();
  /* 폰에서 누르기 쉽게 보이지 않는 넉넉한 누름 영역을 둔다 */
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), new THREE.MeshBasicMaterial({ visible: false })); pad.position.y = 0.21; pad.name = 'trial_cup_pad'; cup.add(pad);
  for (const st of ICED) {
    const s = SHOW[st]; if (!s) continue;
    const b: Bits = bits[st] = { ice: [], straw: null, lemon: null };
    let rimY = 0, rimR = 0; for (const m of s.meshes) if (m.material.transparent && m.parent === cupIn) { m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox!; rimY = Math.max(rimY, bb.max.y); rimR = Math.max(rimR, bb.max.x, bb.max.z); }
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
        if (p.size.y > 0.25 && Math.max(p.size.x, p.size.z) < 0.12) {
          const f = foot(m, p), top = tip(m, p), dir = top.clone().sub(f); b.straw = take(p, f); b.straw.userData.tip = top.clone().sub(f);
          if (rimY > f.y + 0.05 && dir.y > 0.05) {
            const k = (rimY - f.y) / dir.y, x = f.x + dir.x * k, z = f.z + dir.z * k;
            const P = m.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); let thick = 0;
            for (const i of p.verts) { v.fromBufferAttribute(P, i); if (v.y > p.max.y - 0.02) thick = Math.max(thick, v.distanceTo(top)); }
            const R = rimR > 0.03 ? Math.min(Math.hypot(x, z), rimR - thick - 0.003) : Math.hypot(x, z);
            const L: Lean = { foot: f.clone(), dir: dir.normalize(), rimY, R, phi: Math.atan2(z, x) }; b.straw.userData.lean = L;
            b.straw.quaternion.setFromUnitVectors(L.dir, _to.set(R * Math.cos(L.phi) - f.x, rimY - f.y, R * Math.sin(L.phi) - f.z).normalize());
          }
        }
        else if (p.min.y > 0.15 && p.size.y < 0.09 && Math.max(p.size.x, p.size.z) < 0.09 && p.pale > 0.8) b.ice.push(take(p, p.mid));
        else if (p.min.y > 0.15 && p.size.y < 0.12 && Math.max(p.size.x, p.size.z) < 0.09) b.lemon = take(p, new THREE.Vector3(p.mid.x, p.min.y, p.mid.z));
      }
      if (rest.length !== ps.length) keep(m, rest);
      cupInfo[st] = `pieces ${ps.length}, ice ${b.ice.length}, straw ${b.straw ? 1 : 0}, lemon ${b.lemon ? 1 : 0}`;
    }
  }
}
export const icedNow = (): boolean => ICED.some(st => (SHOW[st]?.cur ?? 0) > 0.5);

export function shakeCup(u: number, w: number, held=false): void {
  const tilt=held?0:w;
  const a = Math.sin(u * 19) * 0.2 * tilt, c = Math.sin(u * 14 + 1) * 0.07 * tilt;
  cupIn.rotation.z = a; cupIn.rotation.x = c;
  cupIn.position.y = BASE_R * (Math.abs(Math.sin(a)) + Math.abs(Math.sin(c)));     // 바닥 한가운데가 아니라 가장자리를 딛고 기울어 책상과 겹치지 않는다
  for (const st of ICED) {
    const b = bits[st]; if (!b) continue;
    b.ice.forEach((g, k) => {
      const home = g.userData.home as THREE.Vector3 | undefined ?? (g.userData.home = g.position.clone()) as THREE.Vector3;
      g.position.set(home.x - Math.sin(u * 19 - 0.7 - k * 0.5) * 0.011 * w, home.y + Math.abs(Math.sin(u * 19 - k * 0.9)) * 0.02 * w, home.z + Math.sin(u * 14 + 0.4 - k * 0.6) * 0.006 * w);
      g.rotation.set(Math.sin(u * 17 + k) * 0.35 * w, Math.sin(u * 9 + k * 1.7) * 0.6 * w, Math.sin(u * 23 + k * 2.1) * 0.45 * w);
    });
    if (b.straw) {
      /* 빨대는 테두리 안쪽의 한 점을 늘 지나므로 잔 밖으로 나가지 않는다 */
      const L = b.straw.userData.lean as Lean | undefined;
      if (L) {
        const k = tilt * Math.min(1, u / 0.12), za = Math.sin(u * 19 - 0.9) * 0.2 * k, xa = Math.sin(u * 14 + 0.1) * 0.07 * k;
        const phi = L.phi + Math.max(-0.5, Math.min(0.5, 2.4 * (za * Math.sin(L.phi) + xa * Math.cos(L.phi))));
        _to.set(L.R * Math.cos(phi) - L.foot.x, L.rimY - L.foot.y, L.R * Math.sin(phi) - L.foot.z).normalize();
        b.straw.quaternion.setFromUnitVectors(L.dir, _to);
      } else b.straw.rotation.set(0, 0, 0);
    }
    if (b.lemon) b.lemon.rotation.set(0, 0, Math.sin(u * 19 - 0.5) * 0.14 * w);
  }
}

export function strawTip(out:THREE.Vector3):boolean {
  for(const key of ICED){
    const straw=bits[key]?.straw;
    if(straw?.userData.tip && (SHOW[key]?.cur??0)>.5){
      out.copy(straw.userData.tip).applyQuaternion(straw.quaternion).add(straw.position);
      return true;
    }
  }
  return false;
}
