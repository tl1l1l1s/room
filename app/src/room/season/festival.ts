import * as THREE from 'three';
import { scene } from '../../core/stage';
import { SHOW, type RoomMesh } from '../shared';

import { lathe, Kit, T, S, RZ, RY, mul, tube, ball, rbox, cyl } from './kit';

function pouch(){
  const k=new Kit(.2), M=T(-2.1,3.694,-3.876), gold='#f1cc87', cord='#79343b';
  const cloth=lathe([[0,-.171],[.083,-.166],[.15,-.145],[.187,-.109],[.207,-.05],[.208,.002],[.196,.046],[.169,.094],[.125,.141],[.086,.177],[.08,.19],[.094,.212],[.118,.244],[.119,.258],[.112,.266],[.104,.268],[.096,.262],[.082,.24],[.06,.203],[0,.189]],80);
  const p=cloth.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i), a=Math.atan2(p.getX(i),p.getZ(i)), fold=Math.max(0,Math.min(1,(y-.06)/.125));
    const w=1+fold*(.066*Math.cos(a*10)+.023*Math.sin(a*6));
    p.setXYZ(i,p.getX(i)*w,y+Math.max(0,y-.203)*.1*Math.cos(a*8),p.getZ(i)*w*.53);
  }
  cloth.computeVertexNormals();
  k.add(cloth,M,['#973043','#d55b56']);
  k.add(ball(.02,20),T(-2.1,4.19,-3.975),'#996c4c');
  for(const s of [-1,1]){
    k.add(tube([[0,.504,-.099],[s*.017,.49,-.096],[s*.063,.305,-.063],[s*.083,.19,0],[s*.059,.186,.034],[0,.185,.046]],.006),M,cord);
    k.add(tube([[0,.186,.047],[s*.075,.174,.056],[s*.166,.15,.058],[s*.22,.094,.044],[s*.228,.017,.041],[s*.218,s===1?-.051:-.025,.043]],.0065),M,cord);
    k.add(ball(.012,18),mul(M,T(s*.218,s===1?-.051:-.025,.043)),gold);
  }
  k.add(ball(.017,20),mul(M,T(0,.185,.049)),gold);
  const stroke=(x:number,y:number,u:number,v:number)=>{
    const pts:[number,number,number][]=[];
    for(let j=0;j<=6;j++){
      const a=(x+(u-x)*j/6)*.001,b=(y+(v-y)*j/6)*.001;
      const radius=b>.046?.196-.56*(b-.046):b>0?.208-.26*b:b>-.05?.208+.02*b:.207+.356*(b+.05);
      pts.push([a,b,.53*Math.sqrt(radius*radius-a*a)+.0025]);
    }
    k.add(tube(pts,.0059,10),M,gold);
  };
  stroke(-59,72,-45,57);stroke(-76,41,-33,41);stroke(-33,41,-80,-17);
  stroke(-55,14,-55,-77);stroke(-56,11,-32,-12);
  stroke(-20,66,77,66);
  for(const [x,y,u,v] of [[-10,45,66,12],[-17,-7,73,-70]]){
    stroke(x,y,u,y);stroke(x,y,x,v);stroke(u,y,u,v);stroke(x,v,u,v);
  }
  stroke(28,-7,28,-70);stroke(-17,-38,73,-38);
  return k;
}

