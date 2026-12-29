import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {scene} from '../core/stage';
import {beh} from './behave';
import {UP} from '../core/constants';
import {cup,cupIn,steam} from '../room/props';
import {icedNow,strawTip} from '../room/cupshake';
import {seasonWarm} from '../room/season';
import {phase} from './motion';
const root=new T.Group(), phone=new T.Group(), drink=new T.Group(), quilt=new T.Group();
root.add(phone,drink,quilt);scene.add(root);
const V=T.Vector3;
const mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.67});
function mesh(g:T.Group,geo:T.BufferGeometry,color:number,x=0,y=0,z=0){
 const m=new T.Mesh(geo,mat(color));m.position.set(x,y,z);g.add(m);return m;
}
function box(g:T.Group,w:number,h:number,d:number,r:number,c:number,x=0,y=0,z=0){
 return mesh(g,new RoundedBoxGeometry(w,h,d,3,r),c,x,y,z);
}
function line(g:T.Group,a:T.Vector3,b:T.Vector3,r:number,c:number){
 const diff=b.clone().sub(a), m=mesh(g,new T.CylinderGeometry(r,r,diff.length(),12),c);
 m.position.lerpVectors(a,b,.5);m.quaternion.setFromUnitVectors(UP,diff.normalize());return m;
}
function makePhone(){
 phone.scale.x=-1;
 box(phone,.169,.342,.018,.009,0xb9bec6).material.metalness=.38;
 box(phone,.166,.339,.008,.004,0xfffefd,0,0,.009);
 box(phone,.164,.336,.004,.002,0x16171e,0,0,-.01);
 box(phone,.153,.325,.002,.001,0xa6d6ef,0,0,-.013).material.emissive.setHex(0x547292);
 box(phone,.046,.012,.003,.001,0x0c0d12,0,.148,-.015);
 box(phone,.089,.091,.011,.005,0xe6e6e8,.033,.117,.017);
 for(const [x,y] of [[.055,.138],[.055,.096],[.016,.117]]){
  mesh(phone,new T.CylinderGeometry(.020,.020,.007,28),0xb7bac1,x,y,.025).rotation.x=Math.PI/2;
  mesh(phone,new T.CylinderGeometry(.0175,.0175,.006,28),0x14141b,x,y,.029).rotation.x=Math.PI/2;
  mesh(phone,new T.SphereGeometry(.006),0x38415d,x+.003,y+.003,.031);
 }
 mesh(phone,new T.SphereGeometry(.007),0xfff2ce,.013,.148,.023);
 mesh(phone,new T.SphereGeometry(.007),0x303137,.013,.087,.023);
}
function makeQuilt(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const ctx=c.getContext('2d')!;ctx.fillStyle='#d7aa9b';ctx.fillRect(0,0,512,512);
 for(let i=0;i<2;i++){
  for(const [at,w,color] of [[0,102,'#88435662'],[22,5,'#facdb8'],[73,5,'#facdb8'],[156,22,'#ffeedbbc'],[243,6,'#663d4eab'],[300,84,'#f9dec6aa'],[339,6,'#ad6261'],[448,8,'#ffebcf']] as const){
   ctx.fillStyle=color;ctx.fillRect(at,0,w,512);
  }
  ctx.transform(0,1,1,0,0,0);
 }
 for(let i=0;i<512;i+=3){ctx.fillStyle='#fff5df22';ctx.fillRect(i,0,1,512);ctx.fillRect(0,i,512,1)}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(3,3.6);tex.anisotropy=4;
 const nx=68,ny=64,geo=new T.PlaneGeometry(1,1,nx,ny),pos=geo.attributes.position;
 const path=new T.CatmullRomCurve3([new V(0,.49,.045),new V(0,.378,.225),new V(0,.325,.46),new V(0,.25,.69),new V(0,.143,.84),new V(0,-.24,.952),new V(0,-.57,1.063)]);
 for(let j=0;j<=ny;j++){
  const v=j/ny,p=path.getPointAt(v);
  for(let i=0;i<=nx;i++){
   const u=2*i/nx-1,a=Math.abs(u),edge=T.MathUtils.smoothstep(a,.53,1);
   const fold=.021*Math.sin(15*u+v*3)+.013*Math.cos(25*u-2*v)+.009*Math.sin(39*u+v*5);
   const front=T.MathUtils.smoothstep(v,.36,.67);
   pos.setXYZ(j*(nx+1)+i,u*(.643+.055*v-.12*edge),p.y+fold*(1-front)-edge*(.43-.26*front)+.026*Math.cos(u*6)*v,p.z+fold*front-edge*(.16+.12*front)+.025*Math.cos(7*u));
  }
 }
 geo.computeVertexNormals();
 quilt.add(new T.Mesh(geo,new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:1})));
 for(const j of [0,ny]){
  const points=Array.from({length:nx+1},(_,i)=>new V().fromBufferAttribute(pos,j*(nx+1)+i));
  mesh(quilt,new T.TubeGeometry(new T.CatmullRomCurve3(points),80,.014,6),0xecc9ad);
  if(j)for(let i=1;i<nx;i+=2)line(quilt,points[i],points[i].clone().add(new V(.012*Math.sin(i),-.057-.012*Math.cos(i),.015)),.007,0xffdabe);
 }
}
const m=new T.Matrix4(),lip=new V();
export const comfort={sip:0,reading:false,cozy:false,sipping:false,active:false};
/** seen: 맥북으로 다가가 아바타가 숨은 동안(interact/camera.ts)에는 휴대폰, 음료, 담요도 함께 숨기고 잔은 책상에 둔다 */
export function prepare(t:number,still:boolean,seen:boolean){
 const a=beh.act,p=phase(still?3:t);
 const C=comfort;
 C.reading=a==='phone';C.cozy=a==='blanket';C.sipping=a==='drink';C.active=C.reading||C.cozy||C.sipping;
 C.sip=C.sipping?T.MathUtils.smoothstep(Math.sin(p),-.38,.82):0;
 if((!C.sipping || !seen) && held){
  cup.position.copy(home);cup.quaternion.copy(homeQ);steam.position.copy(homeSteam);held=false;
 }
 root.visible=C.active && seen;
 phone.visible=C.reading;drink.visible=C.sipping;quilt.visible=C.cozy;
 if(C.active){
  root.position.copy(beh.seat);root.quaternion.setFromRotationMatrix(m.makeBasis(beh.cl,UP,beh.cf));
  if(C.reading){if(!phone.children.length)makePhone();phone.position.set(.016*Math.sin(p),.781+.016*Math.sin(2*p),.412);phone.rotation.set(.33+.028*Math.sin(p),.025,.04*Math.cos(p));}

  if(C.cozy&&!quilt.children.length){makeQuilt();quilt.position.z=.12;}
  root.updateMatrixWorld(true);
 }
 return C;
}
const sideAxis=new V(1,0,0),home=new V(),homeSteam=new V(),homeQ=new T.Quaternion(),rim=new V(),grip=new V();
let held=false;
export function cupAt(head:T.Object3D){
 if(!held){home.copy(cup.position);homeQ.copy(cup.quaternion);homeSteam.copy(steam.position);held=true;}
 cupIn.rotation.set(0,0,0);cupIn.position.y=0;
 const ice=icedNow(),sip=comfort.sip,half=ice?.135:.1;
 lip.set(0,.009,.088);head.localToWorld(lip);root.worldToLocal(lip);
 const straw=ice && strawTip(rim);
 if(straw)rim.y-=half;
 else rim.set(-.123,half,0);
 drink.rotation.set(-(straw?.245:.42)*sip,straw?Math.atan2(rim.x,-rim.z):-Math.PI/2,0,'XYZ');
 rim.applyQuaternion(drink.quaternion);
 drink.position.set(0,.642,.60).lerp(lip.sub(rim),sip);
 drink.updateMatrixWorld(true);
 cup.quaternion.multiplyQuaternions(root.quaternion,drink.quaternion);
 cup.position.copy(drink.localToWorld(grip.set(0,-half,0)));
 steam.position.copy(drink.localToWorld(grip.set(0,half,0)));
}
export function target(h:T.Vector3,k:number,_t:number){
 if(comfort.cozy)h.set(k*.26,.454,.38+(k<0?.08:0));
 if(comfort.reading)h.copy(phone.position).add(grip.set(k*.216,-.072+k*.018,k>0?-.101:-.071).applyQuaternion(phone.quaternion));
 if(comfort.sipping){
  const g=holdNow(),c=Math.cos(g.turn),s=Math.sin(g.turn),p=Math.cos(g.pitch);
  h.set(k*(c*g.r+s*p*g.back),g.y-Math.sin(g.pitch)*g.back,s*g.r-c*p*g.back).applyAxisAngle(sideAxis,drink.rotation.x).add(drink.position);
 }
 if(comfort.reading||comfort.cozy||comfort.sipping)root.localToWorld(h);

}
export function focus(v:T.Vector3){if(comfort.reading)phone.getWorldPosition(v);if(comfort.sipping)drink.getWorldPosition(v);}

