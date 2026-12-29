import * as THREE from 'three';
import { reduce } from '../../core/env';
import { scene } from '../../core/stage';
import { actions } from '../../interact/picking';
import { OWNM } from '../shared';
import { SILL_TOP } from '../winGeom';
import { clay, OUT_AMB, pad, tap } from './clay';
import { rbox, ball, cone, cyl, Kit, lathe, mul, rng, RX, RY, RZ, S, T, tube } from './kit';
import type { Plan } from './plan';

/* 바깥 창턱은 창틀에 가려 보이지 않으므로 발이 가로대 바로 뒤에 놓이게 세운다. */
const LEDGE_Y = SILL_TOP + 0.139, LEDGE_Z = -4.355, CAT_Z = -4.46;
const out = (shade?: [number, number, number]): THREE.ShaderMaterial => clay({ amb: OUT_AMB, shade: shade ?? [0.42, 0.4, 0.14] });

function birdBody(): THREE.BufferGeometry {
  const k = new Kit(.25);
  k.add(ball(.079,40),mul(T(0,.086,-.009),S(.95,.9,1.19)),['#977356','#7e5136']);
  k.add(ball(.067,40),mul(T(0,.08,.033),S(.97,.95,.89)),['#d8bea0','#f9efda']);
  const head=mul(T(0,.162,.034),S(.067,.062,.064));
  k.add(ball(1,48),head,['#f2dfc5','#fff5df']);
  const cap=new THREE.SphereGeometry(1.006,56,18,0,Math.PI*2,0,Math.PI/2);
  k.add(cap,mul(head,RX(-.41)),['#8a4b2e','#a46138']);
  const bib=new THREE.SphereGeometry(1.009,36,22,0,Math.PI*2,0,Math.PI/2);
  const pos=bib.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*.35, y=pos.getZ(i)*.435-.545;
    pos.setXYZ(i,x,y,Math.sqrt(Math.max(.001,1.018-x*x-Math.max(-.99,y)**2)));
  }
  bib.computeVertexNormals();
  k.add(bib,head,'#342729');
  for(const s of [-1,1]){
    const eye=mul(T(s*.035,.168,.088),RY(s*.56));
    k.add(ball(.011,24),mul(eye,S(1,1.06,.44)),'#201919');
    k.add(ball(.00185,14),mul(eye,T(-.003,.004,.0043),S(1,1,.47)),'#cfc5b4');
    k.add(ball(.011,26),mul(T(s*.056,.148,.067),RY(s*1.02),RX(.19),RZ(-s*.31),S(1,.8,.25)),'#38292a');
    k.add(ball(.045,20),mul(T(s*.013,.087,-.109),RY(s*.17),RX(.29),S(.32,.14,1.35)),['#513c32','#866044']);
    k.add(cyl(.0035,.004,.029,10),T(s*.026,0,.01),'#ac7359');
    for(const a of [-.55,0,.55])k.add(ball(.005,12),mul(T(s*.026,.003,.01),RY(a),T(0,0,.011),S(.72,.6,2.15)),'#c89175');
  }
  k.add(cone(.014,.024,16),mul(T(0,.154,.095),RX(1.67),S(1,1,.69)),'#35272a');
  k.add(ball(.011,20),mul(T(0,.148,.102),S(.87,.38,1.1)),'#654336');
  return k.build();
}
function birdWing(): THREE.BufferGeometry {
  const k=new Kit(.28);
  for(let i=0;i<4;i++){
    const m=mul(T(0,-.042+i*.009,-.043+i*.006),RX(-.35-i*.05));
    k.add(ball(.053,20),mul(m,S(.2,.205,1.17-i*.09)),['#4c3631','#724c37','#936244','#af7041'][i]);
  }
  k.add(ball(.044,26),mul(T(0,-.019,-.01),RX(-.36),S(.36,.66,1.11)),['#885033','#c28c59']);
  for(const s of [-1,1])for(let j=0;j<4;j++){
    const m=mul(T(s*.013,-.035+j*.008,-.013-j*.006),RX(-.53));
    k.add(ball(.009,16),mul(m,S(.4,.68,2.44)),['#603e30','#965b3c']);
    k.add(ball(.006,14),mul(m,T(0,0,-.015),S(.61,.84,1.35)),'#f2d8ab');
  }
  return k.build();
}
type BirdState = 'off' | 'in' | 'stay' | 'out';
interface Bird {
  g: THREE.Group; wings: THREE.Mesh[]; lo: number; hi: number; x: number; yaw: number; state: BirdState; t: number; dur: number; wait: number; left: number;
  from: THREE.Vector3; mid: THREE.Vector3; to: THREE.Vector3; act: 'idle' | 'hop' | 'peck' | 'look' | 'flutter'; at: number; ad: number; x0: number; x1: number; y0: number; y1: number; r: () => number;
  jump: number;
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const bez = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, u: number): THREE.Vector3 => o.set(0, 0, 0).addScaledVector(a, (1 - u) * (1 - u)).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(c, u * u);

