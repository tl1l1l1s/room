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
#drawings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;align-items:start}
#drawings article{max-width:480px;overflow-wrap:anywhere}
#drawings img{display:block;width:100%;aspect-ratio:4/3;background:var(--line)}
#drawings small{color:var(--dim)}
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
#drawingEdit{width:min(94vw,420px);padding:22px}
#drawingForm>*{min-width:0}
#drawingForm input{display:block;width:100%;font-size:16px}
#drawingCanvas{width:100%;max-height:36vh;object-fit:contain}
#drawingError{color:var(--accent)}
#drawingError:empty{display:none}
#drawingForm button{flex:1;min-height:44px}
#drawingSave:hover{color:var(--paper)}
#drawingCancel{color:var(--ink);background:var(--line)}
#drawingEdit,#preview{border:0;border-radius:14px;background:var(--paper);color:var(--ink)}#preview{text-align:right}
#drawingEdit::backdrop,#preview::backdrop{background:#000a}
#preview img{display:block;max-width:100%;max-height:75vh}
#book .top .seg{gap:14px}
#book #addDrawing,#saveWorks,.photoBar button{background:var(--ink);color:var(--paper);padding:0 16px;border-radius:10px;font-weight:600}
#drawings .drawing{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--paper);box-shadow:0 3px 12px #18203008}
#drawings .zoom{display:block;position:relative;width:100%;overflow:hidden}
.zoom span{position:absolute;bottom:10px;right:10px;color:white;background:#12191dc9;border-radius:20px;padding:5px 10px;font-size:12px}
.drawingInfo,.drawingActions,.photoBar{display:flex;align-items:center;gap:8px;justify-content:space-between}
.drawingInfo{padding:16px 16px 8px}
.drawingInfo span{font-size:12px;font-weight:650;color:var(--dim);background:var(--soft);padding:4px 10px;border-radius:20px}
.drawingInfo .visible{color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--paper))}
.drawing h2,.drawing p{margin:0 16px}
.drawingActions{padding:14px 16px}
.drawingActions button,#editor .seg button,#next{border-radius:9px;background:var(--soft);padding:0 12px;color:var(--ink);font-weight:500}
.drawingActions button{flex:1}
.drawing details{margin:0;padding:0 16px}
.drawing summary{line-height:44px;font-size:13px}
#drawings footer{display:flex;gap:8px;padding-bottom:12px}
#drawings footer button:last-child,#editor article .seg button:last-child{color:light-dark(#ac3934,#ff928c)}
#next{display:block;margin:24px auto;width:min(100%,320px)}
#guestMsg:not(:empty),#workMsg:not(:empty){background:var(--soft);border-radius:9px;padding:10px 14px;font-size:14px}
select{background:var(--soft);color:var(--ink);border:0;border-radius:7px;padding:6px;font:inherit}
#login{max-width:530px;margin-top:8vh}#login input{border-color:var(--line)}form button{border-radius:9px;padding:7px}#manage{background:var(--soft);color:var(--ink)}
@media(max-width:850px){.audience,.focus{grid-template-columns:1fr}#drawings{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){header{padding:12px 16px;flex-wrap:wrap;gap:8px}nav{flex-basis:100%;gap:16px}#drawings{grid-template-columns:1fr}.focus section{padding:16px}#range{width:auto;margin:0}#range button{min-height:40px}.top{gap:6px}.tile b,.tile:first-child b{font-size:22px}.tile{font-size:12px}#drawings button,nav button{min-height:44px}#login{margin-top:3vh}}
nav,#drawings footer{flex-wrap:wrap}
#portfolio{max-width:840px}
#portfolio .top{position:sticky;top:0;background:var(--paper);z-index:1;padding:12px 0}
#workMsg{margin:0;flex-basis:100%}
#workMsg:empty{display:none}
#workPick{font-weight:600}
.workTabs{display:flex;gap:4px;padding:4px;background:var(--soft);border-radius:12px;margin:20px 0}
.workTabs button{flex:1;border-radius:9px;font-weight:600}
.workTabs [aria-pressed=true]{background:var(--paper);box-shadow:0 1px 4px #15243318;text-decoration:none}
.workText{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:16px}
.workText label:nth-child(3),.workText label:nth-child(4){grid-column:1/-1}
.photoBar{gap:18px;margin:20px 0;color:var(--dim)}
.photoBar button{flex:none}
#editor article b{font-size:13px;display:block;margin-bottom:8px;color:var(--accent)}
#editor .seg b{margin-right:auto;font-size:14px}
#editor article .seg button{padding:0 9px}
#editor article .seg button:last-child{margin-left:auto}
#editor input:focus,#editor textarea:focus{outline:2px solid var(--accent);outline-offset:1px}
#book button:hover,#portfolio button:hover{text-decoration:none;filter:brightness(.92)}
button:disabled{opacity:.45;cursor:default}
#workFields{border:0;padding:0;min-width:0}
#workPick,#editor input,#editor textarea{display:block;width:100%;color:var(--ink);font:inherit;border:1px solid var(--line);border-radius:9px;padding:9px;background:var(--paper);margin-top:5px}
#editor label{display:block;margin:9px 0;color:var(--dim);font-size:14px}
#editor textarea{min-height:220px;resize:vertical;line-height:1.6}
#editor .seg{flex-wrap:wrap;gap:8px;margin-top:8px}
#editor article{display:grid;grid-template-columns:minmax(80px,28%) minmax(0,1fr);align-items:start;gap:20px;border:1px solid var(--line);border-radius:14px;padding:16px;margin-top:16px;scroll-margin-top:132px}
#editor img{width:100%;max-height:180px;object-fit:contain;border-radius:8px;background:var(--soft)}
#editor details{padding:12px 0}
@media(max-width:760px){
header{position:relative;flex-wrap:wrap;padding:12px 16px 0;gap:6px}
#nav{flex-basis:100%;gap:4px;justify-content:space-between}
#out{position:absolute;right:16px;top:6px}
#book .top{gap:6px}#book .top .seg{gap:10px}
#book #addDrawing,#saveWorks,.photoBar button{padding:0 10px}
#book button,#portfolio button,#drawingForm input,#workPick{min-height:44px}
#editor article,.workText{grid-template-columns:minmax(0,1fr);gap:0}
#editor article .seg{display:grid;grid-template-columns:1fr 1fr}
#editor article .seg button:last-child{margin-left:0}
#editor input,#editor textarea,#workPick{font-size:16px}
.photoBar{flex-wrap:wrap;gap:10px}
}
header strong small{font:500 12px system-ui;letter-spacing:0;color:var(--dim)}
`;