const palmX=new V(),palmY=new V(),palmZ=new V(),frame=new T.Quaternion();
export function phoneGrip(hand:T.Object3D,k:number){
 frame.multiplyQuaternions(root.quaternion,phone.quaternion);
 palmX.set(-.42,k*.21,k*.89).normalize();
 palmY.set(k*.89,0,.42).normalize();
 palmZ.crossVectors(palmX,palmY);
 hand.parent!.getWorldQuaternion(hand.quaternion).invert().multiply(frame).multiply(frame.setFromRotationMatrix(m.makeBasis(palmX,palmY,palmZ)));
}

/* 잔을 두 손으로 감싸 쥔 모양. 잔의 옆면에 손바닥을 대고 손가락을 앞쪽으로 둥글게 감는다.
   turn: 손바닥이 닿는 자리(옆에서 앞쪽으로 돈 각), pitch: 손끝을 올린 각, r: 잔의 축에서 손목까지, back: 손바닥 가운데에서 손목까지, y: 잔 가운데에서 잰 높이.
   fingers: 검지부터 새끼까지 [첫, 가운데, 끝 마디를 굽힌 각, 벌린 각], thumb: 엄지 뿌리 [x, y, z]와 가운데, 끝 마디의 y.
   pumpkin은 가을 호박 머그컵(가운데가 불룩하다).
   머그컵의 손잡이는 앞쪽 가운데에 있어 손끝이 그 양옆에서 멈춘다. 잔의 크기를 바꾸면 gripcheck.mjs로 다시 맞춘다 */