const BK = '#191925', BK_LEG: [string, string] = ['#161720', '#191925'], PAW = '#161821', EAR_IN = '#e58f8f';
function catBody(): THREE.BufferGeometry {
  const k = new Kit(0.4);
  k.add(lathe([[0,.012],[.082,.018],[.116,.036],[.135,.068],[.142,.115],[.14,.16],[.13,.212],[.114,.257],[.095,.309],[.079,.347],[.07,.39],[0,.42]],44),mul(T(0,0,-.019),RX(.155),S(1,1,.94)),BK);
  k.add(ball(.091,32),mul(T(0,.303,.052),S(1,1.13,.94)),BK);
  k.add(tube([[0,.33,.045],[0,.38,.065],[0,.43,.08]],.068,22),null,BK);
  for (const s of [-1, 1]) {
    k.add(lathe([[.021,0],[.022,.035],[.02,.105],[.025,.195],[.03,.26],[.028,.286],[.017,.31],[0,.318]], 24), mul(T(s * .04,.012,.129), RX(-.12), RZ(s*.03), S(1.22,1,1.22)), BK_LEG);
    k.add(ball(0.031, 24), mul(T(s * 0.04,.017,.137), S(0.99, 0.56, 1.35)), PAW);
    k.add(ball(0.091, 32), mul(T(s * 0.094,.084,-.014), S(0.66, 0.92, 1.15)), BK);
    k.add(ball(0.031, 24), mul(T(s * 0.105,.017,.063), S(0.99, 0.56, 1.45)), PAW);
  }
  return k.build();
}
function catHead(): THREE.BufferGeometry {
  const k = new Kit(0.4);
  k.add(ball(0.118, 44), S(1.14, 0.98, 1), BK);
  k.add(ball(0.1, 40), mul(T(0, -0.04, 0.002), S(1.49, 0.756, 1.04)), BK);
  for (const s of [-1, 1]) {
    k.add(lathe([[.036,-.015],[.054,.018],[.053,.04],[.046,.067],[.033,.091],[.015,.113],[.007,.12],[0,.122]], 24), mul(T(s * 0.072, 0.032, -0.006), RZ(-s * 0.32), S(1, 1, 0.68)), BK);
    k.add(lathe([[0.042, 0], [0.034, 0.024], [0.023, 0.046], [0.011, 0.064], [0, 0.072]], 24), mul(T(s * 0.081, 0.061, 0.026), RZ(-s * 0.3), S(1, 1, 0.47)), ['#a45b70',EAR_IN]);
  }
  for(const s of [-1,1])for(const j of [-1,1])
    k.add(tube([[s*.095,-.054,.074],[s*.132,-.054+j*.009,.063],[s*.169,-.054+j*.018,.05]],.00145),null,'#373443');
  k.add(ball(0.0085, 16), mul(T(0, -0.04, 0.117), S(1.35, 0.85, 0.7)), '#9a8f93');
  return k.build();
}
function catEyes(): THREE.BufferGeometry {
  const k = new Kit(0);
  for (const s of [-1, 1]) {
    k.add(ball(0.041, 40), mul(T(s * 0.064, 0, 0), RY(s * 0.3), S(1, 1.04, 0.42)), ['#ffdc65','#e29a22'], 0.8);
    k.add(ball(0.0265, 36), mul(T(s * 0.06, 0.003, 0.012), RY(s * 0.3), S(1, 1.04, 0.3)), '#0b0b0f');
    k.add(ball(0.0062, 16), T(s * 0.06 - 0.009, 0.014, 0.021), '#ffffff', 0.5);
  }
  return k.build();
}
function catTail(): THREE.BufferGeometry {
  const k = new Kit(0.4), path: [number, number, number][] = [[0, 0, 0], [0.06, -0.03, -0.05], [0.15, -0.05, -0.02], [0.19, -0.05, 0.08], [0.16, -0.045, 0.17]];
  k.add(tube(path, 0.022, 16), null, BK); const e = path[path.length - 1]; k.add(ball(.022, 16), T(e[0], e[1], e[2]), BK);
  return k.build();
}
type CatState = 'off' | 'up' | 'sit' | 'down';

