export const styles = `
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
`;
