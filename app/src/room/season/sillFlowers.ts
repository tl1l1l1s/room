import * as THREE from 'three';
import { scene } from '../../core/stage';
import { SHOW, type RoomMesh } from '../shared';
import { SILL_TOP } from '../winGeom';
import { clay, sampleLight } from './clay';
import { Kit, T, RX, RY, RZ, S, mul, lathe, ribbed, tube, SURF, type M4 } from './kit';

type Pt = [number,number,number];
const pi=Math.PI;
function surface(nx:number,ny:number, point:(u:number,t:number)=>Pt) {
  const p:number[]=[], idx:number[]=[];
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    p.push(...point(2*i/nx-1,j/ny));
    const a=j*(nx+1)+i,b=a+nx+1;
    if(i<nx && j<ny) idx.push(a,a+1,b,b,a+1,b+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function bloom(k:Kit, at:M4, rose:boolean, deep:string, tip:string){
  const rings=rose?[6,5,4,3,2]:[3,3];
  // Kit.add copies the returned colour at once, so one scratch colour serves every vertex.
  const from=new THREE.Color(deep), to=new THREE.Color(tip), c=new THREE.Color();
  rings.forEach((count,l)=>{
    const petal=surface(8,6,(u,t)=>{
      const a=u*(rose?.91+.115*l:1.27)*(.72+.28*t)+t*(rose?.45:.13);
      const r=rose ? (.008+.051*Math.pow(t,.52))*(1-.19*l)+.01*t**6*(1-l*.25)-.009*u*u*t
        : (.008+.04*Math.sin(t*2.53)+.008*t+.005*(1-u*u)*t)*(1-.13*l);
      const y=rose ? (.053+.007*l)*t+.021*Math.sin(t*pi*.83)-.009*u*u*t**3
        : .114*t-.039*u*u*t**3+.004*Math.sin(u*pi)*t;
      return [r*Math.sin(a),y,r*Math.cos(a)];
    });
    if(rose){
      const shade = new Float32Array(petal.attributes.position.count);
      for(let i=0;i<shade.length;i++){
        const u=(i%9)/4-1, t=Math.floor(i/9)/6;
        shade[i]=.46*(1-t**3)+.18*Math.abs(u)**3+.055*l*(1-t);
      }
      petal.setAttribute('aShade',new THREE.BufferAttribute(shade,1));
    }
    for(let j=0;j<count;j++){
      const pose=mul(at,RY(2*pi*j/count+l*2.4),S(1,1+.05*Math.cos(j*7+l),1));
      k.add(petal,pose,p=>{
        const f=THREE.MathUtils.clamp(p.y/.108,0,1);
        if(rose){
          const height=.064+.007*l;
          const t=THREE.MathUtils.clamp(p.y/height,0,1);
          return c.copy(from).lerp(to,t**4*(1-.105*l)).multiplyScalar(1.34);
        }
        const edge=Math.hypot(p.x,p.z);
        return c.copy(from).lerp(to,f**1.6*(1-.14*l)).multiplyScalar(1.04+.19*l+edge*1.5);
      },0,[.065,.22,0]);
    }
  });
  k.add(lathe([[.004,-.014],[.018,.003],[.013,.013]]),at,'#79965c');
}

function leaf(k:Kit,at:M4,long:boolean){
  const geo=surface(4,9,(u,t)=>{
    const arc=Math.sin(t*pi);
    return [u*(long?.038:.034)*arc**.8,(long?.185:.035)*t+arc*.031-.014*Math.abs(u)*arc,
      (long?.098:.094)*t+(long?-.021:0)*arc];
  });
  const dark=new THREE.Color('#487350'), light=new THREE.Color('#b1cd81'), c=new THREE.Color();
  k.add(geo,at,p=>c.copy(dark).lerp(light,.28+p.z*4-Math.abs(p.x)*6));
}

function bouquet(rose:boolean) {
  const k=new Kit(.05);
  const flowers:[number,number,number,number,string,string][] = rose ? [
    [-.135,.475,-.013,.88,'#c6576b','#ffc7ba'],
    [.019,.55,-.013,1,'#bc455e','#ffd1c5'],
    [.142,.437,.002,.92,'#c94c62','#ffbfb7'],
    [-.037,.397,.044,.94,'#dc6b76','#ffe1cc'],
    [.092,.341,.045,.72,'#c05166','#ffcec4']
  ] : [
    [-.12,.443,0,1,'#ed7972','#ffcfb2'],
    [.007,.523,-.014,.98,'#e9aa54','#fff0c2'],
    [.118,.381,.025,1,'#d96070','#ffb9bb']
  ];
  flowers.forEach(([x,y,z,size,base,tip],i)=>{
    const path:Pt[]=[[x*(rose?.28:.19),.022,z*.48],[x*(rose?.26:.11),rose?.268:.247,z*.27],[x*.57,.264+(y-.264)*.49,z*.65],[x,y,z]];
    k.add(tube(path,rose?.0048:.0065,7),null,['#456950','#8da45a']);
    bloom(k,mul(T(x,y,z),RZ(-x*2.9),RX(rose?.73+.048*i:.38),S(size)),rose,base,tip);
    const anchor=path[rose?2:1];
    leaf(k,mul(T(...anchor),RY(x<0?-1.34:1.34),RZ(x<0?.22:-.22)),!rose);
    if(i<2) leaf(k,mul(T(...path[1]),RY(i?1.03:-1.02),S(1,rose?1.65:.7,1.21)),!rose);
  });
  if(!rose){
    k.add(ribbed([[.05,0],[.064,.008],[.089,.035],[.104,.079],[.105,.119],[.091,.158],[.061,.183],[.045,.199],[.045,.24]],72,12,.054),null,['#e2bca2','#fffae9'],0,SURF.ceramic);
    k.add(lathe([[.045,.227],[.049,.24],[.051,.248],[.046,.253],[.038,.251],[.037,.221]],36),null,'#fff0d5',0,SURF.ceramic);
    k.add(lathe([[.046,.221],[.047,.228]],36),null,'#d59558',0,SURF.brass);
    k.add(lathe([[0,.003],[.061,.003],[.065,.009],[.065,.015]],36),null,'#c9855e',0,SURF.ceramic);
  }
  return k.build();
}

function ovalLeaf(k:Kit,pose:M4,odd:boolean){
  const blade=surface(10,16,(u,t)=>{
    const v=2*t-1, width=Math.sin(pi*t)**.66;
    const arch=.012*(1-v*v), fold=.009*Math.abs(u)*width;
    return [.07*v,arch-fold+.006*u*v*width,(odd?.052:.045)*u*width*(1-.12*v)];
  });
  const green=new THREE.Color(odd?'#749569':'#578366');
  const lime=new THREE.Color(odd?'#c3d993':'#aacb92'), c=new THREE.Color();
  k.add(blade,pose,p=>{
    const center=Math.exp(-Math.abs(p.z)*650);
    return c.copy(green).lerp(lime,.13+.12*p.x/.07+.32*center+.11*p.z/.052);
  },0,[.06,.24,0]);
}

function plant(){
  const k=new Kit(.08);
  k.add(lathe([[.058,0],[.091,.001],[.105,.008],[.108,.018],[.104,.023],[.098,.02],[.091,.013],[0,.013]],48),null,['#bc7959','#efb091'],0,SURF.ceramic);
  k.add(ribbed([[.068,.012],[.074,.016],[.079,.026],[.097,.13],[.1,.15],[.09,.151],[.087,.133]],84,14,.035),null,['#c78167','#ffccae'],0,SURF.ceramic);
  k.add(lathe([[.097,.134],[.102,.136],[.103,.147],[.1,.154],[.089,.154],[.087,.142]],48),null,['#e8bd99','#fff0d6'],0,SURF.ceramic);
  k.add(lathe([[.098,.128],[.099,.133]],48),null,'#d59558',0,SURF.brass);
  k.add(lathe([[0,.147],[.088,.145],[.091,.14]],36),null,'#65463b',0,[0,0,.4]);
  for(let i=0;i<9;i++){
    const a=i*2.4+.3, lean=.5+.12*(i%4), length=.16+.035*i;
    const axis=mul(T(0,.14,0),RY(a),RZ(-lean));
    const end=length+.045;
    k.add(tube([[0,0,0],[-.009,end*.42,0],[-.006,end*.78,0],[0,end+.012,0]],.0054,7),
      mul(S(1,1,.55),axis),['#446d51','#94ae70']);
    ovalLeaf(k,mul(S(1,1,.55),axis,T(0,end,0),RZ(-.5)),i%2===1);
  }
  return k.build();
}

// 창턱의 모양은 그 상태가 처음 켜질 때 만든다.
const todo:{on:string;kind:string;mesh:RoomMesh}[]=[];
export function prepFlowers(){
  const origin=new THREE.Vector3(.2,SILL_TOP,-3.835);
  const lit=sampleLight(origin,.23,.04);
  for(const kind of ['rose','tulip','plant']){
    const group=SHOW['sill_'+kind];
    if(!group) continue;
    const rose=kind==='rose';
    const glass=rose ? group.meshes.find(m=>m.material.transparent) : undefined;
    if(rose && !glass) continue;
    const mesh:RoomMesh=new THREE.Mesh(new THREE.BufferGeometry(),clay({lit,shade:[.74,.43,.13]}));
    mesh.name=rose?'Sill_Roses':kind==='plant'?'Sill_Plant':'Sill_Tulips';
    mesh.position.copy(origin);
    if(rose) mesh.position.z=-3.88;
    mesh.scale.z=.79;
    mesh.visible=false;
    for(const m of group.meshes){
      if(m===glass) continue;
      m.removeFromParent();m.geometry.dispose();m.material.dispose();
    }
    group.meshes=glass?[glass,mesh]:[mesh];
    scene.add(mesh);
    todo.push({on:'sill_'+kind,kind,mesh});
  }
}
export function showFlowers(on:Record<string,boolean>){
  for(let i=todo.length-1;i>=0;i--){
    if(!on[todo[i].on]) continue;
    const [{kind,mesh}]=todo.splice(i,1), blank=mesh.geometry;
    try{mesh.geometry=kind==='plant'?plant():bouquet(kind==='rose');blank.dispose();}catch(e){console.error(e);}
  }
}
