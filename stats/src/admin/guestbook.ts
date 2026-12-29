export const guestbook = `var blockedView=false,locked=false;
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
  var r=await fetch(bookURL+query,{method:method||'GET',headers:{Authorization:'Bearer '+key},cache:'no-store',credentials:'same-origin',redirect:'error'});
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
`;
