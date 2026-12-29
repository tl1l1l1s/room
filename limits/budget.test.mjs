import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initBudget,reserve,authorize,caps} from './budget.ts';
const db=new DatabaseSync(':memory:');
const sql=()=>({exec:(q,...args)=>db.prepare(q).all(...args)});
initBudget(sql());
const day=86400000;
test('first accepted request runs maintenance once per UTC day',()=>{
 const temp=new DatabaseSync(':memory:');
 const storage=initBudget({exec:(q,...args)=>temp.prepare(q).all(...args)});
 let calls=0;
 for (const t of [day,day+1,day*2,day*2+1]) reserve(storage,'hit',t,()=>calls++);
 assert.equal(calls,2);
 temp.close();
});
for(const [name,cap] of Object.entries(caps)){
 test(name+' survives instance replacement and resets at UTC midnight',async()=>{
   assert.equal(reserve(sql(),name,day),true);
   db.prepare('UPDATE budget SET used=? WHERE kind=?').run(cap-1,name);
   const a=await Promise.all(Array.from({length:32},async()=>authorize(async()=>reserve(sql(),name,day+100))));
   assert.equal(a.filter(r=>!r).length,1);
   assert.equal(a.filter(r=>r?.status===429).length,31);
   assert.equal(reserve(sql(),name,2*day-1),false);
   assert.equal(reserve(sql(),name,2*day),true);
   assert.equal(reserve(sql(),name,day),false);
 });
}
test('failed accounting blocks access',async()=>{
 assert.equal((await authorize(async()=>{throw Error('unavailable')})).status,503);
 assert.equal(reserve(sql(),'typo',day),false);
});

import {issues} from './preflight.mjs';
import {readFileSync} from 'node:fs';
for(const guest of [true,false]){
 test('deployment checks '+(guest?'guest':'site'),()=>{
  const config=JSON.parse(readFileSync(new URL('../'+(guest?'guestbook-worker':'site-worker')+'/wrangler.example.jsonc',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
  assert.ok(issues(config,guest).length);
  config.d1_databases[0].database_id='10000000-0000-4000-8000-000000000000';
  Object.assign(config.vars,{PROJECTS:'one,two',ALLOWED_ORIGINS:'https://example.org',TURNSTILE_HOSTNAMES:'example.org'});
  assert.deepEqual(issues(config,guest),[]);
  assert.ok(issues({...config,r2_buckets:[]},guest).includes('R2 binding'));
  if(guest)assert.ok(issues({...config,ratelimits:[]},guest).includes('guest rate limits'));
  config.main='src/bypass.ts';
  assert.ok(issues(config,guest).includes('budget entry'));
 });
}

test('emergency lock is independent from deletion quota',()=>{
 const temp=new DatabaseSync(':memory:');
 const storage=initBudget({exec:(q,...args)=>temp.prepare(q).all(...args)});
 for(let i=0;i<caps.remove;i++) assert.equal(reserve(storage,'remove',day),true);
 assert.equal(reserve(storage,'remove',day),false);
 assert.equal(reserve(storage,'settings',day),true);
 temp.close();
});
