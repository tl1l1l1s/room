import * as THREE from 'three';
import { Kit, lathe, mul, RX, RZ, T, type Surf } from './season/kit';

// Same local pivots as the lamp groups in room.glb. All dimensions in room units.
const rose = '#efa898', gold = '#e5a858', dark = '#a8733b';
const metal: Surf = [1, .58, 0], enamel: Surf = [.45, .4, 0];

function stand(k: Kit) {
  k.add(lathe([[0,0],[.198,0],[.219,.004],[.223,.012],[.222,.019],[.212,.023],[0,.023]], 32),
    null, ['#825441', '#c08b5b'], 0, metal);
  k.add(lathe([[.207,.016],[.224,.021],[.226,.029],[.222,.042],[.207,.056],
    [.18,.065],[.134,.07],[.068,.073],[0,.073]], 36), null, ['#ce8174','#ffbdac'], 0, enamel);
  k.add(lathe([[.057,.071],[.058,.078],[.054,.083],[.036,.087],[.031,.099],[.031,.146]], 16),
    null, gold, 0, metal);
  k.add(lathe([[.027,0],[.028,.01],[.025,.014],[.019,.014],[.019,.01]], 16),
    mul(T(-.103,.064,.082), RZ(.07)), dark, 0, metal);
  k.add(lathe([[.019,0],[.019,.014],[.016,.018],[0,.018]], 16),
    mul(T(-.103,.068,.082), RZ(.07)), '#fae4c1', 0, enamel);

  const pivots = [[0,.13],[.22,.66],[-.3,.98]];
  pivots.forEach(([x,y], i) => {
    const pose = mul(T(x,y,0), RX(Math.PI / 2));
    k.add(lathe([[0,-.034],[.044,-.034],[.053,-.028],[.055,-.019],[.055,.02],
      [.052,.028],[.045,.033],[0,.033]], 20), pose, rose, 0, enamel);
    for (const sign of [1,-1]) {
      k.add(lathe([[.038,0],[.04,.005],[.036,.01],[.029,.012],[.028,.009],[.023,.009],
        [.022,.013],[.017,.017],[0,.018]], 16),
        mul(T(x,y,sign*.031), RX(sign*Math.PI/2)), [dark,'#edb968'], 0, metal);
    }
    if (!i) return;
    const [x0,y0] = pivots[i-1], len = Math.hypot(x-x0,y-y0);
    const arm = mul(T(x0,y0,0), RZ(-Math.atan2(x-x0,y-y0)));
    k.add(lathe([[.023,.048],[.024,.091],[.023,len-.09],[.023,len-.045]], 16), arm, rose, 0, enamel);
    for (const end of [false,true]) {
      k.add(lathe([[.029,.042],[.029,.061],[.026,.066],[.026,.09],[.024,.094]], 16),
        end ? mul(arm, T(0,len,0), RZ(Math.PI)) : arm, gold, 0, metal);
    }
  });
}

function shade(k: Kit) {
  const profile = [ // radius, y, pleat depth, edge wave, tint, transmission
    [.096, .004, .002, 0, '#bd715b', .03],
    [.101,-.012, .005, 0, '#d2836e', .12],
    [.106,-.022, .006, 0, '#eca189', .21],
    [.163,-.132, .010, .002, '#f2aa99', .55],
    [.229,-.246, .013, .006, '#ffbfaa', .86],
    [.235,-.256, .013, .006, '#ffc5ad', .91],
    [.238,-.258, .013, .006, '#ffe3b9', .92],
    [.242,-.269, .013, .006, '#ffeac9', .99],
    [.239,-.272, .013, .006, '#ffe0bc', 1],
    [.232,-.270, .013, .006, '#f7c598', .93],
    [.228,-.26, .013, .006, '#ffedce', 1.25],
    [.16,-.132, .009, .002, '#ffe3bf', 1.62],
    [.089, .004, .002, 0, '#f4c198', .95]
  ] as const;
  const p: number[] = [], ix: number[] = [], color: number[] = [], glow: number[] = [];
  const n = 24 * 4, rows = profile.length;
  const tints = profile.map(row => new THREE.Color(row[4])), c = new THREE.Color();
  for (let i=0;i<n;i++) {
    const a = i * Math.PI * 2 / n, fold = .5 + .5*Math.cos(24*a);
    profile.forEach(([radius,y,depth,wave,,light], j) => {
      const r = radius + depth*(fold-.5);
      p.push(Math.sin(a)*r, y - wave*fold, Math.cos(a)*r);
      c.copy(tints[j]).multiplyScalar(.73 + .27*fold);
      color.push(c.r,c.g,c.b);
      glow.push(light*(.76+.24*fold));
      const lo=i*rows, hi=((i+1)%n)*rows, next=(j+1)%rows;
      ix.push(lo+j,lo+next,hi+j,hi+j,lo+next,hi+next);
    });
  }
  const fabric = new THREE.BufferGeometry();
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
  fabric.setIndex(ix);
  k.add(fabric,null,'#ffffff');
  k.add(lathe([[.068,-.032],[.106,-.012],[.107,-.004],[.101,.002],[.084,.01],
    [.063,.021],[.042,.027],[0,.028]], 32), null, [dark,'#efb964'], 0, metal);
  k.add(lathe([[.049,-.115],[.049,-.061],[.069,-.042],[.073,-.024],[.089,-.012]],24),
    null,'#c28a58',0,metal);
  return {color, glow};
}

// Average the squared (linear light) coefficients of the source mesh,
// excluding very bright glints near the bulb.
export function deskLampGeometry(source: THREE.BufferGeometry, head: boolean) {
  const kit = new Kit(0);
  const silk = head ? shade(kit) : undefined;
  if (!head) stand(kit);
  const g = kit.build(!!silk), col = g.attributes.aCol, n = col.count;
  if (silk) {
    col.array.set(silk.color);
    g.attributes.aGlow.array.set(silk.glow);
  }
  const alb = new Float32Array(n*4);
  for (let i=0;i<n;i++) {
    for (let j=0;j<3;j++) alb[i*4+j] = Math.sqrt(col.getComponent(i,j));
    alb[i*4+3] = g.attributes.aGlow.getX(i);
  }
  g.setAttribute('aAlb',new THREE.BufferAttribute(alb,4));
  g.deleteAttribute('aCol'); g.deleteAttribute('aGlow');
  for (let layer=0;layer<4;layer++) {
    const src = source.attributes['aL'+layer], data = new Float32Array(n*4);
    const values = new Float64Array(src.count);
    const mean = [0,1,2,3].map(c => {
      for (let i=0;i<src.count;i++) values[i] = src.getComponent(i,c)**2;
      values.sort();
      const lo = Math.floor(values.length*.18), hi = Math.ceil(values.length*.88);
      let sum = 0;
      for (let i=lo;i<hi;i++) sum += values[i];
      return Math.sqrt(sum/(hi-lo));
    });
    for (let i=0;i<n;i++) data.set(mean,i*4);
    g.setAttribute('aL'+layer,new THREE.BufferAttribute(data,4));
  }
  return g;
}
