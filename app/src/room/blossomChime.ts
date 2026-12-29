import { packBaked } from './bakedPalette';
import * as THREE from 'three';
import { scene } from '../core/stage';
import { rest } from '../core/rest';
import type { RoomMesh } from './shared';
import { Kit, T, S, RX, RY, RZ, mul, tube, torus, lathe, ball, rng } from './season/kit';

const {PI,sin,cos}=Math;
const tau=2*PI;
type Pt=[number,number,number];

function petal(){
  const g=new THREE.PlaneGeometry(1,1,6,5),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=p.getX(i)*2,t=p.getY(i)+.5;
    const w=.026+.405*Math.pow(sin(PI*t*.97),.48)*(.76+.42*t);
    p.setXYZ(i,a*w,t-.135*Math.exp(-a*a*16)*t**7,.235*t*t+.22*a*a*t+.062*a*t);
  }
  g.computeVertexNormals();
  return g;
}

async function blossom(){
  const k=new Kit(.04),rand=rng(317);
  const draw=(pts:Pt[],r:number,color:string)=>k.add(tube(pts,r,8),null,color);
  const branches:Pt[][]=[
    [[-2.52,3.49,-3.962],[-2.395,3.632,-3.961],[-2.275,3.743,-3.958],[-2.128,3.822,-3.96],[-1.978,3.902,-3.96],[-1.827,3.941,-3.963],[-1.673,3.99,-3.965]],
    [[-2.275,3.743,-3.958],[-2.252,3.863,-3.959],[-2.197,3.99,-3.965]],
    [[-2.128,3.822,-3.96],[-2.056,3.747,-3.962],[-1.925,3.699,-3.965]],
    [[-1.978,3.902,-3.96],[-1.951,4.005,-3.96],[-1.855,4.088,-3.962]],
    [[-2.395,3.632,-3.961],[-2.306,3.565,-3.965],[-2.187,3.545,-3.96]]
  ];
  const peg:Pt=[-2.1,4.165,-3.977];
  for(const end of [branches[1][1],branches[0][4]])draw([peg,end],.004,'#966747');
  k.add(ball(.019,14),T(...peg),'#d2a16c',2);
  const flower=(at:Pt,size:number)=>{
    const pose=mul(T(...at),RX((rand()-.5)*.94),RY((rand()-.5)*1.13),RZ(rand()*tau),S(size));
    const tint=rand()>.46?'#fff1ef':'#ffdae0';
    for(let j=0;j<5;j++){
      k.add(petal(),mul(pose,RZ(j*tau/5),RX(.04+.23*rand()),T(0,.035,0)),['#ed91a5',tint],1);
    }
    k.add(ball(1,8),mul(pose,S(.145,.145,.105)),'#f6b66b',2);
    for(let j=0;j<6;j++){
      const a=j*tau/6;
      k.add(ball(.051,6),mul(pose,T(.193*cos(a),.193*sin(a),.092)),'#ffe0a1',2);
    }
  };
  for(const [b,pts] of branches.entries()){
    const path=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
    const point=(t:number):Pt=>path.getPoint(t).toArray();
    const n=b===0?11:4;
    for(let j=0;j<n;j++){
      await rest();
      const t=j/n,r=(b===0?.014:.008)*(1-.65*t);
      draw([point(t),point((j+.5)/n),point((j+1)/n)],r,'#795043');
      k.add(ball(r,7),T(...point(t)),'#795043');
      if(!j&&b!==0)continue;
      const origin=point((j+.78)/n);
      const side=j%2===0?1:-1;
      const dx=(rand()-.5)*.055,dy=side*(.026+rand()*.026);
      const end:Pt=[origin[0]+dx,origin[1]+dy,origin[2]+.022+rand()*.014];
      draw([origin,end],.0035,'#a16559');
      flower(end,.031+rand()*.017);
      if(j%3!==1){
        const bud:Pt=[origin[0]+.031,origin[1]-.023*side,origin[2]+.018];
        draw([origin,bud],.003,'#976753');
        if(j%3===0)flower(bud,.026+rand()*.009);
        else k.add(ball(1,9),mul(T(...bud),RZ(-.64),S(.012,.02,.012)),['#c46278','#ffc3c7'],1);
      }
      if(j%2===1){
        k.add(ball(1,8),mul(T(...origin),RZ(side*1.04),T(0,.025,0),S(.012,.028,.005)),['#7e8c65','#b7c69a']);
      }
    }
  }
  return k;
}

