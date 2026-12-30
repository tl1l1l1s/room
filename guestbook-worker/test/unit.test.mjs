// 사용: node --test test/unit.test.mjs (Node 22.18 이상). wrangler도 인터넷도 쓰지 않는다.
// D1은 node:sqlite, R2는 Map, Turnstile 검증은 가짜로 대신한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { recoverUploads, ipKey, logText, safeJpeg } from '../src/index.ts';

const here = f => new URL(f, import.meta.url), good = new Uint8Array(readFileSync(here('./fixtures/good.jpg')));
const ORIGIN = 'https://site.test', IP = '203.0.113.7';
const cat = (...p) => new Uint8Array(Buffer.concat(p.map(x => Buffer.from(x))));
const seg = (m, body) => cat([0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255], body);
const withSeg = (...s) => cat(good.subarray(0, 2), ...s, good.subarray(2));
const sized = (w, h) => { const b = good.slice(), i = Buffer.from(b).indexOf(Buffer.from([0xff, 0xc0])); b[i + 5] = h >> 8; b[i + 6] = h & 255; b[i + 7] = w >> 8; b[i + 8] = w & 255; return b; };

function setup(over = {}) {
  const db = new DatabaseSync(':memory:'); for(const f of ['0001_init','0002_privacy','0003_moderation']) db.exec(readFileSync(here('../migrations/'+f+'.sql'), 'utf8'));
  const files = new Map(), sent = [], logs = [];
  const stmt = (sql, a = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({meta:db.prepare(sql).run(...a)}) });
  const env = {
    BUDGET: {idFromName: n=>n, get:()=>({take:async()=>true})},
    DB: { prepare: q => stmt(q) },
    BUCKET: { put: async (k, v) => { files.set(k, new Uint8Array(v)); }, get: async k => { const b = files.get(k); return b ? { body: new Blob([b]).stream(), size: b.length } : null; }, delete: async k => { files.delete(k); } },
    ALLOWED_ORIGINS: ORIGIN, TURNSTILE_HOSTNAMES: 'site.test', REQUIRE_APPROVAL: '1', DAILY_PER_IP: '100', DAILY_TOTAL: '100', TURNSTILE_SECRET: 'unit-secret', IP_SALT: 'unit-salt', ...over };
  globalThis.fetch = async (u, init) => { sent.push({ u: String(u), body: JSON.parse(init.body) }); const host = /^good@(.*)/.exec(JSON.parse(init.body).response); return Response.json(host ? { success: true, hostname: host[1] } : { success: false }); };
  const call = (path, init = {}) => { const h = new Headers(init.headers); if (!h.has('CF-Connecting-IP')) h.set('CF-Connecting-IP', IP); return worker.fetch(new Request('https://gb.test' + path, { ...init, headers: h, ...(init.body ? { duplex: 'half' } : {}) }), env, { waitUntil: p => { p.catch(() => {}); } }); };
  const post = (body = good, o = {}) => call('/drawings?title=' + encodeURIComponent(o.title ?? 'hi') + (o.more ?? ''), { method: 'POST', body, headers: { Origin: ORIGIN, 'Content-Type': 'image/jpeg', 'X-Turnstile-Token': 'good@site.test', ...o.headers } });
  const count = () => db.prepare('SELECT count(*) AS n FROM drawings').get().n;
  const quiet = async f => { const old = console.error; console.error = (...a) => logs.push(a.join(' ')); try { return await f(); } finally { console.error = old; } };
  return { db, files, sent, logs, env, call, post, count, quiet };
}

test('정상 그림: 저장, 승인 전 비공개, 승인 뒤 공개, 부가 정보 없음', async () => {
  const s = setup(), r = await s.post(withSeg(seg(0xe1, Buffer.from('Exif\0\0GPS-SECRET')), seg(0xfe, Buffer.from('<script>SECRET</script>'))));
  assert.equal(r.status, 201); const { id, pending } = await r.json(); assert.equal(pending, true);
  const saved = Buffer.from(s.files.get('d/' + id + '.jpg'));
  assert.equal(saved.includes('SECRET'), false);
  const from = b => b.subarray(Buffer.from(b).indexOf(Buffer.from([0xff, 0xda])));
  assert.deepEqual(new Uint8Array(from(saved)), new Uint8Array(from(good)));
  assert.equal((await s.call('/img/' + id + '.jpg')).status, 404);
  assert.deepEqual((await (await s.call('/drawings')).json()).items, []);
  s.db.exec("UPDATE drawings SET approved = 1 WHERE id = '" + id + "'");
  const img = await s.call('/img/' + id + '.jpg');
  assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg'); assert.equal(img.headers.get('x-content-type-options'), 'nosniff'); assert.match(img.headers.get('content-security-policy'), /default-src 'none'; sandbox/);
  assert.deepEqual(Object.keys((await (await s.call('/drawings')).json()).items[0]).sort(), ['created_at', 'id', 'image', 'title']);   // ip_hash는 나가지 않는다
});

