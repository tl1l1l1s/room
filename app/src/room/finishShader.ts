export const mouthScale = .84;
export const accessoryShader = `
#ifdef COLLECTIBLE
varying vec4 vPiece;
// Signed edge of a small triangular felt tooth, in normalized mouth space.
float fang(vec2 p,float x,float base,float tip,float radius){
  float t=(p.y-tip)/(base-tip);
  return max(abs(p.x-x)-radius*t,max(-t,t-1.)*.45);
}
vec3 accessory(vec3 col,vec3 light,vec3 n){
  int id=int(vPiece.a+.5);
  if(id==10){id=5; if(!gl_FrontFacing)n=-n;}
  vec3 p=vPiece.xyz;
  vec3 viewDir=normalize(cameraPosition-vW);
  vec3 soft=normalize(vec3(-.57,.88,.64));
  float halfDot=max(0.,dot(n,normalize(viewDir+soft)));
  float rim=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
  float key=dot(n,soft);
  if(id==11 || id==12){
    bool smallBear=id==11;
    vec2 q=smallBear ? (p.xy-vec2(0.,.286)) / vec2(.027,.020)
                     : (p.xy-vec2(0.,.493)) / vec2(.066,.045);
    q /= ${mouthScale};
    q.x=abs(q.x);
    float d=fang(q,.42,.86,-.02,.24);
    if(!smallBear){
      d=min(fang(q,.53,.84,-.02,.185),fang(q,.17,.94,.29,.14));
      d=min(d,min(fang(q,.48,-.84,-.12,.165),fang(q,.15,-.94,-.37,.13)));
    }
    d=max(d,length(q)-.94);
    float aa=clamp(fwidth(d)*.55,.008,.11);
    vec3 ivory=vec3(.94,.83,.70)*light*(1.16-.18*abs(q.y));
    col=mix(col,ivory,1.-smoothstep(-aa,aa,d));
  }else if(id==1 || id==2){
    col*=id==1?vec3(1.25,1.22,1.2):vec3(1.2,1.48,1.65);
    col+=light*(.27*pow(halfDot,28.)+.09*rim);
  }else if(id==3){
    float lines=vn(vec2(115.*p.x+sin(6.*p.y),p.y*4.));
    col*=vec3(1.13,.92,.68)*(.91+.19*lines);
  }else if(id==4){
    float reflection=.67+.47*pow(.5+.5*sin(10.*n.x+4.*n.y),2.);
    col=col*reflection+light*vec3(1.,.85,.63)*(.75*pow(halfDot,33.)+.12*rim);
  }else if(id==5 || id==6 || id==9){
    vec2 uv=vec2(p.x+.46*p.z,p.y-.32*p.z);
    float lint=vn(uv*350.)-.5, nap=vn(uv*137.)-.5;
    col*=1.07+.32*lint+.12*nap+.2*key;
    if(id==6)col*=vec3(1.5,1.52,1.68);
    if(id==5)col*=vec3(1.22,1.17,1.13);
    col+=light*(id==6?vec3(.045,.041,.055):vec3(.15,.115,.08))*(rim+.06*max(0.,key))*(1.+lint);
    if(id==5 || id==6){
      float size=id==5?.90:1.22;
      vec3 q=p/size-vec3(0.,id==5?.37:.468,.012);
      float seam=abs(q.x)-.112+.28*q.y;
      float arc=atan(q.z,q.y+.0001);
      float mask=smoothstep(.018,.066,q.y);
      col*=1.-mask*.36*exp(-abs(seam)*350.);
      col+=light*mask*vec3(.098,.079,.056)*exp(-abs(seam+.005)*600.)*smoothstep(-.35,.2,sin(arc*58.));
    }
  }else if(id==7){
    col=col*1.24+light*(1.6*pow(halfDot,39.)+.08*rim+.044*max(0.,key));
  }else if(id==8){
    col=col*(1.08+.21*key)+light*(.45*pow(halfDot,34.)+.12*rim);
  }
  return col;
}
#endif
`;
