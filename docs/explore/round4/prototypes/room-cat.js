/* ---------- round 4 prototype: three original plush cats ---------- */
// One mesh, one material, one texture atlas. Patches, seams, blush and stitched features are painted on the atlas,
// so they cost no triangles; only the parts that change the outline are geometry.

const CAT_CREAM = [240, 232, 216], CAT_INK = [66, 60, 66], CAT_GINGER = [203, 132, 72], CAT_PINK = [226, 138, 130], CAT_THREAD = [84, 58, 52];

// atlas rects in canvas pixels of a 1024 x 512 sheet
const CAT_RECT = {head: [0, 0, 512, 320], body: [512, 0, 512, 320]};
['cream', 'ink', 'ginger', 'pink', 'eye', 'knit', 'tail', 'extra'].forEach((n, i) => { CAT_RECT[n] = [i * 128 + 2, 330, 124, 124]; });

const catDir = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const catNear = (d, c) => Math.acos(Math.max(-1, Math.min(1, d[0] * c[0] + d[1] * c[1] + d[2] * c[2])));
const catMix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
// a wobble so patch edges look like pile, not a decal
const catWobble = d => 0.009 * Math.sin(d[0] * 23 + d[1] * 17) + 0.007 * Math.sin(d[1] * 41 - d[2] * 29);
// inside a round patch of angular radius r around c: 0..1 with a soft edge
const catSpot = (d, c, r) => Math.max(0, Math.min(1, (r - catNear(d, catDir(c)) + catWobble(d)) / 0.025 + 0.5));
// distance to a segment on the face (x, y of the direction), with how far along it
function catSeg(x, y, [ax, ay], [bx, by]){
  const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return [Math.hypot(x - ax - t * vx, y - ay - t * vy), t * Math.hypot(vx, vy)];
}
// a run of stitches along a polyline
function catStitch(x, y, pts, width, dash = 0.07){
  let run = 0;
  for(let i = 1; i < pts.length; i++){
    const [dist, along] = catSeg(x, y, pts[i - 1], pts[i]);
    if(dist < width && ((run + along) / dash) % 1 < 0.78) return true;
    run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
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
const catBlush = (col, x, y, cx, cy) => catMix(col, CAT_PINK, 0.85 * Math.max(0, 1 - Math.hypot((x - cx) / 0.19, (y - cy) / 0.12) ** 2.2));
function catMuzzle(col, x, y, {ny = -0.22} = {}){
  // a stitched nose (satin triangle) and a small stitched mouth
  const nw = 0.085 - (ny + 0.035 - y) * 0.95;
  if(y < ny + 0.035 && y > ny - 0.045 && Math.abs(x) < nw) return catMix([196, 92, 92], [150, 62, 66], ((x + y) * 45 % 1 + 1) % 1);
  const m = ny - 0.11;
  if(catStitch(x, y, [[0, ny - 0.05], [0, m], [-0.055, m - 0.04], [-0.12, m - 0.02]], 0.015, 0.2)) return CAT_THREAD;
  if(catStitch(x, y, [[0, m], [0.055, m - 0.04], [0.12, m - 0.02]], 0.015, 0.2)) return CAT_THREAD;
  return col;
}
function catWhiskers(col, x, y, side, thread){
  for(const [y0, y1] of [[-0.14, -0.08], [-0.24, -0.23], [-0.34, -0.38]])
    if(catStitch(x, y, [[side * 0.63, y0], [side * 0.93, y1]], 0.014, 0.16)) return thread;
  return col;
}

// ----- the three designs: what colour each direction of the head and body is -----
const CAT_DESIGNS = {
  // A: a cap slipped to one side over one eye and ear, a ginger ear and paw, mustard scarf
  'cat-A': {
    head(d){
      const [x, y, z] = d;
      let col = CAT_CREAM;
      col = catMix(col, CAT_INK, catSpot(d, [-0.74, 0.55, 0.36], 1.13));
      col = catMix(col, CAT_INK, catSpot(d, [-0.1, 0.75, -0.65], 0.72));       // the cap runs on round the back
      col = catMix(col, CAT_GINGER, catSpot(d, [0.66, 0.72, -0.05], 0.44));    // freckle patch under the ginger ear
      if(y > 0.22 && z > -0.5) col = catSeam(col, x - 0.16 - 0.05 * Math.sin(y * 4), y);
      if(z > 0.2){
        col = catBlush(col, x, y, -0.62, -0.3); col = catBlush(col, x, y, 0.62, -0.3);
        col = catMuzzle(col, x, y);
        col = catWhiskers(col, x, y, -1, [226, 216, 200]); col = catWhiskers(col, x, y, 1, CAT_THREAD);
      }
      return col;
    },
    body(d){
      const [x, y, z] = d;
      let col = CAT_CREAM;
      col = catMix(col, CAT_INK, catSpot(d, [-0.9, 0.2, -0.3], 0.85));
      // a ginger patch sewn on the back
      const u = (x - 0.3) * 0.92 + (y + 0.02) * 0.4, v = -(x - 0.3) * 0.4 + (y + 0.02) * 0.92, q = Math.max(Math.abs(u), Math.abs(v));
      if(z < 0 && q < 0.34){ col = CAT_GINGER; if(q > 0.25 && q < 0.29 && ((u + v) * 14 % 1 + 1) % 1 < 0.6) col = CAT_CREAM; }
      if(z > 0.3) col = catSeam(col, x, y);
      return col;
    },
    ears: ['ink', 'ginger'], eyes: 'glass', paws: ['ink', 'cream'], feet: ['cream', 'ginger'],
  },
  // B: a loaf with closed, smiling eyes; three forehead stripes, one dark ear, a knitted blanket on its back
  'cat-B': {
    head(d){
      const [x, y, z] = d;
      let col = CAT_CREAM;
      col = catMix(col, CAT_INK, catSpot(d, [0.72, 0.62, -0.25], 0.82));       // one dark side
      for(const [cx, w, low] of [[-0.45, 0.05, 0.56], [-0.22, 0.062, 0.44], [0.02, 0.048, 0.6]]){
        const off = x - cx - (y - 0.7) * cx * 0.5, fade = (y - low) / 0.14;
        if(y > low && z > -0.75) col = catMix(col, CAT_INK, Math.min(1, fade) * Math.max(0, Math.min(1, (w - Math.abs(off) + catWobble(d)) / 0.02)));
      }
      if(z > 0.2){
        for(const s of [-1, 1]){
          const cx = s * 0.36;
          if(catStitch(x, y, [[cx - 0.14, -0.06], [cx - 0.08, 0.015], [cx, 0.04], [cx + 0.08, 0.015], [cx + 0.14, -0.06]], 0.028, 9)) return s > 0 && catSpot(d, [0.72, 0.62, -0.25], 0.82) > 0.5 ? CAT_CREAM : CAT_THREAD;
          col = catBlush(col, x, y, s * 0.6, -0.26);
          col = catWhiskers(col, x, y, s, CAT_THREAD);
        }
        col = catMuzzle(col, x, y, {ny: -0.18});
      }
      if(y > -0.1 && z < 0) col = catSeam(col, x, y);
      return col;
    },
    body(d){
      const [x, y, z] = d;
      let col = CAT_CREAM;
      for(const cx of [-0.55, -0.2, 0.15, 0.5]){
        const off = x - cx + 0.06 * Math.sin(y * 9);
        if(y > 0.05 && z < 0.55) col = catMix(col, CAT_INK, Math.min(1, (y - 0.05) / 0.2) * Math.max(0, Math.min(1, (0.085 - Math.abs(off) + catWobble(d)) / 0.025)));
      }
      col = catMix(col, CAT_INK, catSpot(d, [0.85, -0.05, -0.5], 0.6));
      if(Math.abs(y + 0.2) < 0.06) col = catSeam(col, y + 0.2, Math.atan2(z, x) / 3);
      // a little knitted blanket over the back: garter ridges, two cream stripes, a shaded hem
      const ax = x - 0.3 + 0.05 * y, hem = -0.12 + 0.03 * Math.sin(z * 14);
      if(Math.abs(ax) < 0.42 && y > hem){
        col = Math.abs(Math.abs(ax) - 0.27) < 0.045 ? [237, 226, 198] : [61, 127, 128];
        const ridge = 0.8 + 0.3 * Math.abs(Math.sin((y * 0.8 + z) * 30)) + 0.07 * Math.sin(x * 110);
        col = col.map(v => v * ridge * (y - hem < 0.07 || 0.42 - Math.abs(ax) < 0.035 ? 0.72 : 1));
      }
      return col;
    },
    ears: ['cream', 'ink'], eyes: 'none', paws: ['cream', 'cream'], feet: ['cream', 'cream'],
  },
  // C: a floppy sitter with button eyes and a sage jumper, legs dangling off the shelf
  'cat-C': {
    head(d){
      const [x, y, z] = d;
      let col = CAT_CREAM;
      col = catMix(col, CAT_INK, catSpot(d, [-0.62, 0.66, 0.05], 0.55));
      col = catMix(col, CAT_INK, catSpot(d, [0.86, -0.26, 0.3], 0.38));        // one smudged cheek, below the far ear
      col = catMix(col, CAT_INK, catSpot(d, [0.45, 0.6, -0.65], 0.7));
      if(z > -0.2){
        col = catSeam(col, y - 0.42 - 0.22 * x * x + 0.5 * (x < -0.1 ? 0 : 0), x);   // a brow seam across, not a parting down the middle
        col = catBlush(col, x, y, -0.6, -0.3); col = catBlush(col, x, y, 0.6, -0.3);
        col = catMuzzle(col, x, y, {ny: -0.2});
        col = catWhiskers(col, x, y, -1, CAT_THREAD); col = catWhiskers(col, x, y, 1, [226, 216, 200]);
      }
      return col;
    },
    body(d){
      const [x, y, z] = d;
      if(y < -0.52) return CAT_CREAM;
      // the jumper: rib at the hem and neck, a cream zigzag round the chest
      const a = Math.atan2(x, z), rib = y < -0.36 || y > 0.72;
      let col = rib ? [96, 122, 92] : [128, 154, 116];
      const zig = 0.3 + 0.09 * Math.abs(((a * 3.2) % 1 + 1) % 1 * 2 - 1) * 2 - 0.09;
      if(Math.abs(y - zig) < 0.06) col = [240, 230, 206];
      if(Math.abs(y - zig + 0.17) < 0.028) col = [214, 150, 70];
      const k = rib ? 0.72 + 0.28 * Math.abs(Math.sin(a * 22)) : 0.84 + 0.16 * Math.abs(Math.sin(a * 24 + Math.abs(((y * 16) % 1 + 1) % 1 - 0.5) * 3));
      return col.map(v => v * k);
    },
    ears: ['ink', 'ink'], eyes: 'button', paws: ['cream', 'cream'], feet: ['ink', 'ink'],
  },
};

// ----- the atlas -----
function catAtlas(THREE, design, phone){
  const s = phone ? 0.5 : 1, [c, g] = roomCanvas(1024 * s, 512 * s), img = g.createImageData(c.width, c.height), rnd = roomRand(404);
  // short pile: soft clumps plus single light and dark tips; dark fur is heathered more
  const put = (i, col) => {
    const lum = (col[0] + col[1] + col[2]) / 3, r = rnd();
    const k = lum < 110 ? (r < 0.16 ? 1.45 : r < 0.3 ? 0.78 : 0.95 + rnd() * 0.12) : 0.95 + rnd() * 0.08;
    img.data[i] = col[0] * k; img.data[i + 1] = col[1] * k; img.data[i + 2] = col[2] * k; img.data[i + 3] = 255;
  };
  const fill = (name, f) => {
    const [x0, y0, w, h] = CAT_RECT[name].map(v => Math.round(v * s));
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) put(((y0 + j) * c.width + x0 + i) * 4, f((i + 0.5) / w, 1 - (j + 0.5) / h));
  };
  const onSphere = paint => (u, v) => {
    const th = (1 - v) * Math.PI, ph = u * Math.PI * 2;
    return paint([-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]);
  };
  fill('head', onSphere(design.head)); fill('body', onSphere(design.body));
  fill('cream', () => CAT_CREAM); fill('ink', () => CAT_INK); fill('ginger', () => CAT_GINGER); fill('pink', () => [214, 142, 134]);
  g.putImageData(img, 0, 0);
  const rect = name => CAT_RECT[name].map(v => v * s);
  const draw = (name, f) => { const [x, y, w, h] = rect(name); g.save(); g.translate(x, y); g.scale(w / 100, h / 100); g.beginPath(); g.rect(-2, -2, 104, 104); g.clip(); f(); g.restore(); };
  const disc = (x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  draw('eye', () => {
    if(design.eyes === 'button'){                    // a dark wooden button, four holes, a cross of cream thread
      disc(50, 50, 52, '#4A2A1C'); disc(50, 50, 40, '#2F1A14'); disc(46, 46, 30, '#43271C');
      for(const [x, y] of [[38, 38], [62, 38], [38, 62], [62, 62]]) disc(x, y, 6, '#150B08');
      g.strokeStyle = '#EFE3C8'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(38, 38); g.lineTo(62, 62); g.moveTo(62, 38); g.lineTo(38, 62); g.stroke();
      g.strokeStyle = 'rgba(255,225,190,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(50, 50, 45, 3.4, 4.7); g.stroke();
    } else {
      disc(50, 50, 52, '#2A1810'); const a = g.createRadialGradient(50, 68, 4, 50, 52, 46);
      a.addColorStop(0, '#FFD66A'); a.addColorStop(0.6, '#E2952A'); a.addColorStop(1, '#8C4A12');
      disc(50, 50, 43, a); g.fillStyle = '#140C08'; g.beginPath(); g.ellipse(50, 49, 22, 29, 0, 0, 7); g.fill();
      disc(36, 33, 11, '#FFFDF4'); disc(64, 68, 5, '#FFF3D8');
    }
  });
  draw('knit', () => {                               // mustard rib with a cream stripe; u runs round the neck
    g.fillStyle = '#C98F2C'; g.fillRect(0, 0, 100, 100);
    for(let x = 0; x < 100; x += 3.2){ g.fillStyle = 'rgba(90,50,5,.38)'; g.fillRect(x, 0, 1.3, 100); g.fillStyle = 'rgba(255,225,150,.3)'; g.fillRect(x + 1.6, 0, 1, 100); }
    g.fillStyle = 'rgba(245,234,205,.9)'; for(let x = 10; x < 100; x += 33) g.fillRect(x, 0, 5, 100);
  });
  draw('tail', () => {                               // rings along the tail (u runs from root to tip)
    const colours = design === CAT_DESIGNS['cat-C'] ? ['#48424A', '#48424A'] : ['#48424A', design === CAT_DESIGNS['cat-A'] ? '#CB8448' : '#EDE4D4'];
    for(let i = 0; i < 9; i++){ g.fillStyle = colours[i > 6 ? 0 : i % 2]; g.fillRect(i * 100 / 9, 0, 100 / 9 + 0.5, 100); }
    for(let i = 0; i < 700; i++){ g.fillStyle = rnd() < 0.5 ? 'rgba(255,245,230,.18)' : 'rgba(30,20,20,.2)'; g.fillRect(rnd() * 100, rnd() * 100, 2.5, 1); }
  });
  draw('extra', () => {                              // C's sleeves and collar: sage rib
    g.fillStyle = '#809A74'; g.fillRect(0, 0, 100, 100);
    for(let y = 0; y < 100; y += 9){ g.fillStyle = 'rgba(25,45,20,.3)'; g.fillRect(0, y, 100, 3.5); }
    g.fillStyle = '#F0E6CE'; g.fillRect(84, 0, 7, 100);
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
function catUv(geo, name){
  const [x, y, w, h] = CAT_RECT[name], t = geo.attributes.uv;
  let lo = [0, 0], hi = [1, 1];
  for(let i = 0; i < t.count; i++){ lo = [Math.min(lo[0], t.getX(i)), Math.min(lo[1], t.getY(i))]; hi = [Math.max(hi[0], t.getX(i)), Math.max(hi[1], t.getY(i))]; }
  for(let i = 0; i < t.count; i++) t.setXY(i, (t.getX(i) - lo[0]) / (hi[0] - lo[0]), (t.getY(i) - lo[1]) / (hi[1] - lo[1]));
  for(let i = 0; i < t.count; i++) t.setXY(i, (x + t.getX(i) * w) / 1024, 1 - (y + (1 - t.getY(i)) * h) / 512);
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
const catHeadShape = ([x, y, z]) => {
  const cheek = 1 + 0.16 * Math.exp(-(((y + 0.35) / 0.3) ** 2));
  return [x * cheek, y * (y < -0.6 ? 0.92 : 1), z * (z > 0 ? 0.93 : 1) * (1 + (cheek - 1) * 0.4)];
};
const catSagShape = ([x, y, z]) => {
  const wide = 1 + 0.2 * Math.max(0, -y) - 0.1 * Math.max(0, y);
  return [x * wide, y < -0.62 ? -0.62 + (y + 0.62) * 0.2 : y, z * wide];
};
// a soft rounded ear, leaning out
function catEar(THREE, name, h, w, seg){
  const geo = new THREE.LatheGeometry([[w, 0], [w * 0.96, h * 0.3], [w * 0.74, h * 0.64], [w * 0.45, h * 0.88], [w * 0.2, h * 0.98], [0.001, h]].map(p => new THREE.Vector2(...p)), seg);
  geo.rotateY(Math.PI);
  return catUv(geo, name);
}
// a flat-fronted disc for eyes and buttons, its front mapped flat onto the eye swatch
function catEye(THREE, r, depth, seg){
  const geo = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.6 | 0)), p = geo.attributes.position, t = geo.attributes.uv;
  for(let i = 0; i < p.count; i++) t.setXY(i, 0.5 + p.getX(i) / (2 * r) * 0.98, 0.5 + p.getY(i) / (2 * r) * 0.98);
  geo.scale(1, 1, depth);
  return catUv(geo, 'eye');
}
// a tube that thins to its tip
function catLimb(THREE, points, r0, r1, name, steps, sides){
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, steps, 1, sides), p = geo.attributes.position, at = new THREE.Vector3();
  for(let j = 0; j <= steps; j++){
    curve.getPointAt(j / steps, at); const r = r0 + (r1 - r0) * j / steps;
    for(let i = 0; i <= sides; i++){ const k = j * (sides + 1) + i; p.setXYZ(k, at.x + (p.getX(k) - at.x) * r, at.y + (p.getY(k) - at.y) * r, at.z + (p.getZ(k) - at.z) * r); }
  }
  return catUv(geo, name);
}

function catBuild(THREE, variant, phone){
  const design = CAT_DESIGNS[variant], parts = [], q = phone ? 0.6 : 1;
  const n = v => Math.max(5, Math.round(v * q));
  const add = (geo, x = 0, y = 0, z = 0, o) => parts.push({geo: extrasPlace(THREE, geo, x, y, z, o || undefined), colour: '#FFFFFF'});
  const ball = (name, size, at, o, w = 12, h = 8, shape) => add(catBlob(THREE, size, [0, 0, 0], name, n(w), n(h), shape), ...at, o);
  const limb = (pts, r0, r1, name, steps, sides) => add(catLimb(THREE, pts, r0, r1, name, n(steps), n(sides)));
  const loaf = variant === 'cat-B', sitter = variant === 'cat-C';

  // head
  const R = loaf ? [8.4, 6.8, 6.6] : [8.8, 7.4, 7];
  const H = loaf ? [-2.6, 11.6, 3.6] : sitter ? [0, 18.2, 0.6] : [0, 17, 0.8];
  const tilt = loaf ? 0.06 : sitter ? -0.13 : 0.07;
  const headParts = parts.length;
  ball('head', R, H, null, 34, 25, catHeadShape);
  // the point of the head's surface in a given direction, pushed out a little
  const surf = (d, out = 0) => { const u = catDir(d), v = catHeadShape(u); return [H[0] + v[0] * R[0] + u[0] * out, H[1] + v[1] * R[1] + u[1] * out, H[2] + v[2] * R[2] + u[2] * out]; };
  for(const s of [-1, 1]){
    const name = design.ears[s < 0 ? 0 : 1], lean = -s * (sitter ? 0.66 : 0.52);
    const base = surf([s * 0.54, 0.8, 0.02], -1.1);
    add(catEar(THREE, name, sitter ? 5.2 : 4.6, sitter ? 3.5 : 3.2, n(14)), ...base, {turn: [0, 0, lean], scale: [1, 1, 0.55]});
    add(catEar(THREE, 'pink', sitter ? 3.6 : 3, sitter ? 2 : 1.8, n(10)), base[0] - Math.sin(lean) * 0.5, base[1] + 0.9, base[2] + 1.5, {turn: [0, 0, lean], scale: [1, 1, 0.3]});
    if(design.eyes !== 'none'){
      const d = [s * 0.38, -0.04, 0.92], button = design.eyes === 'button';
      const r = button ? (s < 0 ? 1.85 : 1.55) : 1.8;   // C's buttons don't quite match
      add(catEye(THREE, r, button ? 0.34 : 0.45, n(14)), ...surf(d, 0.05), {turn: [0.04, s * 0.37, 0]});
    }
  }
  // turn the whole head a little on its neck
  const neck = new THREE.Matrix4().makeTranslation(H[0], H[1] - 4, H[2]).multiply(new THREE.Matrix4().makeRotationZ(tilt)).multiply(new THREE.Matrix4().makeTranslation(-H[0], 4 - H[1], -H[2]));
  for(const p of parts.slice(headParts)) p.geo.applyMatrix4(neck);

  if(loaf){
    ball('body', [11.6, 7.8, 8], [1.4, 4.9, -1.6], null, 30, 20, catSagShape);
    for(const s of [-1, 1]) ball('cream', [2.5, 1.7, 2.6], [H[0] + s * 2.7, 1.6, 7], null, 12, 8);
    limb([[11.2, 3, -2], [12, 1.8, 3.5], [8.5, 1.7, 7.2], [3.5, 1.7, 8.4], [1.2, 2.3, 8.8]], 2.1, 1.7, 'tail', 26, 9);
    ball('ink', [1.72, 1.72, 1.72], [1.2, 2.3, 8.8], null, 10, 8);
  } else if(sitter){
    ball('body', [5.6, 7, 5], [0, 7.4, -0.4], null, 26, 20, catSagShape);
    for(const s of [-1, 1]){
      limb([[s * 4.2, 10.8, 0.4], [s * 6.6, 8.2, 2.2], [s * 6.2, 4.6, 4.4]], 1.9, 1.75, 'extra', 10, 8);   // sleeve
      ball('cream', [1.95, 2.2, 1.95], [s * 6.1, 3.8, 4.7], null, 10, 8);
      // long legs over the edge of the shelf
      const sway = s < 0 ? -0.6 : 1.1;
      limb([[s * 2.8, 2.6, 1], [s * 3.5, 2.2, 7.4], [s * 3.8, 0.6, 9.8], [s * 4 + sway, -4.4, 10.2]], 2.1, 1.7, 'cream', 18, 8);
      ball('ink', [2.1, 2.3, 2.1], [s * 4.05 + sway, -5.4, 10.2], null, 12, 9);
    }
    limb([[3, 2, -3], [9, 1.8, -2], [11.2, 5, -0.5], [10, 9.6, 0], [7.8, 9.4, 0.4]], 1.6, 1.45, 'tail', 28, 8);
    ball('ink', [1.48, 1.48, 1.48], [7.8, 9.4, 0.4], null, 10, 8);
    // the jumper's collar
    add(catUv(new THREE.TorusGeometry(3.9, 0.85, n(7), n(24)), 'extra'), 0, 12.4, -0.2, {turn: [Math.PI / 2 + 0.1, 0, 0]});
  } else {
    ball('body', [6.6, 6.9, 5.8], [0, 6.6, 0], null, 28, 20, catSagShape);
    for(const s of [-1, 1]){
      ball(design.paws[s < 0 ? 0 : 1], [2, 3.1, 2], [s * 5.4, 8, 3], {turn: [-0.5, 0, s * 0.5]}, 12, 9);   // arms
      ball(design.feet[s < 0 ? 0 : 1], [2.7, 2.1, 3.6], [s * 3.9, 1.9, 4.9], {turn: [0, s * 0.3, 0]}, 14, 10);
    }
    limb([[3, 2.4, -4.4], [8.5, 2, -4], [11.4, 4, -1], [11, 8.6, 1], [8.6, 9.6, 2], [8, 7.6, 2.6]], 1.9, 1.35, 'tail', 34, 9);
    ball('ink', [1.38, 1.38, 1.38], [8, 7.6, 2.6], null, 10, 8);
    // the scarf, wound once, one end hanging with a fringe
    add(catUv(new THREE.TorusGeometry(4.9, 1.35, n(8), n(30)), 'knit'), 0, 11.3, 0.5, {turn: [Math.PI / 2 + 0.14, 0, 0]});
    add(catUv(roomBox(THREE, 3.2, 7, 1.1, 0.5), 'knit'), 2.8, 7.6, 6.2, {turn: [-0.16, 0.12, 0.14]});
    for(let i = -1.5; i <= 1.5; i++) add(catUv(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 4), 'knit'), 3.3 + i * 0.75, 3.55 - i * 0.1, 6.75, {turn: [-0.16, 0, 0.14]});
  }

  const map = roomTex(THREE, catAtlas(THREE, design, phone)), pile = roomTex(THREE, catPile(), 12, 6);
  pile.colorSpace = THREE.NoColorSpace;
  const material = new THREE.MeshPhysicalMaterial({vertexColors: true, map, bumpMap: pile, bumpScale: 0.7, roughness: 1, side: THREE.DoubleSide,
    sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color('#B8A28C'), emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.07});
  const mesh = extrasMesh(THREE, parts, material);
  const group = new THREE.Group(); group.name = 'cat'; group.add(mesh);
  group.userData.triangles = mesh.geometry.index.count / 3;
  return group;
}

function extrasCatNew(THREE, plan, phone, cuts, variant){
  const bays = roomBays(plan.inner, plan.wallHalf), [x0, x1] = bays[0];
  const x = Math.min((x0 + x1) / 2, plan.inner + 24), y = roomShelfY(4);
  const z = plan.zBack + SHELF_DEPTH - (variant === 'cat-C' ? 8 : 9);
  cuts.push({y, x0: x - 17, x1: x + 17});
  const group = catBuild(THREE, variant, phone);
  group.position.set(x, y, z); group.rotation.y = -0.2; group.scale.setScalar(1.14);
  return group;
}
