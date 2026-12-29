import { finishFurniture } from './furniture';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { finishLaptop } from './laptopFinish';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { scene } from '../core/stage';
import { finishTextiles } from './textiles';
import { fetchBytes, within } from '../core/net';
import { restingDecoder, rest } from '../core/rest';
import { places, takePre } from './assets';
import { lampAv } from './light';
import { deskLampGeometry } from './deskLamp';
import { roomMaterial } from './material';
import { chair, chime, cup, cupIn, DOLLS, gInner, lamp, lampHead, laptop, lid, steam, TEX } from './props';
import { MIX, room, SHOW, type NodeExtras, type RoomInfo, type RoomMesh } from './shared';

/* Each room.glb node names its group (slot), when it shows (state) and whether it glows (emit). */
const SLOTS: Record<string, THREE.Object3D> = { G_world: scene, G_laptop: laptop, G_lid: lid, G_lamp: lamp, G_head: lampHead, G_guitar: gInner, G_chair: chair, G_cup: cupIn, G_chime: chime };
DOLLS.forEach((d, i) => { SLOTS['G_doll' + i] = d.base; });
const OWN: Record<string, string> = { G_laptop: 'laptop', G_lid: 'laptop', G_lamp: 'lamp', G_head: 'lamp', G_guitar: 'guitar', G_cup: 'cup' };

export interface RoomReport { via: string; verts: number; meshes: number; drift: number; driftBy: Record<string, number> }

/* 느린 연결에서 받던 파일을 버리지 않도록, 받기는 멈췄을 때만 끊고 읽기에만 시간 제한(ms)을 둔다. */
async function firstGLTF(make: () => GLTFLoader, name: string, ms: number): Promise<GLTF> {
  let err: unknown;
  for (const u of places(name)) {
    try { const data = (await takePre(u)) ?? await fetchBytes(u); return await within(make().parseAsync(data, ''), ms); } catch (e) { err = e; }
  }
  throw err;
}
/** computeVertexNormals()와 같은 값을 배열에서 바로 계산해 더 빠르다. 인덱스 형식이 다르면 three의 것을 쓴다 */
function vertexNormals(g: THREE.BufferGeometry, pos: Float32Array): void {
  const I = g.index;
  if (!I || !I.isBufferAttribute || I.normalized || I.itemSize !== 1 || I.count % 3 !== 0) { g.computeVertexNormals(); return; }
  const ia = I.array, nr = new Float32Array(pos.length);
  for (let i = 0, m = I.count; i < m; i += 3) {
    const a = ia[i] * 3, b = ia[i + 1] * 3, c = ia[i + 2] * 3;
    const cx = pos[c] - pos[b], cy = pos[c + 1] - pos[b + 1], cz = pos[c + 2] - pos[b + 2], ax = pos[a] - pos[b], ay = pos[a + 1] - pos[b + 1], az = pos[a + 2] - pos[b + 2];
    const x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
    const a0 = nr[a] + x, a1 = nr[a + 1] + y, a2 = nr[a + 2] + z, b0 = nr[b] + x, b1 = nr[b + 1] + y, b2 = nr[b + 2] + z, c0 = nr[c] + x, c1 = nr[c + 1] + y, c2 = nr[c + 2] + z;
    nr[a] = a0; nr[a + 1] = a1; nr[a + 2] = a2; nr[b] = b0; nr[b + 1] = b1; nr[b + 2] = b2; nr[c] = c0; nr[c + 1] = c1; nr[c + 2] = c2;
  }
  for (let i = 0; i < nr.length; i += 3) { const x = nr[i], y = nr[i + 1], z = nr[i + 2], k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); nr[i] = x * k; nr[i + 1] = y * k; nr[i + 2] = z * k; }
  const N = new THREE.BufferAttribute(nr, 3); g.setAttribute('normal', N); N.needsUpdate = true;
}
/** 이 오류 뒤에는 방이 겹치므로 페이지를 새로 열어야 한다 */
export class RoomBuildError extends Error {}
/** begin: 받기가 끝나고 장면에 넣기 시작할 때 불린다 */
export async function loadRoom(begin?: () => void): Promise<RoomReport> {
  let gltf: GLTF, via = 'meshopt';
  try { gltf = await firstGLTF(() => new GLTFLoader().setMeshoptDecoder(restingDecoder(MeshoptDecoder)), 'room.glb', 30000); }
  catch { via = 'plain'; gltf = await firstGLTF(() => new GLTFLoader(), 'room-plain.glb', 60000); }   // 압축을 풀 수 없는 브라우저용 사본
  const info = (gltf.scene.userData || {}) as Partial<RoomInfo>;
  if (!info.rig || !info.scale || !info.slots) throw new Error('room file has no light data');
  let verts = 0, meshes = 0, drift = 0; const driftBy: Record<string, number> = {};
  begin?.();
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
      await rest();
      const g = o.geometry, P = g.attributes.position, n = P.count;
      const pos = new Float32Array(n * 3);                    // 양자화된 좌표를 원래 크기로 되돌린다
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
      vertexNormals(ng, pos);                                    // 방 파일에 법선이 없어 직사광(room/sunshadow.ts)용으로 만든다
      const lampPart = !ex.emit && (sname === 'G_head' || sname === 'G_lamp');
      const geo = lampPart ? deskLampGeometry(ng, sname === 'G_head') : ng;
      if (lampPart) ng.dispose();
      const m: RoomMesh = new THREE.Mesh(geo, roomMaterial(ex, OWN[sname], lampPart));
      m.name = o.name; if (ex.glass) m.renderOrder = 1;
      await finishFurniture(m);
      if (ex.state) { (SHOW[ex.state] ||= { cur: 0, first: true, meshes: [] }).meshes.push(m); m.visible = false; }
      slot.add(m); verts += geo.attributes.position.count; meshes++; g.dispose();
    }
  } catch (e) { throw new RoomBuildError(e instanceof Error ? e.message : String(e)); }
  for (const key of ['away','cold']) {
    for (const mesh of SHOW[key]?.meshes ?? []) { await rest(); await finishTextiles(mesh); }
  }
  await rest();
  room.info = info as RoomInfo; MIX.first = true;
  finishLaptop(laptop, lid);
  return { via, verts, meshes, drift: +drift.toFixed(5), driftBy };
}
