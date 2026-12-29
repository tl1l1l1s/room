export const dashboard = `var WHY={origin:'다른 출처나 주소창에서 바로 요청',rate:'같은 IP의 세션 발급 횟수 초과',no_session:'세션이 없거나 만료됨',used_up:'한 세션의 요청 횟수 초과',other:'그 밖의 잘못된 요청'};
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
`;
