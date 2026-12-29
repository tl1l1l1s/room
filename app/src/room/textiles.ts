import * as THREE from 'three';
import type { RoomMesh } from './shared';
import { pieces } from './split';
import { rest } from '../core/rest';
import { Kit, T, S, mul, tube, ball, rbox } from './season/kit';

type Point = [number,number,number];
const {sin,cos} = Math;

// Copy the baked illumination of each side of the old textile, preserving
// the eight independent room lights and the chair's original fade uniform.
function fabricGeometry(k: Kit, source: THREE.BufferGeometry) {
  const g=k.build(), p=g.attributes.position, c=g.attributes.aCol;
  const a=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i<p.count;i++) a.setXYZW(i,Math.sqrt(c.getX(i)),Math.sqrt(c.getY(i)),Math.sqrt(c.getZ(i)),1);
  g.setAttribute('aAlb',a);
  const pos=source.attributes.position;
  for(const key of ['aL0','aL1','aL2','aL3']) {
    const attr=source.attributes[key] as THREE.BufferAttribute;
    const sums=Array.from({length:3},()=>new THREE.Vector4(0,0,0,0)), counts=[0,0,0];
    for(let i=0;i<pos.count;i++){
      const j=pos.getY(i)>1.9?1:pos.getZ(i)<-.62?2:0;
      sums[j].add(new THREE.Vector4().fromBufferAttribute(attr,i)); counts[j]++;
    }
    sums.forEach((v,j)=>v.divideScalar(counts[j]||1));
    const data=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
    const v=new THREE.Vector4();
    for(let i=0;i<p.count;i++){
      const top=THREE.MathUtils.smoothstep(p.getY(i),1.78,1.975);
      v.copy(sums[0]).lerp(sums[1],.23+.77*top);
      if(p.getZ(i)<-.62) v.lerp(sums[2],.07*(1-top));
      data.setXYZW(i,v.x,v.y,v.z,v.w);
    }
    g.setAttribute(key,data);
  }
  g.deleteAttribute('aSurf');g.deleteAttribute('aGlow');g.deleteAttribute('aCol');
  return g;
}

async function throwBlanket(m:RoomMesh): Promise<void> {
  const k=new Kit(0);
  const spine=new THREE.CatmullRomCurve3([
    [1.49,-.478],[1.72,-.504],[1.89,-.522],[1.955,-.549],[1.967,-.63],
    [1.957,-.746],[1.908,-.799],[1.72,-.851],[1.37,-.896],[1.09,-.922]
  ].map(([y,z])=>new THREE.Vector3(0,y,z)));
  const rows=spine.getSpacedPoints(74);
  function at(u:number,j:number):Point {
    const {y,z}=rows[j], t=Math.max(0,(1.9-y)/.82);
    const fold=sin(21*u+2*t)+.48*sin(39*u-1.6*t);
    const rear=z<-.63;
    return [-.04+(u-.5)*(.798+.028*t)+.009*t*sin(6*t),
      y+.009*cos(12*u)+t*(.029*sin(7*u+.3)+.009*fold),
      z+.044*(2*u-1)**2+(rear?-1:1)*(.005+.018*t)*fold];
  }
  const cloth=new THREE.PlaneGeometry(1,1,64,74);
  for(let j=0;j<=74;j++)for(let i=0;i<=64;i++)cloth.attributes.position.setXYZ(j*65+i,...at(i/64,j));
  cloth.computeVertexNormals();
  k.add(cloth,null,'#D7BEA5',1);
  for(const u of [0,1]){
    await rest();
    k.add(tube(rows.map((_,j)=>at(u,j)),.012,8),null,'#FFF3E3');
    const edge=new THREE.PlaneGeometry(1,1,1,74);
    for(let j=0;j<=74;j++){
      const [x,y,z]=at(u,j);
      edge.attributes.position.setXYZ(2*j,x,y,z);
      edge.attributes.position.setXYZ(2*j+1,x,y-.03*sin(Math.PI*j/74),z+(z<-.63?.024:-.024));
    }
    edge.computeVertexNormals();
    k.add(edge,null,'#b49a81');
  }
  for(const j of [0,74]){
    await rest();
    k.add(tube(Array.from({length:33},(_,i)=>at(i/32,j)),.012,8),null,'#FFF3E3');
    for(let i=0;i<19;i++){
      const [x,y,z]=at((i+.5)/19,j);
      const lean=.008*sin(i*2);
      for(const d of [-1,1])k.add(tube([[x,y,z],[x+lean,y-.022,z+.002],[x+lean+d*.005,y-.056-.009*sin(i),z+.006]],.0046),null,'#FFF3E3');
      k.add(ball(.009,8),T(x+lean,y-.02,z),'#e2d2b4');
    }
  }
  const old=m.geometry, g=fabricGeometry(k,old);
  const uv=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2);
  for(let j=0;j<=74;j++)for(let i=0;i<=64;i++)uv.setXY(j*65+i,i/64,j/74);
  g.setAttribute('uv',uv);
  m.geometry=g;old.dispose();
}

