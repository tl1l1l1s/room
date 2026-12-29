import {chromium} from '@playwright/test'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1000,height:800}})
p.on('pageerror',e=>{console.error(e);process.exitCode=1})
p.on('response',r=>{if(r.status()>=400)throw Error(r.url())})
await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:5200/')?r.continue():r.abort())
for(const [month,day] of [[1,4],[7,4],[7,5]]){
 await p.clock.setFixedTime(new Date(2026,month-1,day,12))
 await p.goto('http://127.0.0.1:5200/?weather=clear&time=day&fx=0&month='+month+'&temp='+(month===1?0:30)+'&act=phone')
 await p.waitForFunction(()=>window.__dbg?.avatar.vrm!=null && !document.getElementById("boot"))
 await p.waitForTimeout(1200)
 console.log(await p.evaluate(async()=>{
 const d=window.__dbg,{pickVisit}=await import('/src/avatar/behave.ts')
 const sample=[...new Set(Array.from({length:500},(_,i)=>pickVisit(false,!!d.now.want.winter,i/500)))]
 if(sample.includes('blanket')!==!!d.now.want.winter||!sample.includes('phone')||!sample.includes('drink')||sample.includes('stretch'))throw Error('pool')
 window.clicked=0;const tap=d.actions.cup;d.actions.cup=()=>{window.clicked++;tap()}
 return {month:d.now.want.month,sample}
 }))
 for(const [act,sec] of [['phone',3],['drink',3],['drink',9],['blanket',3]]){
 await p.evaluate(async([act,sec])=>{
 const d=window.__dbg;d.QS.set('act',act);d.QS.set('moment',String(sec));(await import('/src/avatar/behave.ts')).restBehave();d.poseVRM(sec,0)
 },[act,sec])
 await p.waitForTimeout(400)
 const pos=await p.evaluate(()=>{
 const {cup,cam,renderer,pick,beh}=window.__dbg,r=renderer.domElement.getBoundingClientRect()
 const project=v=>{v.project(cam);return [r.x+(v.x+1)*r.width/2,r.y+(1-v.y)*r.height/2]}
 const point=project(cup.localToWorld(cup.position.clone().set(0,.11,0)))
 if(beh.act==='phone')window.pad=cup.localToWorld(cup.position.clone().set(0,.11,0))
 const old=project(window.pad.clone())
 return {point,hit:pick(...point)?.userData.act,old:pick(...old)?.userData.act,clicks:window.clicked}
 })
 await p.mouse.click(...pos.point)
 const result=await p.evaluate(async()=>{
 const {cupIn,SHOW}=window.__dbg,{steam}=await import('/src/room/props.ts')
 let tilt=0,ice=0,puff=0
 for(let i=0;i<24;i++){await new Promise(r=>requestAnimationFrame(r));tilt=Math.max(tilt,Math.abs(cupIn.rotation.z));puff=Math.max(puff,...steam.children.map(x=>x.material.opacity));ice=Math.max(ice,...cupIn.children.filter(x=>x.userData.home).map(x=>x.rotation.z))}
 return {clicks:window.clicked,tilt,ice,puff,blanket:SHOW.cold.meshes[0].visible}
 })
 console.log(act,sec,pos,result)
 if(pos.hit!=='cup'||result.clicks!==pos.clicks+1||(act==='drink'?(pos.old==='cup'||result.tilt>1e-6):result.tilt===0)||(month===7?result.ice===0:result.puff===0)||result.blanket!==(month===1&&act!=='blanket'))process.exitCode=1
 }
}
}finally{await b.close()}
