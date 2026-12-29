// 사용: node --test test/*.test.mjs  (Node 22.18 이상, 설치 없음). 값은 모두 모의 데이터다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handle } from '../src/handler.ts';
import { countModel, hourCap, hourOf, keepDays, purge, HOUR_MS } from '../src/core.ts';
import { memoryLimiter, openDb } from '../node/node.ts';

const text = f => readFileSync(new URL(f, import.meta.url), 'utf8'), SQL = text('../migrations/0001_init.sql');
const SITE = 'https://site.test', TOKEN = 'unit-admin-token-0123456789abcdefghij', NOW = Date.UTC(2026, 11, 28, 13, 5);
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
function setup(over = {}) {
  const db = openDb(':memory:', SQL), env = { DB: db, ALLOWED_ORIGINS: SITE + ', http://localhost:5173', PROJECTS: 'sample-1,sample-2', KEEP_DAYS: '30', HOUR_CAP: '250', ADMIN_TOKEN: TOKEN, ...over };
  const call = (path, init = {}, now = NOW) => handle(new Request('https://stats.test' + path, init), env, { now });
  const hit = (b, h = {}, now = NOW) => { const headers = { Origin: SITE, 'User-Agent': CHROME, 'CF-Connecting-IP': '203.0.113.7', ...h }; for (const k in headers) if (headers[k] === null) delete headers[k]; return call('/hit', { method: 'POST', headers, body: typeof b === 'string' ? b : JSON.stringify(b) }, now).then(r => r.status); };
  const data = (token = TOKEN, now = NOW) => call('/admin/data', { headers: token === null ? {} : { Authorization: 'Bearer ' + token } }, now);
  const rows = () => db.raw.prepare('SELECT * FROM hourly ORDER BY hour, metric, key').all().map(r => ({ ...r }));
  const n = (m, k = '') => db.raw.prepare('SELECT coalesce(sum(n), 0) AS n FROM hourly WHERE metric = ? AND key = ?').get(m, k).n;
  return { db, env, call, hit, data, rows, n };
}

test('방문, 방 진입, 프로젝트를 따로 세고 저장소에는 시간별 숫자만 있다', async () => {
  const s = setup();
  for (const b of [{ e: 'visit' }, { e: 'visit' }, { e: 'room' }, { e: 'project', p: 'sample-1' }]) assert.equal(await s.hit(b, { Cookie: 'room08=COOKIE-SECRET', Referer: SITE + '/projects/x?q=REF-SECRET' }), 204);
  const hour = hourOf(NOW);
  assert.deepEqual(s.rows(), [{ hour, metric: 'project', key: 'sample-1', n: 1 }, { hour, metric: 'room', key: '', n: 1 }, { hour, metric: 'visit', key: '', n: 2 }]);
  const tables = s.db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name), cols = s.db.raw.prepare('PRAGMA table_info(hourly)').all().map(r => r.name);
  assert.deepEqual(tables, ['hourly']); assert.deepEqual(cols, ['hour', 'metric', 'key', 'n']);
  const dump = JSON.stringify(s.rows()); for (const x of ['203.0.113', 'Mozilla', 'SECRET', 'site.test']) assert.equal(dump.includes(x), false, x);
});

test('시간이 바뀌면 다른 줄에 센다', async () => {
  const s = setup(); await s.hit({ e: 'visit' }, {}, NOW); await s.hit({ e: 'visit' }, {}, NOW + HOUR_MS);
  assert.deepEqual(s.rows().map(r => [r.hour - hourOf(NOW), r.n]), [[0, 1], [1, 1]]);
});

test('집계 거절: 출처, 메서드, 크기, 모양, 모르는 프로젝트, 덧붙인 값', async () => {
  const s = setup();
  for (const o of [null, 'null', 'https://evil.test', 'https://site.test.evil.test', 'http://site.test', SITE + '/']) assert.equal(await s.hit({ e: 'visit' }, { Origin: o }), 403, String(o));
  for (const m of ['GET', 'PUT', 'DELETE', 'OPTIONS']) assert.equal((await s.call('/hit', { method: m, headers: { Origin: SITE } })).status, 405, m);
  assert.equal(await s.hit('{"e":"visit","x":"' + 'a'.repeat(200) + '"}'), 413);
  for (const b of ['', 'null', '[]', '{', '"visit"', '{"e":"model_ok"}', '{"e":"bot"}', { e: 'visit', sid: 'abc' }, { e: 'room', p: 'sample-1' }, { e: 'project' }, { e: 'project', p: 'my@mail.test' }, { e: 'project', p: 'SAMPLE-1' }, { e: 'project', p: ['sample-1'] }, { e: 'project', p: "sample-1' OR 1" }]) assert.equal(await s.hit(b), 400, JSON.stringify(b));
  assert.deepEqual(s.rows(), []);
});

