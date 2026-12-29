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
  check(config.triggers?.crons?.includes(guest?'12 0 * * *':'7 * * * *'),'retention schedule');
  check(['0','1'].includes(v.PAUSE),'pause flag');
  check((caps.character+caps.media+caps.preview)*31<10000000 && caps.post*31<1000000,'R2 operations');
  check(caps.admin*140001+(caps.list+caps.review)*2000+caps.preview+caps.remove+caps.post*2000+caps.status*2000 < 4000000,'D1 read margin');
  if(guest){
    check(['0','1'].includes(v.REQUIRE_APPROVAL),'moderation');
    check(Number(v.MAX_STORED)<=2000 && Number(v.DAILY_TOTAL)<=200,'drawing caps');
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
