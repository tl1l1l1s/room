import * as THREE from 'three';
import { ctex } from '../../core/canvas';
import { Kit, lathe, mul, RX, RY, RZ, SURF, T, torus, tube, type M4, type Surf } from './kit';

const tau = 2 * Math.PI;
const glaze: Surf = [.34, .61, 0];
const gilt: Surf = [1.42, .58, 0];

function sweep(rows: number, sides: number, point: (t: number, a: number, p: THREE.Vector3) => number) {
  const pos: number[] = [], shade: number[] = [], ix: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) for (let j = 0; j < sides; j++) {
    shade.push(point(i / rows, tau * j / sides, v));
    pos.push(v.x, v.y, v.z);
    if (!i) continue;
    const b = i * sides + j, c = i * sides + (j + 1) % sides;
    ix.push(b - sides, c - sides, b, c - sides, c, b);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  geom.setIndex(ix);
  geom.computeVertexNormals();
  return geom;
}

function pumpkinBody() {
  const rings = [[.062,.009],[.091,.014],[.113,.023],[.132,.039],[.145,.063],
    [.151,.09],[.149,.116],[.14,.139],[.126,.157],[.108,.171],[.097,.178],[.096,.187]];
  return sweep(rings.length - 1, 90, (t, a, p) => {
    const [r, y] = rings[Math.round(t * (rings.length - 1))];
    const lobe = .5 + .5 * Math.cos((a - .59) * 9);
    const groove = (1 - lobe) ** 2 * Math.sin(t * Math.PI) ** .66;
    const radius = r * (1 - .125 * groove);
    p.set(radius * Math.sin(a), y, radius * Math.cos(a));
    return .38 * groove;
  });
}

const pipingSides = 36;
function cream() {
  return sweep(38, pipingSides, (t, a, p) => {
    const height = .095 * t;
    const taper = Math.pow(1 - t, 1.12);
    const phase = tau * 2.65 * t - a;
    const valley = Math.pow(.5 + .5 * Math.cos(phase), 2);
    const scallop = .5 + .5 * Math.cos(6 * a - 11 * t);
    const weight = Math.min(1, (1 - t) * 6);
    const radius = (.068 * taper + .005 * Math.sin(Math.PI * t))
      * (1 - .16 * scallop) + weight * (.008 - .012 * valley);
    p.set(-.009 + radius * Math.sin(a) - .015 * t ** 8,
      .163 + height, radius * Math.cos(a) + .006 * t ** 5);
    return .18 * valley * weight + .105 * scallop;
  });
}

function leaf(k: Kit, pose: M4, length: number, width: number) {
  const g = sweep(10, 10, (t, a, p) => {
    const q = Math.sin(Math.PI * t) ** .8, side = Math.sin(a);
    p.set(length * t, q * (.015 - .009 * Math.abs(side) + .003 * Math.cos(a)) + .008 * t,
      q * side * width);
    return .20 * (1 - t) + .13 * Math.abs(side);
  });
  k.add(g, pose, ['#467245','#91ad5c'], 0, SURF.leaf);
  const line: [number,number,number][] = [];
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    line.push([length*t, .018 * Math.sin(t*Math.PI)**.8 + .008*t, 0]);
  }
  k.add(tube(line,.0012,5), pose, '#b6c778', 0, SURF.leaf);
}

export function pumpkinMug(): THREE.BufferGeometry {
  const k = new Kit(.09);
  const body = pumpkinBody(), shellCount = body.attributes.position.count;
  k.add(body, null, ['#bc4817','#ffad38'], 0, glaze);
  k.add(lathe([[0,0],[.068,0],[.076,.004],[.078,.011],[.074,.016]],36),
    null, '#a84921', 0, glaze);
  const band = (r: number, h: number, width: number) =>
    k.add(torus(r, width, 56, 6), mul(T(0,h,0), RX(Math.PI/2)), '#db9240', 0, gilt);
  band(.076,.007,.002);
  k.add(lathe([[.096,.174],[.099,.181],[.099,.187],[.097,.191],[.093,.193],
    [.089,.191],[.087,.187],[.087,.161]],56), null, ['#bc6c38','#ffe9bb'],0,glaze);
  band(.098,.181,.0022);
  const rim = new THREE.Color('#99532b'), foam = new THREE.Color('#f4cd92'), drink = new THREE.Color();
  k.add(lathe([[.088,.176],[.083,.174],[.073,.173],[0,.173]],48), null,
    p => drink.copy(rim).lerp(foam,
      THREE.MathUtils.smoothstep(Math.hypot(p.x,p.z),.066,.087)), 0, SURF.liquid);
  const whip = cream();
  const surface = whip.attributes.position;
  for (let i = 0; i < 26; i++) {
    const row = 11 + (i * 13) % 21, col = (i * 19 + i * i) % pipingSides;
    const j = row * pipingSides + col;
    const flake = new THREE.OctahedronGeometry(.00085 + .00034 * (i % 4));
    k.add(flake, T(surface.getX(j), surface.getY(j), surface.getZ(j)), '#ae6129');
  }
  k.add(whip, null, ['#ffe9c5','#fffdf2'], 0, SURF.cream);

  const stick = mul(T(.052,.15,-.027), RY(-.14), RZ(-.44), RX(-.24));
  k.add(lathe([[.010,0],[.011,.143],[.01,.147],[.006,.147],[.005,.13],[0,.13]],16),
    stick, ['#5c2d19','#ab5a27'],0,SURF.wood);
  k.add(tube([[.009,0,.002],[.01,.07,.002],[.011,.145,.002]],.0017,5),
    stick,'#713719',0,SURF.wood);

  k.add(tube([[.112,.145,0],[.159,.163,0],[.205,.157,0],[.229,.125,0],
    [.223,.082,0],[.195,.053,0],[.158,.047,0],[.115,.061,0]],.016,12),
    null,['#46663d','#93ad60'],0,glaze);
  const root = T(.152,.173,.004);
  leaf(k, mul(root, RY(-.88), RZ(-.05)), .083, .029);
  leaf(k, mul(root, RY(.35), RZ(.13)), .064, .022);
  const curl: [number,number,number][] = [[.209,.139,-.004]];
  for(let i=0;i<=18;i++){
    const a = i * 7.6 / 18, r = .021 - .0009*i;
    curl.push([.244 - Math.cos(a)*r,.162 + Math.sin(a)*r,-.004]);
  }
  k.add(tube(curl,.0036,6), null, '#76914b',0,glaze);

  // Only the outer wall receives the painted face. Keep every other UV on black.
  const g = k.build(), pos = g.attributes.position, uv = new Float32Array(2 * pos.count);
  for (let i=0;i<shellCount;i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const front = z * Math.cos(.59) + x * Math.sin(.59);
    if (front > .02) {
      uv[i*2] = .5 + (x*Math.cos(.59) - z*Math.sin(.59)) / .19;
      uv[i*2+1] = pos.getY(i) / .19;
    } else uv[i*2] = x < 0 ? 0 : 1;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return g;
}

// The relief shader's green channel is used as a pigment mask.
export function jackMask() {
  const tex = ctex(256,256,ctx => {
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,256,256);
    ctx.strokeStyle = ctx.fillStyle = '#00ff00';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6;
    for (const x of [72,184]) {
      ctx.beginPath(); ctx.moveTo(x,63); ctx.lineTo(x+18,99); ctx.lineTo(x-18,99);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(74,133); ctx.bezierCurveTo(90,184,166,184,182,133); ctx.stroke();
  });
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
