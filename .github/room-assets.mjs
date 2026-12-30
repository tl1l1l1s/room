// Reuse the public build inputs without publishing source assets in Git.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cleanWorks, NAME } from '../app/src/data/work-schema.ts';

const origin = 'https://tl1l1l1s.com';
const write = (path, data) => writeFileSync(path, data, { flag: 'wx' });
async function download(url, headers = {}) {
  const res = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Error('Asset download failed: ' + res.status + ' ' + url);
  return Buffer.from(await res.arrayBuffer());
}

const hash = createHash('sha256');
for (const file of ['config.js','room.glb.pack','room-plain.glb.pack','extras.glb.pack','share-cat.jpg']) {
  const bytes = await download(origin + '/' + file);
  hash.update(file).update(bytes);
  write('app/public/' + file, bytes);
}

// The first release predates portfolio.json. Later edits live separately in R2.
const base = await fetch(origin + '/portfolio.json', { redirect: 'error' });
const raw = base.status === 404
  ? JSON.parse(await download('https://room-guestbook.aestlog-server.workers.dev/works', { Origin: origin }))
  : await base.json();
const cards = cleanWorks(raw);
const json = JSON.stringify(cards);
hash.update('portfolio.json').update(json);
write(process.env.WORKS_JSON, json);
const names = new Set(cards.flatMap(c => [c.icon, c.image, ...(c.images ?? []).map(i => i.src)])
  .filter(n => n && NAME.test(n) && !n.includes('..')));
mkdirSync('img');
for (const name of [...names].sort()) {
  const bytes = await download(origin + '/work/' + name);
  hash.update('work/' + name).update(bytes);
  write('img/' + name, bytes);
}
if (hash.digest('hex') !== '700af8a4fa13056bbb25f89799af05d26277f3d9415e539e28bf5b9be5f3c2c7') {
  throw Error('Review changes to the public media and base portfolio before deploying.');
}
const site = JSON.parse(readFileSync('app/site.example.json'));
write('app/site.json', JSON.stringify({ ...site, url: origin + '/', ogImage: 'share-cat.jpg' }));