function windBell(){
  const shell=new Kit(0),k=new Kit(0);
  const profile:Pt[]=[];
  for(let j=0;j<=32;j++){
    const y=-.284+.176*j/32;
    const r=.091*Math.sqrt(Math.max(.0001,1-((y+.214)/.106)**2))+.005*Math.exp(-j);
    profile.push([r,y,0]);
  }
  shell.add(lathe(profile.map(([r,y])=>[r,y]),64),null,['#6fabbc','#c5f3f3']);
  const ring=(y:number,r:number,w:number,tint:string)=>k.add(torus(r,w,48,7),mul(T(0,y,0),RX(PI/2)),tint,3);
  ring(-.284,.073,.0037,'#6da5b5');
  ring(-.276,.074,.0014,'#f5f3d7');
  k.add(tube([[0,0,0],[0,-.401,0]],.0022,8),null,'#906e4a');
  for(const y of [-.106,-.298,-.389]){
    k.add(ball(.01,14),T(0,y,0),'#d4a465',2);
  }
  k.add(ball(1,18),mul(T(0,-.266,0),S(.017,.026,.017)),['#467b91','#aed6dc'],3);
  function paint(g:THREE.BufferGeometry,color:string){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)/.09,y=p.getY(i);
      const r=.092*Math.sqrt(Math.max(0,1-((y+.214)/.106)**2))+p.getZ(i);
      p.setXYZ(i,r*sin(a),y,r*cos(a));
    }
    g.computeVertexNormals();k.add(g,null,color,4);
  }
  const oval=(x:number,y:number,w:number,h:number,a:number,c:string,z=.0004)=>{
    const g=new THREE.CircleGeometry(1,18);
    g.scale(w,h,1).rotateZ(a).translate(x,y,z);paint(g,c);
  };
  function fish(x:number,y:number,d:number,s:number){
    const mark=(u:number,v:number,w:number,h:number,a:number,c:string,z?:number)=>
      oval(x+d*u*s,y+v*s,w*s,h*s,a*d,c,z);
    mark(-.023,.005,.014,.006,-.55,'#ef977c');
    mark(-.024,-.006,.015,.006,.59,'#f39a80');
    mark(-.004,.011,.009,.005,.25,'#cf5d4d');
    mark(0,0,.019,.012,.12,'#ea7058',.0013);
    mark(-.003,-.006,.007,.0035,-.48,'#ffbf98',.0022);
    mark(.01,.003,.0024,.0024,0,'#543d43',.0028);
  }
  fish(-.038,-.184,1,1.08);fish(.043,-.225,-1,.91);
  for(const [x,y] of [[-.005,-.172],[.003,-.159],[.015,-.214],[-.015,-.204]]){
    oval(x,y,.003,.003,0,'#fffdf0');
  }
  for(const side of [-1,1])for(let j=0;j<3;j++){
    oval(side*(.067+j*.011),-.253+j*.007,.004,.017,-side*(.6-j*.4),'#669c90');
  }
  const strip=new THREE.PlaneGeometry(.083,.224,7,25);
  const p=strip.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=.5-p.getY(i)/.224;
    p.setXYZ(i,p.getX(i)+.024*t*t,-.4-.224*t,.013*sin(5*t)+p.getX(i)*.31*t);
  }
  strip.computeVertexNormals();
  k.add(strip,null,'#fff7de',5);
  k.add(torus(.0045,.0016,14),T(0,-.41,.004),'#a47e53',2);
  return {shell,k};
}

