/* ---------- the plush cat on the right bookcase ---------- */
// Nothing here runs at load time; the shared helpers (extrasMesh and friends) are in room-extras.js.
// Our own design: a cream loaf asleep with closed smiling eyes, three forehead stripes, one dark side, its tail
// round the front, a teal knitted blanket and a mustard scarf. One mesh, one material, one painted sheet: patches,
// seams, blush, face and blanket are painted, so they cost no triangles; only what changes the outline is shaped.

const CAT_CREAM = [240, 232, 216], CAT_INK = [66, 60, 66], CAT_PINK = [226, 138, 130], CAT_THREAD = [84, 58, 52];
// rects on the 1024 x 512 sheet
const CAT_RECT = {head: [0, 0, 512, 320], body: [512, 0, 512, 320],
  cream: [2, 330, 124, 124], ink: [130, 330, 124, 124], pink: [258, 330, 124, 124], knit: [386, 330, 124, 124], tail: [514, 330, 124, 124]};

const catDir = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const catClamp = t => Math.max(0, Math.min(1, t));
const catMix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * catClamp(t));
// a wobble so patch edges look like pile, not a decal
const catWobble = d => 0.009 * Math.sin(d[0] * 23 + d[1] * 17) + 0.007 * Math.sin(d[1] * 41 - d[2] * 29);
// inside a round patch of angular radius r around c: 0..1 with a soft edge
function catSpot(d, c, r){
  const e = catDir(c), near = Math.acos(Math.max(-1, Math.min(1, d[0] * e[0] + d[1] * e[1] + d[2] * e[2])));
  return catClamp((r - near + catWobble(d)) / 0.025 + 0.5);
}
// is (x, y) on a run of stitches along a polyline
function catStitch(x, y, pts, width, dash){
  let run = 0;
  for(let i = 1; i < pts.length; i++){
    const [ax, ay] = pts[i - 1], vx = pts[i][0] - ax, vy = pts[i][1] - ay, len = Math.hypot(vx, vy);
    const t = catClamp(((x - ax) * vx + (y - ay) * vy) / (len * len));
    if(Math.hypot(x - ax - t * vx, y - ay - t * vy) < width && ((run + t * len) / dash) % 1 < 0.78) return true;
    run += len;
  }
  return false;
}
// a seam: a shaded crease with little pale thread crossing it
function catSeam(col, off, along){
  if(Math.abs(off) < 0.014) return catMix(col, [90, 70, 62], 0.42);
  if(Math.abs(off) < 0.045){
    col = catMix(col, [90, 70, 62], 0.1 * (1 - Math.abs(off) / 0.045));
    if((along * 16) % 1 < 0.3) col = catMix(col, [150, 120, 100], 0.45);
  }
  return col;
}

