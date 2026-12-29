import * as THREE from 'three';
import { HOOK_X } from './winGeom';
import { scene } from '../core/stage';
import type { RoomMesh } from './shared';
import { pieces, keep } from './split';
import { Kit, T, RX, RZ, S, mul, ball, box, lathe, rbox, torus, tube, SURF } from './season/kit';
import { clay, sampleLight } from './season/clay';

function stud(k: Kit, x: number, y: number, z: number, r: number) {
  k.add(ball(r, 16), mul(T(x, y, z), S(1, 1, .55)), ['#a15c28', '#ffdb8d'], 0, SURF.brass);
}

function rail(k: Kit) {
  const at = T(HOOK_X, 3.12, -3.977);
  k.add(rbox(.867, .112, .034, .016), T(HOOK_X, 3.117, -3.983), '#b58156', 0, SURF.wood);
  k.add(rbox(.86, .101, .046, .019), at, ['#d9a372', '#ffe0b1'], 0, SURF.wood);
  for (const sign of [-1, 1]) {
    stud(k, HOOK_X + .398 * sign, 3.12, -3.954, .008);
    k.add(box(.81, .002, .001), T(HOOK_X, 3.12 + sign * .028, -3.954), '#c99768', 0, SURF.wood);
  }
  for (const x of [HOOK_X - .33, HOOK_X, HOOK_X + .33]) {
    const pose = mul(T(x, 3.12, -3.956), RX(Math.PI / 2));
    k.add(lathe([[0,0],[.033,0],[.033,.006],[.028,.01],[0,.01]], 32), pose, '#e5b675', 0, SURF.brass);
    k.add(lathe([[0,.007],[.024,.007],[.017,.019],[.017,.069],[.021,.077],
      [.033,.083],[.037,.09],[.037,.102],[.034,.108],[.028,.112],[0,.114]], 32),
      pose, ['#a7663b', '#efbc87'], 0, SURF.wood);
    k.add(torus(.025, .0014, 32), T(x, 3.12, -3.844), '#c38c5d', 0, SURF.wood);
  }
}

/** 달력을 창 쪽으로 옮긴 칸 수. 한 칸은 벽에 구운 빛의 격자 간격이라 그림자도 같은 칸만큼 옮길 수 있다. 2칸부터는 창틀에 가린다 */
const CAL_STEPS = 1, WALL_GRID = 0.05, CAL_DX = -CAL_STEPS * WALL_GRID;

function calendar(k: Kit) {
  k.add(rbox(.272,.373,.012,.006), T(1.11,3.232,-3.993), '#af8061', 0, SURF.wood);
  k.add(rbox(.26,.345,.01,.004), T(1.11,3.224,-3.982), ['#f9e5ca','#fffaf0'], 0, SURF.card);
  k.add(rbox(.279,.032,.028,.009), T(1.11,3.399,-3.98), ['#d6a679','#ffe2b9'], 0, SURF.wood);
  for (const side of [-1,1]) {
    const x = 1.11 + side * .093;
    k.add(tube([[x,3.407,-3.984],[1.11,3.49,-3.984]],.0025), null, '#b58d6c');
    k.add(rbox(.019,.055,.006,.003), T(x,3.377,-3.964), ['#ad6e45','#da9a65'], 0, SURF.card);
    k.add(rbox(.019,.018,.014,.005), T(x,3.355,-3.97), '#b97a50', 0, SURF.card);
    stud(k,x,3.357,-3.963,.0048);
  }
  stud(k,1.11,3.49,-3.988,.012);
}

