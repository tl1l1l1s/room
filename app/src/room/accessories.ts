import { mouthScale } from './finishShader';
import { HOOK_X } from './winGeom';
import { mouthPatch,plushPile } from './plush';
import * as THREE from 'three';
import { scene } from '../core/stage';
import { rest } from '../core/rest';
import { pieces,keep } from './split';
import type { RoomMesh } from './shared';
import { Kit, T, RX, RZ, S, mul, cyl, ball, lathe, torus, tube, SURF } from './season/kit';
import { clay,sampleLight } from './season/clay';

const pi=Math.PI;
type Point=[number,number,number];
function wire(k:Kit,a:Point,b:Point,r:number,color:string){
  const v=new THREE.Vector3(...a), d=new THREE.Vector3(...b).sub(v);
  const pose=new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize()));
  k.add(cyl(r,r,d.length(),6),pose.setPosition(v),color,0,SURF.steel);
}

function guitar(m:RoomMesh){
  const k=new Kit(0);
  for(let i=1;i<=21;i++){
    const y=1.805-1.555*(1-2**(-i/12)),w=.064-.018*(y-.71)/1.095;
    wire(k,[-w,y,.087],[w,y,.087],.0032,'#ad9985');
  }
  for(let i=0;i<6;i++){
    const x=-.0635+.0254*i, nut=-.036+.0144*i;
    const pts:Point[]=[[x,.15,.082],[x,.25,.093],[nut,1.812,.096],[-.044+.0165*i,1.885+.066*i,.096]];
    for(let j=0;j<3;j++)wire(k,pts[j],pts[j+1],.0029-.00023*i,'#e4dfd5');
    k.add(cyl(.006,.006,.005,12),mul(T(x,.345+x*.266,.077),RX(pi/2)),'#e6d4ac',0,SURF.steel);
    wire(k,[x,.14,.079],[x,.226,.079],.0038,'#78624a');
  }
  for(const [x,y] of [[-.277,.835],[-.219,.516],[.233,.568],[.282,.838],[-.087,.883],[.25,.111],[.25,.425]]){
    k.add(ball(.007),T(x,y,.06),'#ebd4ab',0,SURF.brass);
  }
  for(const y of [.19,.285]){
    k.add(torus(.026,.0026,24),T(.25,y,.098),'#efbd70',0,SURF.brass);
    wire(k,[.25,y+.012,.099],[.25,y+.025,.099],.002,'#493e33');
  }
  const mat=clay({lit:sampleLight(new THREE.Vector3(-2.30,.68,-3.44),.35,.15,'z'),own:'guitar',shade:[1.46,.27,.1]});
  const strings=new THREE.Mesh(k.build(),mat);
  strings.name='Guitar_Hardware';m.add(strings);
}

