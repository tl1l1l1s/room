import * as THREE from 'three';
import { Kit, lathe, mul, RX, RY, RZ, S, SURF, T, cyl, type M4 } from './kit';

const tau = 2 * Math.PI;
const candles: [number, number, string][] = [
  [-0.033, 0.008, '#67ac97'], [0, -0.038, '#e97585'], [0.033, 0.013, '#e9ae42']
];

type Ring = [radius: number, height: number, shade: number, weight?: number];
function form(profile: Ring[], steps: number, shape: (p: THREE.Vector3, angle: number, weight: number) => number) {
  const pos: number[] = [], shade: number[] = [], index: number[] = [];
  const v = new THREE.Vector3();
  profile.forEach(([r, y, dark, weight = 0], row) => {
    for (let j = 0; j < steps; j++) {
      const a = tau * j / steps;
      v.set(r * Math.sin(a), y, r * Math.cos(a));
      shade.push(dark + shape(v, a, weight));
      pos.push(v.x, v.y, v.z);
      if (!row) continue;
      const b = row * steps + j, c = row * steps + (j + 1) % steps;
      if (profile[row - 1][0]) index.push(b - steps, c - steps, b);
      if (r) index.push(c - steps, c, b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function rosette() {
  return form([[0, 0, .26], [.017, 0, .21], [.023, .007, .08], [.022, .014, 0],
    [.018, .021, 0], [.012, .028, 0], [.006, .035, 0], [.002, .04, 0], [0, .042, 0]],
    24, (v, a) => {
      const f = v.y / .042, groove = (.5 - .5 * Math.cos(6 * a)) ** 2;
      v.x *= 1 - .29 * groove;
      v.z *= 1 - .29 * groove;
      v.applyAxisAngle(up, 1.22 * f);
      v.x += .011 * f ** 3;
      return .22 * groove * (1 - f);
    });
}
const up = new THREE.Vector3(0, 1, 0);

const fruit: [number, number][] = [[0, 0], [.016, .001], [.022, .006], [.024, .014],
  [.023, .023], [.019, .032], [.014, .041], [.008, .048], [.004, .051], [0, .052]];
function berry(k: Kit, pose: M4) {
  k.add(lathe(fruit, 20), pose, ['#eb6752', '#bf1427'], 0, [.19, .48, 0]);
  for (const [row, count] of [[2, 9], [3, 9], [4, 8], [5, 7], [6, 5]]) {
    const [r, y] = fruit[row], [r2, y2] = fruit[row + 1];
    for (let i = 0; i < count; i++) {
      const a = (i + .5 * (row % 2)) * tau / count;
      k.add(new THREE.OctahedronGeometry(.00135), mul(pose, RY(a), T(0, (y + y2) / 2, (r + r2) / 2),
        RX(Math.atan2(r2 - r, y2 - y)), S(.74, 1.32, .66)), '#ffbc72');
    }
  }
}

function stripedWax(k: Kit, x: number, z: number, color: string) {
  const rows: Ring[] = Array.from({ length: 25 }, (_, i) => [.0075, .09 * i / 24, 0]);
  const g = form(rows, 20, v => {
    v.applyAxisAngle(up, v.y / .09 * tau * 1.65);
    return 0;
  });
  const wax = new THREE.Color(color), ivory = new THREE.Color('#fff7da');
  k.add(g, T(x, .084, z), p => {
    const a = Math.atan2(p.x, p.z) - p.y / .09 * tau * 1.65;
    return Math.cos(2 * a) > .4 ? ivory : wax;
  }, 0, SURF.wax);
}

export function birthdayCake(k: Kit): void {
  k.add(lathe([[0, 0], [.11, 0], [.116, .005], [.117, .012], [.117, .072], [.11, .079], [0, .079]], 64),
    null, ['#d88077', '#ffc3b4'], 0, SURF.cream);
  const cap = form([[.112, .068, .28, 1], [.118, .067, .14, 1], [.121, .069, .02, 1],
    [.122, .073, 0, .95], [.121, .078, 0, .31], [.118, .082, 0], [.111, .085, 0],
    [.09, .085, .22], [.065, .085, .16], [.048, .085, 0], [0, .085, 0]], 96, (v, a, w) => {
    v.y -= w * (.012 + .005 * Math.sin(5 * a)) * (.5 + .5 * Math.cos(12 * a)) ** 1.3;
    return 0;
  });
  k.add(cap, null, ['#ffdfbd', '#fffaf0'], 0, SURF.cream);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6 + .15;
    berry(k, mul(RY(a), T(0, .084, .083), RX(.2), S(.98, 1 + .045 * Math.cos(3 * a), .98)));
    k.add(rosette(), mul(RY(a + tau / 12), T(0, .084, .087)), ['#f3daba', '#fffdf6'], 0, SURF.cream);
  }
  for (let i = 0; i < 24; i++) {
    k.add(lathe([[0, 0], [.008, .001], [.01, .005], [.009, .011], [.005, .016], [0, .018]], 10),
      mul(RY(i * tau / 24), T(0, .002, .116), RZ(.32), S(1.88, 1, 1.05)),
      ['#ddb99e', '#fff5db'], 0, SURF.cream);
  }
  for (const [x, z, color] of candles) {
    stripedWax(k, x, z, color);
    k.add(lathe([[.0075, 0], [.006, .001], [.003, 0], [0, 0]], 16), T(x, .174, z), color, 0, SURF.wax);
    k.add(cyl(.0011, .0011, .011, 6), T(x, .174, z), '#593a34');
  }
}

export const candleTips = (): [number, number, number][] => candles.map(([x, z]) => [x, .186, z]);

export function birthdayFlames(): THREE.BufferGeometry {
  const k = new Kit();
  candles.forEach(([x, z], i) => {
    const g = form([[0, 0, 0], [.006, .003, 0], [.009, .009, 0], [.0092, .014, 0],
      [.007, .02, 0], [.004, .026, 0], [.0015, .032, 0], [0, .036, 0]], 12, v => {
      v.x += (i === 1 ? -.004 : .004) * (v.y / .036) ** 2;
      return 0;
    });
    k.add(g, T(x, .181, z), ['#fff089', '#ff510a'], 1);
  });
  return k.build();
}
