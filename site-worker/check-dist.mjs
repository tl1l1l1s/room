/* 배포 전에 본다: 비공개 파일이 공개 폴더에 섞이지 않았는지, 자리 표시가 남지 않았는지 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const dist = new URL('../app/dist/', import.meta.url), bad = [];
if (!existsSync(new URL('index.html', dist))) bad.push('app/dist가 없습니다. app에서 npm run build를 먼저 실행하세요');
else for (const f of readdirSync(dist, { recursive: true })) if (/\.vrm|\.vroid$|\.psd$|\.bin$|\.sqlite|\.env|\.dev\.vars|(^|[\\/])(private-)?character([\\/]|$)/i.test(f)) bad.push('공개 폴더에 비공개 파일: ' + f);
if (!existsSync(new URL('_headers',dist))) bad.push('Missing security headers');
if (readFileSync(new URL('wrangler.jsonc', import.meta.url), 'utf8').includes('REPLACE_WITH')) bad.push('wrangler.jsonc의 database_id를 채우지 않았습니다');
const local = JSON.parse(readFileSync(new URL('wrangler.jsonc', import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
const projectNames = (local.vars.PROJECTS ?? '').split(',').filter(Boolean);
for (const slug of projectNames) {
  if (!/^[a-z0-9-]+$/.test(slug) || !existsSync(new URL('projects/'+slug+'/index.html',dist))) bad.push('Missing static project page. Rebuild with WORKS_JSON.');
}
if (!existsSync(new URL('work/',dist)) || !readdirSync(new URL('work/',dist)).length) bad.push('Missing project media.');
for (const b of bad) console.error(b);
if (bad.length) process.exit(1);
