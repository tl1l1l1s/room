// 08 모델 서버(app/tools/character-server.mjs)를 가짜 모델 파일로 띄우고 실제 HTTP로 확인한다
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 5298, ORIGIN = 'http://127.0.0.1:' + PORT, TOKEN = 'character-test-token-0123456789abcdef';
const SERVER = fileURLToPath(new URL('../../app/tools/character-server.mjs', import.meta.url));
let dir, proc;
/* fetch는 Host와 Sec-Fetch-Site를 마음대로 정하지 못해 http.request를 쓴다 */
const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const r = request({ host: '127.0.0.1', port: PORT, path, method, headers: { 'Sec-Fetch-Site': 'same-origin', ...headers } }, res => { const p = []; res.on('data', c => p.push(c)); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(p) })); });
  r.on('error', no); r.end(body);
});
const session = (h = {}) => call('/character/session', { method: 'POST', headers: { Origin: ORIGIN, 'X-Room': '08', ...h } });
const counts = async () => { const j = JSON.parse((await call('/stats/admin/data', { headers: { Authorization: 'Bearer ' + TOKEN } })).body), o = {}; for (const r of j.rows) o[r.metric + (r.key && ':' + r.key)] = (o[r.metric + (r.key && ':' + r.key)] ?? 0) + r.n; return o; };
async function start(env) {
  proc = spawn(process.execPath, ['-e', 'import(' + JSON.stringify(SERVER) + ').then(m => m.serve())'], { cwd: dir, env: { ...process.env, PORT: String(PORT), ROOM_ORIGIN: ORIGIN, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = ''; proc.stderr.on('data', d => { err += d; });
  await new Promise((ok, no) => { proc.stdout.on('data', d => { if (String(d).includes('ready')) ok(); }); proc.on('exit', c => no(new Error('server exit ' + c + ' ' + err))); });
}
const stop = () => new Promise(ok => { proc.removeAllListeners('exit'); proc.on('exit', ok); proc.kill(); });
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'room08-')); mkdirSync(join(dir, 'dist')); mkdirSync(join(dir, 'private-character'));
  writeFileSync(join(dir, 'dist/index.html'), 'page'); for (const k of ['rig', 'mesh', 'maps']) writeFileSync(join(dir, 'private-character', k + '.bin'), 'mock-' + k);
  await start({ STATS_ADMIN_TOKEN: TOKEN });
});
after(async () => { await stop(); rmSync(dir, { recursive: true, force: true }); });

test('허용: 세션 하나로 파일 셋, 여섯 번까지. 일곱 번째는 횟수 초과로 센다', async () => {
  const s = await session(); assert.equal(s.status, 204);
  const cookie = s.headers['set-cookie'][0]; assert.match(cookie, /^room08=[0-9a-f-]{36}; Path=\/character\/; Max-Age=45; HttpOnly; SameSite=Strict$/);
  const h = { Cookie: cookie.split(';')[0] }, got = [];
  for (const k of ['rig', 'mesh', 'maps', 'rig', 'mesh', 'maps', 'rig']) { const r = await call('/character/' + k, { headers: h }); got.push(r.status); if (r.status === 200) { assert.equal(String(r.body), 'mock-' + k); assert.equal(r.headers['cache-control'], 'private, no-store'); } }
  assert.deepEqual(got, [200, 200, 200, 200, 200, 200, 403]);
  const c = await counts(); assert.deepEqual([c['model_ok:session'], c['model_ok:file'], c['model_no:used_up']], [1, 6, 1]);
});

test('거절: 까닭마다 따로 센다', async () => {
  const base = await counts(), up = async k => ((await counts())[k] ?? 0) - (base[k] ?? 0);
  assert.equal((await call('/character/rig')).status, 403); assert.equal((await call('/character/rig', { headers: { Cookie: 'room08=00000000-0000-4000-8000-000000000000' } })).status, 403); assert.equal(await up('model_no:no_session'), 2);
  assert.equal((await call('/character/rig', { headers: { 'Sec-Fetch-Site': 'none' } })).status, 403); assert.equal((await call('/character/rig', { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.test' } })).status, 403);
  assert.equal((await session({ Origin: 'https://evil.test' })).status, 403); assert.equal((await call('/character/rig', { headers: { Host: 'evil.test' } })).status, 403); assert.equal(await up('model_no:origin'), 4);
  assert.equal((await session({ 'X-Room': '07' })).status, 403); assert.equal((await call('/character/secret')).status, 403); assert.equal(await up('model_no:other'), 2);
  let last; for (let i = 0; i < 30; i++) last = (await session()).status; assert.equal(last, 429); assert.ok(await up('model_no:rate') >= 5);
  for (const p of ['/avatar.vrm', '/avatar.vrm.pack', '/private-character/rig.bin', '/private-stats/stats.sqlite']) assert.equal((await call(p)).status, 404, p);
});

test('저장소 파일에 쿠키, 토큰, IP, 주소가 없다', async () => {
  const s = await call('/stats/hit', { method: 'POST', headers: { Origin: ORIGIN, 'User-Agent': 'Mozilla/5.0 Chrome/143.0 Safari/537.36', Cookie: 'room08=COOKIE-VALUE' }, body: '{"e":"visit"}' }); assert.equal(s.status, 204);
  assert.equal((await counts()).visit, 1);
  const file = readFileSync(join(dir, 'private-stats/stats.sqlite')).toString('latin1'); assert.ok(file.includes('no_session'));
  for (const x of ['127.0.0.1', 'COOKIE-VALUE', 'room08', TOKEN, 'Mozilla', 'evil.test', 'http']) assert.equal(file.includes(x), false, x);
  assert.equal((await call('/stats/admin/data')).status, 401);
});

test('껐다 켜도 이어서 세고, 토큰이 없으면 아무것도 세지 않고 주소도 없다', async () => {
  const before = await counts(); await stop(); await start({ STATS_ADMIN_TOKEN: TOKEN }); assert.deepEqual(await counts(), before);
  await stop(); await start({ STATS_ADMIN_TOKEN: '' });
  for (const p of ['/stats/admin', '/stats/admin/data', '/stats/hit']) assert.equal((await call(p)).status, 404, p);
  assert.equal((await session()).status, 204);
  await stop(); await start({ STATS_ADMIN_TOKEN: TOKEN }); assert.deepEqual(await counts(), before);
});
