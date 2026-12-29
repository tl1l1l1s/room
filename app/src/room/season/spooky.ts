import * as THREE from 'three';
import { ctex } from '../../core/canvas';
import { reduce } from '../../core/env';
import { cam, scene } from '../../core/stage';
import { actions } from '../../interact/picking';
import { MIX, OWNM } from '../shared';
import { clay, pad, tap, sampleLight, unExpose } from './clay';

import { ball, cyl, Kit, lathe, mul, RX, RY, RZ, S, SURF, T, torus } from './kit';

function ghostBody(): THREE.BufferGeometry {
  const g = lathe([[0.168, 0], [.17,.015],[0.164, 0.05], [0.16, 0.11], [.15,.19],[.142,.233],[.13,.269],[.114,.296],[.094,.319],[.071,.338],[.047,.351],[.024,.358], [0, 0.36]], 64), P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i); if (y > 0.115) continue;
    const a = Math.atan2(P.getX(i), P.getZ(i)), k = 1 - y / 0.115, w = 0.5 + 0.5 * Math.sin(a * 6);
    P.setY(i, y - k * 0.054 * w); const s = 1 + k * 0.17 * (w - 0.3); P.setX(i, P.getX(i) * s); P.setZ(i, P.getZ(i) * s);
  }
  g.computeVertexNormals();
  const k = new Kit(); k.add(g, null, ['#ac9bdd', '#fffaf7'], 1);
  for (const s of [-1, 1]) k.add(ball(0.042, 20), mul(T(s * 0.166, 0.185, 0.039), RZ(-s * 0.55), S(1.36, 0.74, 0.75)), '#f4f5f4', 1);
  return k.build();
}
function ghostFace(): THREE.BufferGeometry {
  const k = new Kit(), D = '#1d1b1f';
  for (const s of [-1, 1]) k.add(ball(0.021, 24), mul(T(s * 0.06, 0.246, 0.124), RY(s * 0.42), S(1, 1, 0.28)), D);
  k.add(ball(0.021, 24), mul(T(0, 0.228, 0.141), S(0.7, 1.08, 0.26)), D);
  return k.build();
}
function candleStick(): THREE.BufferGeometry {
  const k=new Kit(.32), brass='#c49861';
  k.add(lathe([[0,0],[.04,0],[.047,.003],[.061,.009],[.073,.018],[.076,.023],[.075,.026],[.071,.025],[.064,.02],[.054,.016],[.038,.013],[.029,.014],[.029,.032],[.027,.035],[0,.035]],48),null,['#956b41','#dcb47a'],.23,SURF.brass);
  k.add(torus(.074,.0019,48),mul(T(0,.025,0),RX(Math.PI/2)),'#f4d399',.3,SURF.brass);
  k.add(torus(.021,.0044,40,12),mul(RY(-1.1),T(.082,.035,0)),brass,.31,SURF.brass);
  k.add(lathe([[0,.034],[.024,.034],[.024,.17],[.0238,.184],[.022,.188],[.018,.189],[.011,.185],[0,.183]],48),null,['#ddbf96','#fff2cf'],.54,SURF.wax);
  const wax=lathe([[.0234,0],[.0247,.0003],[.0255,.0015],[.0258,.003],[.0254,.006],[.025,.011],[.0246,.014],[.021,.016]],128);
  const pos=wax.attributes.position;
  for(let i=0;i<pos.count;i++){
    const a=Math.atan2(pos.getX(i),pos.getZ(i)), h=pos.getY(i);
    let length=.0015*(1+Math.cos(5*a));
    for(const [angle,depth,width] of [[-1.36,.04,.22],[-.43,.014,.21],[.84,.032,.2],[2.3,.02,.24]]){
      length+=depth/(1+Math.pow(Math.sin((a-angle)/2)*2/width,6));
    }
    pos.setY(i,.172+h-length*(1-THREE.MathUtils.smoothstep(h,.003,.015)));
  }
  wax.computeVertexNormals();
  k.add(wax,null,'#ffedca',.63,SURF.wax);
  k.add(cyl(.0016,.0014,.017,10),T(0,.183,0),'#48302b');
  return k.build();
}
const haloTex = ctex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });

interface Floater { g: THREE.Group; base: THREE.Vector3; amp: THREE.Vector3; ph: number; size: number }
const GHOSTS: [number[], number[], number][] = [[[-1.7, 2.5, -3.2], [0.3, 0.18, 0.2], 1.05], [[1.05, 3.05, -3.4], [0.22, 0.24, 0.15], 0.9]];
const STICKS: [number[], number[]][] = [[[-1.5, 3.3, -3.6], [0.1, 0.06, 0.05]], [[0.95, 3.85, -3.62], [0.07, 0.05, 0.05]], [[-2.3, 2.9, -3.3], [0.06, 0.07, 0.06]]];

