import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { QS } from '../core/env';
import { fetchBytes, within } from '../core/net';
import { rest } from '../core/rest';
import { scene } from '../core/stage';
import { places, takePre } from './assets';
import { growDolls } from './props';
import { SILL_TOP } from './winGeom';
import { clay, Prop, sampleLight } from './season/clay';

/* 방 파일과 따로 받는 소품이라 구운 빛이 없다. 곁의 방 꼭짓점이 받은 빛을 빌려 칠한다 (season/clay.ts).
   받지 못해도 방은 그대로 보인다. */

/** 모델은 미터 단위이고 방은 약 2.2단위가 1m다 */
const M = 2.2;
const DESK_Y = 1.6, SILL_Y = SILL_TOP;
const STACK_AT = 'desk' as 'desk' | 'sill';
/** sq: 책 더미 안에서 인형의 위치, shade: 그늘 [x, z, 반지름, 농도, 가로 배율], sets: 책 묶음 수, sqK: 인형의 배율 */
const STACK = {
  desk: { y: DESK_Y, sets: 2, sqK: 1.5, stack: { x: -1.1, z: -3.52, yaw: -0.25 }, sq: { x: 0.02, z: 0.0, yaw: 0.5 }, litZ: 0.12, litR: 0.24, shade: [0.02, 0.1, 0.3, 0.3, 1.25] },
  sill: { y: SILL_Y, sets: 1, sqK: 1, stack: { x: -0.98, z: -3.84, yaw: 0.05 }, sq: { x: 0.02, z: 0.0, yaw: 0.2 }, litZ: 0.02, litR: 0.22, shade: [0, -0.045, 0.15, 0.3, 2.2] }
}[STACK_AT];
/** k: 모델에 대한 배율. 기타(room/props.ts)와 겹치지 않는 자리여야 한다 */
const SPOT = {
  stack: STACK.stack,
  sq: STACK.sq,
  amp: { x: -3.24, z: -3.64, yaw: 0.2, k: 1.2 }
};
const CORD_DZ = 0.25;
if (import.meta.env.MODE !== 'production') {             // 시험: ?ex=stack:-0.9,-3.3,0.2;amp:-3.2,-3.7,0.3 (배포 빌드에는 들어가지 않는다)
  for (const part of (QS.get('ex') ?? '').split(';')) {
    const [k, v] = part.split(':'), s = (SPOT as Record<string, { x: number; z: number; yaw: number }>)[k], n = (v ?? '').split(',').map(Number);
    if (s && n.length >= 2 && n.every(q => !isNaN(q))) { s.x = n[0]; s.z = n[1]; if (n.length > 2) s.yaw = n[2]; }
  }
}

async function load(): Promise<GLTF> {
  let err: unknown = new Error('no place for extras.glb');
  for (const u of places('extras.glb')) {
    try { return await within(new GLTFLoader().parseAsync((await takePre(u)) ?? await fetchBytes(u), ''), 30000); } catch (e) { err = e; }
  }
  throw err;
}
let file: Promise<GLTF | null> | null = null, failed = false;
export function fetchExtras(): void { file ??= load().catch((e: unknown) => { console.warn('extras', e); failed = true; return null; }); }
export function refetchExtras(): void { if (!failed) return; failed = false; file = null; job = null; fetchExtras(); }