// ----- what colour each direction of the head and body is -----
function catHeadColour(d){
  const [x, y, z] = d;
  let col = catMix(CAT_CREAM, CAT_INK, catSpot(d, [0.72, 0.62, -0.25], 0.82));       // one dark side
  for(const [cx, w, low] of [[-0.45, 0.05, 0.56], [-0.22, 0.062, 0.44], [0.02, 0.048, 0.6]]){
    const off = x - cx - (y - 0.7) * cx * 0.5;
    if(y > low && z > -0.75) col = catMix(col, CAT_INK, Math.min(1, (y - low) / 0.14) * catClamp((w - Math.abs(off) + catWobble(d)) / 0.02));
  }
  if(z > 0.2){
    for(const s of [-1, 1]){
      const cx = s * 0.36;   // a closed, smiling eye
      if(catStitch(x, y, [[cx - 0.14, -0.06], [cx - 0.08, 0.015], [cx, 0.04], [cx + 0.08, 0.015], [cx + 0.14, -0.06]], 0.028, 9)) return CAT_THREAD;
      col = catMix(col, CAT_PINK, 0.85 * Math.max(0, 1 - Math.hypot((x - s * 0.6) / 0.19, (y + 0.26) / 0.12) ** 2.2));   // blush
      for(const [y0, y1] of [[-0.14, -0.08], [-0.24, -0.23], [-0.34, -0.38]])
        if(catStitch(x, y, [[s * 0.63, y0], [s * 0.93, y1]], 0.014, 0.16)) col = CAT_THREAD;
    }
    // a stitched nose (satin triangle) and a small stitched mouth
    const ny = -0.18, m = ny - 0.11;
    if(y < ny + 0.035 && y > ny - 0.045 && Math.abs(x) < 0.085 - (ny + 0.035 - y) * 0.95) return catMix([196, 92, 92], [150, 62, 66], ((x + y) * 45 % 1 + 1) % 1);
    for(const s of [-1, 1]) if(catStitch(x, y, [[0, ny - 0.05], [0, m], [s * 0.055, m - 0.04], [s * 0.12, m - 0.02]], 0.015, 0.2)) return CAT_THREAD;
  }
  if(y > -0.1 && z < 0) col = catSeam(col, x, y);
  return col;
}
function catBodyColour(d){
  const [x, y, z] = d;
  let col = CAT_CREAM;
  for(const cx of [-0.55, -0.2, 0.15, 0.5]){
    const off = x - cx + 0.06 * Math.sin(y * 9);
    if(y > 0.05 && z < 0.55) col = catMix(col, CAT_INK, Math.min(1, (y - 0.05) / 0.2) * catClamp((0.085 - Math.abs(off) + catWobble(d)) / 0.025));
  }
  col = catMix(col, CAT_INK, catSpot(d, [0.85, -0.05, -0.5], 0.6));
  if(Math.abs(y + 0.2) < 0.06) col = catSeam(col, y + 0.2, Math.atan2(z, x) / 3);
  // a little knitted blanket over the back: garter ridges, two cream stripes, a shaded hem
  const ax = x - 0.3 + 0.05 * y, hem = -0.12 + 0.03 * Math.sin(z * 14);
  if(Math.abs(ax) < 0.42 && y > hem){
    const stripe = Math.abs(Math.abs(ax) - 0.27) < 0.045, edge = y - hem < 0.07 || 0.42 - Math.abs(ax) < 0.035;
    const ridge = 0.8 + 0.3 * Math.abs(Math.sin((y * 0.8 + z) * 30)) + 0.07 * Math.sin(x * 110);
    col = (stripe ? [237, 226, 198] : [61, 127, 128]).map(v => v * ridge * (edge ? 0.72 : 1));
  }
  return col;
}

