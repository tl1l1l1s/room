/* WORKS_JSON에 works.json 경로가 있으면 카드를 페이지에 넣고, 없으면 'null'을 준다 */
import { cleanWorks, NAME } from '../src/data/work-schema.ts';
import { writeFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';


function read() {
  const file = (process.env.WORKS_JSON || '').trim();
  if (!file) return null;
  const cards = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(cards)) throw new Error('WORKS_JSON: ' + file + ' is not a list of cards');
  const safe = cleanWorks(cards);
  if (safe.length !== cards.length) throw new Error('Invalid project card');
  return { file, cards: safe };
}

export function worksDefine() {
  const w = read();
  if (!w) return 'null';
  console.log('[works] ' + w.cards.length + ' cards built into the page from ' + w.file);
  return JSON.stringify(w.cards);
}

/** WORKS_JSON 빌드에서만 그림을 dist/work/로 복사한다. 그 밖에는 Worker가 R2에서 내보낸다 */
export function worksMedia() {
  let out = 'dist';
  return {
    name: 'works-media',
    apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const w = read();
      if (!w) return;
      writeFileSync(join(out, 'portfolio.json'), JSON.stringify(w.cards));
      const names = new Set();
      for (const c of w.cards) for (const s of [c && c.icon, c && c.image, ...((c && Array.isArray(c.images) ? c.images : []).map(i => (typeof i === 'string' ? i : i && i.src)))])
        if (typeof s === 'string' && NAME.test(s) && !s.includes('..')) names.add(s);
      if (!names.size) return;
      const root = dirname(resolve(w.file));
      const from = join(root, existsSync(join(root, 'img')) ? 'img' : 'media'), to = join(out, 'work');
      mkdirSync(to, { recursive: true });
      const missing = [];
      for (const n of names) { if (existsSync(join(from, n))) copyFileSync(join(from, n), join(to, n)); else missing.push(n); }
      if (missing.length) throw new Error('Missing project images: ' + missing.length);
      console.log('[works] ' + (names.size - missing.length) + ' pictures copied to ' + to + (missing.length ? '; NOT FOUND in ' + from + ': ' + missing.join(', ') : ''));
    }
  };
}