export class Spooky {
  private ghosts: (Floater & { body: THREE.ShaderMaterial; face: THREE.ShaderMaterial; gone: number })[] = [];
  private sticks: (Floater & { mat: THREE.ShaderMaterial; fl: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; halo: THREE.Sprite; tint: THREE.Color })[] = [];
  private cur = 0; private first = true;
  private build(): void {
    const gb = ghostBody(), gf = ghostFace(), cs = candleStick();
    GHOSTS.forEach(([p, a, size], i) => {
      const base = new THREE.Vector3(p[0], p[1], p[2]), lit = sampleLight(new THREE.Vector3(p[0], p[1], -4.0), 0.3, 0.02, 'z');
      const g = new THREE.Group(); g.visible = false; g.scale.setScalar(size); g.rotation.order = 'YXZ'; scene.add(g);
      const body = clay({ lit, alpha: 0.6, side: THREE.FrontSide, shade: [0.62, 0.3, 0.1] }), face = clay({ lit, alpha: 0.9, side: THREE.FrontSide, shade: [0.7, 0.2, 0] });
      const mb = new THREE.Mesh(gb, body); mb.name = 'Season_Ghost' + i; mb.renderOrder = 6; g.add(mb);
      const mf = new THREE.Mesh(gf, face); mf.renderOrder = 7; face.depthWrite = false; g.add(mf);
      const f = { g, base, amp: new THREE.Vector3(a[0], a[1], a[2]), ph: i * 2.1 + 0.4, size, body, face, gone: -1 }; this.ghosts.push(f);
      tap(g, 'ghost' + i, 'Poke the ghost'); pad(g, 0.4, 0.44, 0.28, 0, 0.16, 0); OWNM['ghost' + i] = [body, face];
      actions['ghost' + i] = () => { if (f.gone < 0) f.gone = 0; };
    });
    STICKS.forEach(([p, a], i) => {
      const base = new THREE.Vector3(p[0], p[1], p[2]), lit = sampleLight(new THREE.Vector3(p[0], p[1], -4.0), 0.3, 0.02, 'z');
      const g = new THREE.Group(); g.visible = false; g.scale.setScalar(1.35); scene.add(g);
      const mat = clay({ lit, glow:.65, shade: [0.62, 0.36, 0.12] }), m = new THREE.Mesh(cs, mat); m.name = 'Season_Candle' + i; g.add(m);
      const fk = new Kit(); fk.add(lathe([[0,0],[.009,.002],[.015,.009],[.016,.017],[.013,.027],[.006,.041],[0,.062]],28), null, ['#fff6cd', '#ff8828'], 1);
      const fl = new THREE.Mesh(fk.build(), clay({ lit, glow: 2.2 })); fl.position.y = 0.198; g.add(fl);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: '#ffc27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.y = 0.225; halo.scale.setScalar(0.42); halo.renderOrder = 8; g.add(halo);
      this.sticks.push({ g, base, amp: new THREE.Vector3(a[0], a[1], a[2]), ph: i * 1.7 + 1.1, size: 1, mat, fl, halo, tint: new THREE.Color('#ffc27a') });
    });
  }
  hide(): void { for (const f of this.ghosts) f.g.visible = false; for (const f of this.sticks) f.g.visible = false; }
  step(on: boolean, dt: number, t: number): void {
    if (!on && !this.ghosts.length) return;
    if (!this.ghosts.length) this.build();
    const w = on ? 1 : 0; this.cur = this.first || reduce ? w : this.cur + Math.sign(w - this.cur) * Math.min(Math.abs(w - this.cur), dt * 0.9); this.first = false;
    const vis = this.cur > 0.004, tt = reduce ? 0 : t, dark = Math.min(1, MIX.night + MIX.sunset * 0.6), un = unExpose();
    for (const f of this.ghosts) {
      f.g.visible = vis; if (!vis) continue;
      const p = f.ph;
      f.g.position.set(f.base.x + Math.sin(tt * 0.21 + p) * f.amp.x, f.base.y + Math.sin(tt * 0.83 + p * 2) * 0.05 + Math.sin(tt * 0.29 + p) * f.amp.y, f.base.z + Math.sin(tt * 0.17 + p * 3) * f.amp.z);
      f.g.rotation.set(0.05, Math.atan2(cam.position.x - f.g.position.x, cam.position.z - f.g.position.z) + Math.sin(tt * 0.4 + p) * 0.3, Math.sin(tt * 0.83 + p * 2 + 1) * 0.07);
      let k = 1;
      if (f.gone >= 0) { f.gone += dt; const u = f.gone; k = u < 0.5 ? 1 - u / 0.5 : u < 1.5 ? 0 : Math.min(1, (u - 1.5) / 0.9); k = k * k * (3 - 2 * k); if (u >= 2.4) f.gone = -1; }
      f.g.scale.setScalar(f.size * (0.86 + 0.14 * k)); f.g.position.y += (1 - k) * 0.06;
      f.body.uniforms.uAlpha.value = 0.85 * this.cur * k; f.face.uniforms.uAlpha.value = 0.92 * this.cur * k;
      f.body.uniforms.uGlowK.value = (0.1 + 0.38 * dark) * un; f.face.uniforms.uGlowK.value = 0.1 * un;
    }
    for (const f of this.sticks) {
      f.g.visible = vis; if (!vis) continue;
      const p = f.ph, fk = reduce ? 1 : 1 + Math.sin(t * 12 + p * 7) * 0.07 + Math.sin(t * 27.3 + p) * 0.05;
      f.g.position.set(f.base.x + Math.sin(tt * 0.33 + p) * f.amp.x, f.base.y + Math.sin(tt * 0.9 + p * 2) * f.amp.y, f.base.z + Math.sin(tt * 0.25 + p * 3) * f.amp.z);
      f.g.rotation.set(Math.sin(tt * 0.7 + p) * 0.05, p, Math.sin(tt * 0.9 + p * 2 + 1) * 0.06);
      f.mat.uniforms.uFade.value = this.cur; f.fl.material.uniforms.uFade.value = this.cur; f.fl.scale.set(1, fk, 1);
      f.halo.material.opacity = this.cur * (0.2 + 0.5 * dark) * fk; f.halo.material.color.copy(f.tint).multiplyScalar(un * 1.6);
    }
  }
}
