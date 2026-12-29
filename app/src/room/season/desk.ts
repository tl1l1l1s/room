import * as THREE from 'three';
import { reduce } from '../../core/env';
import { scene } from '../../core/stage';
import { actions } from '../../interact/picking';
import { click } from '../sound';
import { cupIn } from '../props';
import { SILL_TOP } from '../winGeom';
import { ctex } from '../../core/canvas';
import { clay, pad, tap, Prop, sampleLight, softTex, unExpose, type Lit } from './clay';
import { birthdayCake, birthdayFlames, candleTips } from './birthday';
import { jackMask, pumpkinMug } from './pumpkin';
import { fishMesh, reliefDraw } from './fishbun';
import { beanPaste, berryCutTint, berryTint, cakeCut, citrusSegment, ICE_P, iceR, MELON, melonFlesh, melonRind, melonTint, pasteAt, pasteNormal, pasteTint, peelTint, rindTint, segmentTint, spongeTint, tangerineTint, YAM, yamCut, yamCutTint, yamSkin, yamSkinTint } from './food';
import { ball, box, rbox, cyl, disc, heart, Kit, lathe, mul, pastel, rng, RX, RY, RZ, S, star, SURF, T, torus, tube, wedge, type M4 } from './kit';
import type { Dessert, Plan } from './plan';

/* 좌표는 방 파일 기준이다 (책상 윗면 y 1.6). */
const DESK_Y = 1.6, SILL_Y = SILL_TOP;
const PLATE = new THREE.Vector3(1.07, DESK_Y + 0.012, -2.55);
const FRONT = new THREE.Vector3(0.9, DESK_Y, -2.37);
const SIDE = new THREE.Vector3(0.96, DESK_Y, -3.0);
const SILL = new THREE.Vector3(-0.3, SILL_Y, -3.9);

const LEAF = '#6f8a5c';

const strawberry = (): THREE.BufferGeometry => lathe([[0, 0], [0.014, 0.001], [0.0225, 0.009], [0.0248, 0.02], [0.0215, 0.032], [0.014, 0.043], [0.006, 0.049], [0, 0.0505]], 16);
const BERRY2: [string, string] = ['#cf5a4e', '#b93f3a'];

