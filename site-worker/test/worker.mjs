// wrangler dev(workerd)에 실제 HTTP로 붙는다. test/worker.sh가 부른다
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const [mode, PORT, W] = process.argv.slice(2), ORIGIN = 'http://127.0.0.1:' + PORT, TOKEN = 'worker-test-token-0123456789abcdefgh', UA = 'Mozilla/5.0 Chrome/143.0 Safari/537.36';
let bad = 0; const ok = (name, c, info = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + name + (c ? '' : '  -> ' + info)); };
const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((y, n) => { const r = request({ host: '127.0.0.1', port: PORT, path, method, headers: { 'Sec-Fetch-Site': 'same-origin', 'User-Agent': UA, ...headers } }, res => { const p = []; res.on('data', c => p.push(c)); res.on('end', () => y({ status: res.statusCode, headers: res.headers, body: String(Buffer.concat(p)) })); }); r.on('error', n); r.end(body); });
const session = (h = {}) => call('/character/session', { method: 'POST', headers: { Origin: ORIGIN, 'X-Room': '08', ...h } }), cookie = r => ({ Cookie: r.headers['set-cookie'][0].split(';')[0] });
const hit = (b, h = {}) => call('/stats/hit', { method: 'POST', headers: { Origin: ORIGIN, ...h }, body: JSON.stringify(b) }).then(r => r.status), data = t => call('/stats/admin/data', { headers: { Authorization: 'Bearer ' + t } });
const counts = async () => { await new Promise(r => setTimeout(r, 400)); const o = {}; for (const r of JSON.parse((await data(TOKEN)).body).rows) o[r.metric + (r.key && ':' + r.key)] = (o[r.metric + (r.key && ':' + r.key)] ?? 0) + r.n; return o; };
const tally = a => a.reduce((o, x) => { o[x] = (o[x] ?? 0) + 1; return o; }, {}), sleep = ms => new Promise(r => setTimeout(r, ms));
const sql = q => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'room-stats', '--local', '--persist-to', join(W, 'state'), '-c', join(W, 'wrangler.jsonc'), '--json', '--command', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0];

