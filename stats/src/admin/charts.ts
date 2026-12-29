export const charts = `function chart(){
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
`;
