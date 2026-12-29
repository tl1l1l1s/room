import * as THREE from 'three';
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';

/* 치마가 골반 뼈에 붙은 모델은 앉으면 치마가 방석 속으로 떨어진다. 허벅지를 따라가게 가중치와 모양을 고친다.
   재질 이름(pleat, skirt)으로 찾고, 없으면 바꾸지 않는다. */
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NAME = /pleat|skirt/i;
const TUBE = 1.12, KEEP = 0.06;
const TAPER = 0.47;
const LONG = 1.12;
const UNDER = 0.85;
const SAG = 0.6;

export function seatSkirt(v: VRM): number {
  const H = v.humanoid; if (!H) return 0;
  const raw = (n: string): THREE.Object3D | null => H.getRawBoneNode(n as VRMHumanBoneName);
  const hips = raw('hips'), uL = raw('leftUpperLeg'), uR = raw('rightUpperLeg'), kL = raw('leftLowerLeg'), kR = raw('rightLowerLeg');
  if (!hips || !uL || !uR || !kL || !kR) return 0;
  let done = 0;
  v.scene.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || !m.skeleton) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(x => NAME.test(x.name))) return;
    const g = m.geometry, pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const bones = m.skeleton.bones, iH = bones.indexOf(hips as THREE.Bone), iL = bones.indexOf(uL as THREE.Bone), iR = bones.indexOf(uR as THREE.Bone), ikL = bones.indexOf(kL as THREE.Bone), ikR = bones.indexOf(kR as THREE.Bone);
    if (!pos || !si || !sw || iH < 0 || iL < 0 || iR < 0 || ikL < 0 || ikR < 0 || g.userData.seated) return;
    const rest = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(m.skeleton.boneInverses[i]).invert());
    const hL = rest(iL), hR = rest(iR), mid = hL.clone().add(hR).multiplyScalar(0.5), knee = rest(ikL).add(rest(ikR)).multiplyScalar(0.5);
    const down = knee.clone().sub(mid), thigh = down.length(); down.normalize();
    const lat = hL.clone().sub(hR), w = lat.length() / 2; lat.normalize();
    const fwd = new THREE.Vector3().crossVectors(down, lat).normalize();
    if (thigh < 1e-4 || w < 1e-4) return;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).sub(mid);
      const u = p.dot(lat), h = p.dot(down), f = p.dot(fwd);
      const t = smooth(-0.03 * thigh, 0.15 * thigh, h); if (t <= 0) continue;
      const hh = h > 0 ? h * (1 + (LONG - 1) * t) : h, rt = w * (TUBE - TAPER * Math.min(1, Math.max(0, hh / thigh)));
      const c = Math.min(w, Math.max(-w, u)), ru = u - c, rho = Math.hypot(ru, f);
      const k = rho > rt ? 1 + ((rt + (rho - rt) * KEEP) / rho - 1) * t : 1;
      const kf = k * (1 + (UNDER - 1) * t * smooth(0.2 * w, -0.4 * w, f));
      const cu = Math.cos(Math.PI * c / (2 * w)), sag = f > 0 ? SAG * rt * t * smooth(0.15, 0.8, hh / thigh) * cu * cu * cu * cu * smooth(0, 0.3 * rt, f * k) : 0;
      p.copy(mid).addScaledVector(lat, c + ru * k).addScaledVector(down, hh).addScaledVector(fwd, f * kf - sag).applyMatrix4(m.bindMatrixInverse);
      pos.setXYZ(i, p.x, p.y, p.z);
      const sL = smooth(-0.6 * w, 0.6 * w, u);
      si.setXYZW(i, iH, iL, iR, 0); sw.setXYZW(i, 1 - t, t * sL, t * (1 - sL), 0);
    }
    pos.needsUpdate = true; si.needsUpdate = true; sw.needsUpdate = true; g.userData.seated = true;
    g.computeBoundingSphere();
    done++;
  });
  return done;
}
