import * as THREE from 'three';

// 같은 위치의 조명 계수 16개를 한 번만 저장하고 꼭짓점 셰이더에서 직접 읽는다.
export function packBaked(g: THREE.BufferGeometry, mat: THREE.ShaderMaterial, refs: Uint32Array) {
  const declaration='attribute vec4 aAlb, aL0, aL1, aL2, aL3;';
  if (!mat.vertexShader.includes(declaration) || !mat.vertexShader.includes('vec4 a = aL0')) return;
  const n=refs.length;
  if(n<512 || n>65535)return;
  const mapping=new Uint16Array(n), samples:number[]=[];
  for(let i=0;i<n;i++){
    if(refs[i]===i){mapping[i]=samples.length;samples.push(i);}
    else mapping[i]=mapping[refs[i]];
  }
  const height=Math.ceil(samples.length/64);
  if(height*64*16*4+n*2>=n*64*.75)return;
  const data=new Float32Array(256*height*4);
  for(let k=0;k<4;k++){
    const attr=g.attributes['aL'+k];
    for(let i=0;i<samples.length;i++)
      for(let c=0;c<4;c++)data[i*16+4*k+c]=attr.getComponent(samples[i],c);
    g.deleteAttribute('aL'+k);
  }
  const tex=new THREE.DataTexture(data,256,height,THREE.RGBAFormat,THREE.FloatType);
  tex.needsUpdate=true;
  g.addEventListener('dispose',()=>tex.dispose());
  g.setAttribute('aLightRow',new THREE.BufferAttribute(mapping,1));
  mat.uniforms.uBakedTable={value:tex};
  mat.vertexShader=mat.vertexShader.replace(declaration,`
    attribute vec4 aAlb;
    attribute float aLightRow;
    uniform highp sampler2D uBakedTable;
  `).replace('vec4 a = aL0',`
    int row=int(aLightRow);
    ivec2 cell=ivec2((row%64)*4,row/64);
    vec4 aL0=texelFetch(uBakedTable,cell,0);
    vec4 aL1=texelFetch(uBakedTable,cell+ivec2(1,0),0);
    vec4 aL2=texelFetch(uBakedTable,cell+ivec2(2,0),0);
    vec4 aL3=texelFetch(uBakedTable,cell+ivec2(3,0),0);
    vec4 a = aL0`);
}