/* 접시와 앞 붕어빵에 동시에 닿도록 계산한 값이다. 모양이나 위치를 바꾸면 다시 구해야 한다 */
const FISH_POSE: [number, number, number, number, number, number][] = [   // x, y, z, yaw, pitch, roll
  [-0.01, 0.0378, 0.045, 0.25, 0, 0],
  [0.01, 0.03983, -0.07, -0.3, 0, -0.5474]
];
function fishGeo(): THREE.BufferGeometry {
  const m = fishMesh(), g = new THREE.BufferGeometry(), n = m.pos.length / 3, surf: number[] = [];
  for (let i = 0; i < n; i++) surf.push(SURF.bread[0], SURF.bread[1], SURF.bread[2]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(m.col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 3));
  g.setIndex(m.idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
function fishRelief(): THREE.CanvasTexture {
  const t = ctex(512, 320, reliefDraw); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

function dessertGeo(kind: Dessert): THREE.BufferGeometry {
  const k = new Kit(0.3), rnd = rng(31);
  if (kind === 'berrycake') {
    const M = mul(T(-0.05, 0, 0.04), RY(0.5)), a0 = -0.36, a1 = 0.36, R = 0.175, CR: [string, string] = ['#f7eddc', '#fffaf0'], CREAM = '#fbf3e4';
    const L1 = 0.037, C1 = 0.026, Y2 = L1 + C1, L2 = 0.037, Y3 = Y2 + L2;
    k.add(cakeCut(R, 0, L1, a0, a1), M, spongeTint(R, 0, L1, 1), 0, SURF.sponge); k.add(cakeCut(R, Y2, Y3, a0, a1), M, spongeTint(R, Y2, Y3, 4), 0, SURF.sponge);
    k.add(wedge(R + 0.001, C1, a0 - 0.005, a1 + 0.005), mul(M, T(0, L1, 0)), CREAM, 0, SURF.cream);
    k.add(wedge(R + 0.002, 0.116 - Y3, a0 - 0.01, a1 + 0.01), mul(M, T(0, Y3, 0)), CREAM, 0, SURF.cream);
    k.add(wedge(R + 0.003, 0.116, a0 - 0.012, a1 + 0.012, R - 0.001), M, CREAM, 0, SURF.cream);
    for (const a of [a0, a1]) for (const t of [0.3, 0.55, 0.8]) k.add(ball(0.0125, 18), mul(M, RY(-a), T(t * R, L1 + C1 / 2, 0), S(1.3, 0.94, 0.3)), berryCutTint(0.0125), 0, SURF.cutberry);
    for (const [r, y] of [[0.03, 0.118], [0.022, 0.127], [0.013, 0.135]]) k.add(ball(r, 14), mul(M, T(0.118, y, 0), S(1, 0.42, 1)), CR, 0, SURF.cream);
    k.add(strawberry(), mul(M, T(0.118, 0.131, 0), RZ(0.12)), berryTint(0.0505, 2), 0, SURF.berry);
    for (const [r, y] of [[0.019, 0.118], [0.012, 0.125], [0.006, 0.131]]) k.add(ball(r, 12), mul(M, T(0.05, y, 0), S(1, 0.45, 1)), CR, 0, SURF.cream);
    for (let i = 0; i < 5; i++) { const a = a0 + 0.06 + i * (a1 - a0 - 0.12) / 4; k.add(ball(0.0125, 10), mul(M, T(Math.cos(a) * (R - 0.011), 0.119, -Math.sin(a) * (R - 0.011)), S(1, 0.62, 1)), CR, 0, SURF.cream); }
  } else if (kind === 'bingsu') {
    const BR: [string, string] = ['#b08a48', '#d8b872'], ICE: [string, string] = ['#e6e2d8', '#f6f3ec'];
    k.add(lathe([[0, 0.004], [0.07, 0], [0.084, 0.006], [0.086, 0.014], [0.112, 0.04], [0.147, 0.092], [0.153, 0.108], [0.146, 0.109], [0.138, 0.096], [0.104, 0.046], [0.07, 0.03], [0, 0.03]], 36), null, BR, 0, SURF.brass);
    k.add(lathe(ICE_P, 30), null, ICE, 0, SURF.ice);
    const onIce = iceR;
    for (let i = 0; i < 16; i++) { const a = i * 2.39996, h = 0.1 + rnd() * 0.12, r = onIce(h) - 0.006; k.add(ball(0.02 + rnd() * 0.014, 10), mul(T(Math.cos(a) * r, h, Math.sin(a) * r), S(1, 0.8, 1)), i % 4 ? '#f3f0e8' : '#e6e2d8', 0, SURF.ice); }
    for (const [a, L] of [[0.35, 0.12], [1.55, 0.085], [2.75, 0.11], [5.05, 0.095]] as [number, number][]) {
      const pts: [number, number, number][] = []; for (let i = 0; i <= 6; i++) { const h = 0.24 - L * i / 6, r = onIce(h) + 0.002, aa = a + Math.sin(i * 1.3) * 0.06; pts.push([Math.cos(aa) * r, h, Math.sin(aa) * r]); }
      k.add(tube(pts, 0.009, 8), null, '#f6e7c2', 0, SURF.syrup); const e = pts[pts.length - 1]; k.add(ball(0.0125, 10), T(e[0], e[1], e[2]), '#f6e7c2', 0, SURF.syrup);
    }
    k.add(beanPaste(), null, pasteTint(), 0, SURF.paste);
    const BEANS: [number, number, number, number, number, string][] = [   // 중심에서의 거리(0~1)와 각도, 크기, 돌린 각도, 드러난 높이의 비율, 색
      [0.36, 0.55, 1.05, 0.4, 0.52, '#8c4c46'], [0.52, 2.65, 0.9, 1.9, 0.42, '#94534C'], [0.64, 4.35, 1.0, 2.8, 0.56, '#83453f'], [0.4, 5.55, 0.78, 0.9, 0.4, '#8f4f48'],
      [0.34, 3.55, 1.1, 0.2, 0.46, '#94534C'], [0.66, 1.66, 0.95, 1.3, 0.5, '#874841'], [0.9, 1.8, 0.75, 2.2, 0.36, '#8c4c46']];
    for (const [rho, th, sz, yaw, out, col] of BEANS) {
      const n = pasteNormal(rho, th), b = 0.0115 * 0.85 * sz, c = pasteAt(rho, th).addScaledVector(n, -b * (1 - 2 * out));
      const R = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
      k.add(ball(0.0115, 12), mul(T(c.x, c.y, c.z), R, RY(yaw), S(1.25 * sz, 0.85 * sz, 0.9 * sz)), col, 0, SURF.paste);
    }
    for (const [a, h, r, ry] of [[2.2, 0.222, 0.074, 0.4], [3.3, 0.2, 0.094, 1.2], [0.2, 0.228, 0.07, 2.1], [5.3, 0.196, 0.098, 0.2]]) { const M = mul(T(Math.cos(a) * r, h, Math.sin(a) * r), RY(ry), RX(0.35)); k.add(rbox(0.034, 0.026, 0.032, 0.008), M, '#e9d7aa', 0, SURF.sponge); }
    for (const [a, h, r] of [[1.15, 0.212, 0.088], [4.5, 0.224, 0.074]]) { const M = mul(T(Math.cos(a) * r, h, Math.sin(a) * r), RY(-a + Math.PI / 2), RX(0.9)); k.add(strawberry(), mul(M, S(1.25, 1.25, 0.6), T(0, -0.02, 0)), BERRY2, 0, SURF.berry); k.add(ball(0.015, 10), mul(M, T(0, 0.006, 0.0125), S(1, 1.25, 0.2)), '#e9a79f', 0, SURF.cutberry); }
    for (const s of [-1, 1]) { const p = pasteAt(0.2, s > 0 ? 6.0 : 3.0); k.add(ball(0.016, 10), mul(T(p.x, p.y + 0.004, p.z), RY(s * 0.6), RZ(s * 0.42), S(1.2, 0.16, 0.7)), LEAF, 0, SURF.leaf); }
    k.add(tube([[0.06, 0.19, 0.03], [0.12, 0.25, 0.07], [0.19, 0.305, 0.115]], 0.0058, 8), null, '#c9b98f', 0, SURF.brass);
    k.add(ball(0.013, 10), mul(T(0.19, 0.305, 0.115), S(1.2, 0.5, 1.2)), '#c9b98f', 0, SURF.brass);
  } else if (kind === 'melon') {
    const { R, H } = MELON; let nth = 0;
    const slice = (M: M4): void => {                       // 원점이 뾰족한 끝, +x 쪽이 껍질, 두께는 y로 0~H
      const sd = ++nth, rnd2 = rng(40 + sd);
      k.add(melonFlesh(), M, melonTint(sd), 0, SURF.melon); k.add(melonRind(), M, rindTint(sd), 0, SURF.rind);
      const seeds: [number, number][] = [[0.068, 0.02], [0.1, -0.25], [0.107, 0.22], [0.131, -0.37], [0.137, -0.13], [0.13, 0.11], [0.136, 0.35]];
      for (const [r0, t0] of seeds) for (const up of [1, -1]) {
        const r = r0 + (rnd2() - 0.5) * 0.008, t = t0 + (rnd2() - 0.5) * 0.05, sz = 0.82 + rnd2() * 0.36, turn = (rnd2() - 0.5) * 0.9, hh = 0.0026 * sz;
        k.add(ball(0.0082, 12), mul(M, T(Math.cos(t) * r, up > 0 ? H - hh * 0.5 : hh * 0.5, -Math.sin(t) * r), RY(t + turn), S(1.5 * sz, hh / 0.0082, 0.7 * sz)), '#392826', 0, SURF.seed);
      }
    };
    const stand = (x: number, z: number, yaw: number, lean: number): M4 => mul(T(x, 0.004, z), RY(yaw), RZ(lean), T(0, R, 0), RZ(-Math.PI / 2), T(0, -H / 2, 0));
    slice(stand(0, -0.1, -1.75, 0.08)); slice(stand(0.019, -0.038, -1.75, -0.12));
    slice(mul(T(0.13, 0.004, 0.06), RY(3.45)));
  } else if (kind === 'yam') {
    k.add(yamSkin(0, 1, 0.011, 3), mul(T(-0.03, 0.058, -0.045), RY(0.35), RZ(Math.PI / 2), T(0, -YAM.L / 2, 0)), yamSkinTint(3), 0, SURF.roast);
    const halfYam = (M: M4, sd: number): void => { k.add(yamSkin(0, 0.5, 0, sd), M, yamSkinTint(sd), 0, SURF.roast); k.add(yamCut(sd), M, yamCutTint(sd), 0, SURF.moist); };
    halfYam(mul(T(-0.02, 0.012, 0.075), RY(0.5), RX(1.05)), 7);
    halfYam(mul(T(0.046, 0.06, 0.012), RY(-0.9), RZ(-Math.PI / 2), T(0, -0.02, 0)), 11);
  } else if (kind === 'birthday') {
    birthdayCake(k);
  }
  return k.build();
}

function tangerines(): THREE.BufferGeometry {
  const k = new Kit(0.3);
  const one = (x: number, y: number, z: number, tilt: number, sd: number): void => {
    const M = mul(T(x, y, z), RZ(tilt));
    k.add(lathe([[0, -0.0462], [0.02, -0.0445], [0.04, -0.034], [0.053, -0.014], [0.056, 0.004], [0.051, 0.024], [0.036, 0.04], [0.016, 0.0455], [0.006, 0.0448], [0, 0.0435]], 22), M, tangerineTint(sd), 0, SURF.citrus);
    for (let i = 0; i < 5; i++) k.add(ball(0.006, 6), mul(M, T(0, 0.0452, 0), RY(i * 1.2566), T(0.0065, 0, 0), S(1.5, 0.28, 0.75)), '#66784a', 0, SURF.leaf);
    k.add(cyl(0.0034, 0.003, 0.007, 6), mul(M, T(0, 0.0445, 0)), '#5d6b45');
  };
  one(-0.062, 0.047, -0.01, 0.1, 1); one(0.052, 0.047, 0.012, -0.15, 5); one(-0.004, 0.127, 0.0, 0.35, 9);
  for (let i = 0; i < 5; i++) k.add(ball(0.04, 16), mul(T(0.02, 0.004, 0.13), RY(i * 1.2566 + 0.3), T(0.043, 0.004, 0), RZ(0.2), S(1.05, 0.13, 0.55)), peelTint(0.04), 0, SURF.sponge);
  k.add(ball(0.012, 8), mul(T(0.02, 0.008, 0.13), S(1, 0.4, 1)), '#f3dcae');
  for (const [x, z, r, sd] of [[0.1, 0.082, 0.5, 2], [0.132, 0.118, 1.35, 6]]) k.add(citrusSegment(), mul(T(x, 0.0166, z), RY(r), T(0, 0, -0.008)), segmentTint(sd), 0, SURF.rind);
  return k.build();
}

const TREE_BULBS: [number, number, number, number, string][] = [];
function miniTree(): THREE.BufferGeometry {
  const k = new Kit(0.18); TREE_BULBS.length = 0;
  k.add(lathe([[0, 0], [0.047, 0], [0.053, 0.004], [0.057, 0.012],
    [0.068, 0.071], [0.072, 0.075], [0.072, 0.083], [0.069, 0.086],
    [0.061, 0.086], [0.06, 0.076], [0, 0.076]], 32), null, ['#c9a887', '#fff1d3'], 0, SURF.ceramic);
  k.add(torus(0.071, 0.0025, 32, 5), mul(T(0, 0.081, 0), RX(Math.PI / 2)), '#dca554', 0, SURF.brass);
  k.add(disc(0.0605, 24), T(0, 0.077, 0), '#634535');
  k.add(cyl(0.018, 0.013, 0.09, 12), T(0, 0.076, 0), '#805034', 0, SURF.wood);
  const wine = '#a5333e';
  k.add(lathe([[0.059, 0.036], [0.063, 0.036], [0.066, 0.052], [0.062, 0.052]], 32), null, wine, 0, SURF.satin);
  for (const s of [-1, 1]) {
    k.add(ball(0.016, 10), mul(T(s * 0.018, 0.048, 0.064), RZ(s * 0.28), S(1.24, 0.8, 0.46)), '#b73b42', 0, SURF.satin);
    k.add(box(0.012, 0.037, 0.004), mul(T(s * 0.012, 0.031, 0.066), RZ(s * 0.55)), wine, 0, SURF.satin);
  }
  k.add(ball(0.01, 10), T(0, 0.046, 0.071), '#edba62', 0, SURF.brass);

  const tiers = [
    { y: 0.132, r: 0.148, h: 0.164, tips: 10, phase: 0.04 },
    { y: 0.220, r: 0.124, h: 0.155, tips: 9, phase: -0.32 },
    { y: 0.297, r: 0.098, h: 0.144, tips: 8, phase: 0.18 },
    { y: 0.366, r: 0.070, h: 0.122, tips: 7, phase: -0.08 }
  ];
  // 반지름, 높이, 끝의 처짐, 안쪽 음영
  const rings = [
    [0, 0.025, 0, 0.53], [0.74, 0.045, 0.66, 0.44],
    [0.94, 0.070, 1, 0.12], [1, 0.12, 1, 0],
    [0.97, 0.20, 0.82, 0], [0.80, 0.36, 0.52, 0.08],
    [0.57, 0.55, 0.23, 0.39], [0.34, 0.75, 0.10, 0.45],
    [0.12, 0.96, 0, 0.20], [0, 1, 0, 0.14]
  ];
  const ornaments = ['#c3373a', '#edb347', '#f9e5bd'];
  tiers.forEach(({ y, r, h, tips, phase }, tier) => {
    const p: number[] = [], ix: number[] = [], shade: number[] = [];
    const n = tips * 6, stride = rings.length;
    for (let i = 0; i < n; i++) {
      const angle = i * Math.PI * 2 / n + phase;
      const lobe = 1 - Math.pow(0.5 - 0.5 * Math.cos(i * Math.PI / 3), 1.6);
      const x = Math.sin(angle), z = Math.cos(angle);
      rings.forEach(([radius, height, drop, shadow], j) => {
        const d = r * radius * (1 - 0.112 * drop * (1 - lobe));
        const Y = y + h * (height - 0.145 * drop * lobe);
        p.push(x * d, Y, z * d);
        shade.push((tier === 3 && j > 5 ? 0.03 : shadow) + 0.30 * drop * (1 - lobe));
        if (j > 0) {
          const a = i * stride + j, b = ((i + 1) % n) * stride + j;
          ix.push(a - 1, b - 1, a, b - 1, b, a);
        }
        if (tier < 3 && (i % 12 === 0 || (tier === 0 && i === 6)) && j === 4 + (Math.ceil(i / 12) + tier) % 2) {
          const size = 0.014 - 0.0011 * tier, R = d + size * 0.24;
          k.add(ball(size, 8), T(x * R, Y + size * 0.1, z * R), ornaments[(i === 6 ? 2 : (i / 12 + tier) % 3)], 0, SURF.ceramic);
          TREE_BULBS.push([x * R, Y + size * 0.1, z * R, size, ornaments[(i === 6 ? 2 : (i / 12 + tier) % 3)]]);
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
    g.setIndex(ix);
    g.computeVertexNormals();
    k.add(g, null, ['#28644f', '#91b981'], 0, SURF.leaf);
  });
  return k.build();
}
function treeLights(): THREE.BufferGeometry {
  const k = new Kit(0.18);
  for (const [x, y, z, size, col] of TREE_BULBS) k.add(ball(size * 1.035, 10), T(x, y, z), '#' + pastel(new THREE.Color(col), 0.18).getHexString(), 1);
  return k.build();
}
function treeStar(): THREE.BufferGeometry { const k = new Kit(); k.add(star(0.04, 0.018, 0.014), T(0, 0.5, 0), '#e6c477', 1); return k.build(); }

const FAN_C = '#86a892', FAN_W = '#cfc6b2';
/** rad/s: 정지, 약풍, 강풍 */
const FAN_SPEED = [0, 21, 40];
function fanBase(): THREE.BufferGeometry {
  const k = new Kit(), P = SURF.plastic;
  k.add(lathe([[0, 0], [0.09, 0], [0.104, 0.012], [0.104, 0.03], [0.09, 0.044], [0.03, 0.05], [0, 0.05]], 32), null, FAN_C, 0, P);
  k.add(cyl(0.02, 0.018, 0.19, 16), T(0, 0.036, 0), FAN_W, 0, P);
  k.add(cyl(0.011, 0.0105, 0.008, 12), mul(T(0, 0.036, 0.074), RX(0.2)), FAN_W, 0, P);
  return k.build();
}
function fanHead(): THREE.BufferGeometry {
  const k = new Kit(), P = SURF.plastic, N = 16, WR = 0.0031;
  k.add(ball(0.046, 16), mul(T(0, 0, -0.05), S(1, 1, 1.4)), FAN_C, 0, P);
  for (const [z, R, r] of [[0.04, 0.128, 0.0058], [-0.022, 0.128, 0.0058], [0.0585, 0.034, 0.0045]]) k.add(torus(R, r, 40, 6), T(0, 0, z), FAN_W, 0, P);
  k.add(cyl(0.031, 0.029, 0.012, 16), mul(T(0, 0, 0.05), RX(Math.PI / 2)), FAN_C, 0, P);
  for (let i = 0; i < N; i++) {
    const M = RZ(i * Math.PI * 2 / N);
    k.add(tube([[0, 0.034, 0.0585], [0, 0.085, 0.057], [0, 0.128, 0.04]], WR, 5), M, FAN_W, 0, P);
    k.add(tube([[0, 0.128, 0.04], [0, 0.1315, 0.009], [0, 0.128, -0.022]], WR, 5), M, FAN_W, 0, P);
    if (i % 2 === 0) k.add(tube([[0, 0.128, -0.022], [0, 0.085, -0.036], [0, 0.04, -0.04]], WR, 5), M, FAN_W, 0, P);
  }
  return k.build();
}
function fanBlades(): THREE.BufferGeometry {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.add(ball(0.05, 16), mul(RZ(i * Math.PI * 2 / 3), T(0, 0.062, 0), RY(0.4), S(0.72, 1.05, 0.16)), '#e3d9c6', 0, SURF.plastic);
  k.add(cyl(0.02, 0.02, 0.03, 12), mul(T(0, 0, -0.015), RX(Math.PI / 2)), FAN_C, 0, SURF.plastic);
  return k.build();
}

function peperoBox(): THREE.BufferGeometry {
  const k = new Kit(.4), M = RY(.3), red = '#ac5051', cream = '#ffefd2', gold = '#d5a36c';
  const card = (w:number,h:number,d:number,x:number,y:number,z:number,c:string) =>
    k.add(rbox(w,h,d,Math.min(.003,d*.4,h*.4,w*.4)),mul(M,T(x,y,z)),c,0,SURF.card);
  card(.104,.15,.043,0,.075,0,red);
  card(.098,.002,.036,0,.15,0,'#47292a');
  k.add(rbox(.103,.042,.004,.0018),mul(M,T(0,.149,-.02),RX(-.72),T(0,.021,0)), '#cf8072',0,SURF.card);
  for(const s of [-1,1]){
    k.add(box(.002,.017,.036),mul(M,T(s*.051,.149,0),RZ(-s*.55),T(0,.008,0)),red);
    card(.105,.002,.044,0,.052+s*.014,0,gold);
  }
  card(.106,.019,.045,0,.052,0,cream);
  const stick=(L:M4,len:number,kind:number)=>{
    const coat=['#54302a','#714338','#d78c8c','#f6dfc2'][kind], b=len*.26;
    k.add(cyl(.0054,.0054,b,16),L,'#d6a56a',0,SURF.sponge);
    k.add(cyl(.0069,.0068,len-b,18),mul(L,T(0,b,0)),coat,0,SURF.choco);
    k.add(ball(.0068,16),mul(L,T(0,len,0),S(1,.68,1)),coat,0,SURF.choco);
    if(kind===1||kind===3)for(let i=0;i<16;i++){
      const a=i*2.4;
      k.add(rbox(.0036,.0045,.0026,.001),mul(L,T(0,len-.004-i*.005,0),RY(a),T(0,0,.0067),RZ(a)),kind===1?'#e8c593':'#72493b');
    }
    if(kind===2)k.add(tube(Array.from({length:49},(_,i)=>[.0068*Math.cos(i*.52),len-.004-i*.0014,.0068*Math.sin(i*.52)]),.0011),L,cream);
  };
  [-.036,-.022,-.007,.008,.023,.037].forEach((x,i)=>stick(mul(M,T(x,.082,i%2?.006:-.006),RZ((2.5-i)*.068)),[.143,.155,.149,.158,.145,.151][i],[0,1,2,0,3,1][i]));
  for(const s of [-1,1])stick(mul(T(-.01,.0075,.074+s*.013),RY(.16+s*.04),RZ(Math.PI/2),T(0,-.082,0)),.164,s<0?2:0);
  return k.build();
}

function valentineBox(): THREE.BufferGeometry {
  const k=new Kit(.45), M=RY(.25), ivory='#ffebc6';
  for(const [r,y,h,c] of [[.071,0,.05,'#ce8586'],[.0715,.004,.002,'#f5c18a'],[.072,.046,.006,'#964552'],[.076,.05,.014,'#b75564'],[.0762,.052,.002,'#f4c288'],[.074,.064,.001,'#df868c'],[.069,.065,.001,'#f5c998'],[.067,.066,.001,'#bd5c6a']] as const)
    k.add(heart(r,h),mul(M,T(0,y,0)),c,0,SURF.card);
  const ribbon=(path:number[][],width:number,angle:number)=>{
    const curve=new THREE.CatmullRomCurve3(path.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
    const points=curve.getPoints(32);
    const geo=new THREE.PlaneGeometry(1,1,2,32), p=geo.attributes.position;
    for(let j=0;j<=32;j++)for(let i=0;i<3;i++){
      const v=points[j],d=(i-1)*width/2;
      p.setXYZ(j*3+i,v.x+d*Math.sin(angle),v.y+(i===1?.001:0),v.z+d*Math.cos(angle));
    }
    geo.computeVertexNormals();
    k.add(geo,M,[ '#d1986b',ivory ],0,SURF.satin);
  };
  for(const s of [-1,1]){
    ribbon([[0,.073,-.006],[s*.02,.075,.017],[s*.029,.068,.031]],.014,1.57+s*.62);
    ribbon([[0,.077,-.008],[s*.025,.094,-.014],[s*.041,.092,-.015],[s*.041,.081,-.014],[s*.025,.073,-.01],[0,.075,-.007]],.022,s*.15);
  }
  k.add(rbox(.017,.018,.024,.006),mul(M,T(0,.081,-.008)),ivory,0,SURF.satin);
  return k.build();
}

function petalGeo(col: string): THREE.BufferGeometry { const k = new Kit(); k.add(ball(0.024, 6), S(1, 0.1, 0.68), col); return k.build(); }
interface Petal { m: THREE.Mesh; x: number; z: number; ry: number; rz: number; wait: number; dur: number; lift: number; ph: number }
function sillPetals(q: Prop, mat: THREE.ShaderMaterial): Petal[] {
  const rnd = rng(17), geo = [petalGeo('#f7d6de'), petalGeo('#f1bccb')], out: Petal[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -1.05 + rnd() * 1.1, z = -0.07 + rnd() * 0.2, ry = rnd() * 6.3, rz = (rnd() - 0.5) * 0.5;
    const m = q.mesh(geo[i % 3 ? 1 : 0], mat, 'SillPetal' + i); m.rotation.order = 'YZX'; m.position.set(x, 0.003, z); m.rotation.set(0, ry, rz);
    out.push({ m, x, z, ry, rz, wait: 0, dur: 1, lift: 0, ph: 0 });
  }
  return out;
}

export class DeskSeason {
  private props = new Map<string, Prop>();
  private lit = new Map<string, Lit>();
  private fanHead: THREE.Group | null = null; private blades: THREE.Object3D | null = null; private fanBlur: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null; private spin = 0;
  private flames: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  /* 직접 누른 동작이라 동작 줄이기가 켜져 있어도 움직인다 */
  private candlesOn = true; private flameK = 1; private smokeT = -1; private smoke: THREE.Sprite[] = [];
  private faceHold = 0; private faceGlow = 0; private jack = false;
  private treeOn = false; private treeLv = 0; private treeGlow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null; private treeStar: THREE.ShaderMaterial | null = null; private halos: THREE.Sprite[] = [];
  private fanMode = reduce ? 0 : 1; private fanVel = -1; private fanYaw = 0;
  private petals: Petal[] = []; private petalT = -1;
  constructor() {
    actions.cake = () => { this.candlesOn = !this.candlesOn; this.smokeT = this.candlesOn ? -1 : 0; };
    actions.tree = () => { this.treeOn = !this.treeOn; click(); };
    actions.fan = () => { this.fanMode = (this.fanMode + 1) % 3; click(); };
    actions.petals = () => { if (this.petalT >= 0) return; this.petalT = 0; for (const p of this.petals) { p.wait = Math.random() * 0.32; p.dur = 1.5 + Math.random() * 0.7; p.lift = 0.05 + Math.random() * 0.06; p.ph = Math.random() * 6.28; } };
  }
  tapMug(): void { if (this.jack && this.warm() > 0.5) this.faceHold = 6; }
  private litAt(key: string, p: THREE.Vector3, r = 0.2): Lit { let l = this.lit.get(key); if (!l) { l = sampleLight(p, r); this.lit.set(key, l); } return l; }
  private get(name: string, make: () => Prop): Prop { let p = this.props.get(name); if (!p) { p = make(); this.props.set(name, p); } return p; }
  warm(): number { return this.props.get('pumpkin')?.cur ?? 0; }
  hide(): void { for (const p of this.props.values()) p.group.visible = false; }

  step(plan: Plan, dt: number, t: number): void {
    const deskLit = (): Lit => this.litAt('cup', new THREE.Vector3(0.72, DESK_Y, -2.5), 0.28);
    if (plan.pumpkin || this.props.has('pumpkin')) {
      const p = this.get('pumpkin', () => {
        const q = new Prop(cupIn);
        q.mesh(pumpkinMug(), clay({ lit: deskLit(), own: 'cup', relief: jackMask(), bump: 0 }), 'PumpkinMug');
        return q;
      });
      const ink = p.mats[0].uniforms.uToast.value as THREE.Vector3;
      if (plan.jack) ink.set(.048, .033, .045);
      else ink.setScalar(1);
      p.fade(plan.pumpkin, dt);
      this.jack = plan.jack; this.faceHold = Math.max(0, this.faceHold - dt);
      const to = plan.jack && this.faceHold > 0 ? 1 : 0; this.faceGlow += (to - this.faceGlow) * Math.min(1, dt * (to ? 2.6 : 1.1)); if (this.faceGlow < 0.002) this.faceGlow = 0;
      (p.mats[0].uniforms.uInkGlow.value as THREE.Vector3).set(1, 0.6, 0.2).multiplyScalar(this.faceGlow * (0.86 + 0.14 * Math.sin(t * 2.4)) * 0.85 * unExpose());
    }
    for (const kind of ['berrycake', 'bingsu', 'melon', 'fishbun', 'yam', 'birthday'] as Dessert[]) {
      if (plan.dessert !== kind && !this.props.has(kind)) continue;
      const p = this.get(kind, () => {
        const q = new Prop(scene, PLATE.x, PLATE.y, PLATE.z), lit = this.litAt('plate', new THREE.Vector3(PLATE.x, DESK_Y, PLATE.z), 0.24);
        if (kind === 'fishbun') {
          const geo = fishGeo(), mat = clay({ lit, relief: fishRelief(), bump: 0.0065, toast: [0.56, 0.36, 0.2], shade: [0.3, 0.52, 0.2] });
          FISH_POSE.forEach(([x, y, z, yaw, pitch, roll], i) => { const f = q.mesh(geo, mat, 'Dessert_fishbun' + i); f.rotation.order = 'YZX'; f.rotation.set(roll, yaw, pitch); f.position.set(x, y, z); });
          q.blob(0, 0.01, 0.125, 0.26, 0.002).blob(0.01, -0.085, 0.07, 0.22, 0.003);
        } else { q.mesh(dessertGeo(kind), clay({ lit, own: kind === 'birthday' ? 'cake' : undefined }), 'Dessert_' + kind); q.blob(0, 0, 0.12, 0.2, 0.002); }
        if (kind === 'birthday') {
          this.flames = q.mesh(birthdayFlames(), clay({ lit, glow: 1.85 }), 'Dessert_flames');
          tap(q.group, 'cake', 'Blow out the candles'); pad(q.group, 0.27, 0.25, 0.27, 0, 0.115, 0);
          for (const [x, y, z] of candleTips()) for (let j = 0; j < 5; j++) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, transparent: true, opacity: 0, depthWrite: false })); sp.userData = { x, y, z, j, ph: x * 37 + z * 91, soft: true }; sp.visible = false; sp.renderOrder = 5; q.group.add(sp); this.smoke.push(sp);
          }
        }
        return q;
      });
      p.fade(plan.dessert === kind, dt);
    }
    if (this.flames) {
      const on = this.candlesOn ? 1 : 0; this.flameK += Math.sign(on - this.flameK) * Math.min(Math.abs(on - this.flameK), dt * (on ? 4.5 : 7));
      const live = reduce && this.flameK === 1 ? 1 : 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23.7) * 0.04, f = live * this.flameK * (this.flameK < 1 && !this.candlesOn ? 1 + 0.25 * Math.sin(t * 70) : 1);
      this.flames.visible = this.flameK > 0.03; this.flames.scale.set(1, Math.max(0.001, f), 1); this.flames.position.y = 0.181 * (1 - Math.max(0.001, f));
      if (this.smokeT >= 0) { this.smokeT += dt; if (this.smokeT > 2.8) this.smokeT = -1; }
      const un = unExpose();
      for (const sp of this.smoke) {
        const d = sp.userData as { x: number; y: number; z: number; j: number; ph: number }, u = this.smokeT < 0 ? -1 : (this.smokeT - 0.06 - d.j * 0.2) / 1.7;
        sp.visible = u > 0 && u < 1; if (!sp.visible) continue;
        const sway = Math.sin(u * 6.5 + d.ph + this.smokeT * 2.2) * 0.013 * u;
        sp.position.set(d.x + sway, d.y + 0.004 + u * 0.15, d.z + Math.cos(u * 5.2 + d.ph) * 0.005 * u);
        sp.scale.set(0.008 + u * 0.016, 0.03 + u * 0.03, 1);
        sp.material.opacity = Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 0.8 * 0.46 * (1 - 0.45 * u) * (1 - 0.1 * d.j); sp.material.color.setRGB(0.92, 0.9, 0.88).multiplyScalar(Math.min(1.6, un * 0.9));
      }
    }
    if (plan.tangerine || this.props.has('tangerine')) this.get('tangerine', () => {
      const q = new Prop(scene, SIDE.x, SIDE.y, SIDE.z, 0.2); q.mesh(tangerines(), clay({ lit: this.litAt('side', SIDE, 0.17) }), 'Tangerines'); q.blob(0, 0, 0.14, 0.3).blob(0.03, 0.125, 0.085, 0.16).blob(0.115, 0.1, 0.05, 0.16); return q;
    }).fade(plan.tangerine, dt);
    if (plan.tree || this.props.has('tree')) this.get('tree', () => {
      const q = new Prop(scene, SILL.x, SILL.y, SILL.z), lit = this.litAt('sill', SILL, 0.2);
      q.mesh(miniTree(), clay({ lit, own: 'tree' }), 'MiniTree'); this.treeStar = clay({ lit, glow: 0.75, own: 'tree' }); q.mesh(treeStar(), this.treeStar, 'MiniTree_star'); q.blob(0, 0, 0.11, 0.3);
      this.treeGlow = q.mesh(treeLights(), clay({ lit }), 'MiniTree_lights'); this.treeGlow.visible = false;
      for (const [x, y, z, size, col] of TREE_BULBS) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x * 1.03, y, z * 1.03); sp.scale.setScalar(size * 5.2); sp.userData.ph = x * 53 + y * 31; sp.userData.col = new THREE.Color(col); sp.userData.soft = true; sp.visible = false; sp.renderOrder = 8; q.group.add(sp); this.halos.push(sp);
      }
      tap(q.group, 'tree', 'Switch the tree lights'); pad(q.group, 0.3, 0.56, 0.3, 0, 0.28, 0);
      return q;
    }).fade(plan.tree, dt);
    if (this.treeGlow && this.treeStar) {
      const to = this.treeOn ? 1 : 0; this.treeLv += Math.sign(to - this.treeLv) * Math.min(Math.abs(to - this.treeLv), dt * (to ? 3.2 : 4.5));
      const lv = this.treeLv * this.treeLv * (3 - 2 * this.treeLv), un = unExpose(), shown = (this.props.get('tree')?.cur ?? 0);
      this.treeGlow.visible = lv > 0.01; this.treeGlow.material.uniforms.uGlowK.value = lv * 1.7 * un;
      this.treeStar.uniforms.uGlowK.value = (0.75 + 0.75 * lv) * un;
      for (const sp of this.halos) { sp.visible = lv > 0.01; if (sp.visible) { sp.material.opacity = lv * shown * (0.42 + (reduce ? 0 : 0.1 * Math.sin(t * 1.7 + (sp.userData.ph as number)))); sp.material.color.copy(sp.userData.col as THREE.Color).multiplyScalar(un * 0.75); } }
    }
    if (plan.fan || this.props.has('fan')) {
      const p = this.get('fan', () => {
        const q = new Prop(scene, SIDE.x, SIDE.y, SIDE.z), lit = this.litAt('side', SIDE, 0.17), m = clay({ lit, own: 'fan' });
        tap(q.group, 'fan', 'Change the fan speed'); pad(q.group, 0.3, 0.44, 0.24, 0, 0.21, 0.01);
        q.mesh(fanBase(), m, 'Fan_base'); q.blob(0, 0, 0.14, 0.3);
        const head = this.fanHead = new THREE.Group(); head.position.set(0, 0.27, 0); head.rotation.order = 'YXZ'; q.group.add(head);
        q.mesh(fanHead(), m, 'Fan_head', head);
        this.blades = q.mesh(fanBlades(), m, 'Fan_blades', head); this.blades.position.z = 0.012;
        const blur = new Kit(); blur.add(disc(0.112, 20), mul(T(0, 0, 0.013), RX(Math.PI / 2)), '#e3d9c6');
        this.fanBlur = q.mesh(blur.build(), clay({ lit, alpha: 0.22 }), 'Fan_blur', head); this.fanBlur.material.depthWrite = false; this.fanBlur.renderOrder = 2;
        return q;
      });
      const on = p.fade(plan.fan, dt);
      if (on > 0.004 && this.fanHead && this.blades) {
        const want = FAN_SPEED[this.fanMode];
        if (this.fanVel < 0) this.fanVel = want;
        this.fanVel += (want - this.fanVel) * Math.min(1, dt * (want > this.fanVel ? 2.4 : 0.85)); if (Math.abs(want - this.fanVel) < 0.02) this.fanVel = want;
        this.fanYaw += dt * 0.45 * Math.min(1, this.fanVel / 12);
        this.fanHead.rotation.set(-0.12, -0.62 + Math.sin(this.fanYaw) * 0.5, 0);
        this.spin += dt * this.fanVel; this.blades.rotation.z = this.spin;
        if (this.fanBlur) { this.fanBlur.visible = this.fanVel > 5; this.fanBlur.material.uniforms.uAlpha.value = on * (0.22 * Math.min(1, this.fanVel / FAN_SPEED[1]) + 0.13 * Math.max(0, (this.fanVel - FAN_SPEED[1]) / (FAN_SPEED[2] - FAN_SPEED[1]))); }
      }
    }
    for (const g of ['pepero', 'valentine'] as const) {
      if (plan.gift !== g && !this.props.has(g)) continue;
      this.get(g, () => { const q = new Prop(scene, FRONT.x, FRONT.y, FRONT.z); q.mesh(g === 'pepero' ? peperoBox() : valentineBox(), clay({ lit: this.litAt('front', FRONT, 0.2) }), 'Gift_' + g); q.blob(0, 0, 0.085, 0.3); return q; }).fade(plan.gift === g, dt);
    }
    if (plan.petals || this.props.has('sillPetals')) this.get('sillPetals', () => {
      const q = new Prop(scene, 0, SILL_Y, -3.9); this.petals = sillPetals(q, clay({ lit: this.litAt('sill', SILL, 0.2), shade: [0.72, 0.28, 0], own: 'petals' }));
      tap(q.group, 'petals', 'Stir the petals'); pad(q.group, 1.24, 0.07, 0.34, -0.5, 0.03, 0.03);
      return q;
    }).fade(plan.petals, dt);
    if (this.petalT >= 0) {
      this.petalT += dt; let busy = false;
      for (const p of this.petals) {
        const u = Math.min(1, Math.max(0, (this.petalT - p.wait) / p.dur)); if (u < 1) busy = true;
        const up = Math.sin(Math.PI * Math.pow(u, 0.55)), air = Math.sin(Math.PI * u);
        p.m.position.set(p.x + air * Math.sin(u * 7 + p.ph) * 0.035, 0.003 + up * p.lift, p.z + air * Math.cos(u * 5.5 + p.ph * 1.7) * 0.018);
        p.m.rotation.set(air * Math.sin(u * 15 + p.ph * 2) * 0.75, p.ry + air * Math.sin(u * 4 + p.ph) * 0.9, p.rz + air * Math.sin(u * 19 + p.ph) * 0.85);
      }
      if (!busy) { this.petalT = -1; for (const p of this.petals) { p.m.position.set(p.x, 0.003, p.z); p.m.rotation.set(0, p.ry, p.rz); } }
    }
  }
}
