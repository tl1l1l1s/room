import {readFileSync} from 'node:fs';
import {illustration, messages} from '../src/branding/errors.js';
const css = readFileSync(new URL('../src/branding/errors.css',import.meta.url),'utf8');

export function writeErrors(write,root) {
  for (const [kind,[ko,en]] of Object.entries(messages)) {
    const code = /^\d+$/.test(kind) ? kind : '';
    const destination = ['400','403','404'].includes(kind);
    const title = code || (kind === 'offline' ? 'Offline' : 'Room');
    const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><meta name="robots" content="noindex"><title>${title}</title>
<style>
*{box-sizing:border-box}
body{margin:0;display:grid;place-items:center;min-height:100vh;min-height:100dvh;background:#201e26;color:#faf6f2;font:16px/1.45 -apple-system,BlinkMacSystemFont,sans-serif;text-align:center}
main{padding:32px 16px}
h1{margin:0;font-size:clamp(20px,3vw,24px);letter-spacing:-.035em;word-break:keep-all;text-wrap:balance}
a{display:flex;width:fit-content;justify-content:center;align-items:center;margin:8px auto 0;min-height:44px;text-decoration:none;color:#d6d2e1;font-weight:500;font-size:15px;letter-spacing:-.02em}
a.primary{min-width:176px;min-height:48px;padding:0 22px;background:#b7baff;color:#201e32;font-weight:600;border-radius:99px;margin-top:30px}
a:focus-visible{outline:2px solid white;outline-offset:4px}
a.primary:hover{background:#caccff}a.secondary:hover{text-decoration:underline}
:lang(ko) .en,:lang(en) .ko{display:none}
${css}
@media(max-height:420px){main{padding:12px}.boot-cat{width:76px;margin-bottom:6px}a.primary{margin-top:12px}}
</style>
<script>try{const lang=localStorage.getItem('room.portfolio.lang')||navigator.language;document.documentElement.lang=lang.startsWith('ko')?'ko':'en'}catch{}</script></head>
<body><main>
<div class="boot-cat">${illustration(kind)}</div>
${code ? '<span class="error-code">'+code+'</span>':''}
<h1><span class="ko">${ko}</span><span class="en">${en}</span></h1>
<a class="primary" href="${root}"><span class="ko">${destination?'방으로 가기':'다시 시도'}</span><span class="en">${destination?'Go to Room':'Try again'}</span></a>
<a class="secondary" href="${root}projects/"><span class="ko">프로젝트 보기 ↗</span><span class="en">View projects ↗</span></a>
</main></body></html>`;
    write(kind==='404'?'404.html':'errors/'+kind+'.html',html);
  }
}
