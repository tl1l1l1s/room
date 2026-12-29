// 사용: node test/test.mjs <A|B|C|D|E> <주소> <persist 폴더> <설정 파일>  (test/run.sh가 부른다)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const [group, BASE, PERSIST, CFG] = process.argv.slice(2);
const ORIGIN = 'http://site.test';
const good = readFileSync(new URL('./fixtures/good.jpg', import.meta.url));
const small = readFileSync(new URL('./fixtures/small.jpg', import.meta.url));
const png = readFileSync(new URL('./fixtures/pic.png', import.meta.url));
// 크기는 맞지만 60만 바이트를 넘는 JPEG
const pad = Buffer.concat(Array.from({ length: 10 }, () => Buffer.concat([Buffer.from([0xff, 0xfe, 0xff, 0xff]), Buffer.alloc(65533, 0x20)])));
// 부가 정보를 끼워 넣은 정상 그림: 저장된 파일에는 이 글자가 없어야 한다
const seg = (m, text) => { const t = Buffer.from(text); return Buffer.concat([Buffer.from([0xff, m, (t.length + 2) >> 8, (t.length + 2) & 255]), t]); };
const tagged = Buffer.concat([good.subarray(0, 2), seg(0xe1, 'Exif\0\0GPS-SECRET'), seg(0xfe, 'COMMENT-SECRET'), good.subarray(2)]);
const twice = Buffer.concat([good.subarray(0, good.length - 2), Buffer.from([0xff, 0xc0, 0, 11, 8, 0x01, 0x68, 0x01, 0xe0, 1, 1, 0x11, 0]), good.subarray(good.length - 2)]);   // 크기 정보가 둘
const big = Buffer.concat([good.subarray(0, 2), pad, good.subarray(2)]);

let pass = 0, failed = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { failed++; console.log('  FAIL ' + name + (info ? '  -> ' + info : '')); } };
const post = (body, { title = 'hello', token = 'good', origin = ORIGIN, type = 'image/jpeg', extra = {} } = {}) => {
  const headers = { ...extra }; if (origin) headers.Origin = origin; if (type) headers['Content-Type'] = type; if (token) headers['X-Turnstile-Token'] = token;
  return fetch(BASE + '/drawings' + (title === null ? '' : '?title=' + encodeURIComponent(title)), { method: 'POST', headers, body, duplex: 'half' });
};
const listed = async () => (await (await fetch(BASE + '/drawings', { headers: { Origin: ORIGIN } })).json()).items;
const sql = q => execFileSync('npx', ['wrangler', 'd1', 'execute', 'room-guestbook', '--local', '--persist-to', PERSIST, '-c', CFG, '--json', '--command', q], { encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });

if (group === 'A') {                                            // 승인 뒤 공개, IP 하루 4개
  let r = await fetch(BASE + '/drawings', { headers: { Origin: ORIGIN } });
  ok('빈 목록 200', r.status === 200 && (await r.json()).items.length === 0);
  ok('목록 응답에 허용 출처와 nosniff', r.headers.get('access-control-allow-origin') === ORIGIN && r.headers.get('x-content-type-options') === 'nosniff');
  r = await fetch(BASE + '/drawings', { headers: { Origin: 'http://evil.example' } });
  ok('다른 출처에는 허용 헤더 없음', r.headers.get('access-control-allow-origin') === null); await r.arrayBuffer();
  r = await fetch(BASE + '/drawings', { method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-turnstile-token' } });
  ok('preflight 허용 출처 204', r.status === 204 && r.headers.get('access-control-allow-origin') === ORIGIN && /x-turnstile-token/i.test(r.headers.get('access-control-allow-headers') || ''));
  r = await fetch(BASE + '/drawings', { method: 'OPTIONS', headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' } });
  ok('preflight 다른 출처 403', r.status === 403);

  ok('출처 없는 POST 403', (await post(good, { origin: null })).status === 403);
  ok('다른 출처 POST 403', (await post(good, { origin: 'http://evil.example' })).status === 403);
  ok('Content-Type 이 jpeg 가 아니면 415', (await post(good, { type: 'image/png' })).status === 415);
  ok('제목 없음 400', (await post(good, { title: null })).status === 400);
  ok('공백뿐인 제목 400', (await post(good, { title: '   ' })).status === 400);
  ok('제목 41자 400', (await post(good, { title: 'x'.repeat(41) })).status === 400);
  ok('토큰 없음 400', (await post(good, { token: null })).status === 400);
  ok('틀린 토큰 403', (await post(good, { token: 'bad' })).status === 403);
  ok('다른 호스트에서 받은 토큰 403', (await post(good, { token: 'other-host' })).status === 403);
  ok('검증 서버가 5초 넘게 늦으면 403', (await post(good, { token: 'slow' })).status === 403);
  ok('PNG 바이트 400', (await post(png)).status === 400);
  ok('크기가 다른 JPEG 400', (await post(small)).status === 400);
  ok('끝이 잘린 JPEG 400', (await post(good.subarray(0, good.length - 2))).status === 400);
  ok('크기 정보가 둘인 JPEG 400', (await post(twice)).status === 400);
  ok('60만 바이트 초과 413 (Content-Length 있음)', (await post(big)).status === 413, String(big.length));
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < big.length; i += 65536) c.enqueue(big.subarray(i, i + 65536)); c.close(); } });
  ok('60만 바이트 초과 413 (Content-Length 없음, 조각 전송)', (await post(stream)).status === 413);
  ok('여기까지 표에 들어간 줄 없음', JSON.parse(sql('SELECT count(*) AS c FROM drawings'))[0].results[0].c === 0);

  r = await post(tagged, { title: "  Robert'); DROP TABLE drawings;--  " });
  const a = await r.json();
  ok('정상 올리기 201, 승인 대기', r.status === 201 && a.pending === true && /^[0-9a-f-]{36}$/.test(a.id), JSON.stringify(a));
  ok('승인 전에는 목록에 없음', (await listed()).length === 0);
  ok('승인 전에는 그림 주소도 404', (await fetch(BASE + '/img/' + a.id + '.jpg')).status === 404);
  const row = JSON.parse(sql("SELECT title, approved, (SELECT count(*) FROM pragma_table_info('drawings') WHERE name='ip_hash') AS h FROM drawings WHERE id = '" + a.id + "'"))[0].results[0];
  ok('SQL 조각이 든 제목이 글자 그대로 저장됨', row.title === "Robert'); DROP TABLE drawings;--" && row.approved === 0, JSON.stringify(row));
  ok('기존 ip_hash 열은 제거됨', row.h === 0);
  sql("UPDATE drawings SET approved = 1 WHERE id = '" + a.id + "'");
  const items = await listed();
  ok('승인 뒤 목록에 보임', items.length === 1 && items[0].id === a.id && items[0].image === '/img/' + a.id + '.jpg', JSON.stringify(items));
  r = await fetch(BASE + items[0].image, { headers: { Origin: ORIGIN } });
  const got = Buffer.from(await r.arrayBuffer());
  ok('다른 방문자가 그림을 받음 (그림 데이터는 그대로)', r.status === 200 && got.subarray(got.indexOf(Buffer.from([0xff, 0xda]))).equals(good.subarray(good.indexOf(Buffer.from([0xff, 0xda])))));
  ok('부가 정보(EXIF, 주석)는 빠짐', !got.includes('SECRET'));
  ok('그림 응답 헤더: image/jpeg, nosniff, CSP', r.headers.get('content-type') === 'image/jpeg' && r.headers.get('x-content-type-options') === 'nosniff' && /default-src 'none'/.test(r.headers.get('content-security-policy') || ''));

  ok('제어 문자와 방향 바꿈 문자가 제목에서 빠짐', (await post(good, { title: 'a\u202Eb\u0000c' })).status === 201 && JSON.parse(sql('SELECT title FROM drawings ORDER BY created_at DESC LIMIT 1'))[0].results[0].title === 'a b c');
  ok('한글과 이모지 제목 40자 통과', (await post(good, { title: '가'.repeat(39) + '🙂' })).status === 201);
  ok('IP 하루 상한 안쪽 4번째 201', (await post(good)).status === 201);
  r = await post(good);
  ok('IP 하루 상한 넘으면 429', r.status === 429, String(r.status));
  ok('상한을 넘은 요청은 표에 안 들어감', JSON.parse(sql('SELECT count(*) AS c FROM drawings'))[0].results[0].c === 4);

  ok('PUT 405', (await fetch(BASE + '/drawings', { method: 'PUT', headers: { Origin: ORIGIN } })).status === 405);
  ok('DELETE 405', (await fetch(BASE + '/drawings', { method: 'DELETE', headers: { Origin: ORIGIN } })).status === 405);
  ok('그림 주소에 POST 405', (await fetch(BASE + '/img/' + a.id + '.jpg', { method: 'POST' })).status === 405);
  ok('UUID 가 아닌 그림 주소 404', (await fetch(BASE + '/img/abc.jpg')).status === 404);
  ok('경로 거슬러 오르기 404', (await fetch(BASE + '/img/..%2F..%2Fsecret.jpg')).status === 404);
  ok('없는 경로 404', (await fetch(BASE + '/admin')).status === 404);
  sql("DELETE FROM drawings WHERE id = '" + a.id + "'");
  ok('줄을 지우면 목록과 그림 주소에서 사라짐', (await listed()).every(i => i.id !== a.id) && (await fetch(BASE + '/img/' + a.id + '.jpg')).status === 404);
}
if (group === 'B') {                                            // 바로 공개, 전체 하루 2개
  const r = await post(good, { title: 'instant' }); const a = await r.json();
  ok('승인 끄면 201, 대기 아님', r.status === 201 && a.pending === false);
  ok('바로 목록에 보임', (await listed()).some(i => i.id === a.id));
  ok('전체 상한 안쪽 2번째 201', (await post(good)).status === 201);
  ok('전체 하루 상한 넘으면 429', (await post(good)).status === 429);
  /* 같은 시각의 줄을 섞어 두고 2장씩 끝까지 받아, 빠지거나 겹치는 그림이 없는지 본다 */
  const ids = ['00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-00000000000e'];
  const at = ['2020-01-01T00:00:05.000Z', '2020-01-01T00:00:04.000Z', '2020-01-01T00:00:04.000Z', '2020-01-01T00:00:02.000Z', '2020-01-01T00:00:01.000Z'];
  sql('INSERT INTO drawings (id, title, approved, created_at) VALUES ' + ids.map((id, i) => "('" + id + "', 'page " + i + "', 1, '" + at[i] + "')").join(', '));
  const page = async q => (await fetch(BASE + '/drawings?' + q, { headers: { Origin: ORIGIN } }));
  const seen = []; let cur = null, rounds = 0, lastNext;
  do {
    const j = await (await page('limit=2' + (cur ? '&before=' + encodeURIComponent(cur) : ''))).json();
    seen.push(...j.items.map(i => i.id)); lastNext = j.next; cur = j.next; rounds++;
  } while (cur && rounds < 10);
  ok('2장씩 끝까지 받으면 7장 모두, 겹침 없이', seen.length === 7 && new Set(seen).size === 7, seen.join(','));
  ok('오래된 시험 줄 5개가 시각 순서(같은 시각은 id 순서)로 끝에', seen.slice(-5).join() === ids.join(), seen.slice(-5).join());
  ok('마지막 쪽에는 next 가 없음', lastNext === null);
  ok('모양이 틀린 before 는 400', (await page('before=nope')).status === 400);
  ok('before 없이 부르면 첫 쪽', (await (await page('limit=60')).json()).items.length === 7);
}
if (group === 'D') {                                            // 짧은 주기 제한: 1분에 5번
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await post(good, { token: 'bad' })).status);
  ok('1분 안에 5번까지는 검증 단계로 감 (403)', codes.slice(0, 5).every(c => c === 403), codes.join(','));
  ok('6번째부터 429', codes.slice(5).every(c => c === 429), codes.join(','));
  const reads = [];
  for (let i = 0; i < 25; i++) { const r = await fetch(BASE + '/drawings', { headers: { Origin: ORIGIN } }); reads.push(r.status); await r.arrayBuffer(); }
  ok('읽기는 1분에 20번(시험 값)까지 200, 그 뒤 429', reads.slice(0, 15).every(c => c === 200) && reads[24] === 429, reads.join(','));
}
if (group === 'E') {                                            // 보관 상한 1장
  ok('보관 상한 안쪽 201', (await post(good)).status === 201);
  const r = await post(good);
  ok('보관 상한에 닿으면 429', r.status === 429 && (await r.json()).error === 'guestbook is full');
}
if (group === 'C') {                                            // 비밀 값이 없는 배포
  ok('비밀 값이 없으면 올리기 503', (await post(good)).status === 503);
  ok('비밀 값이 없어도 목록은 200', (await fetch(BASE + '/drawings')).status === 200);
}
console.log(`[${group}] 통과 ${pass}, 실패 ${failed}`);
process.exit(failed ? 1 : 0);