// ----- the painted sheet -----
function catAtlas(phone){
  const s = phone ? 0.5 : 1, [c, g] = roomCanvas(1024 * s, 512 * s), img = g.createImageData(c.width, c.height), rnd = roomRand(404);
  const fill = (name, colourAt) => {
    const [x0, y0, w, h] = CAT_RECT[name].map(v => Math.round(v * s));
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++){
      const col = colourAt((i + 0.5) / w, 1 - (j + 0.5) / h), at = ((y0 + j) * c.width + x0 + i) * 4;
      // short pile: single light and dark tips; dark fur is heathered more
      const r = rnd(), k = col[0] + col[1] + col[2] < 330 ? (r < 0.16 ? 1.45 : r < 0.3 ? 0.78 : 0.95 + rnd() * 0.12) : 0.95 + rnd() * 0.08;
      img.data[at] = col[0] * k; img.data[at + 1] = col[1] * k; img.data[at + 2] = col[2] * k; img.data[at + 3] = 255;
    }
  };
  // the same directions a sphere's corners point, so what is painted lands where it was drawn
  const onSphere = paint => (u, v) => {
    const th = (1 - v) * Math.PI, ph = u * Math.PI * 2;
    return paint([-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]);
  };
  fill('head', onSphere(catHeadColour)); fill('body', onSphere(catBodyColour));
  fill('cream', () => CAT_CREAM); fill('ink', () => CAT_INK); fill('pink', () => [214, 142, 134]);
  g.putImageData(img, 0, 0);
  const draw = (name, f) => {
    const [x, y, w, h] = CAT_RECT[name].map(v => v * s);
    g.save(); g.translate(x, y); g.scale(w / 100, h / 100); g.beginPath(); g.rect(-2, -2, 104, 104); g.clip(); f(); g.restore();
  };
  draw('knit', () => {   // the scarf: mustard rib with cream stripes; u runs along it
    g.fillStyle = '#C98F2C'; g.fillRect(-2, -2, 104, 104);
    for(let x = 0; x < 100; x += 3.2){ g.fillStyle = 'rgba(90,50,5,.38)'; g.fillRect(x, -2, 1.3, 104); g.fillStyle = 'rgba(255,225,150,.3)'; g.fillRect(x + 1.6, -2, 1, 104); }
    g.fillStyle = 'rgba(245,234,205,.9)'; for(let x = 10; x < 100; x += 33) g.fillRect(x, -2, 5, 104);
  });
  draw('tail', () => {   // rings from root to tip
    for(let i = 0; i < 9; i++){ g.fillStyle = i > 6 || i % 2 === 0 ? '#48424A' : '#EDE4D4'; g.fillRect(i * 100 / 9, -2, 100 / 9 + 0.5, 104); }
    for(let i = 0; i < 700; i++){ g.fillStyle = rnd() < 0.5 ? 'rgba(255,245,230,.18)' : 'rgba(30,20,20,.2)'; g.fillRect(rnd() * 100, rnd() * 100, 2.5, 1); }
  });
  return c;
}
function catPile(){
  const [c, g] = roomCanvas(128, 128), rnd = roomRand(405);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  for(let i = 0; i < 2600; i++){ const v = rnd() < 0.5 ? 60 : 200; g.fillStyle = `rgba(${v},${v},${v},.6)`; g.fillRect(rnd() * 128, rnd() * 128, 1.5, 2.5); }
  return c;
}

