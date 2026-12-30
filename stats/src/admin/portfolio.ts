export const portfolio = `var worksURL=URL_.slice(0,-4)+'portfolio',cards=[],version='',dirty=false,writing=false;
function changed(){dirty=true;$('saveWorks').disabled=false;$('workMsg').textContent='저장하지 않은 변경 사항이 있습니다.'}
function leaveWorks(){
  return $('portfolio').hidden || (!writing && (!dirty || confirm('저장하지 않은 변경을 버릴까요?')));
}
addEventListener('beforeunload',function(e){if(dirty||writing){e.preventDefault();e.returnValue=''}});
async function requestWorks(query,body){
  var r=await fetch(worksURL+query,{method:body?'POST':'GET',body:body,headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error'});
  if(!r.ok)throw r.status;
  return r;
}
function workError(e){
  if(e===401)return bad(e);
  $('workMsg').textContent=e===409?'다른 곳에서 수정했습니다. 새로고침 후 다시 확인해 주세요.':e===413?'사진 용량이 너무 큽니다.':e===429?'요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.':e===400?'제목과 사진을 확인해 주세요.':'처리하지 못했습니다. 다시 시도해 주세요.';
}
function field(box,obj,k,title,long){
  var label=el('label',title,box),input=el(long?'textarea':'input',null,label);
  input.value=obj[k]||'';
  input.oninput=function(){obj[k]=input.value;changed()};
  return input;
}
function move(list,i,d){
  var pair=list.splice(i,1)[0];list.splice(i+d,0,pair);changed();
}
function orderButtons(box,list,i,render){
  [-1,1].forEach(function(d){
    var b=el('button',d<0?'앞으로':'뒤로',box);
    b.disabled=!list[i+d];b.onclick=function(){move(list,i,d);render(i+d)};
  });
}
async function photo(img,src,gen){
  if(!src)return;
  img.alt='사진 미리보기';
  if(/^([.][/]work[/])?[a-zA-Z0-9_.-]+$/.test(src)&&!src.startsWith('upload-')){
    img.src='/work/'+src.split('/').pop();
    if(src.includes('/'))return;
    img.onerror=function(){img.onerror=null;remote()};
    return;
  }
  if(src.includes('/')){img.alt='외부 사진';return}
  await remote();
  async function remote(){
    try{
      var blob=await (await requestWorks('?image='+encodeURIComponent(src))).blob();
      if(gen!==generation||!img.isConnected)return;
      var u=URL.createObjectURL(blob);urls.push(u);img.src=u;
    }catch(e){if(gen===generation)img.alt='미리보기 없음'}
  }
}
function editWork(index,showPhotos){
  var w=cards[index],gen=generation,box=$('editor'),pick=$('workPick');
  urls.forEach(function(u){URL.revokeObjectURL(u)});urls=[];
  box.replaceChildren();pick.replaceChildren();
  cards.forEach(function(c,i){pick.add(new Option((i+1)+'. '+c.title,String(i)))});
  pick.selectedIndex=index;
  if(!w){$('workMsg').textContent='등록된 프로젝트가 없습니다.';return}
  var order=el('div',null,box);order.className='seg';el('b','프로젝트 순서',order);
  orderButtons(order,cards,index,function(next){editWork(next,!gallery.hidden)});
  var tabs=el('div',null,box),textTab=el('button','프로젝트 정보',tabs),photoTab=el('button','사진',tabs);
  tabs.className='workTabs';
  var copy=el('div',null,box),gallery=el('div',null,box);
  gallery.id='workPhotos';
  var loaded=false;
  function panel(photos){
    if(photos&&!loaded){
      loaded=true;
      gallery.querySelectorAll('img').forEach(function(img,i){photo(img,pictures[i].src,gen)});
    }
    copy.hidden=photos;gallery.hidden=!photos;
    textTab.setAttribute('aria-pressed',String(!photos));photoTab.setAttribute('aria-pressed',String(photos));
  }
  textTab.onclick=function(){panel(false)};photoTab.onclick=function(){panel(true)};
  function textFields(container,info){
    var parent=el('div',null,container);parent.className='workText';
    var title=field(parent,info,'title','제목');
    if(info===w)title.addEventListener('input',function(){pick.options[index].text=(index+1)+'. '+title.value});
    field(parent,info,'category','분류');
    field(parent,info,'tagline','한 줄 소개').maxLength=60;
    field(parent,info,'body_md','본문 (Markdown)',true);
    if(info.facts)Object.keys(info.facts).forEach(function(k){field(parent,info.facts,k,({team:'팀',role:'역할',period:'기간',award:'수상'})[k]).maxLength=60});
  }
  textFields(copy,w);
  if(w.en){var english=el('details',null,copy);el('summary','영어 버전',english);textFields(english,w.en)}
  var pictures=w.images||[],lead=w.image;
  if(lead){
    pictures=pictures.slice();var at=pictures.findIndex(function(p){return p.src===lead});
    pictures.unshift(at<0?{src:lead}:pictures.splice(at,1)[0]);
  }
  function syncPictures(){
    w.image=pictures[0]?.src;
    w.images=pictures.length>12?pictures.slice(1):pictures;
  }
  function update(at){
    syncPictures();changed();editWork(index,true);
    var rows=box.querySelectorAll('article');
    if(rows.length)rows[Math.min(at,rows.length-1)].scrollIntoView({block:'nearest'});
  }
  photoTab.textContent='사진 ('+pictures.length+')';
  var bar=el('div',null,gallery);bar.className='photoBar';
  el('small','첫 사진이 대표 사진입니다. 파일은 즉시 업로드되며 목록에서 빼도 보관됩니다.',bar);
  var replace=null;
  pictures.forEach(function(p,i){
    var row=el('article',null,gallery),thumb=el('div',null,row);
    el('b',i===0?'대표 사진':'사진 '+(i+1),thumb);el('img',null,thumb);
    var fields=el('div',null,row);field(fields,p,'name','사진 이름').maxLength=40;field(fields,p,'caption','설명').maxLength=200;
    if(w.en){
      var en=el('details',null,fields);el('summary','영어',en);
      field(en,p,'name_en','사진 이름').maxLength=40;field(en,p,'caption_en','설명').maxLength=200;
    }
    fields.addEventListener('input',syncPictures);
    var controls=el('div',null,fields);controls.className='seg';orderButtons(controls,pictures,i,update);
    el('button','사진 교체',controls).onclick=function(){replace=p;file.click()};
    el('button','목록에서 빼기',controls).onclick=function(){if(confirm('이 사진을 목록에서 뺄까요? 파일은 유지됩니다.')){pictures.splice(i,1);update(i)}};
  });
  panel(!!showPhotos);
  var add=el('button','사진 추가 ('+pictures.length+'/12)',bar),file=el('input',null,gallery);
  file.type='file';file.accept='image/jpeg,image/png,image/webp';file.hidden=true;
  add.disabled=pictures.length>=12;add.onclick=function(){replace=null;file.click()};
  file.onchange=async function(){
    var f=file.files[0];if(!f)return;
    writing=true;$('workFields').disabled=true;$('saveWorks').disabled=true;$('workMsg').textContent='사진을 준비하고 있습니다.';
    try{
      if(f.size>16000000)throw 413;
      var bmp=await createImageBitmap(f),canvas=document.createElement('canvas'),scale=Math.min(1,3200/Math.max(bmp.width,bmp.height));
      canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));
      var g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();
      var jpg=await new Promise(function(resolve){canvas.toBlob(resolve,'image/jpeg',.92)});
      if(!jpg||jpg.size>4000000)throw 413;
      if(gen!==generation)return;
      var saved=await (await requestWorks('?image=1',jpg)).json();
      if(gen===generation){
        if(replace)Object.assign(replace,saved);else pictures.push(saved);
        update(replace?pictures.indexOf(replace):pictures.length-1);
      }
    }catch(e){if(gen===generation)workError(e)}
    finally{file.value='';writing=false;$('workFields').disabled=false;$('saveWorks').disabled=!dirty}
  };
}
async function showWorks(){
  if(!leaveWorks())return;
  clearBook();var gen=generation;
  try{
    var data=await (await requestWorks('')).json();
    if(!data.version){
      var base=await fetch('/portfolio.json',{cache:'no-store'});
      if(base.ok)data.items=await base.json();else if(base.status!==404)throw base.status;
    }
    if(gen!==generation)return;
    cards=data.items;version=data.version;
    cards.forEach(function(w){if(!w.slug)w.slug='w'+w.sort});
    activate('switchWorks');$('workMsg').textContent='';$('saveWorks').disabled=true;
    editWork(0);
  }catch(e){if(gen===generation){if(e===401||!$('login').hidden)bad(e);else alert('포트폴리오를 열지 못했습니다.')}}
}
$('workPick').onchange=function(){editWork(this.selectedIndex)};
$('saveWorks').onclick=async function(){
  var gen=generation,index=$('workPick').selectedIndex;
  if(!dirty||writing)return;
  if(cards.some(function(c){return !c.title.trim()||(c.en&&!c.en.title.trim())})){workError(400);return}
  writing=true;this.disabled=true;$('workFields').disabled=true;$('workMsg').textContent='저장 중입니다.';
  try{
    var items=cards.map(function(w,i){return Object.assign({},w,{sort:i+1})});
    var data=await (await requestWorks('',JSON.stringify({version:version,items:items}))).json();
    if(gen!==generation)return;
    cards=data.items;version=data.version;dirty=false;editWork(index,!$('workPhotos').hidden);
    $('workMsg').textContent='저장했습니다. 사이트를 새로고침해 주세요.';
  }catch(e){if(gen===generation)workError(e)}
  finally{writing=false;this.disabled=!dirty;$('workFields').disabled=false}
};
if($('switchWorks'))$('switchWorks').onclick=showWorks;
`;
