import { mouthScale } from './finishShader';
import * as THREE from 'three';
import type { RoomMesh } from './shared';
import { pieces, keep } from './split';
import { rest } from '../core/rest';
import { Kit, rng } from './season/kit';
import { clay, sampleLight } from './season/clay';
import { SILL_TOP } from './winGeom';

export function mouthPatch(m:RoomMesh){
  const parts=pieces(m.geometry), color=m.geometry.attributes.aAlb;
  const drops=parts.filter(p=>color.getX(p.verts[0])>.98 && p.mid.y<.47 && p.mid.z>.2);
  if(!drops.length)return;
  const s=new THREE.Shape();
  s.moveTo(-.055,.464);
  s.quadraticCurveTo(0,.449,.057,.464);
  s.bezierCurveTo(.054,.443,.047,.447,.046,.425);
  s.bezierCurveTo(.045,.412,.032,.413,.032,.427);
  s.bezierCurveTo(.032,.445,.019,.444,.018,.423);
  s.lineTo(.017,.384);
  s.bezierCurveTo(.016,.365,-.003,.366,-.003,.385);
  s.lineTo(-.003,.424);
  s.bezierCurveTo(-.004,.444,-.019,.446,-.021,.424);
  s.lineTo(-.022,.411);
  s.bezierCurveTo(-.023,.395,-.04,.397,-.04,.412);
  s.bezierCurveTo(-.039,.447,-.054,.44,-.055,.464);
  const g=new THREE.ExtrudeGeometry(s,{depth:.004,bevelThickness:.002,bevelSize:.0018,bevelSegments:3,curveSegments:8});
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i);
    pos.setZ(i,pos.getZ(i)+.237-5*x*x-.43*Math.max(0,.452-y));
  }
  g.computeVertexNormals();
  const k=new Kit(0);
  k.add(g,null,'#ff4fa6');
  // 이 둘레에서 읽히는 꼭짓점은 창턱 왼쪽 앞 모서리뿐이라 높이가 창턱을 따라가야 한다.
  // 벗어나면 예비 빛(NO_LIT)이 쓰여 하얗게 떠 보인다.
  const mat=clay({lit:sampleLight(new THREE.Vector3(-1.47,2.05+(SILL_TOP-2.525),-3.03),.32,.12),shade:[1.14,.12,0]});
  const patch=new THREE.Mesh(k.build(),mat);
  patch.scale.set(mouthScale,mouthScale,1);
  patch.position.y=.493*(1-mouthScale);
  patch.name='Bear_FeltDrip';
  keep(m,parts.filter(p=>!drops.includes(p)));m.add(patch);
}

// Fibres carry the light of the parent surface
// so the pile follows the room and the optional doll swap.
export async function plushPile(m:RoomMesh): Promise<void>{
  const src=m.geometry, index=src.index;
  if(!index)return;
  const {position:p,normal:n,aFinishId:ids}=src.attributes;
  const random=rng(1057), count=18000;
  const faces:number[]=[], cumulative:number[]=[];
  const a=new THREE.Vector3(), b=a.clone(), c=a.clone(), root=a.clone(), normal=a.clone(), side=a.clone();
  let total=0;
  for(let j=0;j<index.count;j+=3){
    const i=index.getX(j);
    if(ids.getX(i)!==5)continue;
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,index.getX(j+1));c.fromBufferAttribute(p,index.getX(j+2));
    total+=b.sub(a).cross(c.sub(a)).length();
    cumulative.push(total);faces.push(j);
  }
  if(!total)return;
  const g=new THREE.BufferGeometry();
  const coords=new Float32Array(count*9), normals=new Float32Array(count*9);
  const layers=['aAlb','aL0','aL1','aL2','aL3'].map(key=>{
    const data=new Uint8Array(count*12);
    g.setAttribute(key,new THREE.BufferAttribute(data,4,true));
    return {key,data,source:src.attributes[key]};
  });
  let f=0, emitted=0;
  for(let j=0;j<count;j++){
    if(!(j&511))await rest();
    const t=(j+random())*total/count;
    while(cumulative[f]<t)f++;
    const face=faces[f], i0=index.getX(face),i1=index.getX(face+1),i2=index.getX(face+2);
    const q=Math.sqrt(random()), w0=1-q,w1=random()*q,w2=q-w1;
    function at(attr:typeof p,out:THREE.Vector3){
      return out.fromBufferAttribute(attr,i0).multiplyScalar(w0)
        .addScaledVector(b.fromBufferAttribute(attr,i1),w1).addScaledVector(c.fromBufferAttribute(attr,i2),w2);
    }
    at(p,root); at(n,normal).normalize();
    side.set(random()-.5,random()-.5,random()-.5).cross(normal).normalize();
    const faceMask=root.y>.265 && root.y<.39 && root.z>.1 && Math.abs(root.x)<.105;
    const ear=root.y>.403 && root.z>0 && Math.hypot(Math.abs(root.x)-.133,root.y-.438)<.032;
    const paw=root.y<.085 && root.z>.18;
    if(ear || paw || root.y<.008)continue;
    const len=(.0045+.0065*random())*(faceMask?.29:1), width=.0012+.0017*random();
    const offset=emitted++;
    for(let v=0;v<3;v++){
      a.copy(root).addScaledVector(normal,v===2?len:-.001);
      if(v===2){a.y-=len*.43;a.x+=(random()-.5)*len*.6;}
      else a.addScaledVector(side,v===0?-width:width);
      a.toArray(coords,offset*9+3*v);normal.toArray(normals,offset*9+3*v);
    }
    const brightness=.87+.21*random();
    for(const {data,source} of layers)for(let h=0;h<4;h++){
      const value=255*(w0*source.getComponent(i0,h)+w1*source.getComponent(i1,h)+w2*source.getComponent(i2,h));
      const tint=source===src.attributes.aAlb && h<3;
      const start=offset*12+h;
      data[start]=data[start+4]=Math.round(value*(tint?brightness:1));
      data[start+8]=Math.min(255,Math.round(value*(tint?brightness*1.22:1)));
    }
  }
  g.setAttribute('position',new THREE.BufferAttribute(coords,3));
  // The unused tail of the arrays is never drawn: do not keep or upload it.
  g.computeBoundingSphere();
  g.setAttribute('position',new THREE.BufferAttribute(coords.slice(0,emitted*9),3));
  g.setAttribute('normal',new THREE.BufferAttribute(normals.slice(0,emitted*9),3));
  for(const {key,data} of layers)g.setAttribute(key,new THREE.BufferAttribute(data.slice(0,emitted*12),4,true));
  g.setAttribute('aFinishId',new THREE.Uint8BufferAttribute(new Uint8Array(emitted*3).fill(10),1));
  g.setDrawRange(0,emitted*3);
  const pile=new THREE.Mesh(g,m.material);
  pile.name='BabyBear_Pile';m.add(pile);
}
