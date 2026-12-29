import * as THREE from 'three';
import { SHOW } from './shared';

/* 방 파일의 커피색은 셰이더에서 제곱되어 거의 검게 보이므로 꼭짓점 색을 갈색으로 바꾼다. null이면 바꾸지 않는다. */
const COFFEE: [number, number, number] | null = [0.5, 0.28, 0.16];
/** 빨대(0.5), 얼음과 유리(0.85 이상)를 제외하는 밝기 기준 */
const DARK = 0.3;

export function brownCoffee(): number {
  const s = SHOW.cup_americano; if (!s || !COFFEE) return 0;
  let n = 0;
  for (const m of s.meshes) {
    const A = m.geometry.attributes.aAlb as THREE.BufferAttribute | undefined; if (!A || m.material.transparent || m.geometry.userData.brewed) continue;
    for (let i = 0; i < A.count; i++) if (Math.max(A.getX(i), A.getY(i), A.getZ(i)) < DARK) { A.setXYZ(i, COFFEE[0], COFFEE[1], COFFEE[2]); n++; }
    m.geometry.userData.brewed = true; A.needsUpdate = true;
  }
  return n;
}
