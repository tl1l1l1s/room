import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { scene } from '../core/stage';
import { fetchBytes, within } from '../core/net';
import { places, takePre } from './assets';
import { lampAv } from './light';
import { roomMaterial } from './material';
import { chair, chime, cup, cupIn, DOLLS, gInner, lamp, lampHead, laptop, lid, steam, TEX } from './props';
import { MIX, room, SHOW, type NodeExtras, type RoomInfo, type RoomMesh } from './shared';

const SLOTS: Record<string, THREE.Object3D> = { G_world: scene, G_laptop: laptop, G_lid: lid, G_lamp: lamp, G_head: lampHead, G_guitar: gInner, G_chair: chair, G_cup: cupIn, G_chime: chime };
DOLLS.forEach((d, i) => { SLOTS['G_doll' + i] = d.base; });
const OWN: Record<string, string> = { G_laptop: 'laptop', G_lid: 'laptop', G_lamp: 'lamp', G_head: 'lamp', G_guitar: 'guitar', G_cup: 'cup' };

export interface RoomReport { via: string; verts: number; meshes: number; drift: number; driftBy: Record<string, number> }

async function firstGLTF(make: () => GLTFLoader, name: string, ms: number): Promise<GLTF> {
  let err: unknown;
  for (const u of places(name)) {
    try { const data = (await takePre(u)) ?? await fetchBytes(u); return await within(make().parseAsync(data, ''), ms); } catch (e) { err = e; }
  }
  throw err;
}
export class RoomBuildError extends Error {}
export async function loadRoom(): Promise<RoomReport> {
  let gltf: GLTF, via = 'meshopt';
  try { gltf = await firstGLTF(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), 'room.glb', 30000); }
  catch { via = 'plain'; gltf = await firstGLTF(() => new GLTFLoader(), 'room-plain.glb', 60000); }
  const info = (gltf.scene.userData || {}) as Partial<RoomInfo>;
  if (!info.rig || !info.scale || !info.slots) throw new Error('room file has no light data');
  let verts = 0, meshes = 0, drift = 0; const driftBy: Record<string, number> = {};
  try {
    const mw = new THREE.Matrix4();
    if (info.cup) { steam.position.set(info.cup[3], info.cup[7] + 0.2, info.cup[11]); cup.position.set(info.cup[3], info.cup[7], info.cup[11]); }
    if (info.lampBulb) lampAv.position.fromArray(info.lampBulb);
    gltf.scene.updateMatrixWorld(true); scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    gltf.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh); });
    const v = new THREE.Vector3();
    for (const name in SLOTS) {
      if (!info.slots[name] || name === 'G_world') continue;
      mw.fromArray(info.slots[name]).transpose(); const e = SLOTS[name].matrixWorld.elements, f = mw.elements;
      let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(e[i] - f[i])); driftBy[name] = +d.toFixed(4); drift = Math.max(drift, d);
    }
    for (const o of found) {
      const ex = (o.userData || {}) as NodeExtras, sname = ex.slot || 'G_world', slot = SLOTS[sname]; if (!slot || (ex.tex && !TEX[ex.tex])) continue;
      const g = o.geometry, P = g.attributes.position, n = P.count;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const u8 = (a?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute => {
        const out = new Uint8Array(n * 4).fill(255);
        const src = a && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.BufferAttribute).array : null;
        if (a && src instanceof Uint8Array && a.itemSize === 4 && src.length >= n * 4) out.set(src.subarray(0, n * 4));
        else if (a) for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) out[i * 4 + k] = Math.round(255 * Math.min(1, Math.max(0, a.getComponent(i, k))));
        return new THREE.BufferAttribute(out, 4, true);
      };
      ng.setAttribute('aAlb', u8(g.attributes.color));
      for (let k = 0; k < 4; k++) ng.setAttribute('aL' + k, u8(g.attributes['_l' + k]));
      if (ex.tex && g.attributes.uv) { const U = g.attributes.uv, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = 1 - U.getY(i); } ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      ng.setIndex(g.index);
      const m: RoomMesh = new THREE.Mesh(ng, roomMaterial(ex, OWN[sname]));
      m.name = o.name; if (ex.glass) m.renderOrder = 1;
      if (ex.state) { (SHOW[ex.state] ||= { cur: 0, first: true, meshes: [] }).meshes.push(m); m.visible = false; }
      slot.add(m); verts += n; meshes++; g.dispose();
    }
  } catch (e) { throw new RoomBuildError(e instanceof Error ? e.message : String(e)); }
  room.info = info as RoomInfo; MIX.first = true;
  return { via, verts, meshes, drift: +drift.toFixed(5), driftBy };
}