function surfOf(metal: number, rough: number, to: Float32Array, at: number): void {
  if (metal > 0.2) { to[at] = 1 + Math.min(0.55, metal * 0.95); to[at + 1] = 1 - rough; }
  else if (rough < 0.6) { to[at] = 0.5 * (1 - rough); to[at + 1] = 1 - rough; }
  else { to[at] = 0; to[at + 1] = 0; }
}
function shape(src: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const P = src.attributes.position, N = src.attributes.normal, C = src.attributes.color, S = src.attributes._surf, n = P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(1), surf = new Float32Array(n * 3);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, i * 3);
    if (N) v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
    if (C) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i); }
    if (S) surfOf(S.getX(i), S.getY(i), surf, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  if (src.attributes.uv) g.setAttribute('uv', src.attributes.uv.clone());
  g.setIndex(src.index); if (!N) g.computeVertexNormals();
  return g;
}
type Mats = Map<THREE.Texture | null, THREE.ShaderMaterial>;
async function put(g: GLTF, node: string, to: Prop, m: THREE.Matrix4, mats: Mats, lit: ReturnType<typeof sampleLight>): Promise<void> {
  const root = g.scene.getObjectByName(node); if (!root) throw new Error('extras.glb has no ' + node);
  root.updateWorldMatrix(true, true);
  const list: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = []; root.traverse(o => { if ((o as THREE.Mesh).isMesh) list.push(o as (typeof list)[number]); });
  for (const mesh of list) {
    await rest();
    const map = mesh.material.map ?? null; if (map) map.anisotropy = 4;
    let mat = mats.get(map); if (!mat) { mat = clay({ lit, map: map ?? undefined, sun: true }); mats.set(map, mat); }
    to.mesh(shape(mesh.geometry, new THREE.Matrix4().multiplyMatrices(m, mesh.matrixWorld)), mat, node);
    mesh.geometry.dispose();
  }
}
const at = (x: number, y: number, z: number, yaw: number, k = 1): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(M * k, M * k, M * k));

