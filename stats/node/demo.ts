/* 모의 데이터로 소유자 화면을 연다: npm run demo
   저장소는 메모리에만 있고, 끄면 사라진다. 비밀번호는 켤 때마다 새로 만든다. */
import { standaloneCat } from '../../app/tools/brand.mjs';
import { demoArt } from './demo-art.ts';
import { moderate, type Env } from '../../guestbook-worker/src/index.ts';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handle, type StatsEnv } from '../src/handler.ts';
import { hourOf, KEEP_DEFAULT } from '../src/core.ts';
import { memoryLimiter, openDb } from './node.ts';

const PORT = Number(process.env.PORT || 8788), token = randomBytes(24).toString('base64url');
const projects = ['sample-1', 'sample-2', 'sample-3', 'sample-4', 'sample-5'];
const db = openDb(':memory:', readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
let seed = 7; const rnd = (): number => (seed = seed * 16807 % 2147483647) / 2147483647;
const put = db.raw.prepare('INSERT INTO hourly (hour, metric, key, n) VALUES (?, ?, ?, ?)'), end = hourOf(Date.now());
for (let h = end - KEEP_DEFAULT * 24 + 1; h <= end; h++) {
  const at = (h + 9) % 24, visit = Math.floor(rnd() * (at < 7 ? 2 : at < 18 ? 6 : 9)); if (!visit) continue;
  const room = Math.round(visit * .8), add = (m: string, k: string, n: number): void => { if (n > 0) put.run(h, m, k, n); };
  for(const [group,pool] of Object.entries({source:['github','blog','google','direct','direct','linkedin','other'],country:['KR','KR','KR','KR','JP','US','unknown'],device:['phone','phone','desktop','desktop','desktop','tablet']})){
    const counts=new Map<string,number>();
    for(let i=0;i<visit;i++){const label=pool[Math.floor(rnd()*pool.length)];counts.set(label,(counts.get(label)??0)+1);}
    for(const [label,n] of counts)add('visit',group+':'+label,n);
  }
  add('visit', '', visit); add('room', '', room); add('bot', '', Math.floor(rnd() * 3));
  projects.forEach((p, i) => add('project', p, Math.floor(rnd() * visit * (.7 - i * .1))));
  add('model_ok', 'session', room); add('model_ok', 'file', room * 3); add('model_no', 'no_session', Math.floor(rnd() * 2)); add('model_no', 'origin', Math.floor(rnd() * 1.4)); if (rnd() < .03) add('model_no', 'rate', 4);
}
const sample = (path:string) => readFileSync(new URL('../../guestbook-worker/'+path,import.meta.url));
const store = openDb(':memory:', ['0001_init','0002_privacy','0003_moderation'].map(f=>sample('migrations/'+f+'.sql').toString()).join('\n'));
const files = new Map<string,Buffer>();
for(let i=0;i<15;i++){
 const id=randomUUID();
 files.set('d/'+id+'.jpg',demoArt(i));
 store.raw.prepare('INSERT INTO drawings(id,title,approved,moderation_key,created_at) VALUES(?,?,1,?,?)').run(id,'연습 그림 '+(i+1),randomUUID(),new Date(Date.now()-i*7200000).toISOString());
}
function stmt(sql:string, a:[]=[]) {
 return {bind:(...args:[])=>stmt(sql,args),first:async()=>store.raw.prepare(sql).get(...a),
   all:async()=>({results:store.raw.prepare(sql).all(...a)}),run:async()=>store.raw.prepare(sql).run(...a)};
}
files.set('site/works.json',Buffer.from(JSON.stringify(projects.map((slug,sort)=>({slug,sort,title:'예제 '+(sort+1),category:'프로젝트',body_md:'소개'})))));
let version='';
const guestEnv={DB:{prepare:stmt},BUCKET:{
  get:async(k:string)=>{const b=files.get(k);return b?{body:b,size:b.length,etag:version,json:async()=>JSON.parse(b.toString())}:null},
  put:async(k:string,b:Uint8Array|string,opts:{onlyIf?:{etagMatches?:string}})=>{
    if(opts.onlyIf && (opts.onlyIf.etagMatches??'')!==version)return null;
    if(opts.onlyIf)version=randomUUID();
    files.set(k,Buffer.from(b));return {etag:version};
  },
  delete:async(k:string)=>files.delete(k)
}} as unknown as Env;
const env: StatsEnv = { guest: async req => {
  const response = await moderate(req, guestEnv);
  if (response.headers.get('Content-Type') === 'image/jpeg' && files.get('d'+new URL(req.url).pathname+'.jpg')?.toString('ascii',0,4) === '<svg') response.headers.set('Content-Type', 'image/svg+xml');
  return response;
}, MODERATION_LIMITER:memoryLimiter(40), PREVIEW_LIMITER:memoryLimiter(120), DB: db, ALLOWED_ORIGINS: `http://localhost:${PORT}`, PROJECTS: projects.join(','), ADMIN_TOKEN: token, MOCK: true, ADMIN_LIMITER: memoryLimiter(10) };
createServer((req, res) => {
  if (req.url === '/room-cat.js') {
    res.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'});
    res.end(standaloneCat());
    return;
  }
  const init={ method:req.method,body:req.method==='POST'?req:undefined,duplex:'half',headers: { Origin:req.headers.origin==='http://localhost:'+PORT?'http://127.0.0.1:'+PORT:req.headers.origin??'', Authorization: req.headers.authorization ?? '' } };
  void handle(new Request('http://127.0.0.1:'+PORT + (req.url ?? '/'),init as RequestInit), env)
    .then(async r => { res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); });
}).listen(PORT, '127.0.0.1', () => console.log(`모의 데이터입니다. 실제 방문 기록이 아닙니다.\n주소: http://localhost:${PORT}/admin\n비밀번호: ${token}`));
