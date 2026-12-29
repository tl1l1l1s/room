import * as THREE from 'three';
import { pieces } from './split';
import { rest } from '../core/rest';
import type { RoomMesh } from './shared';

// Keep baked light layers and the original picking, visibility and motion groups.
export async function finishFurniture(mesh: RoomMesh): Promise<void> {
  const chair = mesh.name === 'g09_G_chair';
  if (!chair && mesh.name !== 'g01_G_world') return;
  const g = mesh.geometry, p = g.attributes.position;
  const part = new Uint8Array(p.count), index: number[] = [];
  const P = p.array as Float32Array, L = ['aL0','aL1','aL2','aL3'].map(k => (g.attributes[k] as THREE.BufferAttribute).array);
  const list = pieces(g); await rest();
  for (const piece of list) {
    const {mid:m, size:s, verts} = piece;
    let id = 0;
    if (chair) {
      if (m.y > 1.14 && s.z < .24) id = 4;
      else if (Math.abs(m.y-.935)<.12) id = 5;
      else if (m.y > .15) id = 6;
    } else if (Math.abs(m.z+2.975)<.005) {
      if (Math.abs(s.x-3.2)<.01 && Math.abs(m.y-1.525)<.01) id = 1;
      else if (Math.abs(Math.abs(m.x+.15)-1.22)<.01 && m.y<1) id = 2;
    } else if (m.y<.04 && Math.abs(m.x+.4)<.005 && Math.abs(m.z+2.35)<.005 && s.x>1.5) {
      if (s.y<.005) continue;
      id = 3;
      // Distances and weights are computed once per pair and applied to all four light layers.
      const up=verts.filter(i=>!(P[3*i+1]<.01)), raw=L.map(a=>a.slice()), sums=new Float64Array(16);
      for (const [n, i] of up.entries()) {
        if(!(n&31)) await rest();
        sums.fill(0);
        let total=0;
        const xi=P[3*i], zi=P[3*i+2];
        for(const j of up) {
          const d=(xi-P[3*j])**2+(zi-P[3*j+2])**2;
          if(d>.25) continue;
          const w=Math.exp(-d*12);
          for(let k=0;k<4;k++){ const r=raw[k]; for(let c=0;c<4;c++) sums[4*k+c]+=w*r[4*j+c]; }
          total+=w;
        }
        for(let k=0;k<4;k++) for(let c=0;c<4;c++) L[k][4*i+c]=Math.round(.12*raw[k][4*i+c]+.88*sums[4*k+c]/total);
      }
    }
    if (id===1) {
      const surface=verts.filter(i=>p.getY(i)>1.49 && p.getZ(i)>-2.93);
      const work=surface.filter(i=>p.getX(i)>-1.2 && p.getX(i)<-.39);
      const raw=L.map(a=>a.slice()), peak=new Float64Array(16);
      for(const [n,i] of work.entries()){
        if(!(n&63)) await rest();
        peak.fill(0);
        const xi=P[3*i], yi=P[3*i+1], zi=P[3*i+2];
        for(const j of surface){
          if(Math.abs(yi-P[3*j+1])>.03 || Math.abs(zi-P[3*j+2])>.075 || Math.abs(xi-P[3*j])>.21) continue;
          for(let k=0;k<4;k++){ const r=raw[k]; for(let c=0;c<4;c++) peak[4*k+c]=Math.max(peak[4*k+c],r[4*j+c]); }
        }
        for(let k=0;k<4;k++) for(let c=0;c<4;c++) L[k][4*i+c]=Math.max(raw[k][4*i+c],Math.round(peak[4*k+c]*.88));
      }
    }
    for(const i of verts) part[i]=id;
    for(const i of piece.tris) index.push(i);
  }

  const pairs:number[]=[], ids=Array.from(part), midpoints=new Map<number,number>();
  function half(a:number,b:number) {
    const key=Math.min(a,b)*1000000+Math.max(a,b);
    let i=midpoints.get(key);
    if(i===undefined){ i=ids.length; ids.push(ids[a]); pairs.push(a,b); midpoints.set(key,i); }
    return i;
  }
  const triangles:number[]=[];
  function split(a:number,b:number,c:number,n:number){
    if(!n){ triangles.push(a,b,c); return; }
    const d=half(a,b),e=half(b,c),f=half(c,a);
    split(a,d,f,n-1);split(d,b,e,n-1);split(e,c,f,n-1);split(d,e,f,n-1);
  }
  for(let i=0;i<index.length;i+=3){
    const id=part[index[i]];
    split(index[i],index[i+1],index[i+2],id===4?2:id===3?2:0);
  }
  for(const [key,a] of Object.entries(g.attributes)){
    if(key==='normal') continue;
    await rest();
    const size=a.itemSize;
    const out=a.array instanceof Uint8Array?new Uint8Array(ids.length*size):new Float32Array(ids.length*size);
    out.set(a.array);
    let at=a.array.length;
    const bytes=out instanceof Uint8Array;
    for(let q=0;q<pairs.length;q+=2){
      const i=pairs[q],j=pairs[q+1];
      for(let k=0;k<size;k++){
        const value=(out[i*size+k]+out[j*size+k])*.5;
        out[at++]=bytes?Math.round(value):value;
      }
    }
    g.setAttribute(key,new THREE.BufferAttribute(out,size,a.normalized));
  }
  await rest();
  const pos=g.attributes.position;
  ids.forEach((id,i)=>{
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(id===3){
      const r=Math.hypot(x+.4,z+2.35);
      if(r<.86) return;
      const t=THREE.MathUtils.smoothstep(r,.86,1.35);
      const petal=.5+.5*Math.cos(12*Math.atan2(z+2.35,x+.4));
      const scale=1+t*(.074-.079*(1-Math.pow(petal,.72)));
      const loft=1+t*.62-THREE.MathUtils.smoothstep(r,1.29,1.35)*.45;
      pos.setXYZ(i,(x+.4)*scale-.4,y*loft,(z+2.35)*scale-2.35);
    }
    if(id===4){
      const u=x+.035, t=(y-1.532)/.37;
      const flute=Math.cos(u*31.416);
      const bulge=.012*(1+flute)*(1-t*t);
      const depth=z+.666+.08*(y-1.53)-.30*u*u;
      pos.setXYZ(i,x+u*(.033*t-.024*t*t),y+.028*(1-4*u*u)*Math.max(t,0),z+bulge*THREE.MathUtils.clamp(depth*16,-1,1));
    }
  });
  g.deleteAttribute('normal');
  g.setIndex(triangles); await rest();
  g.computeVertexNormals();
  g.setAttribute('aPart',new THREE.Uint8BufferAttribute(ids,1));
  mesh.material.defines.FURNITURE=1;
}

