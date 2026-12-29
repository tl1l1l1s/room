import * as T from 'three';
import type { VRM } from '@pixiv/three-vrm';

// Normalized VRM, Y up. Lengths for a future walking clip are relative to hip-to-ankle length.
export const gait = { stepsPerMinute: 104, stepLength: 0.56, stance: 0.62, forwardLeanDeg: 5 };
export const cycle = 12;
export const phase = (t: number) => 2 * Math.PI * t / cycle;
export function rhythm(t:number, sleep:number, desk:number, still:boolean) {
  const p=phase(t), amp=still?0:1;
  const inhale=amp*((1-sleep)*Math.sin(3*p)+sleep*Math.sin(2*p));
  const weight=amp*(1-.72*desk)*Math.sin(p);
  const dip=amp*sleep*Math.pow((1-Math.cos(p))*.5,4);
  return { breath:.013*inhale, yaw:.017*weight, shift:.009*weight, dip,
    shoulder:amp*.011*Math.sin(3*p)*(1-sleep)+.008*inhale,
    elbow:amp*.026*Math.sin(3*phase(t-.075)), wrist:amp*.021*Math.sin(3*phase(t-.145)) };
}
type Range = [number,number,number,number,number,number];
// Conservative active ranges for seated poses in degrees, relative to normalized T-pose.
const ranges:Record<string,Range>={
 hips:[-20,25,-20,20,-14,14],spine:[-15,25,-15,15,-15,15],
 chest:[-15,25,-22,22,-15,15],upperChest:[-12,15,-15,15,-10,10],
 neck:[-25,30,-40,40,-25,25],head:[-30,35,-45,45,-25,25],
 Shoulder:[-20,20,-25,25,-25,25],UpperLeg:[-120,20,-42,42,-30,45],
 LowerLeg:[0,140,-12,12,-10,10],Foot:[-22,42,-20,20,-16,16],Toes:[-55,25,-5,5,-5,5],
 Hand:[-25,25,-30,18,-65,65],Eye:[-25,25,-35,35,0,0],jaw:[0,30,-5,5,-5,5],
 ThumbMetacarpal:[-45,45,-50,50,-40,40],ThumbProximal:[-45,45,-50,50,-50,50],ThumbDistal:[-20,20,-65,65,-65,65],
 Proximal:[-10,10,-22,22,-90,30],Intermediate:[-5,5,-5,5,-105,5],Distal:[-5,5,-5,5,-75,10]
};
const rad=Math.PI/180, clamp=T.MathUtils.clamp;
const q=new T.Quaternion(), axis=new T.Vector3(), swing=new T.Quaternion(), e=new T.Euler();
const bounded=new WeakMap<T.Object3D,Range>();
export function setupLimits(v:VRM){
 for(const [name,{node}] of Object.entries(v.humanoid.normalizedHumanBones)){
   const key=name.replace(/^(left|right)/,'').replace(/^(Index|Middle|Ring|Little)/,'');
   const r=ranges[key]; if(!r) continue;
   const [a,b,c,d,f,g]=r;
   bounded.set(node,name.startsWith('right')?[a,b,-d,-c,-g,-f]:r);
 }
}
export function limit(b:T.Object3D){
 const r=bounded.get(b); if(!r)return;
 e.setFromQuaternion(b.quaternion);
 const x=clamp(e.x,r[0]*rad,r[1]*rad),y=clamp(e.y,r[2]*rad,r[3]*rad),z=clamp(e.z,r[4]*rad,r[5]*rad);
 if(x!==e.x||y!==e.y||z!==e.z)b.quaternion.setFromEuler(e.set(x,y,z));
}
// Separate flexion from axial roll. Euler angles near 90 degrees are ambiguous.
export function armLimit(b:T.Object3D,child:T.Object3D,upper:boolean){
 axis.copy(child.position).normalize();
 const a=b.quaternion, dot=a.x*axis.x+a.y*axis.y+a.z*axis.z;
 q.set(axis.x*dot,axis.y*dot,axis.z*dot,a.w).normalize();
 if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
 swing.copy(a).multiply(inverse.copy(q).invert()).normalize();
 const theta=2*Math.acos(clamp(Math.abs(swing.w),0,1)), max=(upper?105:145)*rad;
 if(theta>max)swing.slerp(identity,1-max/theta);
 const roll=2*Math.atan2(q.x*axis.x+q.y*axis.y+q.z*axis.z,q.w), cap=(upper?85:90)*rad;
 const soft=25*rad, start=cap-soft;
 const mag=Math.abs(roll);
 const eased=mag<=start?mag:start+soft*Math.tanh((mag-start)/soft);
 a.copy(swing).multiply(q.setFromAxisAngle(axis,Math.sign(roll)*eased));
}
const identity=new T.Quaternion(), inverse=new T.Quaternion();

// Sagittal leg sampler. No locomotion is triggered by the room's seated actions.
export function walkLeg(seconds:number,right:boolean,thigh:number,shin:number){
 const stride=2*gait.stepLength*(thigh+shin),duration=120/gait.stepsPerMinute;
 const root=seconds/duration, p=(root+(right ? .5 : 0))%1, s=gait.stance;
 const height=.89*(thigh+shin);
 const stance=(u:number)=>{
   const x=(s*.5-u)*stride;
   const knee=Math.acos(clamp((x*x+height*height-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1));
   const hip=Math.atan2(x,height)+Math.atan2(shin*Math.sin(knee),thigh+shin*Math.cos(knee));
   return [hip,knee];
 };
 let [hip,knee]=stance(p);
 if(p>s){
   // FK recovery begins at the pelvis and matches both support velocities.
   const u=(p-s)/(1-s),a=stance(s),b=stance(0),h=.00001;
   const curve=(j:number)=>{
     const m=(stance(s+h)[j]-stance(s-h)[j])*(1-s)/(2*h);
     const n=(stance(h)[j]-stance(-h)[j])*(1-s)/(2*h);
     return a[j]+(b[j]-a[j])*u*u*(3-2*u)+u*(1-u)*(m*(1-u)-n*u);
   };
   const lift=Math.sin(Math.PI*u)**2;
   hip=curve(0)+.39*lift;
   knee=curve(1)+.78*lift;
 }
 const twist=.065*Math.cos(root*2*Math.PI);
 return {contact:p<=s,root:root*stride,height,hip,knee,ankle:knee-hip,
   pelvisYaw:twist,chestYaw:-twist,lean:gait.forwardLeanDeg*rad};
}
