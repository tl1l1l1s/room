/** 소유자용 화면. 비밀번호는 이 페이지의 변수에만 있고, 새로고침하면 사라진다 */
export const page = (nonce: string, dataUrl: string, mock = false, guest = false): string => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>방문 통계</title>
<style nonce="${nonce}">

*{box-sizing:border-box}[hidden]{display:none!important}
:root{--paper:#fcfbf7;--ink:#262823;--dim:#666962;--line:#dedfd7;--accent:#913a27;color-scheme:light}
@media(prefers-color-scheme:dark){:root{--paper:#1b1c1a;--ink:#f5f3ea;--dim:#bbbcb1;--line:#40423c;--accent:#f4a38b;color-scheme:dark}}
body{margin:0;font:15px/1.5 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:var(--ink);background:var(--paper);font-variant-numeric:tabular-nums;word-break:keep-all}
main{max-width:1040px;margin:auto;padding:32px 5vw 80px}
.top,.seg,.tiles,.tile{display:flex;align-items:center;gap:20px}
.top{border-bottom:1.5px solid;justify-content:space-between;padding-bottom:12px;flex-wrap:wrap}
h1,h2{font-size:17px;letter-spacing:-.04em;margin:0}h1{font-size:20px}h1 small{margin-left:10px;color:var(--dim);font:normal 12px system-ui}
button,input{font:inherit;color:inherit;background:none;border:none;padding:0;min-height:40px}
button,summary{cursor:pointer;color:var(--dim);font-size:14px}
button[aria-pressed=true],button:hover{color:var(--accent);text-decoration:underline;text-underline-offset:7px;font-weight:650}
.tiles{margin:28px 0;gap:5vw;align-items:baseline}
.tile{flex-direction:column-reverse;align-items:flex-start;gap:0;font-size:14px;color:var(--dim)}
.tile b{color:var(--ink);font:normal 30px/1.2 Georgia,serif}
.tile:first-child b{font-size:62px;color:var(--accent);letter-spacing:-.045em}
.plot{position:relative}svg{width:100%;display:block;height:180px;overflow:visible}svg text{fill:var(--dim);font-size:12px}.grid{stroke:var(--line)}.bar{fill:var(--accent)}.slot{fill:transparent}.slot:hover+.bar,.slot:focus+.bar{opacity:.55}
#tip{position:absolute;top:0;background:var(--paper);padding:8px;border:1px solid var(--ink);pointer-events:none;font-size:13px}
#ct,.sub,th{font-weight:400;color:var(--dim);font-size:13px}#ct{margin-bottom:10px}
.audience{display:grid;grid-template-columns:1fr 1fr;gap:30px 50px;margin-top:36px}
section{min-width:0}.audience section,details{border-top:1px solid var(--ink);padding-top:14px}
.audience section>div,.scroll{overflow:auto;max-height:320px}
table{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px}
td,th{padding:7px 0 7px 10px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
td:first-child,th:first-child{text-align:left;padding-left:0;white-space:normal}
.audience td:nth-child(3){color:var(--dim);width:23%}
tbody tr:hover{background:color-mix(in srgb,var(--accent) 6%,transparent)}
details{margin-top:18px;border-color:var(--line)}summary{min-height:32px}li{margin:6px 0}
#login{max-width:480px;margin-top:14vh}form{display:grid;gap:18px}input{border-bottom:1px solid}form button{color:var(--paper);background:var(--ink)}
@media(max-width:650px){main{padding:16px 16px 50px}.audience{grid-template-columns:1fr}.top{gap:4px}.seg{gap:14px}#range{order:3;width:100%;gap:26px}.tile:first-child b{font-size:42px}.tile b{font-size:24px}.tile{font-size:12px}.tiles{justify-content:space-between;gap:6px}.top h1{font-size:17px}h1 small{display:block;margin:0}}
#drawings{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:24px}
#drawings article{max-width:480px;overflow-wrap:anywhere}
#drawings img{display:block;width:100%;aspect-ratio:4/3;background:var(--line);margin-bottom:10px}
#drawings small{color:var(--dim)}#drawings button{float:right;color:var(--accent);min-width:48px}
#guestMsg{min-height:24px}#guestMsg:empty{display:none}#next{margin-top:20px}button:disabled{opacity:.6;cursor:wait}
header{max-width:1240px;margin:auto;padding:22px 5vw;display:flex;align-items:center;border-bottom:1px solid var(--line);gap:6%}
header strong{display:flex;align-items:center;gap:9px;font-size:22px;letter-spacing:-1px}
header #room-cat{display:flex;width:36px;height:28px}#room-cat svg{width:100%;height:100%}
nav{display:flex;align-items:center;flex:1;gap:30px}
#out,#range,#drawings footer button:last-child{margin-left:auto}
:root{--paper:#fff;--ink:#17191e;--dim:#616773;--line:#eceef1;--accent:#227459;--soft:#f7f9fa}
@media(prefers-color-scheme:dark){:root{--paper:#16181d;--ink:#edf0f4;--dim:#a9afbb;--line:#343940;--accent:#88dbb3;--soft:#202329}}
main{max-width:1240px;padding-top:26px}
.top{border:none;gap:16px}h1{font-size:24px}h2,#ct{font:600 16px system-ui;color:var(--ink);letter-spacing:-.5px}
nav button[aria-pressed=true]{color:var(--ink);text-decoration:none;border-bottom:2px solid}
#range{gap:0;background:var(--soft);border-radius:30px;padding:3px}
#range button{border-radius:30px;min-height:34px;padding:0 15px}
#range button[aria-pressed=true]{background:var(--ink);color:var(--paper);text-decoration:none}
.tiles{margin:18px 0 30px;gap:0;display:grid;grid-template-columns:repeat(3,1fr)}
.tile{padding-left:8%;border-left:1px solid var(--line);gap:5px}
.tile:first-child{border:none;padding-left:0}
.tile b,.tile:first-child b{font:650 clamp(23px,3vw,34px)/1.1 system-ui;letter-spacing:-.04em;color:var(--ink)}
.focus{display:grid;grid-template-columns:2fr 1fr;gap:18px}
.focus section{background:var(--soft);border-radius:16px;padding:24px}
.focus section:first-child{background:color-mix(in srgb,#68b391 7%,var(--paper))}
#ct{margin-bottom:24px}.point{opacity:0;fill:var(--ink);stroke:var(--paper);stroke-width:2}
.slot:is(:focus,:hover)+.point{opacity:1}.slot:hover{fill:color-mix(in srgb,var(--ink) 5%,transparent)}
#tip{border:0;background:var(--ink);color:var(--paper);border-radius:8px;padding:10px 14px;z-index:1}
#proj>div{display:grid;grid-template-columns:1fr auto;gap:5px;font-size:13px;margin-top:12px;overflow-wrap:anywhere}
progress{width:100%;height:4px;appearance:none;grid-column:1/-1}progress::-webkit-progress-bar{background:var(--line)}progress::-webkit-progress-value{background:var(--ink);border-radius:2px}progress::-moz-progress-bar{background:var(--ink)}
.audience{grid-template-columns:repeat(3,1fr);gap:32px}
.audience section{border:0;padding:0}summary{font-weight:500}
#drawings{grid-template-columns:repeat(3,minmax(0,1fr))}
#drawings img{border-radius:10px}#drawings article{border-bottom:1px solid var(--line);padding-bottom:12px}
#drawings button{float:none;color:var(--ink)}#drawings footer{display:flex;gap:8px;margin-top:8px}
#drawings footer button:last-child{color:#c45347}
select{background:var(--soft);color:var(--ink);border:0;border-radius:7px;padding:6px;font:inherit}
#login{max-width:530px;margin-top:8vh}#login input{border-color:var(--line)}form button{border-radius:9px;padding:7px}#manage{background:var(--soft);color:var(--ink)}
@media(max-width:850px){.audience,.focus{grid-template-columns:1fr}#drawings{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){header{padding:12px 16px;flex-wrap:wrap;gap:8px}nav{flex-basis:100%;gap:16px}#drawings{grid-template-columns:1fr}.focus section{padding:16px}#range{width:auto;margin:0}#range button{min-height:40px}.top{gap:6px}.tile b,.tile:first-child b{font-size:22px}.tile{font-size:12px}#drawings button,nav button{min-height:44px}#login{margin-top:3vh}}
header strong small{font:500 12px system-ui;letter-spacing:0;color:var(--dim)}
</style>
<script type="module" data-room-cat nonce="${nonce}" src="/room-cat.js"></script>
</head>
<body>
<header><strong><span id="room-cat" aria-hidden="true"></span>Room${mock?' <small>데모</small>':''}</strong><nav id="nav" hidden>
<button id="overview">방문 통계</button>
${guest?'<button id="switchBook">방명록</button><button id="restrictions">차단 관리</button>':''}
<button type="button" id="out">로그아웃</button></nav></header>
<main id="login"><section><form id="f"><h1>관리자 로그인</h1><label for="t">비밀번호</label><input id="t" type="password" autocomplete="current-password" required><button type="submit">${guest?'방문 통계':'열기'}</button>${guest?'<button type="submit" id="manage">방명록</button>':''}<p id="msg" role="alert"></p></form></section></main>
<main id="book" hidden>
<div class="top"><h1 id="bookTitle">방명록</h1><div class="seg"><button id="toggleLock" hidden></button><button id="reloadBook">새로고침</button></div></div>
<p id="guestMsg" role="status"></p><div id="drawings"></div><button id="next" hidden>더 보기</button>
</main>
<main id="app" hidden>
<div class="top"><h1>방문 통계</h1><div class="seg" role="group" aria-label="기간" id="range"></div><div class="seg"><button type="button" id="again">새로고침</button></div></div>
<div class="tiles" id="tiles"></div>
<div class="focus"><section><h2 id="ct"></h2><div class="plot"><svg id="chart" role="group" aria-labelledby="ct"></svg><div id="tip" hidden></div></div></section>
<section><h2>프로젝트별 열람</h2><div id="proj"></div></section></div><div class="audience">
<section><h2>유입 경로</h2><div id="source"></div></section>
<section><h2>접속 국가</h2><div id="country"></div></section>
<section><h2>기기 종류</h2><div id="device"></div></section>
</div>
<details><summary>아바타 요청과 오류</summary><div id="model"></div></details>
<details><summary>시간별 기록</summary><div class="scroll" id="hours"></div></details>
<details><summary>집계 기준</summary><ul id="notes"></ul></details>
</main>
<script nonce="${nonce}">
(function(){'use strict';
var URL_=${JSON.stringify(dataUrl)},key='',D=null,days=1,$=function(i){return document.getElementById(i)};
var WHY={origin:'다른 출처나 주소창에서 바로 요청',rate:'같은 IP의 세션 발급 횟수 초과',no_session:'세션이 없거나 만료됨',used_up:'한 세션의 요청 횟수 초과',other:'그 밖의 잘못된 요청'};
function el(t,s,p){var e=document.createElement(t);if(s!=null)e.textContent=s;if(p)p.appendChild(e);return e}
function sv(t,a,p){var e=document.createElementNS('http://www.w3.org/2000/svg',t);for(var k in a)e.setAttribute(k,a[k]);p.appendChild(e);return e}
function sum(f){var n=0,full=false;D.rows.forEach(function(r){if(r.hour>from()&&f(r)){n+=r.n;if(r.n>=D.cap)full=true}});return{n:n,s:n.toLocaleString('ko-KR')+(full?' 이상':'')}}
function from(){return Math.floor(D.now/36e5)-days*24}
function is(m,k){return function(r){return r.metric===m&&(k===undefined||r.key===k)}}
function table(box,head,rows,none){box.replaceChildren();if(!rows.length){el('p',none,box).className='sub';return}var t=el('table',null,box),h=el('tr',null,el('thead',null,t)),b=el('tbody',null,t);head.forEach(function(x){el('th',x,h).scope='col'});rows.forEach(function(r){var tr=el('tr',null,b);r.forEach(function(x){el('td',x,tr)})})}
function kst(h){return new Date((h+9)*36e5)}
function label(h){var d=kst(h);return(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+d.getUTCHours()+'시'}
function breakdown(group,heading){
  var counts=new Map(),total=sum(is('visit')).n,known=0;
  (D.audience||[]).forEach(function(r){
    if(r.hour<=from()||r.group!==group)return;
    known+=r.n;
    counts.set(r.label,(counts.get(r.label)||0)+r.n);
  });
  if(known<total)counts.set('legacy',total-known);
  var names={direct:'직접 또는 미상',github:'GitHub',blog:'블로그',linkedin:'LinkedIn',other:'기타 사이트',google:'Google',naver:'네이버',search:'기타 검색',youtube:'YouTube',instagram:'Instagram',x:'X',phone:'휴대폰',tablet:'태블릿',desktop:'컴퓨터',unknown:'미상',legacy:'수집 전'};
  var regions=Intl.DisplayNames?new Intl.DisplayNames('ko',{type:'region'}):null;
  var rows=Array.from(counts).sort(function(a,b){return b[1]-a[1]}).map(function(pair){
    var k=pair[0],n=pair[1],label=names[k]||(regions&&group==='country'?regions.of(k):k);
    return [label,n.toLocaleString('ko-KR'),(100*n/total).toFixed(1)+'%'];
  });
  table($(group),[heading,'방문','비율'],rows,'방문 기록이 없습니다.');
}
function draw(){
breakdown('source','경로');breakdown('country','국가');breakdown('device','기기');

[].forEach.call($('range').children,function(b){b.setAttribute('aria-pressed',String(+b.dataset.d===days))});
var ts=[['방문 세션','visit'],['방 진입','room'],['상세 열람','project']];
$('tiles').replaceChildren();ts.forEach(function(t){var d=el('div',null,$('tiles'));d.className='tile';el('span',t[0],d);el('b',sum(is(t[1],t[2])).s,d)});
chart();
$('proj').replaceChildren();
var ranks=D.projects.map(function(p){var x=sum(is('project',p));return[p,x.s,x.n]}).sort(function(a,b){return b[2]-a[2]});
ranks.forEach(function(row){
 var line=el('div',null,$('proj'));el('span',row[0],line);el('b',row[1],line);
 var bar=el('progress',null,line);bar.max=Math.max(1,ranks[0][2]);bar.value=row[2];bar.setAttribute('aria-label',row[0]);
});
var m=[['파일 허용',sum(is('model_ok','file'))],['세션 발급',sum(is('model_ok','session'))]];Object.keys(WHY).forEach(function(k){m.push(['거절: '+WHY[k],sum(is('model_no',k))])});m.push(['서버 오류',sum(is('model_err'))]);
var any=m.some(function(r){return r[1].n>0});table($('model'),['구분','요청'],any?m.map(function(r){return[r[0],r[1].s]}):[],'모델 요청이 없습니다.');
var by={};D.rows.forEach(function(r){if(r.hour<=from())return;var o=by[r.hour]=by[r.hour]||{visit:0,room:0,project:0,ok:0,no:0,bot:0};if(r.metric==='model_ok'){if(r.key==='file')o.ok+=r.n}else if(r.metric==='model_no')o.no+=r.n;else if(r.metric in o)o[r.metric]+=r.n});
table($('hours'),['한국 시간','방문 세션','방 진입','상세 열람','모델 허용','모델 거절','봇'],Object.keys(by).sort(function(a,b){return b-a}).map(function(h){var o=by[h];return[label(+h),o.visit,o.room,o.project,o.ok,o.no,o.bot]}),'기록이 없습니다.');
$('notes').replaceChildren();
[
  '같은 탭에서 30분 이내에 이어진 활동은 한 세션으로 셉니다. 새 탭은 별도 세션입니다.',
  '세션마다 방 진입은 한 번, 상세 열람은 프로젝트별로 한 번 셉니다.',
  '유입 경로, 국가, 기기는 세션 기준입니다. 출처가 없으면 직접 또는 미상으로 표시하며 국가와 기기는 추정값입니다.',
  '아바타를 불러올 때마다 파일 3개를 요청합니다.',
  '봇으로 확인된 방문 '+sum(is('bot')).s+'건은 제외했습니다.',
  '항목별 시간당 상한은 '+D.cap.toLocaleString('ko-KR')+'건입니다. 상한에 도달하면 이상으로 표시합니다.',
  '집계 기록은 '+D.keep+'일 후 삭제합니다.'
].forEach(function(s){el('li',s,$('notes'))})}
function chart(){
var v=[],w,i,end=Math.floor(D.now/36e5);for(i=0;i<24;i++)v.push({n:0,r:0,h:days===1?end-23+i:i});
D.rows.forEach(function(r){if(r.hour<=from())return;var k=days===1?r.hour-end+23:kst(r.hour).getUTCHours();if(!v[k])return;if(r.metric==='visit')v[k].n+=r.n;if(r.metric==='room')v[k].r+=r.n});
$('ct').textContent=days===1?'시간별 방문 (한국 시간)':'시간대별 방문 합계 (한국 시간)';
var s=$('chart'),W=Math.max(230,s.clientWidth||s.parentNode.clientWidth),H=180,L=37,B=26,T=12,max=1;v.forEach(function(x){max=Math.max(max,x.n)});
var step=Math.pow(10,Math.floor(Math.log10(max)));if(max/step>5)step*=2;else if(max/step<2&&step>1)step/=2;var top=Math.max(1,Math.ceil(max/step)*step);
s.replaceChildren();s.setAttribute('viewBox','0 0 '+W+' '+H);function y(n){return T+(H-B-T)*(1-n/top)}
for(i=0;i<=top+1e-9;i+=step){sv('line',{x1:L,x2:W,y1:y(i),y2:y(i),'class':'grid'},s);sv('text',{x:L-6,y:y(i)+4,'text-anchor':'end'},s).textContent=i.toLocaleString('ko-KR')}
w=(W-L)/24;
var defs=sv('defs',{},s),gradient=sv('linearGradient',{id:'wash',x2:'0%',y2:'100%'},defs);
sv('stop',{offset:'0%','stop-color':'#62b491','stop-opacity':.68},gradient);
sv('stop',{offset:'100%','stop-color':'#62b491','stop-opacity':.04},gradient);
var line=v.map(function(x,i){return (i?'L':'M')+(L+w*(i+.5))+' '+y(x.n)}).join(' ');
sv('path',{d:line+' L'+(W-w/2)+' '+y(0)+' L'+(L+w/2)+' '+y(0)+'Z',fill:'url(#wash)'},s);
sv('path',{d:line,stroke:'var(--accent)','stroke-width':2,fill:'none','stroke-linejoin':'round'},s);
$('tip').hidden=true;
v.forEach(function(x,k){var cx=L+w*k+w/2,hh=days===1?kst(x.h).getUTCHours():k,name=days===1?label(x.h):hh+'시',g=sv('g',{},s);
var hit=sv('rect',{x:L+w*k,y:T,width:w,height:H-B-T,'class':'slot',tabindex:0,role:'img','aria-label':name+', 방문 세션 '+x.n+', 방 진입 '+x.r},g);
sv('circle',{cx:cx,cy:y(x.n),r:4,'class':'point','pointer-events':'none'},g);
if(k%(W<420?6:3)===0)sv('text',{x:cx,y:H-6,'text-anchor':'middle'},s).textContent=hh+'시';
function on(){var t=$('tip');t.replaceChildren();el('div',name,t);el('b','방문 세션 '+x.n.toLocaleString('ko-KR'),t);el('div','방 진입 '+x.r.toLocaleString('ko-KR'),t);t.hidden=false;var tw=t.offsetWidth;t.style.left=Math.max(0,Math.min(W-tw,cx-tw/2))+'px'}
function off(){$('tip').hidden=true}hit.addEventListener('pointerenter',on);hit.addEventListener('pointerleave',off);hit.addEventListener('focus',on);hit.addEventListener('blur',off)})}
function load(){var gen=generation;return fetch(URL_,{headers:{Authorization:'Bearer '+key},cache:'no-store',credentials:'omit'}).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(d){if(gen!==generation)return;D=d;$('range').replaceChildren();[1,7,d.keep].filter(function(x,i,a){return x<=d.keep&&a.indexOf(x)===i}).forEach(function(x){var b=el('button',x===1?'24시간':x+'일',$('range'));b.type='button';b.dataset.d=x;b.onclick=function(){days=x;draw()}});clearBook();activate('overview');draw()})}
function activate(id){
  $('login').hidden=true;$('nav').hidden=false;$('app').hidden=id!=='overview';$('book').hidden=id==='overview';
  for(var btn of $('nav').children)btn.setAttribute('aria-pressed',String(btn.id===id));
}
var blockedView=false,locked=false;
function noteError(e){
  if(e===401)return bad(e);
  $('guestMsg').textContent=e===409?'작성 제한을 적용할 수 없는 글입니다.':e===429?'요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.':'처리 결과를 확인하지 못했습니다. 새로고침해 주세요.';
}
var stamp=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function restriction(row,gen){
 var a=el('article',null,$('drawings'));
 el('b','차단 번호 '+row.ticket.slice(0,8),a);
 el('div',stamp.format(new Date(row.started*1000))+' 시작',a);
 el('div',stamp.format(new Date(row.expires*1000))+' 만료',a);
 var btn=el('button','차단 해제',a);
 btn.onclick=async function(){
   if(!confirm('이 네트워크의 작성 제한을 해제할까요?'))return;
   btn.disabled=true;
   try{await requestBook('?action=unblock&id='+encodeURIComponent(row.ticket),'POST');
     if(gen===generation){a.remove();$('guestMsg').textContent='차단을 해제했습니다.'}
   }catch(e){if(gen===generation)noteError(e)}finally{btn.disabled=false}
 };
}
var generation=0,urls=[],cursor=null,bookURL=URL_.slice(0,-4)+'guest';
function clearBook(){
  generation++;
  urls.forEach(function(u){URL.revokeObjectURL(u)});urls=[];cursor=null;
  $('drawings').replaceChildren();$('guestMsg').textContent='';$('next').hidden=true;
}
async function requestBook(query,method){
  var r=await fetch(bookURL+query,{method:method||'GET',headers:{Authorization:'Bearer '+key},cache:'no-store',credentials:'omit',redirect:'error'});
  if(!r.ok)throw r.status;
  return r;
}
function card(item,gen){
  var a=el('article',null,$('drawings')),img=el('img',null,a),q='?id='+encodeURIComponent(item.id);
  img.alt='그림 불러오는 중';
  if(item.deleting){img.hidden=true;el('p','비공개 상태입니다. 삭제를 다시 시도해 주세요.',a)}
  else requestBook(q).then(function(r){return r.blob()}).then(function(blob){
    if(gen!==generation||!a.isConnected)return;
    var src=URL.createObjectURL(blob);urls.push(src);img.alt=item.title;img.src=src;
  }).catch(function(){img.alt='그림을 불러오지 못했습니다.'});
  el('div',item.title,a);el('small',stamp.format(new Date(item.created_at)),a);
  var controls=el('footer',null,a),select=el('select',null,controls);
  select.setAttribute('aria-label','작성 제한 기간');
  [1,7,30].forEach(function(n){select.add(new Option(n+'일',String(n),n===30,n===30))});
  var ban=el('button','차단',controls),del=el('button','삭제',controls);
  if(item.deleting){del.textContent='삭제 재시도';del.setAttribute('aria-label',item.title+' 삭제 재시도')}
  if(item.deleting||Date.parse(item.created_at)+30*86400000<Date.now()){
    select.hidden=true;ban.hidden=true;
  }
  ban.onclick=async function(){
    if(!confirm('이 네트워크에서 '+select.value+'일간 글 작성을 차단할까요? 다른 사용자도 함께 차단되며 그림은 남습니다.'))return;
    ban.disabled=true;del.disabled=true;
    try{await requestBook(q+'&action=block&days='+select.value,'POST');
      if(gen===generation){ban.textContent='차단됨';select.disabled=true;$('guestMsg').textContent='차단 번호 '+item.id.slice(0,8)}
    }catch(e){if(gen===generation)noteError(e);ban.disabled=false}finally{del.disabled=false}
  };
  del.setAttribute('aria-label',item.title+' '+del.textContent);
  del.onclick=async function(){
    if(!confirm('“'+item.title+'” 그림을 영구 삭제할까요? 새 차단은 삭제 전에만 가능합니다. 기존 차단은 유지됩니다.'))return;
    del.disabled=true;ban.disabled=true;
    try{
      await requestBook(q,'DELETE');
      if(gen!==generation)return;
      if(img.src)URL.revokeObjectURL(img.src);
      a.remove();$('guestMsg').textContent='삭제했습니다.';
    }catch(e){
      if(gen!==generation)return;
      del.disabled=false;ban.disabled=select.disabled;
      if(e===502){
        img.hidden=true;ban.hidden=true;select.hidden=true;del.textContent='삭제 재시도';del.setAttribute('aria-label',item.title+' 삭제 재시도');
        $('guestMsg').textContent='공개를 중단했지만 삭제가 완료되지 않았습니다. 다시 시도해 주세요.';
        return;
      }
      $('guestMsg').textContent=e===429?'요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.':'삭제를 확인하지 못했습니다. 새로고침 후 다시 확인해 주세요.';
    }
  };
}
async function showBook(more,blocks){
  if(!more)blockedView=!!blocks;
  var mode=blockedView;
  if(!more){clearBook();$('toggleLock').hidden=true;}
  var gen=generation;
  $('next').disabled=true;$('reloadBook').disabled=true;$('guestMsg').textContent='불러오는 중…';
  try{
    var query=mode?'?action=status':'';
    if(more)query+=(mode?'&':'?')+'before='+encodeURIComponent(cursor);
    var r=await requestBook(query),d=await r.json();
    if(gen!==generation)return;
    activate(mode?'restrictions':'switchBook');
    $('bookTitle').textContent=mode?'차단 관리':'방명록';
    $('toggleLock').hidden=!mode;
    if(mode){locked=d.locked;$('toggleLock').textContent=locked?'글 받기 재개':'새 글 받기 중지'}
    d.items.forEach(function(item){if(mode)restriction(item,gen);else card(item,gen)});
    cursor=d.next;$('next').hidden=!cursor;
    $('guestMsg').textContent=$('drawings').childElementCount?'':mode?'차단된 네트워크가 없습니다.':'등록된 그림이 없습니다.';
  }catch(e){
    if(gen!==generation)return;
    if(e===401||!$('login').hidden)bad(e);
    else if(!$('app').hidden)alert('방명록을 열지 못했습니다.');
    else $('guestMsg').textContent='목록을 불러오지 못했습니다. 다시 시도해 주세요.';
  }finally{if(gen===generation){$('next').disabled=false;$('reloadBook').disabled=false}}
}
$('next').onclick=function(){showBook(true)};
$('reloadBook').onclick=function(){showBook(false,blockedView)};
$('toggleLock').onclick=async function(){
 if(!confirm(locked?'다시 그림을 받을까요?':'모든 방문자의 새 그림 등록을 중지할까요?'))return;
 var gen=generation;this.disabled=true;
 try{await requestBook('?action='+(locked?'unlock':'lock'),'POST');if(gen===generation)await showBook(false,true)}
 catch(e){if(gen===generation)noteError(e)}finally{this.disabled=false}
};
$('overview').onclick=function(){clearBook();if(D){activate('overview');draw()}else load().catch(bad)};
if($('restrictions'))$('restrictions').onclick=function(){showBook(false,true)};
if($('switchBook'))$('switchBook').onclick=function(){showBook(false)};
function close(m){clearBook();$('nav').hidden=true;$('book').hidden=true;key='';D=null;$('app').hidden=true;$('login').hidden=false;['source','device','country','tiles','proj','model','hours','chart'].forEach(function(i){$(i).replaceChildren()});$('msg').textContent=m||'';$('tip').replaceChildren();$('notes').replaceChildren();days=1;$('t').focus()}
function bad(e){close(e===401?'비밀번호가 맞지 않습니다.':e===429?'조회 한도에 도달했습니다. 잠시 후 또는 다음 UTC 날짜에 다시 시도해 주세요.':'불러오지 못했습니다. 잠시 뒤 다시 해 주세요.')}
$('f').addEventListener('submit',function(e){e.preventDefault();key=$('t').value;$('t').value='';$('msg').textContent='';if(e.submitter && e.submitter.id==='manage')showBook(false);else load().catch(bad)});
$('again').onclick=function(){load().catch(bad)};$('out').onclick=function(){close('')};
var rs=0;addEventListener('resize',function(){clearTimeout(rs);rs=setTimeout(function(){if(D&&!$('app').hidden)chart()},120)});
})();
</script>
</body>
</html>`;
