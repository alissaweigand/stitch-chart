/* ---------- the yarn balls on the shelves ---------- */
// Nothing here runs at load time; the shared helpers (extrasMesh and friends) are in room-extras.js.
// A ball is a core sphere painted with crossing bands of strands (colour and bump), a few real strands lying proud
// of it so the outline reads as wound, and sometimes a loose end. All the balls are one mesh with one material.

const YARN_W = 512, YARN_H = 320;               // the painted sheet: the ball's core above, a twisted ply strip below
// bands of parallel strands lying over each other, worked out on the sphere itself so nothing pinches at the poles
function yarnAtlas(phone){
  const s = phone ? 0.5 : 1, [c, g] = roomCanvas(YARN_W * s, YARN_H * s), img = g.createImageData(c.width, c.height), rnd = roomRand(33);
  const bands = Array.from({length: 26}, () => {
    const z = rnd() * 2 - 1, a = rnd() * 6.283, k = Math.sqrt(1 - z * z);
    return {n: [k * Math.cos(a), z, k * Math.sin(a)], half: 0.2 + rnd() * 0.16, off: (rnd() - 0.5) * 0.9, light: 0.86 + rnd() * 0.14};
  });
  const coreH = 256 * s;
  for(let j = 0; j < c.height; j++) for(let i = 0; i < c.width; i++){
    let v;
    if(j < coreH){
      const th = (j + 0.5) / coreH * Math.PI, ph = (i + 0.5) / c.width * 6.283;
      const d = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)];
      v = 120;
      for(let k = bands.length - 1; k >= 0; k--){
        const b = bands[k], off = d[0] * b.n[0] + d[1] * b.n[1] + d[2] * b.n[2] - b.off;
        if(Math.abs(off) < b.half){
          const strand = Math.abs(Math.sin(off * 46)), edge = Math.min(1, (b.half - Math.abs(off)) / 0.05);
          v = (112 + 138 * Math.sqrt(strand)) * b.light * (0.7 + 0.3 * edge);
          break;
        }
      }
    } else {
      const y = (j - coreH) / (64 * s), x = i / s;
      v = 150 + 100 * Math.abs(Math.sin((x / 11 + y * 2) * Math.PI));
    }
    v += (rnd() - 0.5) * 22;                                    // fibre fuzz
    const at = (j * c.width + i) * 4; img.data[at] = img.data[at + 1] = img.data[at + 2] = v; img.data[at + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function yarnUv(geo, strip, repeat = 1){
  const t = geo.attributes.uv;
  for(let i = 0; i < t.count; i++){
    const u = t.getX(i), v = t.getY(i);
    if(strip) t.setXY(i, u * repeat, (4 + v * 56) / YARN_H);     // the ply strip repeats along its length
    else t.setXY(i, u, (64 + v * 256) / YARN_H);
  }
  return geo;
}
const yarnTube = (THREE, points, r, steps, sides, repeat) => yarnUv(extrasTube(THREE, points, r, steps, sides), true, repeat);

// one ball: core, three groups of strands each laid over the last, in the main colour and a second one
function yarnBallParts(THREE, phone, [x, y, z], r, main, second, seed){
  const rnd = roomRand(seed), parts = [];
  const core = yarnUv(new THREE.SphereGeometry(r * 0.97, phone ? 12 : 16, phone ? 9 : 12), false);
  parts.push({geo: extrasPlace(THREE, core, x, y, z, {turn: [rnd() * 6, rnd() * 6, rnd() * 6]}), colour: main});
  const groups = phone ? [[2, 1], [2, 1.035]] : [[3, 1], [3, 1.035], [3, 1.07]];
  const tilt = [[0.35, 0.5], [1.5, -0.6], [-0.7, -0.1]];
  groups.forEach(([count, lift], g) => {
    const turn = new THREE.Euler(tilt[g][0] + rnd() * 0.5, rnd() * 1.2 - 0.6, tilt[g][1] + rnd() * 0.5);
    const shift = rnd() * 0.2 - 0.1;
    for(let k = 0; k < count; k++){
      const off = (shift + (k - (count - 1) / 2) * 0.17) * r, ring = Math.sqrt((r * lift) ** 2 - off * off) - r * 0.045;
      const geo = new THREE.TorusGeometry(ring, r * 0.075, 3, phone ? 20 : 26);
      geo.translate(0, 0, off); geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(turn));
      yarnUv(geo, true, Math.max(1, Math.round(ring / r * 1.4)));
      const shade = new THREE.Color(g === 1 ? second : main).multiplyScalar(k % 2 ? 1.1 : 0.95);
      parts.push({geo: extrasPlace(THREE, geo, x, y, z), colour: shade});
    }
  });
  return parts;
}
// the loose end: off the ball, along the shelf and over its edge
function yarnTail(THREE, phone, [x, y, z], r, y0, zFront, colour, side){
  const pts = [[x + side * r * 0.3, y - r * 0.5, z + r * 0.85], [x + side * r, y0 + 0.5, z + r * 0.9], [x + side * r * 1.9, y0 + 0.45, z + r * 0.4],
    [x + side * r * 2.1, y0 + 0.45, zFront - 1], [x + side * r * 1.5, y0 + 0.1, zFront + 2.2], [x + side * r * 1.7, y0 - 6, zFront + 3], [x + side * r * 1.35, y0 - 10, zFront + 3]];
  return {geo: yarnTube(THREE, pts, Math.max(0.3, r * 0.075), phone ? 20 : 40, phone ? 3 : 5, 4), colour};
}

