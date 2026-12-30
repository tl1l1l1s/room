// 사용: node --test test/*.test.mjs  (Node 22.18 이상, 설치 없음). 08 규칙과 경계 시각을 가짜 시계로 본다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { character } from '../src/character.ts';
import { Gate } from '../src/gate.ts';

const SITE = 'https://room.test', T0 = Date.UTC(2026, 11, 28, 14);
function setup(over = {}) {
  const gate = new Gate(), got = {}, clock = { now: T0 };
  const doors = { reserve: async () => null, start: async id => gate.start('ip', id, clock.now), take: async id => gate.take(id, clock.now), part: async n => { const b = new TextEncoder().encode('mock-' + n); return { body: b, size: b.length }; }, count: r => { const k = Object.entries(r)[0].join(':'); got[k] = (got[k] ?? 0) + 1; }, ...over };
  const call = (path, { method = 'GET', headers = {}, base = SITE } = {}) => { const h = { 'Sec-Fetch-Site': 'same-origin', ...headers }; for (const k in h) if (h[k] === null) delete h[k]; return character(new Request(base + path, { method, headers: h }), doors); };
  const session = (h = {}, base = SITE) => call('/character/session', { method: 'POST', headers: { Origin: base, 'X-Room': '08', ...h }, base });
  const open = async () => ({ Cookie: (await session()).headers.get('set-cookie').split(';')[0] });
  return { gate, got, clock, call, session, open };
}

test('쿠키: 45초, HttpOnly, SameSite=Strict, https에서는 Secure', async () => {
  const s = setup(), r = await s.session(); assert.equal(r.status, 204);
  assert.match(r.headers.get('set-cookie'), /^room08=[0-9a-f-]{36}; Path=\/character\/; Max-Age=45; HttpOnly; SameSite=Strict; Secure$/);
  assert.equal((await s.session({}, 'http://localhost:8787')).headers.get('set-cookie').includes('Secure'), false);
  assert.equal((await s.session({}, 'http://room.test')).status, 403);
});
test('세션은 45초까지, 여섯 번까지', async () => {
  const s = setup(); let h = await s.open(); s.clock.now = T0 + 44_999; assert.equal((await s.call('/character/rig', { headers: h })).status, 200); s.clock.now = T0 + 45_000; assert.equal((await s.call('/character/rig', { headers: h })).status, 403);
  h = await s.open(); const got = []; for (let i = 0; i < 7; i++) got.push((await s.call('/character/' + ['rig', 'mesh', 'maps'][i % 3], { headers: h })).status);
  assert.deepEqual(got, [200, 200, 200, 200, 200, 200, 403]); assert.equal(s.got['no:no_session'], 1); assert.equal(s.got['no:used_up'], 1); assert.equal(s.got['ok:file'], 7);
});
test('세션 발급은 IP마다 1분에 24번, 1분 뒤 다시 열림', async () => {
  const s = setup(), got = []; for (let i = 0; i < 25; i++) got.push((await s.session()).status); assert.deepEqual([got.filter(x => x === 204).length, got[24]], [24, 429]);
  s.clock.now += 59_999; assert.equal((await s.session()).status, 429); s.clock.now += 1; assert.equal((await s.session()).status, 204);
  const g = new Gate(); for (let i = 0; i < 24; i++) assert.ok(g.start('a', 'a' + i, T0)); assert.equal(g.start('a', 'x', T0), false); assert.ok(g.start('b', 'y', T0));
});
test('거절: 직접 열기, 다른 출처, 틀린 메서드와 이름. 거절에도 no-store', async () => {
  const s = setup(), h = await s.open(), st = async (p, o) => { const r = await s.call(p, o); assert.equal(r.headers.get('cache-control'), 'private, no-store'); return r.status; };
  for (const v of [null, 'none', 'cross-site', 'same-site']) assert.equal(await st('/character/rig', { headers: { ...h, 'Sec-Fetch-Site': v } }), 403, String(v));
  assert.equal(await st('/character/rig', { headers: { ...h, Origin: 'https://evil.test' } }), 403);
  for (const o of ['https://evil.test', 'https://room.test.evil.test', 'http://room.test', 'null']) assert.equal((await s.session({ Origin: o })).status, 403, o);
  assert.equal((await s.session({ 'X-Room': '07' })).status, 403); assert.equal(await st('/character/session'), 403);
  for (const m of ['HEAD', 'POST', 'DELETE']) assert.equal(await st('/character/rig', { method: m, headers: h }), 403, m);
  for (const p of ['/character/', '/character/rig.bin', '/character/rig/', '/character/..%2Frig', '/character/RIG']) assert.equal(await st(p, { headers: h }), 403, p);
  for (const c of ['room08=x', 'room08=00000000-0000-4000-8000-000000000000', 'xroom08=' + h.Cookie.slice(7)]) assert.equal(await st('/character/rig', { headers: { Cookie: c } }), 403, c);
  assert.equal(s.got['ok:file'], undefined); assert.equal(await st('/character/rig', { headers: { Cookie: 'a=b; ' + h.Cookie + '; c=d' } }), 200);
});
test('파일이 없거나 문지기가 답하지 않으면 503이고 서버 오류로 센다', async () => {
  let s = setup({ part: async () => null }); assert.equal((await s.call('/character/rig', { headers: await s.open() })).status, 503); assert.equal(s.got['err:true'], 1);
  const old = console.error, logs = []; console.error = (...a) => logs.push(a.join(' ')); try { s = setup({ start: async () => { throw new Error('203.0.113.7'); } }); assert.equal((await s.session()).status, 503); } finally { console.error = old; } assert.deepEqual(logs, ['character error Error']);
});
test('지난 IP와 세션은 메모리에서도 지운다', () => {
  const g = new Gate(); g.start('203.0.113.7', 'id', T0); assert.equal(g.sweep(T0 + 59_999), true); assert.equal(JSON.stringify([...g.counts.keys()]).includes('203.0.113.7'), true); assert.equal(g.sweep(T0 + 60_000), false); assert.equal(g.counts.size + g.sessions.size, 0);
});
test('Node 서버와 같은 숫자를 쓴다', () => {
  const node = readFileSync(new URL('../../app/tools/character-server.mjs', import.meta.url), 'utf8');
  for (const x of ['now+45000,remaining:6', 'until:now+60000', '++r.count>24', 'Max-Age=45; HttpOnly; SameSite=Strict']) assert.ok(node.includes(x), x);
});

test('session and cookie validation precede daily budget and storage', async () => {
  let charges=0, reads=0;
  const s=setup({reserve:async()=>++charges>1?new Response(null,{status:429}):null,
    part:async()=>{reads++;return null}});
  await s.session({Origin:null});
  await s.call('/character/mesh');
  await s.call('/character/invalid');
  assert.equal(charges,0);
  const cookie=await s.open();
  assert.equal((await s.call('/character/mesh',{headers:cookie})).status,429);
  assert.equal(charges,2);
  assert.equal(reads,0);
});

test('Fetch Metadata가 없는 WebView의 같은 출처 요청', async () => {
  const s = setup(), headers = { 'Sec-Fetch-Site': null, 'X-Room': '08' };
  const r = await s.session(headers);
  assert.equal(r.status, 204);
  const Cookie = r.headers.get('set-cookie').split(';')[0];
  assert.equal((await s.call('/character/rig', { headers: { ...headers, Cookie } })).status, 200);
  assert.equal((await s.session({ ...headers, Origin: null })).status, 403);
  assert.equal((await s.call('/character/rig', { headers: { ...headers, Cookie, 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
});