function hoodie(m:RoomMesh) {
  const g=m.geometry, p=g.attributes.position, parts=pieces(g);
  if(parts.length!==20)return;
  const k=new Kit(0);
  const dye = ['#D4D5D7','#B5B7BB','#989A9F','#B0B2B7'].map(hex => {
    const c = new THREE.Color(hex);
    return [Math.sqrt(c.r),Math.sqrt(c.g),Math.sqrt(c.b)] as const;
  });
  const tag=new THREE.BufferAttribute(new Float32Array(p.count),1);
  for(const [id,part] of parts.entries())for(const i of part.verts){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const hem=id===0||id===8||id===10;
    const sleeve=id>=7&&id<=10;
    const hood=id>=3&&id<=6;
    if(id<11 || id>17){
      const tone=hem?1:id===4?2:id===6||id>=18?3:0;
      g.attributes.aAlb.setXYZ(i,...dye[tone]);
    }
    tag.setX(i,hem?2:id>=11&&id<=17?3:hood?4:1);
    const strength=THREE.MathUtils.smoothstep(1.98-y,0,.56);
    const pleat=.014*sin(x*25+y*3)+.008*sin(x*44-y*4);
    const rear=z<-.62;
    const ripple=sleeve?.007*sin(y*28+x*6)*strength:0;
    p.setXYZ(i,x+Math.sign(x)*ripple,
      y+strength*.013*sin(15*x+z*9),
      z+(rear?-1:1)*(strength*pleat+(rear?.072:0)+ripple));
  }
  g.setAttribute('aTextile',tag);
  g.computeVertexNormals();g.computeBoundingSphere();
  for(const id of [11,12]){
    const line=parts[id].verts.map(i=>new THREE.Vector3().fromBufferAttribute(p,i)).sort((a,b)=>a.y-b.y);
    const path:Point[]=[];
    for(let n=0;n<line.length;n+=4){
      const group=line.slice(n,n+4);
      const v=group.reduce((a,b)=>a.add(b),new THREE.Vector3()).divideScalar(group.length);
      path.push([v.x,v.y,v.z+.009]);
    }
    k.add(tube(path,.006),null,'#d7bb91');
    if(id===12){
      const [x,y,z]=path[0];
      k.add(rbox(.036,.058,.015,.006),T(x,y-.015,z+.009),'#dcb482');
      k.add(rbox(.016,.023,.005,.002),T(x,y-.024,z+.017),'#805f48');
    }
  }
  for(const id of [15,17]){
    const v=parts[id].verts.reduce((a,i)=>a.add(new THREE.Vector3().fromBufferAttribute(p,i)),new THREE.Vector3()).divideScalar(parts[id].verts.length);
    k.add(ball(1),mul(T(v.x,v.y,v.z+.004),S(.013,.023,.013)),'#e0b989');
  }
  const trim=fabricGeometry(k,g);
  trim.setAttribute('aTextile',new THREE.BufferAttribute(new Float32Array(trim.attributes.position.count).fill(3),1));
  m.add(new THREE.Mesh(trim,m.material));
}

export async function finishTextiles(m:RoomMesh): Promise<void> {
  const blanket=m.name==='g32_G_chair_cold';
  if(!blanket&&m.name!=='g36_G_chair_away')return;
  if(blanket)await throwBlanket(m);else hoodie(m);
  const mat=m.material;
  const creamRatio=new THREE.Color('#FFF3E3').toArray().map((v,i)=>
    (v/new THREE.Color('#D7BEA5').toArray()[i]).toFixed(5)).join(',');
  const vary='varying vec3 fabricP; varying vec2 fabricUV; varying float zone;\n';
  mat.vertexShader=vary+'attribute float aTextile;\n'+mat.vertexShader.replace('void main() {',
    'void main() { fabricP=position; fabricUV=uv; zone=aTextile;');
  mat.fragmentShader=vary+mat.fragmentShader.replace('col *= 1.0 + 0.2 * uHover;',`
    vec3 f=fabricP;
    vec2 q=vec2(f.x,f.y+f.z*.35);
    float nap=vn(q*240.)-.5;
    float rim=pow(1.-abs(dot(normalize(cameraPosition-vW),nn)),3.);
    float light=dot(nn,normalize(vec3(-.55,.8,.47)));
    ${blanket?`
    if(fabricUV.x>0.){
      vec2 grid=fabricUV*vec2(5.,10.);
      vec2 bands=smoothstep(vec2(.58),vec2(.67),cos(grid*6.283185));
      vec2 line=1.-smoothstep(vec2(.018),vec2(.035),abs(fract(grid)-.5));
      float weave=.62*(bands.x+bands.y)+.22*(line.x+line.y);
      col*=mix(vec3(1.),vec3(${creamRatio}),min(weave,1.));
      col*=1.+.095*sin(f.x*32.+f.y*3.);
    }
    col*=1.46+.32*light+.24*nap;
    `:`
    if(zone<2.5||zone>3.5){
      float phase=f.x*32.+f.y*3.2+sin(f.y*6.);
      float folds=.12*sin(phase)+.07*sin(phase*1.9+f.y);
      float cuff=step(1.5,zone)*step(zone,2.5);
      float rib=cos(f.x*326.+f.z*142.);
      float seam=smoothstep(.982,.999,cos((f.y-1.134)*56.))*step(f.y,1.18);
      col*=(1.13+.32*light+folds+.18*nap+cuff*(.14*rib+.25*seam));
    }
    `}
    col+=vLight*(.042*rim+.012);
    col *= 1.0 + 0.2 * uHover;`);
}