async function build(g: GLTF): Promise<void> {
  const size = (node: string): number[] => (g.scene.getObjectByName(node)?.userData.size as number[] | undefined) ?? [0.26, 0.11, 0.19];
  const s = SPOT.stack, each = size('EngineeringBooks')[1] * M, top = each * STACK.sets;
  const stack = new Prop(scene, s.x, STACK.y, s.z, s.yaw), lit = sampleLight(new THREE.Vector3(s.x, STACK.y, s.z + STACK.litZ), STACK.litR), mats: Mats = new Map();
  await put(g, 'EngineeringBooks', stack, at(0, 0, 0, 0), mats, lit);
  for (let i = 1; i < STACK.sets; i++) await put(g, 'EngineeringBooks', stack, at(0.012, each * i, -0.008, Math.PI + 0.1), mats, lit);
  await put(g, 'FlyingSquirrel', stack, at(SPOT.sq.x, top, SPOT.sq.z, SPOT.sq.yaw, STACK.sqK), mats, lit);
  // 그늘은 놓인 면 안에만 깐다 (면 밖은 허공이다)
  const sh = STACK.shade;
  stack.blob(sh[0], sh[1], sh[2], sh[3], 0.004, sh[4]).blob(SPOT.sq.x, SPOT.sq.z + 0.02 * STACK.sqK, 0.18 * STACK.sqK, 0.26, top + 0.004);
  stack.fade(true, 0, true);
  const a = SPOT.amp, amp = new Prop(scene, a.x, 0, a.z, a.yaw);
  await put(g, 'ComboAmp', amp, at(0, 0, 0, 0, a.k), new Map(), sampleLight(new THREE.Vector3(a.x, 0, a.z), 0.4, 0.05));
  amp.blob(0, 0.06 * a.k, 0.52 * a.k, 0.32, 0.004, 1.25);
  amp.fade(true, 0, true);
  await rest(); const cord = cable();
  if (import.meta.env.MODE !== 'production') (window as unknown as { __extras?: unknown }).__extras = { stack, amp, cord, SPOT };
}
function tint(g: THREE.BufferGeometry, col: [number, number, number], surf: [number, number]): THREE.BufferGeometry {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), s = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c.set(col, i * 3); s[i * 3] = surf[0]; s[i * 3 + 1] = surf[1]; }
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(s, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), index: number[] = []; let n = 0;
  for (const p of parts) { for (const i of p.index!.array) index.push(i + n); n += p.attributes.position.count; }
  for (const key of Object.keys(parts[0].attributes)) {
    const size = parts[0].attributes[key].itemSize, all = new Float32Array(n * size); let at = 0;
    for (const p of parts) { all.set(p.attributes[key].array, at); at += p.attributes[key].array.length; }
    g.setAttribute(key, new THREE.BufferAttribute(all, size));
  }
  g.setIndex(index); for (const p of parts) p.dispose();
  return g;
}
function cable(): Prop {
  const a = SPOT.amp, R = 0.013, up = new THREE.Vector3(0, 1, 0);
  const loc = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).multiplyScalar(a.k).applyAxisAngle(up, a.yaw).add(new THREE.Vector3(a.x, 0, a.z));
  const fl = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z + CORD_DZ);
  const out = new THREE.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw)), jack = loc(-0.305, 0.632, 0.228);
  const pts = [jack.clone().addScaledVector(out, 0.1), loc(-0.3, 0.6, 0.4), loc(-0.27, 0.4, 0.5), loc(-0.2, 0.16, 0.57), loc(-0.08, (R + 0.012) / a.k, 0.66),
    fl(-2.98, R, -2.97), fl(-2.74, R, -3.1), fl(-2.44, R, -3.09)];
  const turns = 2.2, n = 46, a0 = -Math.PI / 2 - 0.4;
  for (let i = 0; i <= n; i++) {
    const t = i / n, g = a0 + t * turns * Math.PI * 2, rad = 0.215 + 0.05 * Math.sin(g * 1.31 + 0.5) + 0.02 * Math.sin(g * 2.9);
    const cx = -2.18 + 0.085 * Math.sin(g * 0.37 + 1) + 0.03 * Math.sin(g * 1.9), cz = -2.9 + 0.06 * Math.cos(g * 0.53) + 0.02 * Math.sin(g * 2.3 + 2);
    pts.push(fl(cx + rad * Math.cos(g), R + 0.026 * turns * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.55 + 0.45 * t), cz + 0.82 * rad * Math.sin(g)));
  }
  pts.push(fl(-1.85, R, -2.78), fl(-1.81, R, -2.58), fl(-1.91, R, -2.42));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), end = pts[pts.length - 1], dir = curve.getTangentAt(1).setY(0).normalize();
  const rubber: [number, number, number] = [0.028, 0.028, 0.032], steel: [number, number, number] = [0.62, 0.62, 0.6];
  const rod = (p: THREE.Vector3, d: THREE.Vector3, r0: number, r1: number, len: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 10); g.translate(0, len / 2, 0);
    return g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)).setPosition(p));
  };
  const cord = new Prop(scene, 0, 0, 0), lit = sampleLight(new THREE.Vector3(-2.18, 0, -2.9 + CORD_DZ), 0.4, 0.05);
  const parts = [
    tint(new THREE.TubeGeometry(curve, 420, R, 7, false), rubber, [0.2, 0.45]),
    tint(rod(jack.clone().addScaledVector(out, 0.012), out, 0.021, 0.019, 0.07), rubber, [0.2, 0.45]),
    tint(rod(jack.clone().addScaledVector(out, 0.082), out, 0.019, R, 0.03), rubber, [0.2, 0.45]),
    tint(rod(jack, out, 0.024, 0.024, 0.012), steel, [1.5, 0.7])
  ];
  const p0 = end.clone().setY(0.021);
  parts.push(
    tint(rod(p0.clone().addScaledVector(dir, -0.03), dir, R, 0.019, 0.03), rubber, [0.2, 0.45]),
    tint(rod(p0, dir, 0.021, 0.019, 0.07), rubber, [0.2, 0.45]),
    tint(rod(p0.clone().addScaledVector(dir, 0.07), dir, 0.0085, 0.0085, 0.058), steel, [1.5, 0.7]),
    tint(rod(p0.clone().addScaledVector(dir, 0.128), dir, 0.0085, 0.003, 0.014), steel, [1.5, 0.7])
  );
  /* 겹치는 순서가 달라지지 않게 고무 다섯, 쇠 셋의 순으로 잇는다 */
  cord.mesh(join([5, 4, 0, 2, 1, 7, 6, 3].map(i => parts[i])), clay({ lit, sun: true }), 'AmpCable');
  cord.blob(-2.18, -2.9 + CORD_DZ, 0.3, 0.16, 0.003, 1.15);
  cord.fade(true, 0, true);
  return cord;
}
let job: Promise<void> | null = null;
export function placeExtras(): Promise<void> {
  return job ??= (async () => {
    growDolls();
    fetchExtras();
    const g = await file!; if (!g) return;
    try { await build(g); } catch (e) { console.error(e); }
  })();
}