test('그림 형식과 크기의 경계값', async () => {
  const s = setup(), code = async b => (await s.post(b)).status, end = good.length - 2;
  assert.equal(await code(sized(800, 600)), 201); assert.equal(await code(sized(480, 360)), 201);
  for (const [w, h] of [[801, 600], [800, 601], [480, 361], [600, 800], [0, 0], [65535, 65535]]) assert.equal(await code(sized(w, h)), 400, w + 'x' + h);
  const room = 600_000 - good.length, pads = n => { const out = []; while (n > 0) { const k = Math.min(n, 65537); out.push(seg(0xfe, new Uint8Array(k - 4))); n -= k; } return out; };
  const at = n => withSeg(...pads(room + n)); assert.equal(at(0).length, 600_000);
  assert.equal(await code(at(0)), 201); assert.equal(await code(at(1)), 413);
  const before = s.count(), sof = m => cat([0xff, m, 0, 11, 8, 1, 0x68, 1, 0xe0, 1, 1, 0x11, 0]);
  const bad = { 빈_본문: new Uint8Array(0), 시작과_끝뿐: cat([0xff, 0xd8, 0xff, 0xd9]), 끝이_잘림: good.subarray(0, end), 크기_정보_둘: cat(good.subarray(0, end), sof(0xc0), good.subarray(end)), 앞에_다른_크기: withSeg(sof(0xc0)),
    산술_부호: (() => { const b = good.slice(); b[Buffer.from(b).indexOf(Buffer.from([0xff, 0xc0])) + 1] = 0xc9; return b; })(), 높이_다시_정의: withSeg(seg(0xdc, [0xff, 0xff])), 길이가_파일_밖: withSeg([0xff, 0xdb, 0xff, 0xff]).subarray(0, 30000), 글: Buffer.from('<svg onload=alert(1)>') };
  for (const [name, b] of Object.entries(bad)) assert.equal(await code(b), 400, name);
  assert.equal(s.count(), before);
  assert.equal(safeJpeg(cat(good, Buffer.from('<html>tail'), [0xff, 0xd9])).bytes.includes(0x3c) && Buffer.from(safeJpeg(cat(good, Buffer.from('<html>tail'), [0xff, 0xd9])).bytes).includes('<html>'), false);
});

test('제목: 1자와 40자는 되고 0자와 41자는 안 됨, 보이지 않는 문자는 빠짐', async () => {
  const s = setup(), go = async title => (await s.post(good, { title })).status;
  assert.equal(await go('a'), 201); assert.equal(await go('가'.repeat(40)), 201); assert.equal(await go('가'.repeat(41)), 400);
  assert.equal(await go('\u200B\u2060\uFEFF'), 400); assert.equal(await go('👩‍🎨'), 201);
  assert.equal(await go('a\u200Fb\u202Ec'), 201);
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM drawings WHERE title = 'a b c'").get().n, 1); assert.equal(s.db.prepare("SELECT count(*) AS n FROM drawings WHERE title = '👩‍🎨'").get().n, 1);
});