async function install(m:RoomMesh,k:Kit,glass=false): Promise<void>{
  const src=m.geometry, g=k.build(),p=g.attributes.position,c=g.attributes.aCol;
  const old=src.attributes.position;
  const alb=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
  const layers=['aL0','aL1','aL2','aL3'].map(key=>{
    const a=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
    g.setAttribute(key,a);return [src.attributes[key] as THREE.BufferAttribute,a] as const;
  });
  const cache=new Map<number,number>();
  const refs=new Uint32Array(p.count);
  const w=new Float32Array(old.count);
  const count=old.count, O=old.array as Float32Array;
  const from=layers.map(([a])=>{const f=new Float64Array(4*count);for(let j=0;j<count;j+=5)for(let ch=0;ch<4;ch++)f[4*j+ch]=a.getComponent(j,ch);return f;});
  const to=layers.map(([,b])=>b.array as Float32Array);
  for(let i=0;i<p.count;i++){
    if(!(i&127))await rest();
    alb.setXYZW(i,Math.sqrt(c.getX(i)),Math.sqrt(c.getY(i)),Math.sqrt(c.getZ(i)),1);
    const x=p.getX(i),y=p.getY(i);
    const key=Math.round(x*28)*256+Math.round(y*28);
    const prev=cache.get(key);refs[i]=prev??i;
    if(prev!==undefined){for(const [,b] of layers)b.copyAt(i,b,prev);continue;}
    cache.set(key,i);

    let total=0;
    for(let j=0;j<count;j+=5){
      const d=.006+(O[3*j]-x)**2+(O[3*j+1]-y)**2;
      w[j]=1/(d*d);total+=w[j];
    }
    for(let k=0;k<4;k++){
      const a=from[k],b=to[k];
      let r=0,s=0,t=0,u=0;
      for(let j=0;j<count;j+=5){
        const q=w[j];
        r+=q*a[4*j];s+=q*a[4*j+1];t+=q*a[4*j+2];u+=q*a[4*j+3];
      }
      b[4*i]=r/total;b[4*i+1]=s/total;b[4*i+2]=t/total;b[4*i+3]=u/total;
    }
  }
  g.setAttribute('aAlb',alb);g.setAttribute('aSeasonPart',g.attributes.aGlow);
  for(const key of ['aGlow','aCol','aSurf'])g.deleteAttribute(key);
  const mat=m.material;
  const vary='varying vec4 motif;\n';
  mat.vertexShader=vary+'attribute float aSeasonPart;\n'+mat.vertexShader.replace('void main() {',
    'void main() { motif=vec4(position,aSeasonPart);');
  const hook='col *= 1.0 + 0.2 * uHover;';
  mat.fragmentShader='uniform vec3 uC[8]; '+vary+mat.fragmentShader.replace(hook,`
    vec3 eyeDir=normalize(cameraPosition-vW);
    float facing=clamp(dot(nn,eyeDir),0.,1.);
    float sheen=pow(1.-facing,2.);
    vec3 skyLight=.52*uC[3]+.7*vLight;
    vec3 softDir=normalize(vec3(-.6,.9,.5));
    float shine=pow(max(0.,dot(nn,normalize(eyeDir+softDir))),36.);
    ${glass?`
      float streak=exp(-pow(abs(nn.x+.6)*13.,2.))*smoothstep(.12,.46,nn.y);
      col=vec3(.32,.68,.78)*skyLight*(.76+.47*sheen)+skyLight*(2.4*shine+2.2*streak);
      float coverage=clamp(.2+.66*sheen+.7*shine+.62*streak,.14,.9);
    `:`
      float part=motif.w;
      col=(.72*col+.28*alb*skyLight)*(1.33+.43*dot(nn,softDir));
      if(part>.5 && part<1.5){
        col=1.42*col+skyLight*alb*(.74+.48*dot(nn,softDir));
        col+=skyLight*(.10*sheen+.04*shine);
      }
      if(part>1.5 && part<3.5)col+=skyLight*(.48*shine+.12*sheen);
      if(part>3.5)col=mix(col,alb*skyLight*1.55,.55);
      if(part>4.5){
        float t=(-motif.y-.4)/.224;
        float x=motif.x-.024*t*t;
        float wave=t+.017*sin(x*122.);
        vec3 paper=vec3(1.,.94,.79);
        if(wave>.58)paper=vec3(.44,.75,.78);
        if(wave>.67)paper=vec3(.28,.56,.72);
        if(wave>.84)paper=vec3(.17,.37,.54);
        if(wave>.56&&wave<.9&&fract(wave*12.)<.115)paper=vec3(.94,.98,.92);
        vec2 q=vec2(x-.007,.224*(t-.29));
        float a=atan(q.y,q.x);
        if(length(q)<.014+.0035*cos(5.*a))paper=vec3(.95,.42,.37);
        if(length(q)<.0036)paper=vec3(1.,.75,.26);
        col=paper*skyLight*1.28;
      }
    `}
  `+hook);
  if(glass)mat.fragmentShader=mat.fragmentShader.replace('mix(uAlpha,','mix(coverage,');
  packBaked(g,mat,refs);
  m.geometry=g;src.dispose();
}

export async function finishBlossomChime(): Promise<void>{
  const find=(n:string)=>scene.getObjectByName(n) as RoomMesh|undefined;
  const branch=find('g42_G_world_cherry'),bell=find('g40_G_chime_summer_1_1'),cord=find('g41_G_chime_summer');
  if(branch&&!branch.geometry.attributes.aSeasonPart) { const k=await blossom();await install(branch,k); }
  if(bell&&cord&&!bell.geometry.attributes.aSeasonPart){
    const {shell,k}=windBell();
    await rest();await install(bell,shell,true);await install(cord,k);
  }
}
