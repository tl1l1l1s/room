/* 로딩 중의 긴 계산을 나누어, 로딩 그림이 사이사이 그려지게 한다. */

/** 한 번에 이어서 계산하는 시간(ms). 60Hz 화면의 한 프레임(16.7ms)에서 그림을 그릴 몫을 남긴 값이다 */
const SLICE = 11;
let from = 0, gap: Promise<void> | null = null;

/** 다음 프레임이 그려진 뒤에 끝난다. 가려진 탭에는 프레임이 오지 않으므로 시간으로도 끝낸다 */
function painted(): Promise<void> {
  return gap ??= new Promise<void>(ok => {
    let done = false;                                       // 프레임과 시간 중 늦게 온 쪽이 다음 차례의 기다림을 건드리지 않게 한다
    const go = (): void => { if (done) return; done = true; clearTimeout(late); gap = null; from = performance.now(); ok(); };
    const late = setTimeout(go, 100);
    requestAnimationFrame(() => { setTimeout(go, 0); });
  });
}
/** 이번 프레임의 몫을 다 썼으면 다음 프레임까지 쉰다. 여러 곳에서 불러도 몫은 하나를 나눠 쓴다 */
export async function rest(): Promise<void> {
  while (!document.hidden && performance.now() - from > SLICE) await painted();
}

/** GLTFLoader가 압축을 풀 때마다 쉴 틈을 준다. 푸는 방법과 결과는 같다 */
export function restingDecoder<T extends { ready: Promise<void>; decodeGltfBuffer: (target: Uint8Array, count: number, size: number, source: Uint8Array, mode: string, filter?: string) => void }>(d: T): T {
  return { ...d, decodeGltfBufferAsync: async (count: number, size: number, source: Uint8Array, mode: string, filter?: string): Promise<Uint8Array> => {
    await d.ready; await rest();
    const out = new Uint8Array(count * size); d.decodeGltfBuffer(out, count, size, source, mode, filter); return out;
  } };
}