test('권한 거절: 출처, 토큰, 메서드, 관리 주소, 승인 끼워 넣기', async () => {
  const s = setup(), st = async h => (await s.post(good, { headers: h })).status;
  for (const o of ['https://evil.test', 'null', 'https://site.test.evil.test', 'http://site.test', 'https://sub.site.test', '']) assert.equal(await st({ Origin: o }), 403, o);
  assert.equal(await st({ 'X-Turnstile-Token': 'bad' }), 403); assert.equal(await st({ 'X-Turnstile-Token': '' }), 400); assert.equal(await st({ 'X-Turnstile-Token': 'x'.repeat(2049) }), 400);
  assert.equal(await st({ 'X-Turnstile-Token': 'good@evil.test' }), 403); assert.equal(await st({ 'Content-Type': 'image/svg+xml' }), 415);
  assert.equal(s.count(), 0);
  for (const m of ['PUT', 'PATCH', 'DELETE']) for (const p of ['/drawings', '/works', '/img/00000000-0000-4000-8000-000000000000.jpg']) assert.equal((await s.call(p, { method: m, headers: { Origin: ORIGIN } })).status, 405, m + p);
  for (const p of ['/admin', '/drawings/approve', '/drawings/00000000-0000-4000-8000-000000000000', '/site/works.json', '/works/img/..%2Fworks.json', '/img/..%2F..%2Fsite%2Fworks.json']) assert.equal((await s.call(p, { headers: { Origin: ORIGIN } })).status, 404, p);
  assert.equal((await s.call('/works')).status, 403); assert.equal((await s.call('/works', { headers: { Origin: 'https://evil.test' } })).status, 403);
  assert.equal((await s.call('/drawings', { headers: { Origin: 'https://evil.test' } })).headers.get('access-control-allow-origin'), null);
  assert.equal((await (await s.post(good, { more: '&approved=1&REQUIRE_APPROVAL=0' })).json()).pending, true);
  assert.equal((await setup({ REQUIRE_APPROVAL: undefined }).post().then(r => r.json())).pending, true);          // 설정이 빠져도 승인 뒤 공개
});

test('사람 확인: 호스트 설정이 비어도 검사하고, 비밀 값은 정해진 곳으로만 감', async () => {
  let s = setup({ TURNSTILE_HOSTNAMES: '' });
  assert.equal((await s.post()).status, 201); assert.equal((await s.post(good, { headers: { 'X-Turnstile-Token': 'good@evil.test' } })).status, 403);
  s = setup({ TURNSTILE_VERIFY_URL: 'https://evil.test/siteverify' }); await s.post(); assert.equal(new URL(s.sent[0].u).host, 'challenges.cloudflare.com');
  s = setup({ TURNSTILE_VERIFY_URL: 'http://localhost.evil.test/x' }); await s.post(); assert.equal(new URL(s.sent[0].u).host, 'challenges.cloudflare.com');
  s = setup({ TURNSTILE_VERIFY_URL: 'http://127.0.0.1:8799/siteverify' }); await s.post(); assert.equal(new URL(s.sent[0].u).host, '127.0.0.1:8799');
  for (const k of ['TURNSTILE_SECRET', 'IP_SALT']) { const r = await setup({ [k]: undefined }).post(); assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: 'not configured' }); }
});

test('개수 제한: IP 하루, 전체 하루, 보관 수, 짧은 주기(쓰기와 읽기)', async () => {
  let s = setup({ DAILY_PER_IP: '2' }); const as = (ip, x = s) => x.post(good, { headers: { 'CF-Connecting-IP': ip } }).then(r => r.status);
  assert.deepEqual([await as('198.51.100.1'), await as('198.51.100.1'), await as('198.51.100.1'), await as('198.51.100.2')], [201, 201, 429, 201]);
  assert.deepEqual([await as('2001:db8:1:2::1'), await as('2001:db8:1:2:ffff::9'), await as('2001:db8:1:2:a:b:c:d'), await as('2001:db8:1:3::1')], [201, 201, 429, 201]);
  s = setup({ DAILY_TOTAL: '2' }); assert.deepEqual([await as('198.51.100.1'), await as('198.51.100.2'), await as('198.51.100.3')], [201, 201, 429]);
  s = setup({ MAX_STORED: '2' }); assert.deepEqual([await as('198.51.100.1'), await as('198.51.100.2'), await as('198.51.100.3')], [201, 201, 429]); assert.equal(s.files.size, 2);
  s.db.exec('DELETE FROM drawings WHERE rowid = 1'); assert.equal(await as('198.51.100.4'), 201);
  const limiter = n => { const c = new Map(); return { limit: async ({ key }) => { c.set(key, (c.get(key) ?? 0) + 1); return { success: c.get(key) <= n }; }, keys: c }; };
  const w = limiter(1), rd = limiter(3); s = setup({ LIMITER: w, READ_LIMITER: rd });
  assert.deepEqual([await as('198.51.100.1'), await as('198.51.100.1')], [201, 429]);
  const reads = []; for (let i = 0; i < 4; i++) reads.push((await s.call('/drawings')).status); assert.deepEqual(reads, [200, 200, 200, 429]);
  assert.equal((await s.call('/drawings', { headers: { 'CF-Connecting-IP': '198.51.100.9' } })).status, 200);
});

