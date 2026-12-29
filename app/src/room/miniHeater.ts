import { packBaked } from './bakedPalette';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { scene } from '../core/stage';
import { rest } from '../core/rest';
import type { RoomMesh } from './shared';
import { Kit, T, S, RY, RZ, mul, cyl, tube, rbox, ball, torus, lathe } from './season/kit';

const pi=Math.PI;
function plate(w:number,h:number,r:number) {
  const s=new THREE.Shape(), x=w/2,y=h/2;
  s.moveTo(-x+r,-y);
  s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);
  s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);
  s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);
  s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);
  return new THREE.ExtrudeGeometry(s,{depth:.003,curveSegments:4,bevelSegments:1,bevelSize:.002,bevelThickness:.002});
}

function controls(k:Kit) {
  for(const x of [-.107,.067]){
    k.add(cyl(.026,.024,.012,24),T(x,.668,0),'#c39161',2);
    k.add(cyl(.018,.018,.055,18),T(x,.677,0),'#946042');
  }
  k.add(rbox(.21,.045,.042,.018),T(-.02,.734,0),['#885032','#d4945e']);
  const dial=T(.149,.67,0);
  k.add(cyl(.055,.053,.007,40),dial,'#bd8a62',2);
  k.add(lathe([[0,.005],[.044,.005],[.045,.011],[.044,.033],[.041,.037],[0,.037]],40),
    dial,['#b35e49','#f5ac89']);
  for(let i=0;i<24;i++){
    const at=mul(dial,RY(i*pi/12),T(0,.021,.044));
    k.add(cyl(.0012,.0012,.017,5),mul(at,T(0,-.009,0)),'#cf7b61');
  }
  for(let i=-3;i<=3;i++){
    k.add(new THREE.BoxGeometry(.003,.002,.01),mul(dial,RY(pi+i*.59),T(0,.001,.064)),'#926e59');
  }
  k.add(new THREE.BoxGeometry(.006,.003,.027),mul(dial,RY(pi+.59),T(0,.037,.023)),'#fff3cc');
}

function housing(k:Kit,hot:Kit) {
  k.add(rbox(.51,.6,.25,.067),T(0,.37,0),['#e6c49f','#fff2d8']);
  k.add(rbox(.443,.06,.31,.027),T(0,.041,0),['#845338','#bc8056']);
  for(const side of [-1,1]){
    for(const z of [-.10,.10])k.add(cyl(.032,.032,.015,14),T(side*.166,0,z),'#5d4032');
    for(let i=-2;i<=2;i++){
      k.add(new RoundedBoxGeometry(.006,.105,.012,1,.003),T(side*.254,.495,i*.026),'#a87854');
    }
  }
  controls(k);
  k.add(plate(.435,.421,.045),T(0,.381,.125),'#b78158',2);
  k.add(plate(.42,.407,.041),T(0,.381,.13),'#ffe6bc');
  k.add(plate(.396,.382,.037),T(0,.381,.135),'#764031',3);
  for(const y of [.278,.381,.484]){
    k.add(plate(.366,.086,.028),T(0,y,.14),'#8b4528',3);
    hot.add(cyl(.014,.014,.34,32),mul(T(-.17,y,.161),RZ(-pi/2)),'#ffad64',1);
    for(const side of [-1,1]){
      k.add(cyl(.02,.02,.023,20),mul(T(side*.166,y,.161),RZ(-side*pi/2)),'#e7bf91',2);
    }
  }
  for(const offset of [-.165,-.128,-.076,-.028,.028,.076,.128,.165]){
    const y=.381+offset;
    k.add(tube([[-.204,y,.133],[-.188,y,.179],[-.152,y,.187],[.152,y,.187],[.188,y,.179],[.204,y,.133]],.0037,8),null,'#e2c299',2);
  }
  for(const x of [-.135,0,.135]){
    k.add(tube([[x,.18,.132],[x,.203,.18],[x,.245,.19],[x,.517,.19],[x,.559,.18],[x,.582,.132]],.0038,8),null,'#f6daba',2);
  }
  k.add(plate(.098,.031,.015),T(0,.134,.122),'#b58155',2);
  for(const x of [-.016,0,.016]){
    k.add(tube([[x,.125,.128],[x+.002,.131,.128],[x-.002,.137,.128],[x,.143,.128]],.0015),null,'#fff1ca');
  }
  k.add(torus(.009,.002,18),T(.156,.618,.124),'#a48058',2);
  hot.add(ball(.008),mul(T(.156,.618,.125),S(1,1,.48)),'#ffa04a',2);
}

