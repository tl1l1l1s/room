import * as THREE from 'three';
import { rest } from '../core/rest';
import { cam, renderer, scene } from '../core/stage';
import { pipe } from './fx';

/** compile()에 물체를 골라서 넘기기 위한 껍데기. 자식 관계는 건드리지 않는다 */
class Some extends THREE.Object3D {
  list: THREE.Object3D[] = [];
  override traverse(f: (o: THREE.Object3D) => void): void { this.list.forEach(f); }
  override traverseVisible(): void { /* 빛은 장면에서 모은다 */ }
}
type Program = { isReady(): boolean; getUniforms(): unknown };
const PRIME = 31;                                           // 나누어 그릴 때만 쓰는 레이어
/** three는 그리는 대상에 따라 다른 프로그램을 만들므로, 실제로 쓸 렌더 타깃을 건 채로 준비한다 */
function onTarget(small: THREE.WebGLRenderTarget | null, run: () => void): void {
  renderer.setRenderTarget(small); try { run(); } finally { renderer.setRenderTarget(null); }
}
/** 장면 그림판과 형식이 같고 크기만 작은 것. 나누어 그리는 동안 화면 전체를 칠하지 않게 한다 */
function smallTarget(full: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget {
  const t = full.clone(); t.setSize(4, 4);
  /* 복제한 깊이 텍스처는 원본과 같은 GPU 텍스처를 쓰므로, 원본의 크기가 바뀌지 않게 따로 만든다 */
  if (full.depthTexture) { t.depthTexture = new THREE.DepthTexture(4, 4); t.depthTexture.type = full.depthTexture.type; }
  return t;
}
type Drawn = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
const matsOf = (o: Drawn): THREE.Material[] => (Array.isArray(o.material) ? o.material : [o.material]);
/** 잘라 내는 면(clippingPlanes)이 있는 재질은 바로 앞에 그린 것의 면 수로 준비되므로, 같은 수의 면을 가진 점을 먼저 그린다 */
function clipFirst(m: THREE.Material | null): void {
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(1e-4, 1e-4), new THREE.MeshBasicMaterial({ clippingPlanes: m?.clippingPlanes ?? [], clipIntersection: !!m?.clipIntersection, colorWrite: false, depthWrite: false }));
  dot.frustumCulled = false; const s = new THREE.Scene(); s.add(dot);
  try { renderer.render(s, cam); } finally { dot.geometry.dispose(); dot.material.dispose(); }
}
/** 그늘 지도에 그릴 때 three가 고르는 깊이 재질과 같은 것 (WebGLShadowMap의 getDepthMaterial) */
function depthOf(m: THREE.Material): THREE.MeshDepthMaterial {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), a = m as THREE.MeshStandardMaterial;
  d.side = m.shadowSide ?? ([THREE.BackSide, THREE.FrontSide, THREE.DoubleSide] as const)[m.side];
  d.alphaTest = m.alphaTest; d.map = a.map ?? null; d.alphaMap = a.alphaMap ?? null;
  return d;
}
/** 첫 사용 때의 확인(getUniforms)은 컴파일이 끝날 때까지 화면을 멈추므로, 끝난 것부터 하나씩 한다 */
async function ready(late: () => boolean): Promise<void> {
  let left = [...(renderer.info.programs ?? [])] as unknown as Program[];
  while (left.length && !late()) {
    const wait: Program[] = [];
    for (const g of left) { if (g.isReady()) { g.getUniforms(); await rest(); } else wait.push(g); }
    if (wait.length === left.length) await new Promise(ok => setTimeout(ok, 10));
    left = wait;
  }
}
/** 비 오는 날 유리의 물방울에 비칠 풍경은 방과 따로 그려서(outside.ts) 셰이더도 따로 준비한다 */
export async function warmOutside(outside: THREE.Object3D, ms: number): Promise<void> {
  const end = performance.now() + ms, t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  try { onTarget(t, () => { renderer.compile(outside, cam); }); await rest(); await ready(() => performance.now() > end); } finally { t.dispose(); }
}
const BATCH = 6000;                                         // 한 번에 올리는 정점 수
/** 첫 프레임에 몰리는 일(셰이더, 텍스처와 정점 올리기)을 로딩 화면 뒤에서 조금씩 나누어 끝낸다. ms가 지나면 남은 것은 첫 프레임에 맡긴다 */
export async function warm(ms: number): Promise<void> {
  const end = performance.now() + ms, late = (): boolean => performance.now() > end;
  const draws: Drawn[] = [], lights: THREE.Object3D[] = [], depths: THREE.Material[] = [], p = pipe(), small = p && smallTarget(p.scene);
  scene.traverse(o => { const m = o as Drawn & { isLight?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean }; if (m.isLight) lights.push(m); else if (m.isMesh || m.isPoints || m.isLine || m.isSprite) draws.push(m); });
  const seen = new Set<unknown>(); scene.traverseVisible(o => { seen.add(o); });
  const shown = draws.filter(o => seen.has(o) && o.layers.test(cam.layers));
  /* 재질과 정점 구성이 같으면 프로그램도 같으므로 하나만 준비한다 */
  const jobs = new Map<string, { o: THREE.Object3D; clip: THREE.Material | null }>();
  const kind = (o: Drawn): string => [Object.keys(o.geometry.attributes).join(), Object.keys(o.geometry.morphAttributes).join(), (o as unknown as THREE.SkinnedMesh).isSkinnedMesh, o.receiveShadow].join('|');
  for (const o of draws) {
    const m = matsOf(o)[0], key = matsOf(o).map(x => x.uuid).join() + kind(o);
    if (!jobs.has(key)) jobs.set(key, { o, clip: m.clippingPlanes?.length ? m : null });
    if (!o.castShadow) continue;
    const dk = ['depth', m.side, m.shadowSide, m.alphaTest > 0 && m.uuid, !!(m as THREE.MeshStandardMaterial).map, !!(m as THREE.MeshStandardMaterial).alphaMap, kind(o)].join('|'); if (jobs.has(dk)) continue;
    const d = depthOf(m); depths.push(d); jobs.set(dk, { o: Object.create(o, { material: { value: d } }) as THREE.Object3D, clip: null });
  }
  const some = new Some(), autoMatrix = scene.matrixWorldAutoUpdate;
  scene.updateMatrixWorld();
  try {
    for (const clipped of [false, true]) {
      let set = false;
      for (const { o, clip } of jobs.values()) {
        if (!!clip !== clipped) continue;
        onTarget(small, () => { if (!set) { clipFirst(clip); set = true; } some.list = [o]; renderer.compile(some, cam, scene); });
        await rest();
      }
      if (p && !clipped) for (const [mat, to] of [[p.mDof, p.dof], [p.mBright, p.a], [p.mBlur, p.b], [p.mOut, null]] as const) {
        p.quad.material = mat; renderer.setRenderTarget(to); try { renderer.compile(p.quad, p.cam); } finally { renderer.setRenderTarget(null); }
        await rest();
      }
    }
    await ready(late);
    for (const o of shown) for (const m of matsOf(o)) {
      const u = (m as THREE.ShaderMaterial).uniforms;
      for (const v of [...Object.values(m), ...(u ? Object.values(u).map(x => x?.value) : [])]) {
        const t = v as (THREE.Texture & { isRenderTargetTexture?: boolean; isDepthTexture?: boolean }) | null;
        if (!t?.isTexture || t.isRenderTargetTexture || t.isDepthTexture || !t.image || seen.has(t) || late()) continue;
        seen.add(t); renderer.initTexture(t); await rest();
      }
    }
    /* 레이어로 골라 조금씩만 그린다. 보임 여부(visible)는 건드리지 않으므로 지금 보이는 것만 올라간다 */
    const layers = cam.layers.mask;
    for (const l of lights) if (l.layers.test(cam.layers)) l.layers.enable(PRIME);
    try {
      let batch: Drawn[] = [], n = 0;
      const flush = (): void => {
        for (const o of batch) o.layers.enable(PRIME);
        cam.layers.set(PRIME); scene.matrixWorldAutoUpdate = false; renderer.shadowMap.needsUpdate = true;
        try { onTarget(small, () => { renderer.render(scene, cam); }); } finally { cam.layers.mask = layers; scene.matrixWorldAutoUpdate = autoMatrix; for (const o of batch) o.layers.disable(PRIME); }
        batch = []; n = 0;
      };
      for (const o of shown) {
        if (late()) return;
        batch.push(o); n += o.geometry.attributes.position?.count ?? 0;
        if (n > BATCH) { flush(); await rest(); }
      }
      if (batch.length) flush();
    } finally { for (const l of lights) l.layers.disable(PRIME); renderer.shadowMap.needsUpdate = true; }
  } finally { for (const d of depths) d.dispose(); small?.depthTexture?.dispose(); small?.dispose(); }
}