test('오류 응답과 로그에 방문자 값이 없음, 반쯤 저장된 파일도 없음', async () => {
  const s = setup(), old = s.env.DB.prepare;
  s.env.DB.prepare = q => { if (q.startsWith('INSERT INTO drawings')) return { bind: (...a) => ({ run: async () => { throw new Error('D1_ERROR: near "' + a[1] + '" ' + a[3] + ' ' + IP + ' 2001:db8::7 https://x.test/?t=1'); } }) }; return old(q); };
  const r = await s.quiet(() => s.post(good, { title: 'PRIVATE-TITLE' })), text = await r.text();
  assert.equal(r.status, 500); assert.equal(text, '{"error":"server error"}'); assert.equal(s.files.size, 0);
  assert.equal(s.logs.length, 1); assert.match(s.logs[0], /D1_ERROR/);
  for (const x of ['PRIVATE-TITLE', IP, '2001:db8', 'x.test', 'unit-secret', 'unit-salt', 'good@']) assert.equal(s.logs[0].includes(x), false, x);
  assert.equal(/[0-9a-f]{32}/.test(s.logs[0]), false);
  assert.equal(logText(new Error('D1_ERROR: no such table: drawings: SQLITE_ERROR')), 'Error: D1_ERROR: no such table: drawings: SQLITE_ERROR');
  assert.equal(logText({ secret: 'x' }), 'unknown error');
});

test('IP 묶기', () => {
  assert.equal(ipKey('203.0.113.7'), '203.0.113.7'); assert.equal(ipKey('::ffff:203.0.113.7'), '203.0.113.7'); assert.equal(ipKey('unknown'), 'unknown');
  assert.equal(ipKey('2001:0DB8:0001:0002::1'), '2001:db8:1:2::/64'); assert.equal(ipKey('2001:db8::1'), '2001:db8:0:0::/64'); assert.equal(ipKey('::1'), '0:0:0:0::/64');
});

test('parallel requests reserve the last slot only once',async()=>{
 const s=setup({MAX_STORED:'1'});
 const replies=await Promise.all(Array.from({length:16},(_,i)=>s.post(good,{headers:{'CF-Connecting-IP':'192.0.2.'+(i+1)}})));
 assert.equal(replies.filter(r=>r.status===201).length,1);
 assert.equal(replies.filter(r=>r.status===429).length,15);
 assert.equal(s.files.size,1); assert.equal(s.count(),1);
 assert.equal(s.db.prepare('SELECT count(*) n FROM upload_slots').get().n,0);
 assert.equal(s.db.prepare("SELECT count(*) n FROM pragma_table_info('drawings') WHERE name='ip_hash'").get().n,0);
});
test('failed cleanup keeps uncertain storage reserved',async()=>{
 const s=setup({MAX_STORED:'1'});
 s.env.BUCKET.put=async()=>{throw Error('storage')};
 s.env.BUCKET.delete=async()=>{throw Error('unknown')};
 assert.equal((await s.post()).status,503);
 assert.equal((await s.post()).status,429);
 assert.equal(s.count(),0);
});

