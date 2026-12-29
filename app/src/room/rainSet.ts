import { packBaked } from './bakedPalette';
import { HOOK_X } from './winGeom';
import * as THREE from 'three';
import { scene } from '../core/stage';
import { rest } from '../core/rest';
import type { RoomMesh } from './shared';
import { Kit, T, S, RY, RZ, mul, cyl, tube, ball } from './season/kit';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Point=[number,number,number];
const {PI,sin,cos}=Math;
const tau=2*PI;
const box=(x:number,y:number,z:number,r:number)=>new RoundedBoxGeometry(x,y,z,2,r);
const circle=(fn:(a:number)=>Point,n=36)=>Array.from({length:n+1},(_,i)=>fn(tau*i/n));

function skin(rows:number,at:(a:number,t:number)=>Point,n=48){
  const p:number[]=[],index:number[]=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
    p.push(...at(i*tau/n,j/rows));
    if(j===rows)continue;
    const a=j*n+i,b=j*n+(i+1)%n;
    index.push(a,b,a+n,b,b+n,a+n);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}
function stud(k:Kit,x:number,y:number,z:number,r=.013){
  k.add(ball(1,14),mul(T(x,y,z),S(r,r,r*.47)),['#af7237','#ffdf98'],2);
}
function drift(k:Kit,x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
  const lump=ball(1,20), p=lump.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i), v=p.getZ(i);
    p.setY(i,p.getY(i)*(.92+.12*cos(9*u+v)+.09*sin(6*v-3*u))+.08*sin(8*u));
  }
  lump.computeVertexNormals();
  k.add(lump,mul(T(x,y,z),RZ(angle),S(w,h,d)),['#cedce6','#fffdf6'],6);
}
function hood(k:Kit){
  const rings=[
    [.158,2.79,.067,-.02,.043],
    [.177,2.852,.103,-.013,.078],
    [.166,2.899,.126,-.006,.102],
    [.133,2.96,.12,.017,.116],
    [.102,2.995,.118,.028,.123],
    [.091,3.004,.113,.035,.119],
    [.074,3.005,.099,.047,.1],
    [.049,3.005,.072,.044,.062],
    [.001,3.005,.001,.042,.002]
  ];
  const profile=(i:number,a:number):Point=>{
    const [w,y,r,z,d]=rings[i],c=cos(a);
    const seat=Math.exp(-18*sin(a)**2)*Math.max(0,c);
    const lift=[0,0,.02,.05,.059,.046,.02,0,0][i];
    return [w*sin(a)*(1-.11*c), y+r*c+lift*seat+.008*sin(3*a),
      z-d*c+.021*seat-.012*cos(2*a)*sin(a)**2];
  };
  for(const [start,end,tint] of [[0,4,'#ffe190'],[4,5,'#fff1cd'],[5,8,'#ba8648']] as const){
    k.add(skin(end-start,(a,t)=>profile(start+Math.round(t*(end-start)),a),64),null,tint,start===5?4:0);
  }
  k.add(tube(circle(a=>profile(5,a),48),.006),null,'#fff2ce');
  for(const side of [-1,1]){
    const x=side*.074;
    k.add(tube([[x,2.899,.122],[x*.93,2.827,.139],[x*.72,2.753,.109],[x*.83,2.712+side*.013,.096]],.005),null,'#fff1cd');
    k.add(cyl(.007,.007,.021,10),T(x*.83,2.692+side*.013,.096),'#b67b45',2);
  }
}
function coat(k:Kit,snow:Kit){
  function body(a:number,t:number):Point{
    const w=.236-.088*t+.015*sin(t*PI);
    const fold=.014*sin(9*a+1.9*t)*sin(3*a)*(1-.65*t);
    return [w*sin(a),1.912+.988*t-.065*sin(a)**2*t**5+.012*sin(5*a+.7)*(1-t)**3,
      (.104-.018*t-.044*t**10)*cos(a)+fold];
  }
  k.add(skin(38,body,84),null,['#eaba60','#ffe496']);
  for(const t of [0,.025]) k.add(tube(circle(a=>body(a,t)),t?.002:.005),null,t?'#d8a74e':'#f4cd78');
  k.add(box(.043,.895,.017,.008),mul(T(0,2.38,.099),new THREE.Matrix4().makeRotationX(-.017)),'#f3c36a');
  for(let j=0;j<4;j++)stud(k,0,2.014+.204*j,.115-.0035*j,.014);
  for(const side of [-1,1]){
    const sleeve=(a:number,t:number):Point=>{
      const width=(.055+.017*t+.004*sin(16*t))*(1-.965*Math.max(0,(t-.865)/.135)**2);
      return [side*(.213-.09*t+.023*sin(PI*t))+width*sin(a),
        2.13+.791*t-.046*side*sin(a)*t**3,.022-.045*t**6+width*cos(a)*.96+.007*sin(5*a+t)*sin(PI*t)];
    };
    k.add(skin(32,sleeve,32),null,['#efbc60','#ffe497']);
    k.add(skin(5,(a,t)=>{
      const [x,y,z]=sleeve(a,t*.079);
      return [x+.006*sin(a),y,z+.006*cos(a)];
    },32),null,'#e7ab53');
    k.add(tube(circle(a=>sleeve(a,.08)),.006),null,'#fff1bf');
    k.add(ball(1),mul(T(side*.213,2.13,.022),S(.06,.008,.057)),'#b37f43');
    stud(k,side*.213,2.161,.088,.01);
    const x=side*.112;
    const pocket=mul(T(x,2.21,.084),RY(side*.275),RZ(side*.06));
    k.add(box(.117,.134,.024,.012),pocket,['#edb556','#ffdc85']);
    k.add(box(.124,.047,.022,.011),mul(pocket,T(0,.054,.011)),'#ffe299');
    stud(k,x,2.263,.107,.01);
  }
  hood(k);
  drift(snow,-.106,3.012,-.012,.056,.022,.044,.68);
  drift(snow,.106,3.012,-.012,.056,.023,.044,-.68);
  for(const side of [-1,1]){
    drift(snow,side*.168,2.844,.009,.06,.022,.053,-side*.62);
    drift(snow,side*.113,2.286,.095,.05,.011,.018,side*.06);
  }

}
function umbrella(k:Kit,snow:Kit){
  const z=-.06, tilt=-.142, x=-.408;
  const pose=mul(T(-.33,3.12,z),RZ(tilt),T(.33,-3.12,-z));
  const point=(p:Point):Point=>new THREE.Vector3(...p).applyMatrix4(pose).toArray();
  const hook:Point[]=[[x,2.922,z],[x,3.058,z]];
  for(let j=1;j<=20;j++){
    const a=j*PI/20;
    hook.push([x+.078*(1-cos(a)),3.058+.078*sin(a)+.022,z]);
  }
  hook.push([x+.156,3.036,z]);
  k.add(tube(hook,.021,14),pose,['#aa6243','#efac83']);
  k.add(ball(.021),mul(pose,T(x+.156,3.036,z)),'#efac83');
  k.add(cyl(.0095,.0095,1.235,16),mul(pose,T(x,1.699,z)),'#937b68',2);
  for(const y of [1.781,2.824,2.914])k.add(cyl(.017,.017,.028,16),mul(pose,T(x,y,z)),'#d9ad72',2);
  const canopy=(a:number,t:number):Point=>{
    const phase=8*a-4.4*t;
    const rib=Math.pow((1+cos(phase))*.5,3);
    const radius=(.015+.093*t**.88+.015*sin(t*PI)-.019*Math.exp(-((t-.59)**2)/.01))*
      (1+(.27*rib-.12)*(1-.85*Math.exp(-((t-.59)**2)/.006)));
    return [x+radius*sin(a),1.792+1.003*t+.053*rib*t**9,z+radius*cos(a)];
  };
  k.add(skin(60,canopy,96),pose,p=>{
    const t=(p.y-1.792)/1.003,a=Math.atan2(p.x-x,p.z-z);
    return new THREE.Color('#708eb0').lerp(new THREE.Color('#bbd6ed'),.23+.32*t+.21*cos(8*a-4.4*t));
  });
  k.add(cyl(.098,.016,.052,24),mul(pose,T(x,2.789,z)),'#829ebd');
  k.add(tube(circle(a=>canopy(a,1),96),.0036),pose,'#e0e6e7');
  for(let i=0;i<8;i++){
    const points=Array.from({length:20},(_,j)=>{const t=j/19;return canopy((tau*i+4.4*t)/8,t);});
    k.add(tube(points,.0024,5),pose,'#d2e1ef');
    const [a,b,c]=points[19];
    k.add(cyl(.0045,.0045,.021,8),mul(pose,T(a,b-.002,c)),'#b28d65',2);
    k.add(ball(.005,8),mul(pose,T(a,b+.019,c)),'#f8d297',2);
  }
  k.add(cyl(.068,.072,.052,36),mul(pose,T(x,2.358,z)),'#cf846f');
  k.add(box(.058,.049,.009,.004),mul(pose,T(x,2.384,z+.07)),'#f8b294');
  stud(k,...point([x,2.384,z+.077]),.012);
  k.add(cyl(.008,.019,.113,16),mul(pose,T(x,1.688,z)),'#967657',2);
  k.add(ball(.009,10),mul(pose,T(x,1.688,z)),'#584438');
  drift(snow,...point([x,2.831,z]),.092,.028,.086,tilt);
  drift(snow,...point([x+.047,2.815,z+.042]),.048,.02,.043,tilt-.35);
  drift(snow,...point([x,2.408,z+.059]),.036,.012,.019,tilt);

}
// Transfer the baked light field to the new surfaces in room coordinates.
async function build(k:Kit,src:THREE.BufferGeometry,mat:THREE.ShaderMaterial) {
  const g=k.build(),p=g.attributes.position, color=g.attributes.aCol;
  g.applyMatrix4(T(HOOK_X,0,-3.83));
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
    const cell=Math.round(p.getX(i)*100)*65536+Math.round(p.getY(i)*100)*256+Math.round(p.getZ(i)*100);
    const prior=cache.get(cell);refs[i]=prior??i;
    if(prior!==undefined){
      for(const [,b] of layers)b.copyAt(i,b,prior);
      continue;
    }
    cache.set(cell,i);
    let sum=0;
    const x=P[3*i],y=P[3*i+1],z=P[3*i+2];
    for(let j=0;j<m;j++){
      const d=.018+(O[3*j]-x)**2+(O[3*j+1]-y)**2+(O[3*j+2]-z)**2;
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
  g.setAttribute('aRainPart',g.attributes.aGlow);
  for(const key of ['aCol','aSurf','aGlow'])g.deleteAttribute(key);
  packBaked(g,mat,refs);
  return g;
}

export async function finishRainSet(): Promise<void>{
  const outfit=scene.getObjectByName('g28_G_world_wet') as RoomMesh|undefined;
  const rain=scene.getObjectByName('g29_G_world_rain') as RoomMesh|undefined;
  const snow=scene.getObjectByName('g30_G_world_snow') as RoomMesh|undefined;
  if(!outfit||!rain||!snow||outfit.geometry.attributes.aRainPart)return;
  const k=new Kit(.05),powder=new Kit(0);
  coat(k,powder);await rest();umbrella(k,powder);await rest();
  const shell=await build(k,outfit.geometry,outfit.material);
  // Keep the rain fade driver, but render moisture on the fabric itself.
  rain.geometry.setDrawRange(0,0);
  for(const [mesh,g] of [[outfit,shell],[snow,await build(powder,snow.geometry,snow.material)]] as const){
    const mat=mesh.material;
    const vary='varying float rainPart;\n';
    mat.vertexShader=vary+'attribute float aRainPart;\n'+mat.vertexShader.replace('void main() {','void main() { rainPart=aRainPart;');
    mat.uniforms.uWetness=rain.material.uniforms.uFade;
    const hook='col *= 1.0 + 0.2 * uHover;';
    mat.fragmentShader='uniform vec3 uC[8]; uniform float uWetness; '+vary+mat.fragmentShader.replace(hook,`
      vec3 keyDir=normalize(vec3(-.55,.8,.52));
      vec3 look=normalize(cameraPosition-vW);
      float rim=pow(1.-clamp(dot(look,nn),0.,1.),3.);
      float spec=pow(max(0.,dot(nn,normalize(keyDir+look))),rainPart>1.5?42.:24.);
      vec3 softLight=.50*uC[3]+.70*vLight;
      col=(.67*col+.33*alb*softLight)*(1.61+.57*dot(nn,keyDir));
      if(rainPart>3.5 && rainPart<4.5){
        vec2 checks=smoothstep(vec2(-.15),vec2(.15),cos(vW.xy*145.));
        col*=.86+.16*(checks.x+checks.y);
      }
      col+=softLight*(.07*rim+spec*(rainPart>3.5?.02:rainPart>1.5?.48:.11));
      if(rainPart<1.5 && uWetness>0.){
        vec2 uv=vec2(vW.x+.37*vW.z,vW.y);
        float damp=vn(uv*vec2(14.,6.)+vW.z*4.);
        float streak=vn(uv*vec2(104.,12.)+damp*.9);
        float film=smoothstep(.24,.83,.71*damp+.29*streak);
        float glint=smoothstep(.72,.93,streak)*smoothstep(.27,.8,damp);
        col*=1.-uWetness*(.035+.145*film);
        col+=uWetness*softLight*(spec*(.09+.15*film)+rim*.035+glint*(.038+.12*spec));
      }
      if(rainPart>5.5)col+=softLight*.28;
      float grey=dot(col,vec3(.2126,.7152,.0722));
      col=mix(col,vec3(grey),.34);
    `+hook);
    mesh.geometry.dispose();
    mesh.geometry=g;
  }
}