const WOOL = {red: '#C0543B', coral: '#E58A66', gold: '#E0AA3E', oat: '#EADFC8', teal: '#3F8588', mist: '#A9CFC6', rose: '#CF7C88',
  sage: '#789A62', plum: '#85548C', blue: '#5F7FB8', cream: '#F3E8D0'};

// five small heaps of balls, each on its own shelf; `cuts` are the gaps the books leave for them
function extrasYarn(THREE, plan, phone, cuts){
  const heaps = [
    // side, bay counted from the mirror, shelf, balls as [dx, dy, radius, colour, second colour]
    [-1, 0, 4, [[-7, 0, 7, 'red', 'coral'], [7, 0, 6.6, 'gold', 'gold'], [0, 10.5, 6, 'oat', 'blue']]],
    [1, 0, 5, [[-6, 0, 6.6, 'teal', 'mist'], [7, 0, 6, 'rose', 'rose']]],
    [-1, 0, 2, [[-7, 0, 6, 'sage', 'cream'], [6, 0, 7, 'oat', 'oat']]],
    [-1, 1, 3, [[-7, 0, 7, 'gold', 'cream'], [7, 0, 6, 'plum', 'rose']]],
    [1, 0, 1, [[-7, 0, 6.5, 'oat', 'oat'], [7, 0, 6.8, 'blue', 'mist']]],
  ];
  const parts = [], balls = [], zFront = plan.zBack + SHELF_DEPTH;
  heaps.forEach(([side, i, k, list], group) => {
    const bays = roomBays(side > 0 ? plan.inner : -plan.wallHalf, side > 0 ? plan.wallHalf : -plan.inner);
    const [x0, x1] = bays[side > 0 ? Math.min(i, bays.length - 1) : Math.max(0, bays.length - 1 - i)];
    const s = Math.min(1, (x1 - x0 - 4) / 32), mid = (x0 + x1) / 2 - side * Math.min(4, (x1 - x0) / 2 - 16 * s);
    const y0 = roomShelfY(k);
    cuts.push({y: y0, x0: mid - 17 * s, x1: mid + 17 * s});
    list.forEach(([dx, dy, radius, main, second], n) => {
      const r = radius * s, x = mid + dx * s, y = y0 + dy * s + r, z = zFront - 9 + (n % 2) * 1.2;
      balls.push({x, y, z, r, group});
      parts.push(...yarnBallParts(THREE, phone, [x, y, z], r, WOOL[main], WOOL[second], 40 + group * 7 + n));
      if(n === 1 && group % 2 === 0) parts.push(yarnTail(THREE, phone, [x, y, z], r, y0, zFront, WOOL[main], 1));
    });
  });
  const map = roomTex(THREE, yarnAtlas(phone));
  // no sheen or glow, and a shade under full strength: brighter than this the wool glows against the books
  const mesh = extrasMesh(THREE, parts, new THREE.MeshStandardMaterial({map, bumpMap: map, bumpScale: 2.2, vertexColors: true, color: 0xd0d0d0, roughness: 0.95}));
  const group = new THREE.Group(); group.name = 'yarn'; group.add(mesh); group.userData.balls = balls;
  return group;
}