function notes(k: Kit) {
  const cards = [
    [1, 2.82, .08, '#f6d580', '#ffedaf', '#dd995e'],
    [1.17, 2.76, -.1, '#edab9a', '#ffd6c8', '#cf8272'],
    [1.07, 2.62, .04, '#97bd9e', '#d1e5be', '#73a693']
  ] as const;
  cards.forEach(([x,y,a,base,top,ink], i) => {
    const at = mul(T(x,y,-4), RZ(a));
    const sheet = new THREE.PlaneGeometry(.13, .13, 16, 16);
    const p = sheet.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) / .065, t = (.065 - p.getY(j)) / .13;
      const curl = t ** 4 * (.008 + .018 * Math.max(0, i === 1 ? -u : u) ** 3);
      p.setZ(j, .003 + curl);
      p.setY(j, p.getY(j) + curl * .23);
    }
    sheet.computeVertexNormals();
    k.add(sheet, at, [base, top], 0, [.02,.1,.2]);
    const tape = mul(at, T(0,.064,.004), RZ(i === 1 ? .14 : -.1));
    k.add(box(.063,.019,.0016), tape, '#fff3d7');
    for (let n = -3; n <= 3; n++) {
      k.add(box(.004,.019,.0004), mul(tape,T(n*.009,0,.0009)), ink);
    }
    if (i === 0) {
      for (let n = 0; n < 3; n++) {
        const row = mul(at, T(-.044,.028 - .023*n,.004));
        k.add(ball(.004), row, ink);
        k.add(box(n === 2 ? .045 : .07,.003,.001), mul(row,T(n === 2 ? .036 : .048,0,0)), ink);
      }
    }
  });
}

const plainXYZ = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) =>
  !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !a.normalized && a.itemSize === 3 ? a.array : null;

function shiftCalendarShadow() {
  if (!CAL_STEPS) return;
  const col = (v: number) => Math.round(v / WALL_GRID);
  scene.traverse(obj => {
    const g = (obj as RoomMesh).geometry;
    if (!g?.attributes.aL0) return;
    const pos = g.attributes.position;
    const at = new Map<string, number[]>(), P = plainXYZ(pos);
    for (let i=0; i<pos.count; i++) {
      if (P && Math.abs(P[3*i+2]+4)>.002) continue;
      const x = pos.getX(i), y = pos.getY(i);
      if (Math.abs(pos.getZ(i)+4)>.002 || x<.72 || x>1.48 || y<2.97 || y>3.68) continue;
      if (Math.abs(x/WALL_GRID-col(x))>.02 || Math.abs(y/WALL_GRID-col(y))>.02) continue;
      const key = col(x)+','+col(y);
      const list = at.get(key);
      if (list) list.push(i); else at.set(key, [i]);
    }
    // Left to right, so every column reads its right-hand neighbour before that one changes.
    const keys = [...at.keys()].sort((a,b) => parseInt(a) - parseInt(b));
    for (const key of keys) {
      const [cx, cy] = key.split(',').map(Number);
      if (cx*WALL_GRID < .78 || cx*WALL_GRID > 1.37) continue;
      const from = at.get((cx+CAL_STEPS)+','+cy)?.[0];
      if (from === undefined) continue;
      for (const name of ['aL0','aL1','aL2','aL3']) {
        const a = g.attributes[name] as THREE.BufferAttribute;
        for (const i of at.get(key)!) for (let c=0;c<a.itemSize;c++) a.setComponent(i,c,a.getComponent(from,c));
        a.needsUpdate = true;
      }
    }
  });
}

function clearNoteShadows() {
  scene.traverse(obj => {
    const g = (obj as RoomMesh).geometry;
    if (!g?.attributes.aL0) return;
    const pos = g.attributes.position;
    const wall: number[] = [], P = plainXYZ(pos);
    for (let i=0; i<pos.count; i++) {
      if (P && !(Math.abs(P[3*i+2]+4)<.002)) continue;
      if (Math.abs(pos.getZ(i)+4)<.002 && Math.abs(pos.getY(i)-2.72)<.32 &&
          Math.abs(pos.getX(i)-1.09)<.39) wall.push(i);
    }
    const left = wall.filter(i=>pos.getX(i)<.84);
    const right = wall.filter(i=>pos.getX(i)>1.34);
    if (!left.length || !right.length) return;
    for (const i of wall) {
      const x = pos.getX(i), y = pos.getY(i);
      if (x<.85 || x>1.33 || y<2.47 || y>2.96) continue;
      const nearest = (ids: number[], edge: number) => {
        const dist = (j: number) => (pos.getX(j)-edge)**2 + 5*(pos.getY(j)-y)**2;
        return ids.reduce((a,b)=>dist(a)<dist(b)?a:b);
      };
      const l=nearest(left,.84), r=nearest(right,1.34);
      const t=(x-pos.getX(l))/(pos.getX(r)-pos.getX(l));
      for (const key of ['aL0','aL1','aL2','aL3']) {
        const a=g.attributes[key] as THREE.BufferAttribute;
        for (let c=0;c<4;c++) a.setComponent(i,c,THREE.MathUtils.lerp(a.getComponent(l,c),a.getComponent(r,c),t));
      }
    }
  });
}

