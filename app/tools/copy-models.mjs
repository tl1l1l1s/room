// 사용: npm run models [-- 폴더]  (폴더의 3D 파일을 public/으로 복사한다)
import fs from 'node:fs';
import path from 'node:path';
const from = path.resolve(process.argv[2] ?? '..');
fs.mkdirSync('public', { recursive: true });
for (const n of ['room.glb', 'room-plain.glb', 'extras.glb']) {
  const src = path.join(from, n);
  if (!fs.existsSync(src)) { console.error('없음: ' + src); process.exitCode = 1; continue; }
  fs.copyFileSync(src, path.join('public', n)); console.log('복사: ' + n);
}