import { moderate } from '../src/index.ts';
import { handle } from '../../stats/src/handler.ts';
function managed() {
  const s=setup({REQUIRE_APPROVAL:'0'}), secret=crypto.randomUUID();
  const admin=async(q='',method='GET',key=secret,origin=ORIGIN,body)=>handle(new Request(ORIGIN+'/admin/guest'+q,{
    method, body, headers:{Authorization:'Bearer '+key,Origin:origin}
  }),{ADMIN_TOKEN:secret,guest:req=>{assert.equal(req.headers.has('Authorization'),false);return moderate(req,s.env)}});
  return {...s,admin};
}
test('관리자 이미지 추가는 공개 저장하고 제목 수정은 공개 상태와 원본을 유지한다',async()=>{
  const s=managed(),upload='?action=upload&title=새%20그림';
  s.env.REQUIRE_APPROVAL='1';
  const add=(body=good,key,origin)=>s.admin(upload,'POST',key,origin,body);
  assert.equal((await add(good,'wrong')).status,401);
  assert.equal((await add(good,undefined,'https://other.test')).status,403);
  assert.equal((await add(sized(50,50))).status,400);
  assert.equal((await add(new Uint8Array(600001))).status,413);
  assert.equal(s.count(),0);
  const r=await add();
  assert.equal(r.status,201);
  const {id}=await r.json(),q='?id='+id,rename=q+'&action=rename&title=';
  const first=(await (await s.call('/drawings')).json()).items[0];
  assert.equal(first.title,'새 그림');
  assert.equal((await (await s.admin()).json()).items[0].noBlock,true);
  assert.equal((await s.admin(q+'&action=hide','POST')).status,204);
  for(const title of ['%20','a'.repeat(41)])assert.equal((await s.admin(rename+title,'POST')).status,400);
  assert.equal((await s.admin(rename+'수정','POST','wrong')).status,401);
  assert.equal((await s.admin(rename+'수정','POST')).status,200);
  assert.equal((await (await s.call('/drawings')).json()).items.length,0);
  await s.admin(q+'&action=publish','POST');
  assert.deepEqual((await (await s.call('/drawings')).json()).items,[{...first,title:'수정'}]);
  assert.equal(s.files.size,1);
  s.env.MAX_STORED='1';
  assert.equal((await add()).status,429);
  await s.admin('?action=lock','POST');
  assert.equal((await add()).status,423);
});
test('only an authenticated, same-origin owner can remove an image',async()=>{
  const s=managed(),{id,pending}=await (await s.post()).json(),q='?id='+id;
  assert.equal(pending,false);
  assert.equal((await s.admin(q,'DELETE','wrong')).status,401);
  assert.equal((await s.admin(q,'DELETE',undefined,'https://other.test')).status,403);
  assert.equal((await s.call('/img/'+id+'.jpg',{method:'DELETE'})).status,405);
  assert.equal((await s.admin(q)).status,200);
  assert.equal((await s.admin(q,'DELETE')).status,204);
  assert.equal((await s.call('/img/'+id+'.jpg')).status,404);
  assert.equal(s.count(),0);assert.equal(s.files.size,0);
});
test('guest restrictions survive deletion, expire and can be revoked early',async()=>{
  for(const days of [1,7,30]){
    const s=managed(),{id}=await (await s.post()).json(),q='?id='+id;
    const list=await (await s.admin()).json();assert.equal(list.items[0].id,id);
    assert.deepEqual(Object.keys(list.items[0]).sort(),['created_at','id','image','title']);
    assert.equal((await s.admin(q+'&action=block&days=31','POST')).status,400);
    assert.equal((await s.admin(q+'&action=block&days='+days,'POST')).status,200);
    assert.equal((await s.admin(q,'DELETE')).status,204);
    const row=(await (await s.admin('?action=status')).json()).items[0];
    assert.equal(row.expires-row.started,days*86400);assert.equal(row.subject,undefined);
    assert.equal((await s.post()).status,423);
    assert.equal((await s.post(good,{headers:{'CF-Connecting-IP':'192.0.2.1'}})).status,201);
    if(days===1)s.db.exec('UPDATE restrictions SET expires=unixepoch()');
    else assert.equal((await s.admin(q+'&action=unblock','POST')).status,204);
    assert.equal((await s.post()).status,201);
  }
});
test('lock only affects new drawings, old drawings stay readable',async()=>{
  const s=managed(),{id}=await (await s.post()).json();
  assert.equal((await s.admin('?action=lock','POST')).status,204);
  assert.equal((await s.admin('?id='+id)).status,200);
  assert.equal((await s.post()).status,423);
  assert.equal((await s.admin('?action=unlock','POST')).status,204);
  assert.equal((await s.post()).status,201);
});
test('storage failure keeps row available for retry',async()=>{
  const s=managed(),{id}=await (await s.post()).json(),del=s.env.BUCKET.delete;
  s.env.BUCKET.delete=async()=>{throw new Error('storage')};
  assert.equal((await s.quiet(()=>s.admin('?id='+id,'DELETE'))).status,502);
  assert.equal(s.count(),1);
  assert.equal((await s.call('/img/'+id+'.jpg')).status,404);
  assert.equal((await (await s.call('/drawings')).json()).items.length,0);
  assert.equal((await (await s.admin()).json()).items[0].deleting,true);
  s.env.BUCKET.delete=del;
  assert.equal((await s.admin('?id='+id,'DELETE')).status,204);
});
test('public URLs disappear, pending stays hidden and the ban outlives the daily quota',async t=>{
  const s=managed(),start=Date.now();
  t.mock.timers.enable({apis:['Date'],now:start});
  s.db.function('unixepoch',{varargs:true},(...args)=>Math.floor((args.length?Date.parse(args[0]):Date.now())/1000));
  s.env.REQUIRE_APPROVAL='1';const pending=await (await s.post()).json();
  s.env.REQUIRE_APPROVAL='0';s.env.DAILY_PER_IP='2';
  const posted=await (await s.post()).json();
  const getList=async()=>(await (await s.call('/drawings')).json()).items;
  const [item]=await getList();assert.equal(item.id,posted.id);assert.equal((await getList()).length,1);
  const r=await s.call(item.image);assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.equal((await s.post()).status,429);
  assert.equal((await s.admin('?id='+item.id+'&action=block&days=30','POST')).status,200);
  assert.equal((await s.admin('?id='+item.id,'DELETE')).status,204);
  assert.deepEqual(await getList(),[]);assert.equal((await s.call(item.image)).status,404);
  assert.equal(s.db.prepare('SELECT approved FROM drawings WHERE id=?').get(pending.id).approved,0);
  t.mock.timers.tick(86400000);s.db.exec('DELETE FROM quota');
  assert.equal((await s.post()).status,423);
  t.mock.timers.tick(29*86400000-1000);assert.equal((await s.post()).status,423);
  t.mock.timers.tick(1000);assert.equal((await s.post()).status,201);
});