// Transfer the baked light field to the new surfaces in room coordinates.
async function build(k:Kit,src:THREE.BufferGeometry,mat:THREE.ShaderMaterial) {
  const g=k.build(),p=g.attributes.position, color=g.attributes.aCol;
  g.applyMatrix4(mul(T(.6,0,-3.38),RY(-.2)));
  const old=src.attributes.position;
  const alb=new THREE.BufferAttribute(new Float32Array(4*p.count),4);
  const layers=['aL0','aL1','aL2','aL3'].map(key=>{
    const a=new THREE.BufferAttribute(new Float32Array(4*p.count),4);
    g.setAttribute(key,a);
    return [src.attributes[key] as THREE.BufferAttribute,a] as const;
  });
  const samples=new Float32Array(old.count);
  const m=old.count, P=p.array as Float32Array, O=old.array as Float32Array, weight=new Float64Array(m);
  const from=layers.map(([a])=>{const f=new Float64Array(4*m);for(let j=0;j<m;j++)for(let c=0;c<4;c++)f[4*j+c]=a.getComponent(j,c);return f;});
  const to=layers.map(([,b])=>b.array as Float32Array);
  const cache=new Map<number,number>();
  const refs=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++){
    if(!(i&127))await rest();
    alb.setXYZW(i,Math.sqrt(color.getX(i)),Math.sqrt(color.getY(i)),Math.sqrt(color.getZ(i)),1);
    const cell=Math.round(p.getX(i)*100)*16384+Math.round(p.getY(i)*100)*128+Math.round(p.getZ(i)*100);
    const prior=cache.get(cell);refs[i]=prior??i;
    if(prior!==undefined){
      for(const [,b] of layers)b.copyAt(i,b,prior);
      continue;
    }
    cache.set(cell,i);
    let sum=0;
    const x=P[3*i],y=P[3*i+1],z=P[3*i+2];
    for(let j=0;j<m;j++){
      const d=.003+(O[3*j]-x)**2+(O[3*j+1]-y)**2+(O[3*j+2]-z)**2;
      samples[j]=1/(d*d);sum+=samples[j];
    }
    for(let j=0;j<m;j++)weight[j]=samples[j]/sum;
    for(let k=0;k<4;k++){
      const a=from[k],b=to[k];
      let r=0,s=0,t=0,u=0;
      for(let j=0;j<m;j++){
        const w=weight[j];
        r+=w*a[4*j];s+=w*a[4*j+1];t+=w*a[4*j+2];u+=w*a[4*j+3];
      }
      b[4*i]=r;b[4*i+1]=s;b[4*i+2]=t;b[4*i+3]=u;
    }
  }
  g.setAttribute('aAlb',alb);
  g.setAttribute('aHeatPart',g.attributes.aGlow);
  for(const key of ['aCol','aSurf','aGlow'])g.deleteAttribute(key);
  packBaked(g,mat,refs);
  return g;
}

export async function finishMiniHeater(): Promise<void>{
  const body=scene.getObjectByName('g33_G_world_winter') as RoomMesh|undefined;
  const rods=scene.getObjectByName('g34_G_world_winter_heater') as RoomMesh|undefined;
  if(!body||!rods||body.geometry.attributes.aHeatPart)return;
  const shell=new Kit(0),hot=new Kit(0);
  housing(shell,hot);
  const enclosure=await build(shell,body.geometry,body.material), elements=await build(hot,rods.geometry,rods.material);
  for(const [m,g] of [[body,enclosure],[rods,elements]] as const){
    const mat=m.material;
    const varying='varying float heatPart;\n';
    mat.vertexShader=varying+'attribute float aHeatPart;\n'+mat.vertexShader.replace('void main() {','void main() { heatPart=aHeatPart;');
    mat.fragmentShader=varying+mat.fragmentShader;
    m.geometry.dispose();
    m.geometry=g;
  }
  body.material.uniforms.uHeatPower=rods.material.uniforms.uEmit;
  const hook='col *= 1.0 + 0.2 * uHover;';
  body.material.fragmentShader='uniform float uHeatPower;\n'+body.material.fragmentShader.replace(hook,`
    vec3 keyDir=normalize(vec3(-.54,.86,.48));
    vec3 halfDir=normalize(keyDir+normalize(cameraPosition-vW));
    float hi=pow(max(0.,dot(halfDir,nn)),heatPart>1.5?36.:19.);
    col*=1.02+.35*dot(keyDir,nn);
    col+=vec3(.055,.033,.016)*uHeatPower*smoothstep(.58,.69,vW.y)*alb;
    col+=vLight*hi*(heatPart>1.5?.53:.16);
    if(heatPart>2.5){
      float warmth=exp(-abs(mod(vW.y-.381+.0515,.103)-.0515)*32.);
      col+=vec3(.97,.24,.043)*uHeatPower*(.055+.21*warmth);
    }
  `+hook);
  rods.material.fragmentShader=rods.material.fragmentShader.replace('col += uEmitC * uEmit;',`
    float core=1.-smoothstep(.20,.97,abs(nn.y));
    float coil=.91+.09*cos(420.*dot(vW,vec3(.980067,0.,.198669)));
    col+=uEmitC*uEmit*mix(vec3(.70,.36,.16),vec3(1.35,1.19,1.),core)*coil;
  `);
}