export const furnitureGLSL = `
#ifdef FURNITURE
varying vec4 vFurniture;
float band(float d,float w){
  float aa=max(.0007,fwidth(d)*.55);
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
vec3 finishSurface(vec3 color){
  vec3 p=vFurniture.xyz;
  int id=int(vFurniture.w+.5);
  vec3 flax=vec3(.97,.83,.64), rose=vec3(.76,.38,.32);
  vec3 brass=vec3(.58,.32,.13);
  if(id==1){
    float t=p.z+min(0.,p.y-1.59)*1.9+.014*vn(p.xz*5.)+.013*sin(p.x*3.+p.z*10.);
    float grain=.15*(vn(vec2(p.x*2.,t*85.))-.5)+.10*(vn(vec2(p.x*1.4,t*19.))-.5);
    color=vec3(.86,.61,.385)*(1.+grain);
    color=mix(color,vec3(.46,.245,.135),band(p.y-1.513,.009));
    color=mix(color,flax,1.-smoothstep(1.492,1.503,p.y));
  } else if(id==2){
    color=flax;
    color=mix(color,brass,max(band(p.y-.203,.036),band(p.y-1.354,.024)));
    color=mix(color,vec3(.43,.27,.18),1.-smoothstep(.032,.05,p.y));
  } else if(id==3){
    vec2 q=p.xz+vec2(.4,2.35);
    float a=atan(q.y,q.x+.00001), r=length(q);
    float petal=pow(clamp(.5+.5*cos(12.*a),0.,1.),.72);
    float edge=1.35*(.995+.079*petal)-r;
    vec3 milk=vec3(1.,.906,.778);
    vec3 binding=mix(rose,vec3(.80,.56,.55),.50);
    color=mix(binding,milk,smoothstep(.109,.12,edge));
    color*=1.-.13*band(edge-.115,.009);
    color=mix(color,vec3(1.,.864,.707),band(edge-.076,.009)*.91);
    color*=.88+.12*smoothstep(.0,.026,edge);
    color*=1.+.18*(vn(p.xz*90.)-.5)+.045*(vn(p.xz*29.)-.5);
  } else if(id==4 || id==5){
    float x=p.x+.035, y=p.y-1.532;
    vec2 uv=id==4?vec2(x,y):vec2(x,p.z+.138);
    color=vec3(.81,.407,.36);
    if(id==4){
      float s=cos(x*31.416);
      float seam=pow(.5-.5*s,9.);
      color*=1.+.099*s-.27*seam+.078*sin(x*31.416);
      vec2 q=abs(vec2(x/(1.+.09*y-.175*y*y),y-.028*(1.-4.*x*x)*max(0.,y/.37)))-vec2(.374,.244);
      float d=length(max(q,0.))-.065;
      color=mix(color,flax,band(d,.009));
    }else{
      color=mix(color,flax,band(p.y-.959,.01));
      color*=1.-.11*band(p.y-.937,.008);
    }
    color*=1.+.12*(vn(uv*136.)-.5);
  } else if(id==6){
    color=flax;
    if(p.y>.345 && p.y<.74)color=brass;
    if(p.y>1.385) color=mix(color,brass,band(p.y-1.426,.018));
  }
  return color;
}
#endif
`;