test('추적 거부 신호는 세지 않고, 스스로 밝힌 봇은 봇으로만 센다', async () => {
  const s = setup();
  assert.equal(await s.hit({ e: 'visit' }, { 'Sec-GPC': '1' }), 204); assert.equal(await s.hit({ e: 'visit' }, { DNT: '1' }), 204); assert.deepEqual(s.rows(), []);
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'curl/8.5.0', 'Mozilla/5.0 HeadlessChrome/143.0', null]) { assert.equal(await s.hit({ e: 'visit' }, { 'User-Agent': ua }), 204); await s.hit({ e: 'room' }, { 'User-Agent': ua }); }
  assert.equal(s.n('visit'), 0); assert.equal(s.n('room'), 0); assert.equal(s.n('bot'), 4);
  for (const ua of [CHROME, 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0']) await s.hit({ e: 'visit' }, { 'User-Agent': ua });
  assert.equal(s.n('visit'), 3);
});

test('횟수 제한: 같은 IP와 같은 IPv6 묶음, 한 시간 상한', async () => {
  let s = setup({ HIT_LIMITER: memoryLimiter(2) }); const as = ip => s.hit({ e: 'visit' }, { 'CF-Connecting-IP': ip });
  assert.deepEqual([await as('198.51.100.1'), await as('198.51.100.1'), await as('198.51.100.1'), await as('198.51.100.2')], [204, 204, 429, 204]);
  assert.deepEqual([await as('::ffff:198.51.100.1'), await as('198.51.100.2'), await as('198.51.100.2')], [429, 204, 429]);
  assert.deepEqual([await as('2001:db8:1:2::1'), await as('2001:db8:1:2:a::9'), await as('2001:db8:1:2:b:c:d:e'), await as('2001:db8:1:3::1')], [204, 204, 429, 204]);
  s = setup({ HOUR_CAP: '3' }); for (let i = 0; i < 6; i++) assert.equal(await s.hit({ e: 'visit' }), 204);
  assert.equal(s.n('visit'), 3);
});

test('한꺼번에 와도 빠지거나 겹치지 않는다', async () => {
  const s = setup(); await Promise.all(Array.from({ length: 200 }, () => s.hit({ e: 'visit' }))); assert.equal(s.n('visit'), 200);
});

test('관리자: 비밀번호가 없거나 틀리면 숫자를 주지 않는다', async () => {
  const s = setup(); await s.hit({ e: 'visit' });
  for (const t of [null, '', 'x', TOKEN.slice(0, -1), TOKEN + 'x', TOKEN.toUpperCase()]) { const r = await s.data(t); assert.equal(r.status, 401, String(t)); assert.deepEqual(await r.json(), { error: 'unauthorized' }); }
  for (const h of [{ Authorization: TOKEN }, { Authorization: 'Basic ' + btoa('a:' + TOKEN) }, { Cookie: 'token=' + TOKEN }]) assert.equal((await s.call('/admin/data', { headers: h })).status, 401);
  assert.equal((await s.call('/admin/data?token=' + TOKEN)).status, 401);
  const r = await s.data(), j = await r.json(); assert.equal(r.status, 200); assert.equal(j.keep, 30); assert.deepEqual(j.rows, [{ hour: hourOf(NOW), metric: 'visit', key: '', n: 1 }]);
  assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('access-control-allow-origin'), null);
  for (const m of ['POST', 'DELETE']) for (const p of ['/admin', '/admin/data']) assert.equal((await s.call(p, { method: m, headers: { Authorization: 'Bearer ' + TOKEN } })).status, 405);
  for (const p of ['/', '/admin/', '/admin/export', '/stats', '/hit/']) assert.equal((await s.call(p, { headers: { Authorization: 'Bearer ' + TOKEN } })).status, 404, p);
});

test('관리자: 비밀번호를 정하지 않았거나 짧으면 열리지 않고, 잦은 시도는 막는다', async () => {
  for (const t of [undefined, '', 'short-token']) for (const p of ['/admin', '/admin/data']) assert.equal((await setup({ ADMIN_TOKEN: t }).call(p, { headers: { Authorization: 'Bearer ' + t } })).status, 503);
  const s = setup({ ADMIN_LIMITER: memoryLimiter(10) }), got = []; for (let i = 0; i < 11; i++) got.push((await s.data('wrong')).status);
  assert.deepEqual([got.slice(0, 10).every(c => c === 401), got[10], (await s.data()).status], [true, 429, 429]);
});

