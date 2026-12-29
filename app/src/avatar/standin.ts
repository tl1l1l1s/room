import * as THREE from 'three';
import { AV_ROT, SEAT } from '../core/constants';
import { reduce } from '../core/env';
import { scene } from '../core/stage';

const ramp = (() => { const t = new THREE.DataTexture(new Uint8Array([125, 195, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
/** 아바타는 무늬 값이 uGone보다 작은 화소를, 임시 아바타는 uShow 이상인 화소를 버려 둘이 같은 화소에 겹치지 않는다 */
export const STAND = { value: 1 };
const M = (c: string, o: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial => {
  const m = new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, ...o });
  m.onBeforeCompile = sh => {
    sh.uniforms.uShow = STAND;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uShow;\nvoid main() {\n  if ( uShow < 1.0 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) >= uShow ) discard;');
  };
  return m;
};
function ball(r: number, mat: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, p: THREE.Object3D): THREE.Mesh {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 6, 12), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true; p.add(m); return m;
}

export const standin = new THREE.Group(); standin.position.set(SEAT.x, 0, SEAT.z); standin.rotation.y = AV_ROT; scene.add(standin);
standin.visible = false;
const head = new THREE.Group();
const eyes: THREE.Mesh[] = [];
{
  const skin = M('#f1e6e4'), hair = M('#26262b'), top = M('#2e2d34'), skirt = M('#25242b'), dark = M('#2b2438'), tights = M('#322f3b'), scarf = M('#a8343f');
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 6, 16), top); torso.position.y = 1.75; torso.scale.z = 0.8; torso.castShadow = true; standin.add(torso);
  [-1, 1].forEach(s => {
    limb(V(s * 0.18, 1.22, 0), V(s * 0.2, 1.22, 0.78), 0.13, skirt, standin);
    limb(V(s * 0.2, 1.22, 0.8), V(s * 0.2, 0.24, 0.85), 0.1, tights, standin);
    limb(V(0, 2.08, 0.3), V(s * 0.07, 1.74, 0.33), 0.045, scarf, standin);
    limb(V(s * 0.38, 2.15, 0.02), V(s * 0.44, 1.66, 0.1), 0.085, top, standin);
    limb(V(s * 0.44, 1.66, 0.1), V(s * 0.17, 1.44, 0.42), 0.075, top, standin);
    ball(0.08, skin, s * 0.16, 1.42, 0.46, standin);
  });
  head.position.y = 2.82; standin.add(head);
  ball(0.46, skin, 0, 0, 0, head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), hair); cap.position.y = 0.03; cap.castShadow = true; head.add(cap);
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.25, 28, 1, true, Math.PI / 2 - 0.25, Math.PI + 0.5), M('#26262b', { side: THREE.DoubleSide }));
  back.position.y = -0.5; back.castShadow = true; head.add(back);
  [-1, 1].forEach(s => {
    const e = ball(0.075, dark, s * 0.17, -0.06, 0.41, head); e.scale.set(0.9, 1.35, 0.6); eyes.push(e);
    ball(0.025, M('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), s * 0.17 + 0.025, -0.02, 0.46, head);
    const b = ball(0.06, M('#ff9e9e', { transparent: true, opacity: 0.6 }), s * 0.28, -0.17, 0.36, head); b.scale.set(1.2, 0.6, 0.4);
  });
  const mouth = ball(0.03, M('#c25b5b'), 0, -0.24, 0.43, head); mouth.scale.set(1.4, 0.6, 0.5);
}
export function idleStandin(t: number): void {
  if (reduce) return;
  head.rotation.z = Math.sin(t * 0.7) * 0.06;
  const bl = (t % 4) < 0.12 ? 0.15 : 1; for (const e of eyes) e.scale.y = 1.35 * bl;
}
