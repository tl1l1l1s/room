/* 실제 브라우저 확인. 실제 모델로 띄운 방에서 집계를 본다.
   준비: app에서 private-character를 만들고 npm run build
   사용: app 폴더에서  node ../stats/test/browser.mjs [화면을 저장할 폴더] [count,admin,idle,type,sleep]
   Cloudflare Worker(site-worker, 로컬)로 보려면  SERVER=worker
   브라우저: app에 설치된 @playwright/test를 쓴다. 다른 크롬을 쓰려면 CHROME_PATH */
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const app = process.cwd(), out = process.argv[2] ? resolve(process.argv[2]) : '', TOKEN = 'browser-test-token-0123456789abcdefgh';
const { chromium } = createRequire(join(app, 'package.json'))('@playwright/test');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], FLAT = ['--disable-3d-apis'];
let bad = 0;

async function startNode(dir, port, origin) {
  const p = spawn(process.execPath, ['--no-warnings', '--input-type=module', '-e', `import { serve } from ${JSON.stringify(pathToFileURL(join(app, 'tools/character-server.mjs')).href)}; serve();`], { cwd: dir, env: { ...process.env, PORT: String(port), ROOM_ORIGIN: origin, STATS_ADMIN_TOKEN: TOKEN }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((y, n) => { p.stdout.on('data', y); p.on('exit', n); }); return p;
}
async function startWorker(dir, port, origin) {
  const site = resolve(app, '../site-worker'), bin = join(site, 'node_modules/wrangler/bin/wrangler.js'), cfg = join(dir, 'wrangler.jsonc'), state = ['--persist-to', join(dir, 'state'), '-c', cfg], env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  writeFileSync(cfg, readFileSync(join(site, 'wrangler.jsonc'), 'utf8').replace('src/worker.ts', join(site, 'src/worker.ts')).replace('../app/dist', join(dir, 'dist')).replace('../stats/migrations', resolve(app, '../stats/migrations')).replace('REPLACE_WITH_D1_DATABASE_ID', '00000000-0000-0000-0000-000000000000'));
  writeFileSync(join(dir, '.dev.vars'), 'ADMIN_TOKEN=' + TOKEN + '\n');
  const run = (...a) => execFileSync(process.execPath, [bin, ...a, '--local', ...state], { env, stdio: 'ignore' });
  run('d1', 'migrations', 'apply', 'room-stats'); for (const k of ['rig', 'mesh', 'maps']) run('r2', 'object', 'put', `room-character/${k}.bin`, '--file', join(app, 'private-character', k + '.bin'));
  const p = spawn(process.execPath, [bin, 'dev', '--ip', '127.0.0.1', '--port', String(port), ...state], { env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { await fetch(origin); return p; } catch { await new Promise(r => setTimeout(r, 300)); } } throw new Error('worker did not start');
}
/** 묶음마다 서버와 저장소를 따로 띄운다. dist는 건드리지 않고 임시 사본에만 statsApi를 켠다 */
async function part(name, port, args, run) {
  const origin = 'http://127.0.0.1:' + port, dir = mkdtempSync(join(tmpdir(), 'room-stats-')), lines = [];
  const ok = (what, c, info = '') => { if (!c) bad++; lines.push((c ? '  ok   ' : '  FAIL ') + what + (c ? '' : '  -> ' + info)); };
  cpSync(join(app, 'dist'), join(dir, 'dist'), { recursive: true }); symlinkSync(join(app, 'private-character'), join(dir, 'private-character'));
  const cfg = join(dir, 'dist/config.js'); writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/statsApi: '[^']*'/, "statsApi: '/stats'"));
  const server = await (process.env.SERVER === 'worker' ? startWorker : startNode)(dir, port, origin);
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', ...args] });
  /* 관리자 조회에는 1분 10번 제한이 있다 */
  const counts = async () => { const r = await fetch(origin + '/stats/admin/data', { headers: { Authorization: 'Bearer ' + TOKEN } }), o = {}; for (const x of (await r.json()).rows) { const k = x.metric + (x.key && ':' + x.key); o[k] = (o[k] ?? 0) + x.n; } return o; };
  const until = async f => { let n; for (let i = 0; i < 4; i++) { n = await counts(); if (f(n)) break; await new Promise(r => setTimeout(r, 1500)); } return n; };
  const context = async (o = {}) => { const c = await b.newContext({ userAgent: UA, locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 900, height: 1000 }, ...o }); c.setDefaultTimeout(60e3); await c.route(u => u.origin !== origin && u.protocol.startsWith('http'), r => r.abort()); return c; };
  const shot = async (p, file, o = {}) => { if (out) { mkdirSync(out, { recursive: true }); await p.screenshot({ path: join(out, file + '.png'), timeout: 60e3, ...o }); } };
  const stopAll = () => { server.kill(); process.exit(1); }; process.once('SIGTERM', stopAll);
  try { await run({ origin, ok, counts, until, context, shot }); } catch (e) { ok('끝까지 돎', false, String(e)); }
  await b.close(); process.off('SIGTERM', stopAll); server.removeAllListeners('exit'); server.kill(); rmSync(dir, { recursive: true, force: true });
  console.log('[' + name + ']\n' + lines.join('\n'));
}
const covered = p => p.waitForFunction(() => { const b = document.querySelector('#boot'); return !b || b.classList.contains('out') || getComputedStyle(b).display === 'none'; }, undefined, { polling: 250 });
const folder = p => p.waitForSelector('#port-finder[data-view=folder]');

/* 실제 모델을 그린다. 소프트웨어 GL에서는 느리다 */
const room = (act, port) => part('방: ' + act, port, GL, async ({ origin, ok, until, context, shot }) => {
  const models = [], errors = [], c = await context({ viewport: { width: 560, height: 700 } }), p = await c.newPage();
  c.on('response', r => { if (r.url().includes('/character/')) models.push(r.url().split('/').pop() + ' ' + r.status()); }); p.on('pageerror', e => errors.push(String(e)));
  await p.goto(origin + '/?time=day&weather=clear&act=' + act); await covered(p); await p.waitForTimeout(3000);
  const load = await p.locator('#load').textContent(); ok('방과 아바타가 뜸 (대신 쓰는 아바타 안내 없음)', !/stand-in|Could not/.test(load), load); await shot(p, 'room-' + act);
  ok('모델 요청 넷이 모두 허용됨', models.slice().sort().join() === 'maps 200,mesh 200,rig 200,session 204', models.join());
  let n = await until(x => x.room); ok('방문 1, 방 진입 1, 세션 발급 1, 파일 3', n.visit === 1 && n.room === 1 && n['model_ok:session'] === 1 && n['model_ok:file'] === 3, JSON.stringify(n));
  ok('방에서 안내 링크 제외', await p.locator('#note').count() === 0);
  if (act === 'idle') { await p.reload(); await covered(p); await p.waitForTimeout(3000); n = await until(x => x['model_ok:file'] === 6); ok('새로고침: 방문과 방은 그대로, 파일만 3 늘어남', n.visit === 1 && n.room === 1 && n['model_ok:file'] === 6, JSON.stringify(n)); }
  ok('페이지 오류 없음', errors.length === 0, errors.join(' | '));
});
const count = () => part('방문과 프로젝트 (WebGL 없는 브라우저)', 5401, FLAT, async ({ origin, ok, counts, context, shot }) => {
  const sent = [], c = await context(), p = await c.newPage(); c.on('request', r => { if (r.url().endsWith('/stats/hit')) sent.push(r); });
  await p.goto(origin + '/projects/sample-1/'); await folder(p); await p.reload(); await folder(p); await p.goto(origin + '/projects/sample-3/'); await folder(p);
  await p.goto(origin + '/projects/#project-not-a-project'); await p.reload(); await p.waitForTimeout(1500);
  let n = await counts(); ok('새로고침해도 방문과 프로젝트는 한 번, 없는 프로젝트와 방 진입은 안 셈', JSON.stringify(n) === '{"project:sample-1":1,"project:sample-3":1,"visit":1}', JSON.stringify(n));
  const bodies = sent.map(r => r.postData()).join(), heads = await Promise.all(sent.map(r => r.allHeaders()));
  ok('유입 분류와 공개 프로젝트 이름만 전송', bodies === '{"e":"visit","source":"direct"},{"e":"project","p":"sample-1"},{"e":"project","p":"sample-3"}', bodies);
  ok('쿠키와 이전 주소를 보내지 않음', heads.every(h => !h.cookie && !h.referer)); ok('통계가 만든 쿠키 없음', (await c.cookies()).every(k => k.name === 'room08'));
  ok('주소창으로 모델을 열면 403', (await p.goto(origin + '/character/rig')).status() === 403);
  const q = await c.newPage(); await q.goto(origin + '/projects/'); await q.waitForSelector('#cards'); await q.waitForTimeout(300);
  n = await counts(); ok('새 탭은 새 방문, 직접 연 모델은 거절', n.visit === 2 && n['model_no:origin'] === 1, JSON.stringify(n));
  const contact = q.locator('.mb[data-menu=contact]');
  if (await contact.count()) {
    await contact.click();
    ok('연락처 메뉴에서 통계 안내 제외', await q.locator('.mi', { hasText: /Visitor Statistics|방문 통계 안내/ }).count() === 0);
  }
  await q.evaluate(() => { const v = JSON.parse(sessionStorage.getItem('room.visit.v1')); v.at -= 31 * 60e3; sessionStorage.setItem('room.visit.v1', JSON.stringify(v)); }); await q.reload(); await q.waitForTimeout(500);
  n = await counts(); ok('30분 넘게 쉰 뒤에는 새 방문', n.visit === 3, JSON.stringify(n));
  await q.goto(origin + '/privacy.html'); await shot(q, 'notice', { fullPage: true }); const before = sent.length; await q.locator('[data-toggle=ko]').click(); ok('안내 페이지에서 빼기', /세지 않습니다/.test(await q.locator('[data-state=ko]').textContent()));
  const r = await c.newPage(); await r.goto(origin + '/projects/sample-4/'); await folder(r); await r.waitForTimeout(500); ok('뺀 브라우저는 보내지 않음', sent.length === before, String(sent.length - before));
  const g = await context(), gp = await g.newPage(); let gpc = 0; g.on('request', x => { if (x.url().endsWith('/hit')) gpc++; }); await gp.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })); await gp.goto(origin + '/projects/sample-4/'); await folder(gp); await gp.waitForTimeout(500); ok('추적 거부 설정(GPC)이면 보내지 않음', gpc === 0);
});
const admin = () => part('소유자 화면', 5402, FLAT, async ({ origin, ok, context, shot }) => {
  const v = await context(), vp = await v.newPage(); await vp.goto(origin + '/projects/sample-1/'); await folder(vp); await vp.goto(origin + '/character/rig');
  const a = await context(), s = await a.newPage(), blocked = []; s.on('console', m => { if (/Content Security|Refused/i.test(m.text())) blocked.push(m.text()); });
  await s.goto(origin + '/stats/admin'); await s.fill('#t', 'wrong-password'); await s.click('#f button'); await s.waitForFunction(() => document.querySelector('#msg').textContent);
  ok('틀린 비밀번호는 안내만', await s.locator('#msg').textContent() === '비밀번호가 맞지 않습니다.' && await s.locator('#app').isHidden());
  await s.fill('#t', TOKEN); await s.click('#f button'); await s.waitForSelector('#app:not([hidden])'); const tiles = (await s.locator('.tile').allTextContents()).join();
  ok('화면의 숫자가 저장된 숫자와 같음', tiles === '방문 세션1,방 진입0,상세 열람1', tiles);
  const cells = async id => (await s.locator('#' + id + ' td').allTextContents()).join(); ok('유입, 국가, 기기를 따로 보여 줌', await cells('source') === '직접 또는 미상,1,100.0%' && await cells('device') === '컴퓨터,1,100.0%' && /,1,100\.0%$/.test(await cells('country')), [await cells('source'), await cells('device'), await cells('country')].join(' | '));
  ok('모델 거절은 접힌 칸에', await s.locator('#model').isHidden() && /다른 출처나 주소창에서 바로 요청/.test(await s.locator('#model').textContent())); await shot(s, 'admin-real');
  ok('저장 공간과 쿠키에 비밀번호가 없음', await s.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length) === 0);
  await s.reload(); ok('새로고침하면 다시 물음', await s.locator('#login').isVisible() && await s.locator('#app').isHidden()); ok('CSP에 막힌 것 없음', blocked.length === 0, blocked.join(' | '));
});
const parts = { count, admin, idle: () => room('idle', 5403), type: () => room('type', 5404), sleep: () => room('sleep', 5405) }, want = process.argv[3]?.split(',') ?? Object.keys(parts);
for (const k of want) await parts[k]();
console.log(bad ? 'SOME FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