test('관리자 화면의 틀에는 숫자가 없고, 바깥 자원과 틀 안 표시를 막는다', async () => {
  /* 공개 프로젝트의 표시 이름은 화면 코드에 들어 있다. 저장된 자료가 섞이지 않는지는 화면 코드가 모르는 이름으로 본다 */
  const s = setup({ PROJECTS: 'sample-1,unlisted-work' }); await s.hit({ e: 'project', p: 'unlisted-work' }); assert.equal(s.n('project', 'unlisted-work'), 1); const r = await s.call('/admin'), h = await r.text(), csp = r.headers.get('content-security-policy');
  assert.equal(r.status, 200); assert.equal(h.includes('unlisted-work'), false); assert.equal(h.includes(TOKEN), false); assert.equal(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(h), false);
  for (const x of ["default-src 'none'", "frame-ancestors 'none'", "form-action 'none'", "connect-src 'self'"]) assert.ok(csp.includes(x), x);
  assert.equal(csp.includes('unsafe'), false); assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(/ on\w+="| style="/.test(h), false);                                    // CSP가 막는 인라인 속성이 없어야 한다
});

test('보관 기간: 30일이 지난 줄은 지워지고, 그 전에도 보이지 않는다', async () => {
  const s = setup(), put = (ago, k = '') => s.db.raw.prepare("INSERT INTO hourly VALUES (?, 'visit', ?, 5)").run(hourOf(NOW) - ago, k);
  put(0); put(30 * 24 - 1); put(30 * 24); put(400 * 24);
  await purge(s.db, NOW, 30); assert.deepEqual(s.rows().map(r => hourOf(NOW) - r.hour), [30 * 24 - 1, 0]);
  put(30 * 24); assert.equal((await (await s.data()).json()).rows.length, 2); assert.equal(s.rows().length, 2);      // 관리자가 열 때도 지운다
  put(30 * 24); await s.hit({ e: 'visit' }); await new Promise(r => setTimeout(r, 5)); assert.equal(s.rows().length, 2);     // 방문이 있을 때도 지운다
  const old = hourOf(Date.now()) - 31 * 24; s.db.raw.prepare("INSERT INTO hourly VALUES (?, 'room', '', 1)").run(old); await purge(s.db, Date.now(), 30); assert.equal(s.rows().some(r => r.hour === old), false);
  assert.deepEqual([undefined, '', '0', '-1', 'x', '7', '90', '3650'].map(keepDays), [30, 30, 30, 30, 30, 7, 90, 90]);
});

test('모델 요청의 허용, 거절, 서버 오류를 나누어 센다', async () => {
  const s = setup(); for (const r of [{ ok: 'session' }, { ok: 'file' }, { ok: 'file' }, { no: 'no_session' }, { no: 'rate' }, { err: true }]) await countModel(s.db, NOW, r, 250);
  assert.deepEqual(s.rows().map(r => [r.metric, r.key, r.n]), [['model_err', '', 1], ['model_no', 'no_session', 1], ['model_no', 'rate', 1], ['model_ok', 'file', 2], ['model_ok', 'session', 1]]);
});

test('저장소 오류: 500만 주고 요청의 값은 기록하지 않는다', async () => {
  const s = setup({ DB: { prepare: () => { throw new Error('near "sample-1" 203.0.113.7'); } } }), old = console.error, logs = []; console.error = (...a) => logs.push(a.join(' '));
  try { assert.equal(await s.hit({ e: 'project', p: 'sample-1' }), 500); } finally { console.error = old; }
  assert.deepEqual(logs, ['stats error Error']);
});

test('안내에 적은 보관 기간과 셀 프로젝트가 설정과 같다', () => {
  const cfg = JSON.parse(text('../../site-worker/wrangler.example.jsonc').replace(/^\s*\/\/.*$/gm, '')), notice = text('../../app/public/privacy.html');
  assert.deepEqual([...notice.matchAll(/<span data-keep>(\d+)<\/span>/g)].map(m => m[1]), [cfg.vars.KEEP_DAYS, cfg.vars.KEEP_DAYS]);
  assert.ok(text('../node/node.ts').includes("'" + cfg.vars.PROJECTS + "'"));
  assert.equal(cfg.observability.logs.invocation_logs, false); assert.deepEqual(cfg.secrets.required, ['ADMIN_TOKEN']); assert.equal('ADMIN_TOKEN' in cfg.vars, false); assert.equal(cfg.preview_urls, false); assert.equal(cfg.observability.traces.enabled, false);
});

