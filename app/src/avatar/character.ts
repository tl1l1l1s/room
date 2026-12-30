import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HttpError, within, fetchBytes, modelBytes, timed } from '../core/net';

export async function loadCharacter(loader: GLTFLoader) {
  const base = new URL('./character/', document.baseURI);
  const session = await timed(10000, signal => fetch(new URL('session', base), {
    method: 'POST', referrerPolicy: 'same-origin', headers: { 'X-Room': '08' }, cache: 'no-store', signal
  }));
  if (!session.ok) throw new HttpError(session.status);
  const read = async (part: string) => {
    const data = await fetchBytes(new Request(new URL(part, base), { mode: 'same-origin', headers: { 'X-Room': '08' } }));
    return modelBytes('character.pack', data);
  };
  const [rig, mesh, maps] = await Promise.all(['rig','mesh','maps'].map(read));
  const scene = JSON.parse(new TextDecoder().decode(rig));
  if (scene.buffers[0].byteLength !== mesh.byteLength || scene.buffers[2].byteLength !== maps.byteLength ||
    [...scene.images, ...scene.buffers].some(item => item.uri != null)) throw new Error('Invalid character');
  const urls: string[] = [];
  try {
    for (const [i, data] of [[0, mesh], [2, maps]] as const) {
      const url = URL.createObjectURL(new Blob([data]));
      urls.push(url);
      scene.buffers[i].uri = url;
    }
    return await within(loader.parseAsync(JSON.stringify(scene), ''), 30000);
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}
