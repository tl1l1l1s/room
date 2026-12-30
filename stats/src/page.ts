import { styles } from './admin/styles.ts';
import { dashboard } from './admin/dashboard.ts';
import { charts } from './admin/charts.ts';
import { guestbook } from './admin/guestbook.ts';
import { session } from './admin/session.ts';

/** 소유자용 화면. 비밀번호는 이 페이지의 변수에만 있고, 새로고침하면 사라진다 */
export const page = (nonce: string, dataUrl: string, mock = false, guest = false): string => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Needs access</title>
<style nonce="${nonce}">
${styles}</style>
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
<div id="refreshMsg" role="status" hidden></div>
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
${dashboard}${charts}function load(){var gen=generation;return fetch(URL_,{headers:{Authorization:'Bearer '+key},cache:'no-store',credentials:'same-origin'}).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(d){if(gen!==generation)return;D=d;$('refreshMsg').hidden=true;$('range').replaceChildren();[1,7,d.keep].filter(function(x,i,a){return x<=d.keep&&a.indexOf(x)===i}).forEach(function(x){var b=el('button',x===1?'24시간':x+'일',$('range'));b.type='button';b.dataset.d=x;b.onclick=function(){days=x;draw()}});clearBook();activate('overview');draw()})}
function activate(id){
  $('login').hidden=true;$('nav').hidden=false;$('app').hidden=id!=='overview';$('book').hidden=id==='overview';
  for(var btn of $('nav').children)btn.setAttribute('aria-pressed',String(btn.id===id));
}
${guestbook}${session}})();
</script>
</body>
</html>`;
