import {chromium} from '@playwright/test'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:900,height:830}})
p.on('pageerror',e=>{console.error(e);process.exitCode=1})
await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:5200/')?r.continue():r.abort())
for(const [act,month,day=4] of [['phone',1],['drink',1],['drink',7,4],['drink',7,5],['drink',10,12]]){
 await p.clock.setFixedTime(new Date(2026,month-1,day,12))
 await p.goto('http://127.0.0.1:5200/?time=day&weather=clear&fx=0&act='+act+'&month='+month+'&temp='+(month===1?1:month===10?15:29))
 await p.waitForFunction(()=>window.__dbg?.avatar.vrm!=null && !document.getElementById("boot"))
 const report=await p.evaluate(async ([act,month,step])=>{
 const {SHOW}=await import('/src/room/shared.ts')
 const kind=Object.keys(SHOW).filter(k=>k.startsWith('cup_')&&SHOW[k].cur>.5)
 const {avatar,poseVRM,scene,cup}=window.__dbg,v=avatar.vrm,phone=act==='phone',ice=month===7
 let hands,prop=cup
 scene.traverse(o=>{if(o.isSkinnedMesh&&[o.material].flat().some(m=>m.name==='Hands'))hands=o;if(phone&&o.children.some(c=>c.material?.color?.getHex()===0xfffefd))prop=o})
 if(!hands||prop===cup&&phone)throw Error('missing')
 // 가을 호박 컵은 둥근 식으로 잴 수 없어, 실제 메시에서 높이와 각도마다 바깥 반지름을 뽑아 견준다
 let table=null
 cup.updateWorldMatrix(true,true)
 if(month===10)cup.traverse(o=>{if(!o.isMesh||!/PumpkinMug/.test(o.name))return
 table??=new Float32Array(75*180);const P=o.geometry.attributes.position,X=o.geometry.index,M=cup.matrixWorld.clone().invert().multiply(o.matrixWorld),t=[0,1,2].map(()=>hands.position.clone())
 for(let i=0,n=X?X.count:P.count;i<n;i+=3){for(let k=0;k<3;k++)t[k].fromBufferAttribute(P,X?X.getX(i+k):i+k).applyMatrix4(M)
 for(let u=0;u<=8;u++)for(let w=0;w<=8-u;w++){const [x,y,z]=['x','y','z'].map(c=>t[0][c]+(t[1][c]-t[0][c])*u/8+(t[2][c]-t[0][c])*w/8),h=Math.floor(y/.004),g=Math.floor((Math.atan2(z,x)/Math.PI+1)*90)%180;if(h>=0&&h<75)table[h*180+g]=Math.max(table[h*180+g],Math.hypot(x,z))}}})
 if(month===10&&!table)throw Error('pumpkin mug missing')
 const round=(x,y,z)=>{const h=Math.floor(y/.004),R=h<0?.09:h<75&&table[h*180+Math.floor((Math.atan2(z,x)/Math.PI+1)*90)%180];return Math.max(R?Math.hypot(x,z)-R:.2,-y)}
 const a=hands.position.clone(),M=hands.matrixWorld.clone(),count=hands.geometry.attributes.position.count
 const worst=[1,1],peak=[0,0],where=[],gap=[0,0],bad=[0,0],at=[]
 for(let i=0;i<=720;i+=step){
 poseVRM(i/60,0);v.humanoid.update();v.scene.updateMatrixWorld(true);prop.updateWorldMatrix(true,false)
 M.copy(prop.matrixWorld).invert().multiply(hands.matrixWorld)
 const min=[1,1]
 for(let j=0;j<count;j++){
 hands.getVertexPosition(j,a).applyMatrix4(M)
 const {x,y,z}=a,side=x>0?1:0
 let d=phone?Math.max(Math.abs(x)-.0845,Math.abs(y)-.171,Math.abs(z)-.014):Math.max(Math.hypot(x,z)-(ice?.084+.0607*Math.max(0,y):.1135+.075*Math.max(0,y)),-y,y-(ice?.283:.203))
 if(phone)d=Math.min(d,Math.max(Math.abs(x-.033)-.045,Math.abs(y-.117)-.046,Math.abs(z-.021)-.012))
 if(table)d=round(x,y,z)
 else if(!ice&&!phone)d=Math.min(d,Math.max(Math.abs(x-.174)-.055,Math.abs(y-.1)-.09,Math.abs(z)-.028))
 min[side]=Math.min(min[side],d)
 if(d<worst[side]){worst[side]=d;peak[side]=i;where[side]=[x,y,z].map(q=>+q.toFixed(3))}
 }
 for(let k=0;k<2;k++){if(min[k]<0)bad[k]++;if(min[k]>gap[k]){gap[k]=min[k];at[k]=i}}
 }
 return {kind,count,worst,peak,where,gap,bad,at}
 },[act,month,Number(process.argv[2]||1)]);console.log(act,month,report);if(report.bad.some(Boolean))process.exitCode=1
}
}finally{await b.close()}