test('recover abandoned uploads without touching committed or recent drawings',async()=>{
 const {env,db,files}=setup();
 db.exec(`INSERT INTO drawings(id,title,approved) VALUES('00000000-0000-4000-8000-000000000001','saved',1);
   INSERT INTO upload_slots(id,created_at) VALUES
   ('orphan',datetime('now','-2 days')),('00000000-0000-4000-8000-000000000001',datetime('now','-2 days')),
   ('recent',datetime('now')),('empty',datetime('now','-2 days'))`);
 for(const id of ['00000000-0000-4000-8000-000000000001','orphan','recent']) files.set('d/'+id+'.jpg',good);
 const remove=env.BUCKET.delete;
 env.BUCKET.delete=async key=>{if(key==='d/orphan.jpg') throw Error('offline');await remove(key)};
 await recoverUploads(env);
 assert.ok(files.has('d/orphan.jpg'));
 env.BUCKET.delete=remove;
 await recoverUploads(env);
 assert.deepEqual([...files.keys()].sort(),['d/00000000-0000-4000-8000-000000000001.jpg','d/recent.jpg']);
 assert.equal(db.prepare('SELECT count(*) n FROM upload_slots').get().n,2);
 db.close();
});

test('invalid requests do not consume quota and accounting outages stop storage access',async()=>{
  const kinds=[];
  const s=setup({BUDGET:{idFromName:n=>n,get:()=>({take:async k=>{kinds.push(k);throw Error('offline')}})}});
  await s.call('/unknown');
  await s.call('/works');
  await s.call('/drawings?before=invalid');
  await s.post(new Uint8Array([1,2]));
  await s.post(good,{headers:{'X-Turnstile-Token':'invalid'}});
  assert.deepEqual(kinds,[]);
  assert.equal((await s.post()).status,503);
  assert.equal((await s.call('/drawings')).status,503);
  assert.deepEqual(kinds,['post','list']);
  assert.equal(s.files.size,0);
  assert.equal(s.count(),0);
});
for(const committed of [true,false]){
  test(committed?'lost acknowledgement returns saved drawing':'expired upload reservation cannot report success',async()=>{
    const s=setup({REQUIRE_APPROVAL:'0'}),prepare=s.env.DB.prepare;
    s.env.DB.prepare=q=>q.startsWith('INSERT INTO drawings')?{bind:(...a)=>({run:async()=>{
      if(!committed){
        s.db.prepare("UPDATE upload_slots SET created_at='recovering' WHERE id=?").run(a[0]);
        return prepare(q).bind(...a).run();
      }
      await prepare(q).bind(...a).run();
      throw Error('lost acknowledgement');
    }})}:prepare(q);
    const r=await s.quiet(()=>s.post());
    assert.equal(r.status,committed?201:500);
    assert.equal(s.count(),Number(committed));
    assert.equal(s.files.size,Number(committed));
    if(committed)assert.equal((await s.call('/img/'+(await r.json()).id+'.jpg')).status,200);
  });
}

