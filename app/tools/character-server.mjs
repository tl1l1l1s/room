import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync, readdirSync, createReadStream, statSync} from 'node:fs';
import {join, relative, resolve, extname} from 'node:path';


const origin = new URL(process.env.ROOM_ORIGIN || 'http://127.0.0.1:5198');
const tls = origin.protocol === 'https:';
if (!tls && !['localhost','127.0.0.1'].includes(origin.hostname)) throw Error('HTTPS required');
/* STATS_ADMIN_TOKEN이 있을 때만 센다 (../../stats) */
const stats = process.env.STATS_ADMIN_TOKEN ? (await import('../../stats/node/node.ts')).statsFromEnv(origin.origin) : null;
const parts = new Map();
function loadParts(){
  for(const k of ['mesh','rig','maps']) parts.set('/character/'+k, readFileSync('private-character/'+k+'.bin'));
}
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.mp3':'audio/mpeg','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon','.json':'application/json'};
const files = new Map();
const root=resolve('dist');
function scan(dir) {
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const path=join(dir,entry.name);
    if(entry.isDirectory())scan(path);
    else if(entry.isFile()){
      if(/\.vrm|character\/|\.bin$|\.env/i.test(relative(root,path)))throw Error('Private asset in dist');
      files.set('/'+relative(root,path).replaceAll('\\','/'),path);
    }
  }
}

const sessions=new Map(), rates=new Map();
setInterval(()=>{
  const now=Date.now();
  for(const [id,s] of sessions)if(s.until<=now)sessions.delete(id);
  for(const [ip,r] of rates)if(r.until<=now)rates.delete(ip);
},15000).unref();
export function handle(req,res,next){
  const end=code=>{res.writeHead(code);res.end()};
  const deny=(why,code=403)=>{stats?.model({no:why});end(code)};
  const path=req.url.split('?')[0], h=req.headers, now=Date.now();
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if(!next && h.host!==origin.host)return path.startsWith('/character/')?deny('origin'):end(403);
  if(stats && path.startsWith('/stats/'))return void stats.handle(req,res);
  const expected = next ? 'http://'+h.host : origin.origin;
  if(path.startsWith('/character/')){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const site=h['sec-fetch-site'];
    if((site===undefined?h['x-room']!=='08':site!=='same-origin')||(h.origin!==undefined && h.origin!==expected))return deny('origin');
    if(path==='/character/session'){
      if(req.method!=='POST'||h.origin!==expected||h['x-room']!=='08')return deny(h.origin!==expected?'origin':'other');
      const ip=req.socket.remoteAddress;
      let r=rates.get(ip);
      if(!r||r.until<=now){r={count:0,until:now+60000};rates.set(ip,r)}
      if(++r.count>24||sessions.size>5000)return deny('rate',429);
      const id=randomUUID();
      sessions.set(id,{until:now+45000,remaining:6});
      res.setHeader('Set-Cookie','room08='+id+'; Path=/character/; Max-Age=45; HttpOnly; SameSite=Strict'+(tls?'; Secure':''));
      stats?.model({ok:'session'});
      return end(204);
    }
    if(!parts.size){try{loadParts()}catch{stats?.model({err:true});return end(503)}}
    const id=/(?:^|; *)room08=([a-f0-9-]+)/.exec(h.cookie||'')?.[1];
    const s=sessions.get(id),part=parts.get(path);
    if(req.method!=='GET'||!part)return deny('other');
    if(!s||s.until<=now)return deny('no_session');
    if(s.remaining<=0)return deny('used_up');
    s.remaining--;
    stats?.model({ok:'file'});
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':part.length});
    return res.end(part);
  }
  if(next)return next();
  if(!path.endsWith('/') && files.has(path+'/index.html') && /^\/projects[\w/-]*$/.test(path)){
    res.setHeader('Location',path+'/');return end(308);
  }
  const file=files.get(path.endsWith('/')?path+'index.html':path);
  if(!file||!['GET','HEAD'].includes(req.method))return end(404);
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':statSync(file).size});
  if(req.method==='HEAD')return res.end();
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
}
export function serve(){loadParts();scan(root);createServer((req,res)=>handle(req,res)).listen(Number(process.env.PORT||5198),'127.0.0.1',()=>console.log('Room 08 ready'));
}
