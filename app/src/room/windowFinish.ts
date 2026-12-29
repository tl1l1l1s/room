import * as THREE from 'three';
import { scene } from '../core/stage';
import { clay, sampleLight } from './season/clay';
import { Kit, lathe, rbox, SURF, T, type Tint } from './season/kit';
import type { RoomMesh } from './shared';
import { pieces, type Piece } from './split';
import { WIN_CX, WIN_CY, WIN_H, WIN_RECT as W, WIN_W } from './winGeom';

const honey = '#e4b98e', brass = '#d69d56', ivory = '#fff4df';
function tint(m: RoomMesh, p: Piece, hex: string) {
  const c = new THREE.Color(hex), attr = m.geometry.attributes.aAlb;
  for (const i of p.verts) attr.setXYZ(i, Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b));
  attr.needsUpdate = true;
}

function casing() {
  const world = scene.getObjectByName('g01_G_world') as RoomMesh | undefined;
  if (!world) return;
  for (const p of pieces(world.geometry)) {
    const {x,y,z} = p.mid;
    if (x < W.x0-.01 || x > W.x1+.01 || y < W.y0-.125 || y > W.y1+.09) continue;
    if (z < -4.03 && z > -4.17) tint(world,p,p.size.length()<.15 ? '#bd803c' : p.size.z>.1 ? '#e4b78d' : '#f1cea5');
    if (p.size.x>2 && Math.abs(y-(W.y0-.06))<.002) tint(world,p,'#f0cba6');
  }
  const kit = new Kit(.12);
  function trim(x:number,y:number,z:number,w:number,h:number,d:number,color:Tint,metal=false) {
    kit.add(rbox(w,h,d,Math.min(.018,w*.4,h*.4,d*.4)),T(x,y,z),color,0,metal?SURF.brass:SURF.wood);
  }
  for (const sign of [-1,1]) {
    const x = WIN_CX + sign*(WIN_W/2+.039), cy = WIN_CY+.0275, h = WIN_H+.055;
    trim(x,cy,-3.988,.091,h,.052,['#e4ba96','#f9e2c1']);
    trim(x+sign*.025,cy,-3.961,.022,h,.018,'#fbe6c7');
    trim(x-sign*.035,cy,-3.964,.013,h,.014,'#bb8864');
    trim(x,W.y1+.079,-3.882,.034,.083,.013,brass,true);
  }
  trim(WIN_CX,W.y1+.08,-3.931,WIN_W+.255,.099,.099,['#dcab84','#fbe4c5']);
  trim(WIN_CX,W.y1+.12,-3.931,WIN_W+.29,.036,.124,'#f8e0be');
  trim(WIN_CX,W.y1+.043,-3.883,WIN_W+.027,.011,.009,'#fbe5bf');
  trim(WIN_CX,W.y0-.127,-3.887,WIN_W+.227,.057,.238,['#ca9674','#eec59f']);
  trim(WIN_CX,W.y0-.108,-3.766,WIN_W+.244,.017,.024,'#fff0d9');
  const mat = clay({lit:sampleLight(new THREE.Vector3(WIN_CX,W.y1+.06,-3.94),.47,.085,'z')});
  const trimMesh = new THREE.Mesh(kit.build(),mat);
  trimMesh.name='Window_OakTrim';
  scene.add(trimMesh);
}

function cord(m: RoomMesh) {
  for (const p of pieces(m.geometry)) {
    if (Math.abs(p.mid.x-(W.x1+.01))>.006 || Math.abs(p.mid.z+3.91)>.007) continue;
    tint(m,p,'#bd8f61');
    const position = m.geometry.attributes.position;
    for (const i of p.verts) if (position.getY(i)>W.y1+.03) position.setY(i,W.y1+.077);
    position.needsUpdate = true;
    if (Math.abs(p.size.y-.04)>.003) continue;
    const k = new Kit(.08), at=T(p.mid.x,p.mid.y,p.mid.z);
    k.add(lathe([[0,-.036],[.013,-.034],[.023,-.026],[.026,-.013],[.024,-.002],[.015,.014],[.01,.02],[0,.02]],24),at,['#b9774d','#f8cb9d'],0,SURF.wood);
    k.add(lathe([[0,.011],[.016,.011],[.017,.015],[.016,.023],[.01,.026],[0,.026]]),at,brass,0,SURF.brass);
    const mat=clay({lit:sampleLight(p.mid,.26,.13,'z'),own:'blind'});
    mat.uniforms.uFade=m.material.uniforms.uFade;
    m.add(new THREE.Mesh(k.build(),mat));
  }
}

export function finishWindow(slats:RoomMesh, ladders:RoomMesh, bottom:RoomMesh, raised:RoomMesh|null, winter:RoomMesh, summer:RoomMesh|null) {
  casing();
  for (const p of pieces(slats.geometry)) tint(slats,p,ivory);
  for (const m of [bottom,raised]) if (m) {
    for (const p of pieces(m.geometry)) tint(m,p,p.size.y>.012?honey:ivory);
  }
  const pos=ladders.geometry.attributes.position;
  for (const p of pieces(ladders.geometry)) {
    tint(ladders,p,'#d7b492');
    for (const i of p.verts) {
      pos.setX(i,p.mid.x+(pos.getX(i)-p.mid.x)*3.3);
      if (pos.getY(i)>W.y1+.03) pos.setY(i,W.y1+.077);
    }
  }
  ladders.geometry.computeVertexNormals();
  cord(winter);
  if (summer) cord(summer);
}
