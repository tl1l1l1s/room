import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {caps} from './budget.ts';

export function issues(config,guest){
  const out=[];
  const v=config.vars??{};
  const check=(ok,label)=>{if(!ok)out.push(label)};
  check(config.main===(guest?'src/entry.ts':'src/worker.ts'),'budget entry');
  check(config.durable_objects?.bindings?.some(b=>b.name===(guest?'BUDGET':'GATE') && b.class_name===(guest?'GuestBudget':'RoomGate')),'budget binding');
  check(config.observability?.enabled===false && !config.observability.logs?.enabled && !config.observability.traces?.enabled,'logs');
  check(config.preview_urls===false,'preview URLs');
  check(config.d1_databases?.some(b=>b.binding==='DB' && /^[a-f0-9-]{36}$/i.test(b.database_id) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(b.database_id)),'D1 ID');
  check(config.triggers?.crons?.includes(guest?'12 0 * * *':'0 19 * * *'),'retention schedule');
  check(['0','1'].includes(v.PAUSE),'pause flag');
  check((caps.character+2*caps.media+2*caps.preview)*31<10000000 && (caps.post+caps.portfolio)*31<1000000,'R2 operations');
  check(caps.admin*140001+(caps.list+caps.review)*2000+caps.preview+caps.remove+caps.settings+caps.rejected+caps.post*2000+caps.status*2000 < 4000000,'D1 read margin');
  check(config.r2_buckets?.some(b=>b.binding===(guest?'BUCKET':'MODELS') && b.bucket_name && !b.bucket_name.includes('REPLACE_WITH')),'R2 binding');
  if(guest){
    const rates=['LIMITER','READ_LIMITER'].map(name=>config.ratelimits?.find(b=>b.name===name));
    check(rates.every((r,i)=>r && /^\d+$/.test(r.namespace_id) && r.simple?.period===60 && Number.isInteger(r.simple.limit) && r.simple.limit>0 && r.simple.limit<=(i?600:5)) && rates[0].namespace_id!==rates[1].namespace_id,'guest rate limits');
    check(['0','1'].includes(v.REQUIRE_APPROVAL),'moderation');
    check([[v.MAX_STORED,2000],[v.DAILY_TOTAL,200],[v.DAILY_PER_IP,100]].every(([n,max])=>/^[1-9]\d*$/.test(n) && +n<=max),'drawing caps');
    check(v.ALLOWED_ORIGINS?.split(',').every(s=>{try{const u=new URL(s.trim());return u.protocol==='https:'&&!u.hostname.endsWith('.invalid') && u.origin===s.trim() && v.TURNSTILE_HOSTNAMES.split(',').map(h=>h.trim()).includes(u.hostname)}catch{return false}}),'guestbook origins');
    check(!v.TURNSTILE_VERIFY_URL,'test verification URL');
  }else{
    check(config.services?.some(b=>b.binding==='GUEST_ADMIN' && b.entrypoint==='GuestAdmin' && b.service==='room-guestbook'),'guestbook management');
    const projects=(v.PROJECTS||'').split(',').filter(Boolean);
    check(projects.length>0 && projects.length<=5 && projects.every(p=>!/^sample-/.test(p)),'project identifiers');
    check(v.KEEP_DAYS==='30' && /^\d+$/.test(v.HOUR_CAP) && +v.HOUR_CAP>=1 && +v.HOUR_CAP<=150,'statistics limits');
    check(['/character/*','/stats/*'].every(path=>config.assets?.run_worker_first?.includes(path)),'protected paths');
  }
  return out;
}
if(import.meta.main !== false){
  const c=JSON.parse(readFileSync('wrangler.jsonc','utf8').replace(/^\s*\/\/.*$/gm,''));
  const problems=issues(c,basename(process.cwd())==='guestbook-worker');
  if(problems.length){console.error('Deployment blocked:',problems.join(', ')); process.exitCode=1}
}