// ----- the shapes -----
// moves a shape's own 0..1 uv into its rect on the sheet
function catUv(geo, name){
  const [x, y, w, h] = CAT_RECT[name], t = geo.attributes.uv;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for(let i = 0; i < t.count; i++){ lo = [Math.min(lo[0], t.getX(i)), Math.min(lo[1], t.getY(i))]; hi = [Math.max(hi[0], t.getX(i)), Math.max(hi[1], t.getY(i))]; }
  for(let i = 0; i < t.count; i++){
    const u = (t.getX(i) - lo[0]) / (hi[0] - lo[0]), v = (t.getY(i) - lo[1]) / (hi[1] - lo[1]);
    t.setXY(i, (x + u * w) / 1024, 1 - (y + (1 - v) * h) / 512);
  }
  return geo;
}
// reshapes a unit sphere, then sizes and places it; normals are recomputed with the seam welded
function catBlob(THREE, [sx, sy, sz], [cx, cy, cz], name, segW, segH, shape){
  const geo = new THREE.SphereGeometry(1, segW, segH), p = geo.attributes.position;
  for(let i = 0; i < p.count; i++){
    let v = [p.getX(i), p.getY(i), p.getZ(i)];
    if(shape) v = shape(v);
    p.setXYZ(i, v[0] * sx, v[1] * sy, v[2] * sz);
  }
  geo.computeVertexNormals();
  const n = geo.attributes.normal, w = segW + 1;
  for(let j = 0; j <= segH; j++){
    const a = j * w, b = a + segW, m = [0, 1, 2].map(k => n.array[a * 3 + k] + n.array[b * 3 + k]), l = Math.hypot(...m) || 1;
    for(const i of [a, b]) n.setXYZ(i, m[0] / l, m[1] / l, m[2] / l);
  }
  for(let i = 0; i < w; i++) for(const [row, up] of [[0, 1], [segH, -1]]) n.setXYZ(row * w + i, 0, up, 0);
  geo.translate(cx, cy, cz);
  return catUv(geo, name);
}
const catHeadShape = ([x, y, z]) => {   // wide cheeks
  const cheek = 1 + 0.16 * Math.exp(-(((y + 0.35) / 0.3) ** 2));
  return [x * cheek, y * (y < -0.6 ? 0.92 : 1), z * (z > 0 ? 0.93 : 1) * (1 + (cheek - 1) * 0.4)];
};
const catSagShape = ([x, y, z]) => {   // settled on its flat underside
  const wide = 1 + 0.2 * Math.max(0, -y) - 0.1 * Math.max(0, y);
  return [x * wide, y < -0.62 ? -0.62 + (y + 0.62) * 0.2 : y, z * wide];
};
// a soft rounded ear
function catEar(THREE, name, h, w, seg){
  const geo = new THREE.LatheGeometry([[w, 0], [w * 0.96, h * 0.3], [w * 0.74, h * 0.64], [w * 0.45, h * 0.88], [w * 0.2, h * 0.98], [0.001, h]].map(p => new THREE.Vector2(...p)), seg);
  geo.rotateY(Math.PI);
  return catUv(geo, name);
}
// a tube that thins from r0 to r1
function catLimb(THREE, points, r0, r1, name, steps, sides, closed = false){
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  const geo = new THREE.TubeGeometry(curve, steps, 1, sides, closed), p = geo.attributes.position, at = new THREE.Vector3();
  for(let j = 0; j <= steps; j++){
    curve.getPointAt(j / steps, at); const r = r0 + (r1 - r0) * j / steps;
    for(let i = 0; i <= sides; i++){ const k = j * (sides + 1) + i; p.setXYZ(k, at.x + (p.getX(k) - at.x) * r, at.y + (p.getY(k) - at.y) * r, at.z + (p.getZ(k) - at.z) * r); }
  }
  return catUv(geo, name);
}
// the scarf's loose end: a flat knitted strip, `half` wide each way, lying along the points
function catStrip(THREE, points, half, thick, steps, sides){
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.CylinderGeometry(1, 1, 1, sides, steps), p = geo.attributes.position, n = geo.attributes.normal;
  const at = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), out = new THREE.Vector3(), v = new THREE.Vector3();
  for(let i = 0; i < p.count; i++){
    const t = 0.5 - p.getY(i), x = p.getX(i), z = p.getZ(i);
    curve.getPointAt(t, at); curve.getTangentAt(t, along);
    across.set(1, 0, 0).addScaledVector(along, -along.x).normalize(); out.crossVectors(along, across);
    v.copy(at).addScaledVector(across, x * half).addScaledVector(out, z * thick);
    p.setXYZ(i, v.x, v.y, v.z);
    v.set(0, 0, 0).addScaledVector(across, n.getX(i) / half).addScaledVector(out, n.getZ(i) / thick).addScaledVector(along, -n.getY(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return catUv(geo, 'knit');
}

// The cat's shapes and painted sheets, kept between rooms: making them is most of the work of a cat. These are
// never drawn themselves (each room gets copies), so nothing here sits on the graphics card.
const catKept = new Map();
function catMake(THREE, phone){
  const parts = [], n = v => Math.max(5, Math.round(v * (phone ? 0.6 : 1)));
  const add = (geo, x = 0, y = 0, z = 0, o) => parts.push({geo: extrasPlace(THREE, geo, x, y, z, o), colour: '#FFFFFF'});
  const ball = (name, size, at, w = 12, h = 8, shape) => add(catBlob(THREE, size, [0, 0, 0], name, n(w), n(h), shape), ...at);

  // the head, low and to one side, resting against the loaf
  const R = [8.4, 6.8, 6.6], H = [-2.6, 11.6, 3.6];
  ball('head', R, H, 34, 25, catHeadShape);
  // the point of the head's surface in a given direction, pushed out a little
  const surf = (d, out) => { const u = catDir(d), v = catHeadShape(u); return [0, 1, 2].map(k => H[k] + v[k] * R[k] + u[k] * out); };
  for(const s of [-1, 1]){
    const lean = -s * 0.52, base = surf([s * 0.54, 0.8, 0.02], -1.1);
    add(catEar(THREE, s < 0 ? 'cream' : 'ink', 4.6, 3.2, n(14)), ...base, {turn: [0, 0, lean], scale: [1, 1, 0.55]});
    add(catEar(THREE, 'pink', 3, 1.8, n(10)), base[0] - Math.sin(lean) * 0.5, base[1] + 0.9, base[2] + 1.5, {turn: [0, 0, lean], scale: [1, 1, 0.3]});
  }
  // the scarf: wound once under the chin, higher at the back, one end trailing over a paw with a fringe
  const loop = Array.from({length: 12}, (_, i) => {
    const a = i / 12 * Math.PI * 2, y = -0.77 + 0.19 * (1 - Math.cos(a)), k = Math.sqrt(1 - y * y);
    return surf([Math.sin(a) * k, y, Math.cos(a) * k], 0.6);
  });
  add(catLimb(THREE, loop, 1.35, 1.35, 'knit', n(40), n(8), true));
  const end = [[0, 6.6, 9], [0.6, 5.3, 10.4], [0.9, 3.8, 11], [1.1, 1.5, 11.2]];
  add(catStrip(THREE, end, 1.55, 0.5, n(8), n(10)));
  for(let i = -1.5; i <= 1.5; i++) add(catUv(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 4), 'knit'), 1.1 + i * 0.75, 0.9, 11.2);
  // tip the whole head a touch on its neck
  const neck = new THREE.Matrix4().makeTranslation(H[0], H[1] - 4, H[2]).multiply(new THREE.Matrix4().makeRotationZ(0.06)).multiply(new THREE.Matrix4().makeTranslation(-H[0], 4 - H[1], -H[2]));
  for(const p of parts) p.geo.applyMatrix4(neck);

  ball('body', [11.6, 7.8, 8], [1.4, 4.9, -1.6], 30, 20, catSagShape);
  for(const s of [-1, 1]) ball('cream', [2.5, 1.7, 2.6], [H[0] + s * 2.7, 1.6, 7]);
  add(catLimb(THREE, [[11.2, 3, -2], [12, 1.8, 3.5], [8.5, 1.7, 7.2], [3.5, 1.7, 8.4], [1.2, 2.3, 8.8]], 2.1, 1.7, 'tail', n(26), n(9)));
  ball('ink', [1.72, 1.72, 1.72], [1.2, 2.3, 8.8], 10, 8);

  return {geo: extrasMesh(THREE, parts, null).geometry, atlas: catAtlas(phone), pile: catPile()};
}
function extrasCat(THREE, plan, phone, cuts){
  if(!catKept.has(phone)) catKept.set(phone, catMake(THREE, phone));
  const kept = catKept.get(phone), map = roomTex(THREE, kept.atlas), pile = roomTex(THREE, kept.pile, 12, 6);
  pile.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(kept.geo.clone(), new THREE.MeshPhysicalMaterial({vertexColors: true, map, bumpMap: pile, bumpScale: 0.7, roughness: 1,
    side: THREE.DoubleSide, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color('#B8A28C'),
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.07}));
  mesh.receiveShadow = true;
  const group = new THREE.Group(); group.name = 'cat'; group.add(mesh);
  const bays = roomBays(plan.inner, plan.wallHalf), [x0, x1] = bays[0];
  const x = Math.min((x0 + x1) / 2, plan.inner + 24), y = roomShelfY(4);
  cuts.push({y, x0: x - 17, x1: x + 17});
  group.position.set(x, y, plan.zBack + SHELF_DEPTH - 9); group.rotation.y = -0.2; group.scale.setScalar(1.14);
  return group;
}