function headset(m:RoomMesh){
  const parts=pieces(m.geometry);
  const old=parts.filter(({mid,size})=>Math.abs(mid.x-(HOOK_X+.33))<.12 && mid.y>2.9 && mid.y<3.16 &&
    Math.abs(mid.z+3.90)<.012 && size.x<.22);
  if(old.length!==16)return;
  const k=new Kit(.02);
  const arch:Point[]=Array.from({length:33},(_,i)=>{
    const a=i*pi/32; return [.098*Math.cos(a),.098*Math.sin(a)-.098,0];
  });
  const leather:[number,number,number]=[.13,.32,.65];
  const shell:[number,number,number]=[.23,.48,0];
  k.add(tube(arch,.012,10),S(1,1,1.55),'#18191c',0,shell);
  k.add(tube(arch.slice(6,27),.021,12),S(1,1,1.46),'#35373c',0,leather);
  for(const s of [-1,1]){
    const x=.098*s;
    k.add(cyl(.009,.009,.072,14),T(x,-.16,0),'#646873',0,SURF.steel);
    k.add(cyl(.015,.015,.039,16),T(x,-.114,0),'#191a1d',0,shell);
    k.add(cyl(.0154,.0154,.007,16),T(x,-.11,0),'#505259',0,SURF.steel);
    const ear=mul(T(.073*s,-.244,0),RZ(.085*s),S(1,1.13,.92),RZ(-s*pi/2));
    k.add(lathe([[0,-.008],[.079,-.008],[.087,-.003],[.088,.008],[.084,.022],[.074,.033],[.058,.04],[0,.04]],40),ear,'#191a1e',0,shell);
    k.add(lathe([[.052,-.006],[.073,-.006],[.081,-.012],[.083,-.026],[.079,-.036],[.068,-.042],[.057,-.042],[.049,-.033],[.048,-.014],[.052,-.006]],40),ear,'#3a3c43',0,leather);
    k.add(lathe([[.087,.009],[.087,.013],[.085,.015]],40),ear,'#505259',0,SURF.steel);
    k.add(lathe([[.055,.039],[.057,.042],[.054,.045],[0,.045]],40),ear,'#32343c',0,[.29,.57,0]);
    k.add(lathe([[.05,.044],[.05,.046],[.047,.046],[.047,.044]],40),ear,'#51545c',0,SURF.steel);
    k.add(lathe([[.076,-.038],[.077,-.037],[.078,-.035]],40),ear,'#424348',0,leather);
    k.add(tube([[x,-.129,0],[x,-.152,0],[x,-.169,.051],[x,-.214,.074],[x,-.239,.071]],.006),null,'#36383c',0,SURF.steel);
    k.add(ball(.01),T(x,-.236,.071),'#42444a',0,SURF.steel);
  }
  const mat=clay({lit:sampleLight(new THREE.Vector3(HOOK_X+.33,3.03,-3.9),.21,.09,'z'),shade:[1.12,.68,.2]});
  const h=new THREE.Mesh(k.build(),mat);
  h.name='Wall_Headphones'; h.rotation.x=-.04;h.position.set(HOOK_X+.33,3.163,-3.905);
  keep(m,parts.filter(p=>!old.includes(p)));scene.add(h);
}

// Label their connected components once. Local coordinates keep the finish in place.
function finish(m:RoomMesh,kind:'guitar'|'baby'|'black'){
  const g=m.geometry, a=g.attributes.aAlb, id=new Uint8Array(a.count);
  const parts=pieces(g);
  if(kind!=='guitar'){
    const baby=kind==='baby';
    const teeth=parts.filter(({mid,size,verts})=>
      a.getX(verts[0])>.85 && a.getZ(verts[0])>.72 &&
      Math.abs(mid.x)<(baby?.02:.05) && Math.abs(mid.y-(baby?.294:.493))<(baby?.006:.038) &&
      Math.abs(mid.z-(baby?.182:.248))<.012 && size.y<.04);
    if(teeth.length===(baby?2:8)){
      // Reuse the original ivory's baked illumination where the mouth is in shadow.
      const mouth=parts.find(p=>Math.abs(p.mid.y-(baby?.286:.493))<.003 && Math.abs(p.size.x-(baby?.054:.132))<.004);
      if(mouth){
        const centerY=baby?.286:.493, pos=g.attributes.position;
        for(const i of mouth.verts){
          pos.setX(i,pos.getX(i)*mouthScale);
          pos.setY(i,centerY+(pos.getY(i)-centerY)*mouthScale);
        }
        const verts=teeth.flatMap(p=>p.verts);
        for(const key of ['aL0','aL1','aL2','aL3']){
          const layer=g.attributes[key];
          for(let c=0;c<4;c++){
            const mean=verts.reduce((sum,i)=>sum+layer.getComponent(i,c),0)/verts.length;
            for(const i of mouth.verts)layer.setComponent(i,c,Math.max(layer.getComponent(i,c),mean*.96));
          }
        }
        keep(m,parts.filter(p=>!teeth.includes(p)));
        for(const i of mouth.verts)id[i]=baby?11:12;
      }
    }
  }
  for(const p of parts){
    const first=p.verts[0],r=a.getX(first),b=a.getZ(first),s=p.size;
    let tag=id[first];
    if(kind==='guitar'){
      if(r>.94) tag=1;
      else if(r<.35) tag=2;
      else if(s.y>.45 && r>.85) tag=3;
      else tag=4;
    }else if(kind==='baby'){
      if(s.y>.45) tag=5;
      else if(r<.2) tag=7;
      else if(b<.3 && r>.7) tag=8;
      else if(r>.6) tag=9;
    }else{
      if(r<.18) tag=6;
      else if(r<.3) tag=7;
      else if(r>.98)tag=8;
    }
    for(const i of p.verts) id[i]=tag;
    if(tag===5 || tag===6 || tag===7 || tag===9 || tag===4){
      for(const key of ['aL0','aL1','aL2','aL3']){
        const layer=g.attributes[key];
        for(let c=0;c<4;c++){
          const mean=p.verts.reduce((sum,i)=>sum+layer.getComponent(i,c),0)/p.verts.length;
          for(const i of p.verts) layer.setComponent(i,c,Math.max(layer.getComponent(i,c),mean*.84));
        }
      }
    }
  }
  if(kind!=='guitar')g.computeVertexNormals();
  g.setAttribute('aFinishId',new THREE.Uint8BufferAttribute(id,1));
  m.material.defines.COLLECTIBLE=1;
}

