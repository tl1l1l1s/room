/* 브라우저에 저장된 모델은 신뢰할 수 없는 입력이다. 크기와 GLB 머리글을 먼저 확인하고,
   모델 속 외부 주소는 받지 않는다 (받으면 방문자의 IP가 그 주소의 주인에게 알려진다). */
import { LoadingManager } from 'three';

export const MAX_MODEL = 200 * 1024 * 1024;

/** blob:, data: 외의 주소는 빈 값으로 바꾼다 */
export const sealed = new LoadingManager();
sealed.setURLModifier(u => (/^(blob|data):/i.test(u) ? u : 'data:,'));

/** 'glTF', 버전 2, 적힌 길이와 첫 JSON 조각이 파일 안에 있는지 확인한다 */
export function isGlb(b: ArrayBuffer): boolean {
  if (b.byteLength < 20) return false;
  const v = new DataView(b), u = (i: number): number => v.getUint32(i, true);
  return u(0) === 0x46546c67 && u(4) === 2 && u(8) <= b.byteLength && u(16) === 0x4e4f534a && 20 + u(12) <= u(8);
}

export async function readModel(f: unknown): Promise<ArrayBuffer | null> {
  if (!(f instanceof Blob) || f.size > MAX_MODEL) return null;
  const b = await f.arrayBuffer();
  return isGlb(b) ? b : null;
}
