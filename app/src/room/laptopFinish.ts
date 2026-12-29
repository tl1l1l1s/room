import * as THREE from 'three';
import { pieces, type Piece } from './split';
import type { RoomMesh } from './shared';

function legends(keys: Piece[]) {
  const labels = [
    'esc', ...Array.from({length:12},(_,i)=>'F'+(i+1)), '●',
    ...'~1234567890-=', 'delete',
    'tab', ...'QWERTYUIOP[]', '\\',
    'caps', ...'ASDFGHJKL;', "'", 'return',
    'shift', ...'ZXCVBNM,./','shift',
    'fn','ctrl','opt','cmd','','cmd','opt','←','↑','↓','→'
  ];
  const canvas=document.createElement('canvas');
  canvas.width=1536; canvas.height=640;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='white'; ctx.textAlign='center'; ctx.textBaseline='middle';
  keys.forEach(({mid,size},i)=>{
    const s=labels[i];
    ctx.font='600 '+(s.length>1?19:size.z<.03?22:28)+'px sans-serif';
    ctx.fillText(s,(.53-mid.x)*canvas.width/1.06,(.36-mid.z)*canvas.height/.42,size.x*1100);
  });
  const t=new THREE.CanvasTexture(canvas);
  t.anisotropy=4;
  return t;
}

const deckStyle = `
  vec3 p=lapPoint.xyz;
  float part=lapPoint.w;
  vec3 eyeDir=normalize(cameraPosition-vW);
  float edgeLight=pow(1.-clamp(dot(nn,eyeDir),0.,1.),3.);
  float gleam=pow(max(0.,dot(nn,normalize(eyeDir+vec3(-.42,.86,-.24)))),14.);
  vec3 lighting=vLight+uSunC*sv;
  if(part<.5){
    float brush=vn(vec2(p.x*17.,(p.z+p.y)*390.))-.5;
    float band=smoothstep(.035,.049,p.y)*(1.-smoothstep(.049,.051,p.y));
    col*=vec3(.95,.98,1.035)*(.98+brush*.045+.095*band);
    col+=lighting*(.13*gleam+.14*edgeLight);
    float notch=(1.-smoothstep(.094,.118,abs(p.x)))*smoothstep(.031,.042,p.y)*(1.-smoothstep(-.406,-.391,p.z));
    col*=1.-.46*notch;
    if(abs(p.x)>.599){
      vec2 port=vec2(abs(abs(p.z-.243)-.047),abs(p.y-.024));
      float dist=length(vec2(max(0.,port.x-.018),port.y));
      col*=.16+.84*smoothstep(.005,.009,dist);
    }
  }else if(part<1.5){
    col*=.59;
  }else if(part<2.5){
    vec2 coord=vec2((.53-p.x)/1.06,(p.z+.06)/.42);
    float label=texture2D(uLegends,coord).a;
    float top=smoothstep(.054,.058,p.y);
    col*=vec3(1.08,1.06,.92)*(.76+.54*top);
    col+=lighting*(.057*gleam+.028*edgeLight+.82*label*top);
  }else if(part<3.5){
    vec2 dots=vec2((abs(p.x)-.563)/.008,(p.z-.151)/.009);
    float grille=1.-smoothstep(.15,.35,length(fract(dots+.5)-.5));
    col*=1.28-.80*grille;
  }else if(part<4.5){
    vec2 pad=abs(p.xz-vec2(0.,-.214))-vec2(.229,.124);
    float border=length(max(pad,0.))+min(max(pad.x,pad.y),0.)-.021;
    col*=vec3(1.,1.035,1.09)*(1.-.48*smoothstep(-.005,-.001,border));
    col+=lighting*(.055*gleam+.055*edgeLight);
  }else if(part<5.5){
    col*=mix(.24,.94,smoothstep(.38,.395,abs(p.x)));
    col+=lighting*(.12*edgeLight+.22*gleam);
  }else if(part<6.5){
    col*=vec3(.96,1.,1.06);
    col+=lighting*(.18*edgeLight+.17*gleam);
  }else{
    float lens=length(p.xy-vec2(0.,.739));
    col+=lighting*(.018*gleam+.021*edgeLight);
    col=mix(col,lighting*vec3(.08,.13,.19),1.-smoothstep(.005,.007,lens));
  }
`;

export function finishLaptop(base: THREE.Group, lid: THREE.Group) {
  const body=base.getObjectByName('g10_G_laptop') as RoomMesh|undefined;
  const panel=lid.getObjectByName('g11_G_lid') as RoomMesh|undefined;
  if(!body||!panel)return;
  const deck=pieces(body.geometry), screen=pieces(panel.geometry);
  if(deck.length!==84||screen.length!==2||deck[82].size.x<.49)return;
  const atlas=legends(deck.slice(2,80));
  function apply(m:RoomMesh, parts: Piece[], isLid:boolean) {
    const g=m.geometry, pos=g.attributes.position;
    const tag=new THREE.BufferAttribute(new Float32Array(pos.count),1);
    parts.forEach(({verts,mid},id)=>{
      const part=isLid?6+id:id<2?id:id<80?2:id<82?3:id===82?4:5;
      for(const i of verts){
        tag.setX(i,part);
        if(part===2){
          pos.setY(i,.051+(pos.getY(i)-.051)*1.52);
          pos.setX(i,mid.x+(pos.getX(i)-mid.x)*1.025);
        }
        if(part===4)pos.setY(i,.0507+(pos.getY(i)-.051)*.58);
      }
    });
    g.setAttribute('aLaptopPart',tag);
    if(!isLid)g.computeVertexNormals();
    const mat=m.material;
    mat.uniforms.uLegends={value:atlas};
    mat.vertexShader='attribute float aLaptopPart; varying vec4 lapPoint;\n'+
      mat.vertexShader.replace('void main() {','void main() { lapPoint=vec4(position,aLaptopPart);');
    mat.fragmentShader='uniform sampler2D uLegends; varying vec4 lapPoint;\n'+
      mat.fragmentShader.replace('col *= 1.0 + 0.2 * uHover;',deckStyle+'\n  col *= 1.0 + 0.2 * uHover;');
  }
  apply(body,deck,false);
  apply(panel,screen,true);
}