function matchEyes(m:RoomMesh){
  const parts=pieces(m.geometry);
  const eyes=parts.filter(({mid,size})=>Math.abs(Math.abs(mid.x)-.0705)<.003 &&
    Math.abs(mid.y-.3525)<.003 && Math.abs(mid.z-.15)<.003 && size.x<.03);
  if(eyes.length!==2)return;
  const g=new THREE.SphereGeometry(1,20,14);
  g.scale(.0113,.012,.0085);
  const count=g.attributes.position.count;
  g.setAttribute('aFinishId',new THREE.Uint8BufferAttribute(new Uint8Array(count).fill(7),1));
  // One mesh for both beads: one draw call instead of two.
  const both=new THREE.BufferGeometry(), index:number[]=[];
  const joined=new Map<string,THREE.TypedArray>();
  eyes.forEach((eye,e)=>{
    const geo=g.clone();
    geo.translate(Math.sign(eye.mid.x)*.0705,.3525,.152);
    for(const key of ['aAlb','aL0','aL1','aL2','aL3']){
      const source=m.geometry.attributes[key], values=new Uint8Array(4*count);
      for(let c=0;c<4;c++){
        const avg=eye.verts.reduce((sum,i)=>sum+source.getComponent(i,c),0)/eye.verts.length;
        for(let i=0;i<count;i++)values[i*4+c]=Math.round(255*avg);
      }
      geo.setAttribute(key,new THREE.BufferAttribute(values,4,true));
    }
    for(const [key,a] of Object.entries(geo.attributes)){
      const part=a.array, Kind=part.constructor as new(n:number)=>THREE.TypedArray;
      let all=joined.get(key);
      if(!all){all=new Kind(part.length*eyes.length);joined.set(key,all);both.setAttribute(key,new THREE.BufferAttribute(all,a.itemSize,a.normalized));}
      all.set(part,part.length*e);
    }
    for(const i of geo.index!.array)index.push(i+count*e);
  });
  both.setIndex(index);
  m.add(new THREE.Mesh(both,m.material));
  keep(m,parts.filter(p=>!eyes.includes(p)));
}

export async function prepAccessories(): Promise<void>{
  const find=(name:string)=>scene.getObjectByName(name) as RoomMesh|undefined;
  const instrument=find('g12_G_guitar'), baby=find('g13_G_doll0'), black=find('g14_G_doll1'), wall=find('g01_G_world');
  if(instrument){finish(instrument,'guitar');await rest();guitar(instrument);}
  if(baby){await rest();finish(baby,'baby');await plushPile(baby);await rest();matchEyes(baby);}
  if(black){await rest();finish(black,'black');await rest();mouthPatch(black);}
  await rest();
  if(wall)headset(wall);
}