function pocket(k: Kit) {
  const cx = 1.11;
  stud(k,cx,2.89,-3.986,.013);
  for (const side of [-1,1]) {
    k.add(tube([[cx,2.89,-3.988],[cx+side*.093,2.718,-3.979]],.003), null, '#c59e70');
  }
  for (const [dx,y,z] of [[-.064,2.777,-3.947],[.004,2.817,-3.951],[.062,2.763,-3.941],[-.012,2.753,-3.926]]) {
    const x = cx+dx;
    k.add(tube([[cx+dx*.35,2.68,-3.962],[x,y,z]],.003),null,'#779166');
    for (const side of [-1,1]) {
      k.add(ball(1),mul(T(x-dx*.23+side*.016,y-.036,z-.005),RZ(-side*.87),S(.011,.034,.007)),
        ['#728c64','#b8c998'],0,SURF.leaf);
    }
    for(let j=0;j<7;j++) {
      const a=j*Math.PI*2/7;
      k.add(ball(1),mul(T(x,y,z),RZ(a),T(0,.016,0),S(.009,.016,.006)),['#ffe5c3','#fffdf3']);
    }
    k.add(ball(.011),T(x,y,z+.005),'#efb458');
  }
  k.add(rbox(.211,.119,.076,.029),T(cx,2.66,-3.96),['#bd795f','#f4b6a0'],0,SURF.card);
  k.add(rbox(.222,.032,.088,.012),T(cx,2.708,-3.955),['#e2a08d','#ffd4b3'],0,SURF.card);
  k.add(rbox(.066,.028,.005,.002),T(cx,2.652,-3.921),'#ffe2bb');
  for (const side of [-1,1]) stud(k,cx+side*.024,2.652,-3.918,.003);
}

export function prepWallDetails() {
  const world = scene.getObjectByName('g01_G_world') as RoomMesh;
  if (!world) return;
  const parts = pieces(world.geometry);
  const removed = new Set<typeof parts[number]>();
  function replace(name: string, count: number, x: number, y: number, radius: number,
    match: (v: THREE.Vector3) => boolean, draw: (k: Kit) => void) {
    const old = parts.filter(p => match(p.mid));
    if (old.length !== count) return;
    const k = new Kit(.08);
    draw(k);
    const lit = sampleLight(new THREE.Vector3(x,y,-3.98),radius,.07,'z');
    const mesh = new THREE.Mesh(k.build(), clay({lit, shade:[1.05,.45,.16]}));
    mesh.name = name;
    if (name === 'CalendarBinding' && page) {
      for (const part of [mesh, page]) {
        part.scale.set(1.25, 1.25, 1);
        part.position.set(-1.11 * .25 + CAL_DX, -3.25 * .25 + .026, 0);
      }
      shiftCalendarShadow();
    }
    scene.add(mesh);
    old.forEach(p => removed.add(p));
  }
  replace('OakHooks', 7, HOOK_X, 3.12, .42, p => Math.abs(p.y-3.12)<.002 &&
    Math.abs(p.x-HOOK_X)<.34 && [3.98,3.92,3.862].some(z => Math.abs(p.z+z)<.003), rail);
  const page = scene.getObjectByName('g15_G_world_calendar');
  if (page) replace('CalendarBinding', 8, 1.11 + CAL_DX, 3.32, .22, p => Math.abs(p.x-1.11)<.14 &&
    p.y>3.18 && p.y<3.55 && p.z>-4 && p.z< -3.94, calendar);
  // ?calendarBelow=notes|pocket|empty
  const below = new URLSearchParams(location.search).get('calendarBelow') ?? 'empty';
  const isNote = (p: THREE.Vector3) => Math.abs(p.x-1.08)<.1 &&
    p.y>2.6 && p.y<2.84 && Math.abs(p.z+3.996)<.002;
  const cards = parts.filter(p => isNote(p.mid));
  if (cards.length === 3 && (below === 'pocket' || below === 'empty')) {
    clearNoteShadows();
    if (below === 'empty') cards.forEach(p => removed.add(p));
    else replace('FlowerPocket', 3, 1.08, 2.73, .16, isNote, pocket);
  } else replace('PaperNotes', 3, 1.08, 2.73, .16, isNote, notes);
  if (removed.size) keep(world, parts.filter(p => !removed.has(p)));
}
