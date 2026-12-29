import * as THREE from 'three';
import { renderer, scene } from '../core/stage';
import { SUN } from './envcfg';
import { WIN_RECT } from './winGeom';

/* 해의 방향과 블라인드가 움직이므로 직사광만은 굽지 않고 그늘 지도로 그린다.
   방의 재질(material.ts)도 같은 지도를 읽는다. */
const SIZE = 1024, WIN = { ...WIN_RECT, z: -3.99 }, PAD = 0.34;
export const sunU = {
  tSun: { value: null as THREE.Texture | null }, uSunM: { value: new THREE.Matrix4() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() },
  uSunSoft: { value: SUN.soft }, uSunOn: { value: 0 }, uSunPx: { value: 1 / SIZE }
};
let ready = false, ok = true, drawnAt = -1e9, markedAt = -1e9;
const lastDir = new THREE.Vector3(), CENTER = new THREE.Vector3((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WIN.z), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);

const wallMask = (() => {
  const sh = new THREE.Shape(); sh.moveTo(-7, -2); sh.lineTo(5, -2); sh.lineTo(5, 8); sh.lineTo(-7, 8); sh.closePath();
  const hole = new THREE.Path(); hole.moveTo(WIN.x0, WIN.y0); hole.lineTo(WIN.x0, WIN.y1); hole.lineTo(WIN.x1, WIN.y1); hole.lineTo(WIN.x1, WIN.y0); hole.closePath(); sh.holes.push(hole);
  /* 깊이 비교에서 모든 점이 떨어지게 해 셰이더가 돌지 않게 한다. 그늘 지도에는 영향이 없다 */
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthFunc: THREE.NeverDepth, side: THREE.DoubleSide }));
  m.position.z = WIN.z; m.castShadow = true; m.frustumCulled = false; m.name = 'SunWallMask'; m.renderOrder = -1; return m;
})();
function mark(): void {
  const walk = (o: THREE.Object3D): void => {
    if (o.name === 'Outside' || o.name.startsWith('Outside_')) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.castShadow) {
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { isMeshBasicMaterial?: boolean; lights?: boolean; isOutline?: boolean };
      /* 벽이 두꺼워 그대로 그늘을 드리우면 빛이 창턱에만 떨어진다. 얇은 가림판이 대신한다 */
      if (mat && !mat.transparent && mat.visible !== false && !mat.isMeshBasicMaterial && !m.name.includes('plaster') && m !== wallMask) { m.castShadow = true; if (mat.lights) m.receiveShadow = true; }
    }
    for (const c of o.children) walk(c);
  };
  walk(scene);
}
/** busy: 방 안이 움직이는 중이라 매 프레임 다시 그려야 하는지 */
export function stepSunShadow(key: THREE.DirectionalLight, dir: THREE.Vector3, on: boolean, t: number, busy: boolean): void {
  if (!ok) { sunU.uSunOn.value = 0; return; }
  try {
    if (!ready) {
      renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap;
      key.castShadow = true; key.shadow.mapSize.set(SIZE, SIZE); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.012;
      sunU.uSunM.value = key.shadow.matrix; scene.add(wallMask); ready = true;
    }
    key.shadow.intensity = on ? 1 : 0;
    key.position.copy(CENTER).addScaledVector(dir, 5); key.target.position.copy(CENTER);
    if (!on) { sunU.uSunOn.value = 0; return; }
    sunU.tSun.value = key.shadow.map ? key.shadow.map.texture : null; sunU.uSunOn.value = sunU.tSun.value ? 1 : 0;
    const moved = lastDir.distanceToSquared(dir) > 4e-6;
    if (!(moved || busy || !key.shadow.map || t - drawnAt > 0.28 || t < drawnAt)) return;
    if (t - markedAt > 2 || t < markedAt) { mark(); markedAt = t; }
    lastDir.copy(dir); drawnAt = t; sunU.uSunDir.value.copy(dir);
    _m.lookAt(key.position, CENTER, _up).setPosition(key.position).invert();
    let l = 1e9, r = -1e9, b = 1e9, tp = -1e9;
    for (const x of [WIN.x0 - PAD, WIN.x1 + PAD]) for (const y of [WIN.y0 - PAD, WIN.y1 + PAD]) { _p.set(x, y, WIN.z).applyMatrix4(_m); l = Math.min(l, _p.x); r = Math.max(r, _p.x); b = Math.min(b, _p.y); tp = Math.max(tp, _p.y); }
    const c = key.shadow.camera; c.left = l; c.right = r; c.bottom = b; c.top = tp; c.near = 0.5; c.far = 18; c.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  } catch (e) { console.warn(e); ok = false; sunU.uSunOn.value = 0; }
}
export const SUN_GLSL = `
uniform sampler2D tSun; uniform mat4 uSunM; uniform vec3 uSunDir, uSunC; uniform float uSunSoft, uSunOn, uSunPx;
float sunDepth(vec2 uv) { return dot(texture2D(tSun, uv), vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0)); }   // three의 그늘 지도는 깊이를 네 채널에 나눠 담는다
float sunVis(vec3 p, vec3 n) {
  if (uSunOn < 0.5) return 0.0;
  float ndl = dot(n, uSunDir); if (ndl <= 0.0) return 0.0;
  vec4 q = uSunM * vec4(p + n * 0.012, 1.0);
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 0.0;
  /* 비스듬한 면이 제 그늘에 가리지 않게 기울기만큼 견줄 깊이를 옮긴다 */
  vec3 dx = dFdx(q.xyz), dy = dFdy(q.xyz); float det = dx.x * dy.y - dx.y * dy.x;
  vec2 slope = abs(det) > 1e-12 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0);
  float sl = length(slope); if (sl > 1.2) slope *= 1.2 / sl;
  float away = max(0.0, (p.z + 4.0) / max(0.2, -uSunDir.z)), rad = (0.7 + uSunSoft * away * 400.0) * uSunPx, lit = 0.0;
  for (int i = 0; i < 12; i++) { float fi = float(i), r = sqrt((fi + 0.5) / 12.0), a = fi * 2.39996323; vec2 o = vec2(cos(a), sin(a)) * r * rad; lit += step(q.z + dot(slope, o) - 0.0012, sunDepth(q.xy + o)); }
  return lit / 12.0 * smoothstep(0.0, 0.25, ndl);
}`;