test('게시 제한과 일일 합계를 한 번에 조회한다', async () => {
  const s = setup(), prepare = s.env.DB.prepare;
  let reads = 0;
  s.env.DB.prepare = q => { if (q.startsWith('SELECT')) reads++; return prepare(q); };
  assert.equal((await s.post()).status, 201);
  assert.equal(reads, 1);
});

test('승인 대기 그림은 관리자만 열고 공개하거나 숨길 수 있다',async()=>{
  const s=managed();
  s.env.REQUIRE_APPROVAL='1';
  const {id}=await (await s.post()).json(), q='?id='+id;
  assert.equal((await (await s.admin()).json()).items[0].pending,true);
  assert.equal((await s.admin(q)).status,200);
  assert.equal((await s.call('/img/'+id+'.jpg')).status,404);
  for(const [action,status] of [['publish',200],['hide',404]]){
    assert.equal((await s.admin(q+'&action='+action,'POST','invalid')).status,401);
    assert.equal((await s.admin(q+'&action='+action,'POST')).status,204);
    assert.equal((await s.call('/img/'+id+'.jpg')).status,status);
  }
  assert.equal((await s.admin(q,'DELETE')).status,204);
  assert.equal((await s.admin(q+'&action=publish','POST')).status,404);
});

test('관리자 저장과 사진 업로드는 공개 읽기와 분리하고 이전 버전으로 덮어쓰지 않는다',async()=>{
  const s=setup(),key=crypto.randomUUID(),path='/stats/admin/portfolio';
  let version='';
  const bucket=s.env.BUCKET, get=bucket.get;
  bucket.get=async name=>{
    const file=await get(name);
    return file && {...file,etag:version,json:async()=>JSON.parse(s.files.get(name))};
  };
  bucket.put=async(name,body,{onlyIf})=>{
    if(onlyIf && (onlyIf.etagMatches??'')!==version)return null;
    if(onlyIf)version=crypto.randomUUID();
    s.files.set(name,Buffer.from(body));return {etag:version};
  };
  const admin=(body,q='',origin=ORIGIN,token=key)=>handle(new Request(ORIGIN+path+q,{
    method:body?'POST':'GET',body,headers:{Origin:origin,Authorization:'Bearer '+token}
  }),{ADMIN_TOKEN:key,PROJECTS:'sample',guest:req=>moderate(req,s.env)},{base:'/stats'});
  const read=()=>s.call('/works?edited=1',{headers:{Origin:ORIGIN}});
  assert.equal((await read()).status,204);
  assert.equal((await admin(undefined,'',ORIGIN,'wrong')).status,401);
  assert.equal((await admin(good,'?image=1','https://other.test')).status,403);
  assert.equal((await admin('invalid','?image=1')).status,400);
  const pic=await (await admin(good,'?image=1')).json();
  assert.equal((await admin(undefined,'?image='+pic.src)).status,200);
  const items=[{sort:1,slug:'sample',title:'예제',category:'작업',body_md:'소개',images:[pic]}];
  const first=JSON.stringify({version:'',items});
  assert.equal((await admin(first.replace('sample','new-project'))).status,400);
  assert.equal((await admin(first)).status,200);
  assert.equal((await admin(first)).status,409);
  assert.deepEqual(await (await read()).json(),items);
  const second=await (await admin()).json();
  second.items[0].title='수정';
  assert.equal((await admin(JSON.stringify(second))).status,200);
  assert.equal((await (await read()).json())[0].title,'수정');
  assert.equal((await admin(JSON.stringify(second))).status,409);
});