export class Critters {
  private birds: Bird[] = [];
  private gap = 2.5;
  private cat: { g: THREE.Group; head: THREE.Group; eyes: THREE.Mesh; tail: THREE.Mesh; state: CatState; t: number; stay: number; yaw: number; yawTo: number; lookIn: number; blinkIn: number } | null = null;
  private catIn = Math.random() < 0.28 ? 30 + Math.random() * 90 : Infinity;
  hold: { bird?: 'fly' | 'sit'; cat?: boolean } = {};

  private contacts=Array.from({length:4},()=>new THREE.Vector3());
  constructor(){
    const k=new Kit();
    k.add(rbox(1.8,.106,.518,.012),T(-.3,LEDGE_Y-.053,-4.42),['#b48867','#efd4ad']);
    const sill=new THREE.Mesh(k.build(),out([.67,.32,.07]));
    const mat=sill.material;
    mat.uniforms.uContacts={value:this.contacts};
    mat.fragmentShader='uniform vec3 uContacts[4];\n'+mat.fragmentShader.replace('gl_FragColor = vec4(col, uAlpha);',`
      for(int i=0;i<4;i++){
        vec2 delta=(vW.xz-uContacts[i].xy)/(i==3?vec2(.132,.129):vec2(.066,.049));
        col*=1.-.55*uContacts[i].z*exp(-dot(delta,delta)*1.45);
      }
      gl_FragColor = vec4(col, uAlpha);`);
    sill.name='Season_OuterSill';
    scene.add(sill);
  }
  private makeBirds(): void {
    const body = birdBody(), wing = birdWing();
    ([[-1.02, -0.5, 11], [-0.44, 0.06, 23], [0.3, 0.5, 37]] as [number, number, number][]).forEach(([lo, hi, seed], i) => {
      const g = new THREE.Group(); g.visible = false; g.rotation.order = 'YXZ'; g.scale.setScalar(1.12 - i * 0.06); scene.add(g);
      const mat = out();                                     // 새마다 재질을 따로 두어 가리킨 새만 밝아진다
      const b = new THREE.Mesh(body, mat); b.name = 'Season_Bird' + i; g.add(b);
      const wings = [-1, 1].map(s => { const w = new THREE.Mesh(wing, mat); w.position.set(s * 0.076, 0.11, -0.002); g.add(w); return w; });
      this.birds.push({ g, wings, lo, hi, x: (lo + hi) / 2, yaw: 0, state: 'off', t: 0, dur: 1, wait: 0, left: 0, from: new THREE.Vector3(), mid: new THREE.Vector3(), to: new THREE.Vector3(), act: 'idle', at: 0, ad: 1, x0: 0, x1: 0, y0: 0, y1: 0, r: rng(seed), jump: -1 });
      const me = this.birds[this.birds.length - 1];
      tap(g, 'bird' + i, 'Startle the sparrow'); pad(g, 0.26, 0.3, 0.26, 0, 0.12, 0); OWNM['bird' + i] = [mat];
      actions['bird' + i] = () => { if (me.jump < 0 && (me.state === 'stay' || reduce || !!this.hold.bird)) me.jump = 0; };
    });
  }
  private wingsOf(b: Bird, flap: number | null): void {
    b.wings.forEach((w, i) => { const s = i ? 1 : -1; if (flap === null) { w.scale.set(1, 1, 1); w.rotation.z = 0; } else { w.scale.set(1, 2.5, 1.1); w.rotation.z = s * (Math.PI / 2 + Math.sin(flap) * 0.85); } });
  }
  private stepBirds(plan: Plan, dt: number, t: number): void {
    if (!plan.birds && !this.birds.length) return;
    if (!this.birds.length) this.makeBirds();
    if (reduce || this.hold.bird) {
      this.birds.forEach((b, i) => {
        b.g.visible = plan.birds; if (!plan.birds) return;
        if (this.hold.bird === 'fly' && i === 1) { b.g.position.set(-0.3, 3.18, -4.7); b.g.rotation.set(-0.3, 1.0, 0); this.wingsOf(b, 0.5); return; }
        b.g.position.set(b.lo + (b.hi - b.lo) * [0.3, 0.62, 0.5][i], LEDGE_Y, LEDGE_Z); b.g.rotation.set(0, [0.5, -0.7, 0.15][i], 0); this.wingsOf(b, null);
        this.startle(b, dt, t);
      });
      return;
    }
    const busy = this.birds.some(b => b.state !== 'off');
    if (!busy && plan.birds) { this.gap -= dt; if (this.gap <= 0) { this.birds.forEach((b, i) => { b.state = 'in'; b.t = -b.wait - i * (0.5 + b.r() * 0.9); b.dur = 1.5 + b.r() * 0.5; b.left = 15 + b.r() * 12; this.launch(b, true); }); this.gap = 10 + Math.random() * 16; } }
    for (const b of this.birds) {
      if (b.state === 'off') { b.g.visible = false; continue; }
      b.t += dt;
      if (b.state === 'in' || b.state === 'out') {
        if (b.t < 0) { b.g.visible = false; continue; }
        b.g.visible = true;
        const u = Math.min(1, b.t / b.dur), e = b.state === 'in' ? 1 - (1 - u) * (1 - u) : u * u;
        bez(_p, b.from, b.mid, b.to, e); bez(_q, b.from, b.mid, b.to, Math.min(1, e + 0.03)).sub(_p);
        b.g.position.copy(_p); b.g.rotation.set(-0.2 - _q.y * 4, Math.atan2(_q.x, _q.z), 0); this.wingsOf(b, t * 44 + b.lo * 9);
        if (u >= 1) { if (b.state === 'in') { b.state = 'stay'; b.t = 0; b.act = 'idle'; b.at = 0; b.ad = 0.5; b.yaw = (b.r() - 0.5) * 1.4; } else b.state = 'off'; }
        continue;
      }
      if (b.jump >= 0) { b.g.visible = true; b.g.position.set(b.x, LEDGE_Y, LEDGE_Z); b.g.rotation.set(0, b.yaw, 0); this.wingsOf(b, null); this.startle(b, dt, t); continue; }
      b.at += dt;
      if (b.at >= b.ad) {
        b.at = 0; const c = b.r();
        if (b.t > b.left || !plan.birds) { b.state = 'out'; b.t = 0; b.dur = 1.3 + b.r() * 0.4; this.launch(b, false); continue; }
        if (c < 0.36) { b.act = 'hop'; b.ad = 0.24; b.x0 = b.x; const d = (0.08 + b.r() * 0.14) * (b.r() < 0.5 ? -1 : 1); b.x1 = Math.min(b.hi, Math.max(b.lo, b.x + d)); if (Math.abs(b.x1 - b.x0) < 0.04) b.x1 = b.x0 - d * 0.8; b.x1 = Math.min(b.hi, Math.max(b.lo, b.x1)); b.y0 = b.yaw; b.y1 = (b.x1 > b.x0 ? 1 : -1) * (0.5 + b.r() * 0.7); }
        else if (c < 0.62) { b.act = 'peck'; b.ad = 0.62 + b.r() * 0.3; }
        else if (c < 0.82) { b.act = 'look'; b.ad = 0.34; b.y0 = b.yaw; b.y1 = (b.r() - 0.5) * 2.4; }
        else if (c < 0.9) { b.act = 'flutter'; b.ad = 0.5; }
        else { b.act = 'idle'; b.ad = 0.4 + b.r() * 1.1; }
      }
      const u = Math.min(1, b.at / b.ad); let y = 0, pitch = 0, flap: number | null = null;
      if (b.act === 'hop') { b.x = b.x0 + (b.x1 - b.x0) * u; y = Math.sin(Math.PI * u) * 0.055; b.yaw = b.y0 + (b.y1 - b.y0) * Math.min(1, u * 2); }
      else if (b.act === 'peck') pitch = Math.abs(Math.sin(u * Math.PI * 2)) * 0.95;
      else if (b.act === 'look') { const k = Math.min(1, u * 1.6); b.yaw = b.y0 + (b.y1 - b.y0) * k * k * (3 - 2 * k); }
      else if (b.act === 'flutter') { y = Math.sin(Math.PI * u) * 0.035; flap = t * 40; }
      else y = Math.sin(t * 3 + b.lo * 5) * 0.003;
      b.g.visible = true; b.g.position.set(b.x, LEDGE_Y + y, LEDGE_Z); b.g.rotation.set(pitch, b.yaw, 0);
      if (flap === null) this.wingsOf(b, null); else b.wings.forEach((w, i) => { w.scale.set(1, 1.7, 1.05); w.rotation.z = (i ? 1 : -1) * (0.7 + Math.sin(flap as number) * 0.6); });
    }
  }
  private startle(b: Bird, dt: number, t: number): void {
    if (b.jump < 0) return;
    b.jump += dt; const u = Math.min(1, b.jump / 0.9), hop = Math.abs(Math.sin(u * Math.PI * 3)) * (1 - 0.55 * u);
    b.g.position.y = LEDGE_Y + hop * 0.085; b.g.rotation.x = -0.22 * hop; b.g.rotation.z = Math.sin(u * Math.PI * 6) * 0.07 * (1 - u);
    b.wings.forEach((w, i) => { w.scale.set(1, 1 + 0.9 * hop, 1 + 0.08 * hop); w.rotation.z = (i ? 1 : -1) * (0.75 + Math.sin(t * 46) * 0.55) * Math.min(1, hop * 2.2); });
    if (u >= 1) { b.jump = -1; this.wingsOf(b, null); b.g.rotation.x = 0; b.g.rotation.z = 0; b.g.position.y = LEDGE_Y; }
  }
  private launch(b: Bird, arrive: boolean): void {
    const side = b.r() < 0.5 ? -1 : 1, far = new THREE.Vector3(b.x + side * (1.3 + b.r() * 0.8), LEDGE_Y + 0.7 + b.r() * 0.9, -5.3 - b.r() * 0.8), perch = new THREE.Vector3(b.x, LEDGE_Y, LEDGE_Z);
    if (arrive) { b.from.copy(far); b.to.copy(perch); b.mid.set((far.x + perch.x) / 2, perch.y + 0.55, (far.z + perch.z) / 2 - 0.1); }
    else { b.from.copy(perch); b.to.copy(far).setY(far.y + 0.5); b.mid.set(perch.x + side * 0.25, perch.y + 0.5, perch.z - 0.25); }
  }

