import * as T from 'three';
import {chair} from '../room/props';
import {beh} from './behave';

const seatInverse={value:new T.Matrix4()}, front={value:0};
export function updateHairClearance(){
  const act=beh.act;
  front.value=act==='drink'?-.338:act==='phone'?-.44:act==='blanket'?-.453:0;
  if(front.value)seatInverse.value.copy(chair.matrixWorld).invert();
}

// Constrain the rendered hair after skinning, including the outline pass.
export function fitSeatHair(root:T.Object3D){
  root.traverse(o=>{
    const mesh=o as T.SkinnedMesh;
    if(!mesh.isSkinnedMesh)return;
    for(const mat of [mesh.material].flat() as T.ShaderMaterial[]){
      if(!/hair|^locks|^long layers|^temple layers/i.test(mat.name)||!mat.vertexShader||mat.uniforms.uChairFront)continue;
      mat.uniforms.uSeatInverse=seatInverse;mat.uniforms.uChairFront=front;
      mat.vertexShader='uniform mat4 uSeatInverse; uniform float uChairFront;\n'+mat.vertexShader.replace('#include <project_vertex>',`
        if(uChairFront<0.0){
          mat4 seatSpace=uSeatInverse*modelMatrix;
          vec3 vSeat=(seatSpace*vec4(transformed,1.)).xyz;
          float strength=(1.-smoothstep(2.00,2.47,vSeat.y))*(1.-smoothstep(.53,.71,abs(vSeat.x)));
          float edge=uChairFront-.055*smoothstep(1.52,2.04,vSeat.y);
          if(uChairFront>-.42) edge-=.083*smoothstep(1.91,2.04,vSeat.y);
          float gap=vSeat.z-edge;
          float push=.5*(sqrt(gap*gap+.0016)-gap);
          transformed+=(inverse(seatSpace)*vec4(0.,0.,strength*push,0.)).xyz;
        }
        #include <project_vertex>`);
      mat.needsUpdate=true;
    }
  });
}
