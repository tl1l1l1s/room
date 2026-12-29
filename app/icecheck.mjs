import {chromium} from '@playwright/test'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1000,height:800}})
p.on('pageerror',e=>{console.error(e);process.exitCode=1})
p.on('response',r=>{if(r.status()>=400)throw Error(r.url())})
await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:5200/')?r.continue():r.abort())
await p.goto('http://127.0.0.1:5200/?act=idle&weather=clear&time=day&month=7&temp=30&fx=0')
await p.waitForFunction(()=>window.__roomInfo,undefined,{timeout:15000})
await p.waitForFunction(()=>window.__dbg?.avatar.vrm!=null,undefined,{timeout:20000})
await p.waitForFunction(()=>!document.getElementById("boot"))
const result=await p.evaluate(async()=>{
 const {avatar,poseVRM,QS}=window.__dbg,{restBehave}=await import("/src/avatar/behave.ts")
 const v=avatar.vrm, bones=Object.entries(v.humanoid.normalizedHumanBones).filter(([n])=>!n.includes('Eye'))
 const out=[]
 for(const act of ['phone','drink','blanket']){
 const gesture=false
 QS.set('act',act);restBehave();poseVRM(0,0)
 if(gesture)avatar.cue(act)
 // Freeze random glances and extra gestures while sampling the periodic base pose.
 let first,prev,before,last,peak=0,worst='',slip=0,jitter=0,join=0,velocity=0,base
 const foot=()=>['left','right'].flatMap(s=>{const f=v.humanoid.getNormalizedBoneNode(s+'Foot');return [f.localToWorld(f.position.clone().set(0,0,0)),f.localToWorld(f.position.clone().set(0,-.05,.1))]})
 for(let i=0;i<=720;i++){
 poseVRM(i/60,gesture&&i>0?1/60:0,false)
 const sample=bones.map(([,b])=>b.node.quaternion.clone())
 const feet=foot()
 if(!i){first=sample;base=feet}
 else{
 for(let j=0;j<feet.length;j++)slip=Math.max(slip,feet[j].distanceTo(base[j]))
 sample.forEach((q,j)=>{
 const delta=q.angleTo(prev[j])*180/Math.PI
 if(!Number.isFinite(delta))throw Error(bones[j][0])
 if(delta>peak){peak=delta;worst=bones[j][0]+'@'+i}
 const dq=prev[j].clone().invert().multiply(q)
 if(i===1)last=last??[]
 if(i===1)last[j]=dq
 if(before)jitter=Math.max(jitter,dq.angleTo(before[j].clone().invert().multiply(prev[j]))*180/Math.PI)
 if(i===720&&!gesture){join=Math.max(join,q.angleTo(first[j])*180/Math.PI);velocity=Math.max(velocity,dq.angleTo(last[j])*180/Math.PI)}
 })
 }
 before=prev;prev=sample
 }
 out.push({act,slip,peak,worst,jitter,join,velocity,ok:slip<.0001&&peak<(gesture?8:4)&&jitter<(gesture?3:1.5)&&join<.01&&velocity<.3})
 }
 return out
})
console.table(result);console.log(JSON.stringify(result))
if(result.some(r=>!r.ok))process.exitCode=1
}finally{await b.close()}