  private makeCat(): NonNullable<Critters['cat']> {
    // 유리의 뿌연 빛(순서 3)보다 나중에, 빗방울과 성에(순서 4)보다 먼저 그려 검은색이 뿌옇게 뜨지 않게 한다
    const late = <T extends THREE.Mesh>(m: T): T => { (m.material as THREE.Material).transparent = true; m.renderOrder = 3.5; return m; };
    const mat = out([0.74, 0.16, 0.1]), g = new THREE.Group(); g.position.set(-0.78, LEDGE_Y, CAT_Z); g.visible = false; scene.add(g); const inner = new THREE.Group(); inner.scale.setScalar(1.02); inner.rotation.y = 0.18; g.add(inner);
    const body = late(new THREE.Mesh(catBody(), mat)); body.name = 'Season_Cat'; inner.add(body);
    const head = new THREE.Group(); head.position.set(0, 0.52, 0.1); head.scale.setScalar(1.14); head.rotation.order = 'YXZ'; inner.add(head); head.add(late(new THREE.Mesh(catHead(), mat)));
    const eyes = late(new THREE.Mesh(catEyes(), clay({ amb: OUT_AMB, shade: [0.62, 0.3, 0.1], glow: 1 }))); eyes.position.set(0, -0.012, 0.099); head.add(eyes);
    const tail = late(new THREE.Mesh(catTail(), mat)); tail.position.set(0, 0.06, -0.1); inner.add(tail);
    return { g, head, eyes, tail, state: 'off', t: 0, stay: 26, yaw: 0, yawTo: 0, lookIn: 1.5, blinkIn: 2 };
  }
  private stepCat(plan: Plan, dt: number, t: number): void {
    const forced = plan.force.cat || !!this.hold.cat;
    if (!this.cat) {
      if (forced) this.catIn = Math.min(this.catIn, 1.2);
      if (!plan.catOk && !forced) return;
      this.catIn -= dt; if (this.catIn > 0) return;
      this.cat = this.makeCat();
    }
    const c = this.cat;
    if (c.state === 'off') {
      if (!(plan.catOk || forced)) { c.g.visible = false; return; }
      this.catIn -= dt; if (this.catIn > 0) { c.g.visible = false; return; }
      c.state = reduce || this.hold.cat ? 'sit' : 'up'; c.t = 0; c.stay = 22 + Math.random() * 14;
    }
    c.t += dt; c.g.visible = true;
    const base = LEDGE_Y; let y = 0, sq = 1;
    if (c.state === 'up') { const u = Math.min(1, c.t / 0.5), e = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); y = -0.85 * (1 - e); sq = 1 + 0.12 * Math.sin(Math.PI * u) * (1 - u); if (u >= 1) { c.state = 'sit'; c.t = 0; } }
    else if (c.state === 'down') { const u = Math.min(1, c.t / 0.42); y = -0.9 * u * u; sq = 1 - 0.1 * Math.sin(Math.PI * Math.min(1, u * 2)); if (u >= 1) { c.state = 'off'; c.g.visible = false; this.catIn = Math.random() < 0.4 ? 90 + Math.random() * 150 : Infinity; return; } }
    else if (!forced && (c.t > c.stay || !plan.catOk) && !reduce) { c.state = 'down'; c.t = 0; }
    c.g.position.y = base + y; c.g.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    if (reduce || this.hold.cat) { c.head.rotation.set(0.05, 0.15, 0.06); c.eyes.scale.y = 1; c.tail.rotation.y = 0; return; }
    c.lookIn -= dt; if (c.lookIn <= 0) { c.lookIn = 2.2 + Math.random() * 3.5; c.yawTo = [-0.55, 0.0, 0.3, 0.6][Math.floor(Math.random() * 4)]; }
    c.yaw += (c.yawTo - c.yaw) * Math.min(1, dt * 3.2); c.head.rotation.set(0.04 + Math.sin(t * 0.7) * 0.03, c.yaw, c.yaw * 0.14);
    c.blinkIn -= dt; if (c.blinkIn <= -0.13) c.blinkIn = 2.5 + Math.random() * 4; c.eyes.scale.y = c.blinkIn < 0 ? 0.12 : 1;
    c.tail.rotation.y = Math.sin(t * 1.5) * 0.16 + Math.sin(t * 3.7) * 0.05; c.tail.rotation.z = Math.max(0, Math.sin(t * 0.9)) * 0.1;
  }
  hide(): void { for (const b of this.birds) b.g.visible = false; if (this.cat) this.cat.g.visible = false; for (const c of this.contacts) c.z = 0; }
  step(plan: Plan, dt: number, t: number): void { this.stepBirds(plan, dt, t); this.stepCat(plan, dt, t);
    for(let i=0;i<4;i++){
      const g=i===3?this.cat?.g:this.birds[i]?.g;
      if(!g?.visible){this.contacts[i].z=0;continue;}
      const {x,y,z}=g.position;
      this.contacts[i].set(x,z+(i===3?.052:.015),Math.max(0,1-Math.abs(y-LEDGE_Y)*8));
    }
  }
}