export interface Hold { turn:number; pitch:number; r:number; back:number; y:number; fingers:number[][]; thumb:number[] }
export const HOLD:{mug:Hold;glass:Hold;pumpkin:Hold}={
 mug:{turn:-.06,pitch:.2,r:.1864,back:.09,y:-.045,fingers:[[.52,.16,.1,.24],[.69,.05,.05,.09],[.7,.06,.25,-.05],[.93,.05,.18,-.16]],thumb:[.572,-.278,.244,-.122,.023]},
 glass:{turn:-.06,pitch:.24,r:.158,back:.09,y:-.045,fingers:[[.54,.31,.05,.24],[.77,.09,.05,.09],[.83,.06,.3,-.05],[1.07,.05,.22,-.16]],thumb:[.697,-.287,.281,-.006,-.07]},
 pumpkin:{turn:-.06,pitch:.2,r:.194,back:.09,y:-.075,fingers:[[.51,.35,.16,.24],[.55,.05,.05,.09],[.68,.05,.05,-.05],[.9,.2,.13,-.16]],thumb:[-.003,-.275,.334,.643,.057]}
};
export const holdNow=():Hold=>icedNow()?HOLD.glass:seasonWarm()>.5?HOLD.pumpkin:HOLD.mug;
/** along: 손목에서 가운뎃손가락 뿌리로 가는 방향, palm: 손바닥이 보는 쪽 (둘 다 손 뼈 기준) */
export function cupGrip(hand:T.Object3D,k:number,along:T.Vector3,palm:T.Vector3){
 const g=holdNow(),c=Math.cos(g.turn),s=Math.sin(g.turn),p=Math.cos(g.pitch);
 frame.setFromAxisAngle(sideAxis,drink.rotation.x).premultiply(root.quaternion);
 palmX.set(-k*s*p,Math.sin(g.pitch),c*p);palmY.set(k*c,0,s);palmZ.crossVectors(palmX,palmY);
 frame.multiply(frame2.setFromRotationMatrix(m.makeBasis(palmX,palmY,palmZ)));
 palmX.copy(along).normalize();palmY.copy(palm).negate();palmY.addScaledVector(palmX,-palmY.dot(palmX)).normalize();palmZ.crossVectors(palmX,palmY);
 frame.multiply(frame2.setFromRotationMatrix(m.makeBasis(palmX,palmY,palmZ)).invert());
 hand.parent!.getWorldQuaternion(hand.quaternion).invert().multiply(frame);
}
const frame2=new T.Quaternion();
/** 손바닥이 보는 쪽: 잔의 축. 아래팔을 이쪽으로 돌려 손목이 비틀리지 않게 한다 */
export function cupSide(out:T.Vector3,k:number):T.Vector3 {
 const g=holdNow();
 return out.set(-k*Math.cos(g.turn),0,-Math.sin(g.turn)).applyAxisAngle(sideAxis,drink.rotation.x).applyQuaternion(root.quaternion);
}