function skull(){
  const k=new Kit(.25), M=T(-2.1,3.828,-3.864), bone='#f4e5cc', shade='#d6bfa6';
  k.add(ball(.022,16),T(-2.1,4.19,-3.97),'#ae8057');
  for(const s of [-1,1]){
    k.add(tube([[-2.1,4.19,-3.97],[-2.1+s*.06,4.09,-3.96],[-2.1+s*.12,3.99,-3.95]],.006),null,'#79574a');
    const B=mul(M,T(0,-.04,-.094),RZ(s*.9));
    k.add(cyl(.031,.031,.73,20),mul(B,T(0,-.365,0)),shade);
    for(const j of [-1,1])for(const d of [-1,1])
      k.add(ball(.043,18),mul(B,T(d*.031,j*.363,0),S(1,1,.84)),bone);
  }
  k.add(ball(.207,48),mul(M,T(0,.035,0),S(1.05,1,.56)),[shade,bone]);
  k.add(rbox(.245,.154,.144,.042),mul(M,T(0,-.135,.009)),shade);
  for(const s of [-1,1]){
    const E=mul(M,T(s*.092,-.004,.101),RY(s*.235),RZ(s*.25));
    k.add(ball(.073,32),mul(E,S(1.05,.9,.26)),'#b99a83');
    k.add(ball(.066,32),mul(E,T(0,.002,.005),S(1,.84,.24)),['#493440','#2e2431']);
    k.add(ball(.021,20),mul(M,T(s*.012,-.092,.108),RZ(s*.46),S(.82,1.25,.42)),'#463340');
    k.add(ball(.071,32),mul(E,T(0,.055,-.006),S(1.1,.21,.31)),bone);
    k.add(ball(.054,28),mul(M,T(s*.135,-.077,.062),RY(s*.31),RZ(s*.31),S(1,.61,.55)),[shade,bone]);
    k.add(ball(.067,28),mul(M,T(s*.046,-.11,.068),S(1.08,.77,.6)),bone);
    k.add(tube([[s*.147,-.093,.023],[s*.118,-.175,.028],[s*.089,-.213,.044],[0,-.226,.044]],.018),M,shade);
    for(const x of [.018,.054,.09]){
      const z=.09-.17*x;
      k.add(rbox(.033,.048,.034,.008),mul(M,T(s*x,-.164,z),RY(s*x*4)),bone);
      k.add(rbox(.032,.028,.03,.007),mul(M,T(s*x,-.206,z-.006),RY(s*x*4)), '#dfc9ae');
    }
  }
  return k;
}

// 원래 눈구멍의 구운 그림자가 남지 않도록 밝은 이마에서 조명 값을 가져온다.
function lights(m:RoomMesh):number[][]|null{
  const src=m.geometry, old=src.attributes.position;
  const forehead=Array.from({length:old.count},(_,i)=>i).filter(i=>old.getY(i)>3.91 && old.getZ(i)>-3.84);
  if(!forehead.length)return null;
  return ['aL0','aL1','aL2','aL3'].map(key=>{
    const a=src.attributes[key];
    return [0,1,2,3].map(j=>{
      const values=forehead.map(i=>a.getComponent(i,j)).sort((x,y)=>x-y);
      return values[Math.floor(.82*values.length)];
    });
  });
}
function install(m:RoomMesh,k:Kit,lit:number[][]){
  const src=m.geometry, g=k.build(),p=g.attributes.position,c=g.attributes.aCol;
  const n=g.attributes.normal;
  const alb=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i<p.count;i++)
    alb.setXYZW(i,Math.sqrt(c.getX(i)),Math.sqrt(c.getY(i)),Math.sqrt(c.getZ(i)),1);
  ['aL0','aL1','aL2','aL3'].forEach((key,q)=>{
    const b=new THREE.BufferAttribute(new Float32Array(p.count*4),4), light=lit[q];
    for(let i=0;i<p.count;i++){
      const shade=.8+.19*n.getZ(i)+.18*n.getY(i)-.06*n.getX(i);
      for(let j=0;j<4;j++)b.setComponent(i,j,light[j]*Math.sqrt(shade));
    }
    g.setAttribute(key,b);
  });
  g.setAttribute('aAlb',alb);g.setAttribute('aSeasonPart',g.attributes.aGlow);
  for(const key of ['aGlow','aCol','aSurf'])g.deleteAttribute(key);
  m.geometry=g;src.dispose();
}
// 숨겨진 장식은 그 상태가 처음 켜질 때 만든다.
const todo:{on:string;m:RoomMesh;lit:number[][];make:()=>Kit}[]=[];
export function finishFestival(){
  const a=scene.getObjectByName('g39_G_world_newyear') as RoomMesh|undefined;
  const b=scene.getObjectByName('g38_G_world_halloween') as RoomMesh|undefined;
  for(const [m,make] of [[a,pouch],[b,skull]] as [RoomMesh|undefined,()=>Kit][]){
    if(!m||m.geometry.attributes.aSeasonPart)continue;
    const lit=lights(m);
    if(!lit)continue;
    const on=Object.keys(SHOW).find(key=>SHOW[key].meshes.includes(m));
    if(on===undefined)install(m,make(),lit);
    else todo.push({on,m,lit,make});
  }
}
export function showFestival(on:Record<string,boolean>){
  for(let i=todo.length-1;i>=0;i--){
    if(!on[todo[i].on])continue;
    const [t]=todo.splice(i,1);
    try{install(t.m,t.make(),t.lit);}catch(e){console.error(e);}
  }
}