test('source classification never returns a private hostname or arbitrary tag',async()=>{
 const {referral}=await import('../../app/src/core/referral.ts');
 assert.equal(referral(SITE+'?utm_source=blog',''),'blog');
 assert.equal(referral(SITE,'https://www.github.com/private'),'github');
 assert.equal(referral(SITE+'?utm_source=secret','https://github.com.evil.test/secret'),'other');
 assert.equal(referral(SITE,''),'direct');
});
test('separate visit counters, country from Worker metadata, no raw identifiers',async()=>{
 const s=setup({HOUR_CAP:'3'});
 const req=()=>Object.assign(new Request('https://stats.test/hit',{method:'POST',body:JSON.stringify({e:'visit',source:'blog'}),headers:{Origin:SITE,'User-Agent':'Mozilla iPhone Mobile secret','CF-Connecting-IP':'192.0.2.1','CF-IPCountry':'DE'}}),{cf:{country:'KR'}});
 await Promise.all(Array.from({length:6},()=>handle(req(),s.env,{now:NOW})));
 const d=await (await s.data()).json();
 assert.equal(d.rows[0].n,3);
 assert.deepEqual(d.audience.map(r=>[r.group,r.label,r.n]),[['country','KR',3],['device','phone',3],['source','blog',3]]);
 assert.doesNotMatch(JSON.stringify(s.rows()),/secret|192\.0|DE/);
 await purge(s.db,NOW+720*HOUR_MS,30);assert.equal(s.rows().length,0);
});
test('invalid dimensions, privacy signals, bots and missing country',async()=>{
 const s=setup(),v={e:'visit',source:'github'};
 assert.equal(await s.hit({...v,source:'https://private.test'}),400);
 assert.equal(await s.hit({...v,country:'US'}),400);
 await s.hit(v,{DNT:'1'});await s.hit(v,{'User-Agent':'Googlebot'});
 assert.equal(s.n('visit'),0);
 await s.hit(v,{'User-Agent':'Mozilla iPad Tablet','CF-IPCountry':'US'});
 assert.equal(s.n('visit','country:unknown'),1);assert.equal(s.n('visit','device:tablet'),1);
});
test('한 시간 상한: 모든 항목이 하루 내내 상한에 닿고 30일 전 줄을 지워도 D1 무료 한도(하루 100,000줄) 안이다', () => {
  const cfg = JSON.parse(text('../../site-worker/wrangler.example.jsonc').replace(/^\s*\/\/.*$/gm, '')), cap = Number(cfg.vars.HOUR_CAP), projects = cfg.vars.PROJECTS.split(',').length;
  assert.equal(cap, hourCap(undefined));
  const single = 1 + 1 + projects + 2 + 5 + 1;            // bot, room, project, model_ok 둘, model_no 다섯, model_err
  const kept = single + 1 + 11 + 4 + cap;                 // 한 시간에 생길 수 있는 줄: 방문 합계, 유입 11, 기기 4, 국가는 많아야 방문 수만큼
  assert.ok(24 * (single * cap + 4 * cap + kept) < 100_000);
});

test('scheduled workers perform one statement per visit and stop counting at the configured limit', async()=>{
 const db=openDb(':memory:',SQL),queries=[];
 const env={DB:{prepare(sql){queries.push(sql);return db.prepare(sql)}},scheduledCleanup:true,ALLOWED_ORIGINS:SITE,PROJECTS:'sample-1',HOUR_CAP:'150'};
 const rs=await Promise.all(Array.from({length:240},()=>handle(new Request(SITE+'/hit',{method:'POST',headers:{Origin:SITE,'User-Agent':'Mozilla/5.0'},body:JSON.stringify({e:'visit',source:'direct'})}),env,{now:NOW})));
 assert.ok(rs.every(r=>r.status===204));assert.equal(queries.length,240);
 const data=db.raw.prepare('select n from hourly').all();
 assert.equal(data.length,4);assert.ok(data.every(row=>row.n===150));
 db.raw.close();
});

test('only authenticated admin reads use the daily budget, exhausted budget skips D1',async()=>{
 let calls=0, queries=0;
 const s=setup({authorizeRead:async()=>{calls++;return new Response(null,{status:429})}, DB:{prepare(){queries++;throw Error()}}});
 assert.equal((await s.data('wrong')).status,401);
 assert.equal(calls,0);
 assert.equal((await s.data()).status,429);
 assert.equal(calls,1); assert.equal(queries,0);
});

test('a busy moderation window still allows authenticated emergency locking',async()=>{
  const paths=[];
  const s=setup({MODERATION_LIMITER:memoryLimiter(1),guest:async req=>{
    paths.push(new URL(req.url).pathname);
    return new Response(null,{status:204});
  }});
  const headers={Origin:'https://stats.test',Authorization:'Bearer '+TOKEN};
  const remove=()=>s.call('/admin/guest?id=00000000-0000-4000-8000-000000000001',{method:'DELETE',headers});
  assert.equal((await remove()).status,204);
  assert.equal((await remove()).status,429);
  assert.equal((await s.call('/admin/guest?action=lock',{method:'POST',headers})).status,204);
  assert.equal(paths.at(-1),'/settings');
});
