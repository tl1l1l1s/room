export const session = `function close(m){clearBook();$('portfolio').hidden=true;$('nav').hidden=true;$('book').hidden=true;key='';D=null;$('app').hidden=true;$('login').hidden=false;['source','device','country','tiles','proj','model','hours','chart'].forEach(function(i){$(i).replaceChildren()});$('msg').textContent=m||'';$('tip').replaceChildren();$('notes').replaceChildren();days=1;$('t').focus()}
function bad(e){close(e===401?'비밀번호가 맞지 않습니다.':e===429?'조회 한도에 도달했습니다. 잠시 후 또는 다음 UTC 날짜에 다시 시도해 주세요.':'불러오지 못했습니다. 잠시 뒤 다시 해 주세요.')}
$('f').addEventListener('submit',function(e){e.preventDefault();key=$('t').value;$('t').value='';$('msg').textContent='';if(e.submitter && e.submitter.id==='manage')showBook(false);else if(e.submitter && e.submitter.id==='editWorks')showWorks();else load().catch(bad)});
$('again').onclick=async function(){
  var gen=generation,info=$('refreshMsg');
  this.disabled=true;
  try{await load()}catch(e){
    if(gen!==generation)return;
    if(e===401||e===403||!D){bad(e);return}
    info.textContent=e===429?'조회 한도에 도달해 이전 통계를 표시합니다.':'새로고침하지 못해 이전 통계를 표시합니다.';
    info.hidden=false;
  }finally{this.disabled=false}
};
$('out').onclick=function(){if(leaveWorks())close('')};
var rs=0;addEventListener('resize',function(){clearTimeout(rs);rs=setTimeout(function(){if(D&&!$('app').hidden)chart()},120)});
`;
