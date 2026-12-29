/* an avatar file kept in IndexedDB by an earlier version is still read */
function idb(): Promise<IDBDatabase> {
  /* 사생활 보호 모드 등에서는 열기가 끝나지 않을 수 있어 3초 뒤에는 없는 것으로 본다 */
  return new Promise((res, rej) => {
    let done = false;
    const end = (f: () => void): void => { if (done) return; done = true; clearTimeout(timer); f(); };
    const timer = setTimeout(() => end(() => rej(new Error('storage did not answer'))), 3000);
    const r = indexedDB.open('room-avatar', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => { if (done) { try { r.result.close(); } catch {} } else end(() => res(r.result)); };
    r.onerror = () => end(() => rej(r.error)); r.onblocked = () => end(() => rej(new Error('storage is blocked')));
  });
}
export async function idbGet(key = 'avatar'): Promise<Blob | null> {
  const d = await idb();
  return new Promise((res, rej) => { const r = d.transaction('f').objectStore('f').get(key); r.onsuccess = () => res((r.result as Blob | undefined) ?? null); r.onerror = () => rej(r.error); });
}