if (mode === 'closed') {
  ok('비밀 값이 없으면 소유자 화면과 숫자 모두 503', (await call('/stats/admin')).status === 503 && (await data(TOKEN)).status === 503);
  ok('그래도 모델은 나감', (await call('/character/rig', { headers: cookie(await session()) })).status === 200);
}
if (mode === 'time') {                                       // 진짜 시간: 메모리의 세션이 쉬는 동안에도 남고 45초에 끝난다
  const h = cookie(await session()), t0 = Date.now(); await sleep(25_000); ok('25초 쉬었다가 받아도 200', (await call('/character/rig', { headers: h })).status === 200);
  await sleep(43_000 - (Date.now() - t0)); ok('43초에 200', (await call('/character/rig', { headers: h })).status === 200);
  await sleep(45_500 - (Date.now() - t0)); ok('45.5초에 403', (await call('/character/rig', { headers: h })).status === 403);
}
if (mode === 'rules') {
  ok('페이지와 프로젝트 주소 200', (await call('/')).body.includes('home') && (await call('/projects/sample-1/')).body.includes('sample-1'));
  const asset = await call('/assets/main-12345678.js');
  ok('정적 번들만 장기 캐시', asset.status === 200 && asset.headers['cache-control'] === 'public, max-age=31536000, immutable' && !(await call('/')).headers['cache-control']?.includes('immutable'));
  let r = await call('/projects/none/'); ok('없는 주소는 404와 404 페이지', r.status === 404 && r.body.includes('missing page'), r.status + ' ' + r.body);
  for (const p of ['/avatar.vrm', '/avatar.vrm.pack', '/rig.bin', '/private-character/rig.bin']) r = await call(p), ok(p + ' 404', r.status === 404, String(r.status));
  ok('세션 없이 403, 주소창에서 바로 403', (await call('/character/rig')).status === 403 && (await call('/character/rig', { headers: { 'Sec-Fetch-Site': 'none' } })).status === 403);
  ok('다른 출처의 세션 요청 403', (await session({ Origin: 'https://evil.test' })).status === 403);

  const s = await session(); ok('쿠키 45초, HttpOnly, SameSite=Strict', /^room08=[0-9a-f-]{36}; Path=\/character\/; Max-Age=45; HttpOnly; SameSite=Strict/.test(s.headers['set-cookie']?.[0]), String(s.headers['set-cookie']));
  r = await call('/character/mesh', { headers: cookie(s) }); ok('파일 200, no-store, 내용 같음', r.status === 200 && r.headers['cache-control'] === 'private, no-store' && r.body === 'mock-mesh\n', JSON.stringify(r));
  r = await call('/character/maps', { headers: cookie(s) }); ok('저장소에 파일이 없으면 503', r.status === 503, String(r.status));
  const rest = tally((await Promise.all(Array.from({ length: 30 }, () => call('/character/rig', { headers: cookie(s) })))).map(x => x.status)); ok('한 세션에 30개를 동시에: 남은 4번만 200', rest[200] === 4 && rest[403] === 26, JSON.stringify(rest));
  const many = await Promise.all(Array.from({ length: 60 }, () => session())), t = tally(many.map(x => x.status)); ok('세션을 60개 동시에: 이미 1번 썼으므로 23번만 204', t[204] === 23 && t[429] === 37, JSON.stringify(t));
  const good = many.filter(x => x.status === 204).slice(0, 5), files = tally((await Promise.all(good.flatMap(g => Array.from({ length: 8 }, () => call('/character/rig', { headers: cookie(g) }))))).map(x => x.status)); ok('세션 5개에 8개씩 동시에: 6개씩만 200', files[200] === 30 && files[403] === 10, JSON.stringify(files));
  let n = await counts(); ok('허용과 거절의 숫자가 답과 같음', n['model_ok:session'] === 24 && n['model_ok:file'] === 35 && n['model_no:used_up'] === 36 && n['model_no:rate'] === 37 && n['model_no:no_session'] === 1 && n['model_no:origin'] === 2 && n.model_err === 1, JSON.stringify(n));

  ok('방문, 방, 프로젝트 204', (await Promise.all([hit({ e: 'visit', source: 'github' }, { 'CF-IPCountry': 'DE' }), hit({ e: 'room' }), hit({ e: 'project', p: 'sample-1' })])).every(x => x === 204));
  ok('다른 출처 403, 모르는 프로젝트 400, 봇은 따로', await hit({ e: 'visit' }, { Origin: 'http://evil.test' }) === 403 && await hit({ e: 'project', p: 'x' }) === 400 && await hit({ e: 'visit' }, { 'User-Agent': 'Googlebot/2.1' }) === 204);
  const burst = tally(await Promise.all(Array.from({ length: 40 }, () => hit({ e: 'room' })))); ok('집계 40개를 동시에: 1분 30번 가운데 남은 25번만', burst[204] === 25 && burst[429] === 15, JSON.stringify(burst));
  n = await counts(); ok('방문 1, 방 26, 프로젝트 1, 봇 1', n.visit === 1 && n.room === 26 && n['project:sample-1'] === 1 && n.bot === 1, JSON.stringify(n));
  const who = sql("SELECT key, n FROM hourly WHERE metric = 'visit' AND key <> '' ORDER BY key").results, land = who[0]?.key; ok('유입, 국가, 기기는 따로 한 줄씩이고, 국가는 방문자가 보낸 헤더가 아니라 Worker의 cf에서 온다', who.length === 3 && /^country:([A-Z]{2}|unknown)$/.test(land) && land !== 'country:DE' && who[1].key === 'device:unknown' && who[2].key === 'source:github' && who.every(x => x.n === 1), JSON.stringify(who));

  const hour = Math.floor(Date.now() / 36e5); sql(`INSERT INTO hourly VALUES (${hour - 720}, 'visit', '', 9), (${hour - 719}, 'visit', '', 9)`);
  const c = await call('/cdn-cgi/local/scheduled'), left = sql('SELECT hour FROM hourly WHERE n = 9').results.map(x => hour - x.hour); ok('예약 삭제가 30일 지난 줄만 지움', c.status === 200 && left.join() === '719', c.status + ' ' + left);
  ok('틀린 비밀번호 401', (await data('wrong')).status === 401); const tries = tally((await Promise.all(Array.from({ length: 12 }, () => data('wrong')))).map(x => x.status)); ok('비밀번호를 12번 동시에: 남은 7번만 401', tries[401] === 7 && tries[429] === 5, JSON.stringify(tries));

  /* observability 폴더는 wrangler dev가 내 컴퓨터에만 남기는 개발용 추적이다. 운영에서는 설정으로 꺼 두었다 */
  const id = s.headers['set-cookie'][0].slice(7, 43), walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }), all = walk(join(W, 'state')).filter(f => !/[\\/]observability[\\/]/.test(f)), found = [];
  for (const f of all) { const b = readFileSync(f).toString('latin1'); for (const x of ['127.0.0.1', id, 'Mozilla', TOKEN]) if (b.includes(x)) found.push(f + ' ' + x); }
  ok('D1, R2, Durable Object의 파일 어디에도 IP, 세션 번호, User-Agent, 비밀번호가 없음 (' + all.length + '개)', all.length > 3 && !found.length, found.join());
}
process.exit(bad ? 1 : 0);
