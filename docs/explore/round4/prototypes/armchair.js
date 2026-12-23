/* ---------- the wingback armchairs (round 4 prototype) ---------- */
// Upholstery is built from two soft primitives (a padded outline and a rounded cushion), bent into shape,
// piped along their own edges, then given baked contact shading. One velvet mesh and one wood mesh a chair.
// Chair faces +z, stands on y = 0, centimetres. Needs roomCanvas, roomTex, roomRand (room.js, books.js).

const ACH = {blue: '#2C467A', pipeA: '#365288', pipeB: '#5170A8', button: '#314C82', sheen: '#7E9CDD', wood: '#7A4522'};

const achSpline = (THREE, pts, n, closed = true) =>
  new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)), closed, 'centripetal').getSpacedPoints(n).slice(0, closed ? n : n + 1);

// closed mesh from rows of points; `loop` joins the last column to the first
function achGrid(rows, loop, pos, idx){
  const base = pos.length / 3, n = rows[0].length;
  for(const r of rows) for(const p of r) pos.push(p[0], p[1], p[2]);
  for(let j = 0; j < rows.length - 1; j++) for(let i = 0; i < n - (loop ? 0 : 1); i++){
    const a = base + j * n + i, b = base + j * n + (i + 1) % n, c = a + n, d = b + n;
    idx.push(a, b, d, a, d, c);
  }
}

// smooth normals over welded points, winding turned outward
function achSolid(THREE, pos, idx, deform){
  const map = new Map(), P = [], to = [];
  for(let i = 0; i < pos.length; i += 3){
    const k = `${Math.round(pos[i] * 200)},${Math.round(pos[i + 1] * 200)},${Math.round(pos[i + 2] * 200)}`;
    let v = map.get(k);
    if(v === undefined){ v = P.length / 3; map.set(k, v); const q = [pos[i], pos[i + 1], pos[i + 2]]; if(deform) deform(q); P.push(...q); }
    to.push(v);
  }
  const I = [];
  for(let i = 0; i < idx.length; i += 3){
    const a = to[idx[i]], b = to[idx[i + 1]], c = to[idx[i + 2]];
    if(a !== b && b !== c && a !== c) I.push(a, b, c);
  }
  let vol = 0;
  for(let i = 0; i < I.length; i += 3){
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(v => v * 3);
    vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  if(vol < 0) for(let i = 0; i < I.length; i += 3){ const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// A padded panel: a 2D outline given thickness, its edges rolled over with radius r, both faces domed.
// to3(a, b, t) maps outline coordinates and thickness into the chair. Returns the two seam rings for piping.
function achPad(THREE, outline, half, r, dome, n, bevel, to3, deform, spine){
  const O = achSpline(THREE, outline, n), N = O.length;
  let area = 0; for(let i = 0; i < N; i++){ const p = O[i], q = O[(i + 1) % N]; area += p.x * q.y - q.x * p.y; }
  const sign = area > 0 ? 1 : -1;
  const inward = O.map((p, i) => { const a = O[(i + N - 1) % N], b = O[(i + 1) % N], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return [-sign * dy / l, sign * dx / l]; });
  const cx = O.reduce((s, p) => s + p.x, 0) / N, cy = O.reduce((s, p) => s + p.y, 0) / N;
  const ring = (inset, shrink, t) => O.map((p, i) => {
    const a = p.x + inward[i][0] * inset, b = p.y + inward[i][1] * inset;
    // the faces close onto a point, or for a tall section onto an upright spine, so they never fold over
    const sy = spine ? Math.max(spine[1], Math.min(spine[2], b)) : cy, sx = spine ? spine[0] : cx;
    return to3(sx + (a - sx) * shrink, sy + (b - sy) * shrink, t);
  });
  const rows = [];
  const face = side => {
    const list = [];
    for(let k = 0; k <= bevel; k++){ const t = k / bevel * Math.PI / 2; list.push(ring(r * (1 - Math.cos(t)), 1, side * (half - r + r * Math.sin(t)))); }
    for(const s of (n < 25 ? [0.55, 0.001] : [0.72, 0.42, 0.001])) list.push(ring(r, s, side * (half + dome * (1 - s * s))));
    return list;
  };
  rows.push(...face(-1).reverse(), ...face(1));
  const pos = [], idx = []; achGrid(rows, true, pos, idx);
  const seams = [-1, 1].map(side => ring(r * 0.14, 1, side * (half - r + r * 0.53)).map(p => { const q = [...p]; if(deform) deform(q); return q; }));
  return {geo: achSolid(THREE, pos, idx, deform), seams};
}

// A cushion: a rounded box with even steps round its corners, then bent. seams = the welt round top and bottom.
function achCushion(THREE, [hx, hy, hz], r, [mx, my, mz], k, deform){
  const axis = (h, m) => {
    const a = [];
    for(let i = k; i > 0; i--) a.push(-(h - r) - r * Math.tan(i / k * Math.PI / 4));
    for(let i = 0; i <= m; i++) a.push(-(h - r) + i / m * 2 * (h - r));
    for(let i = 1; i <= k; i++) a.push(h - r + r * Math.tan(i / k * Math.PI / 4));
    return a;
  };
  const H = [hx, hy, hz], A = [axis(hx, mx), axis(hy, my), axis(hz, mz)];
  const round = p => {
    const c = p.map((v, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, v))), d = p.map((v, i) => v - c[i]), l = Math.hypot(...d) || 1;
    return c.map((v, i) => v + d[i] / l * r);
  };
  const pos = [], idx = [];
  for(let axisN = 0; axisN < 3; axisN++) for(const s of [-1, 1]){
    const u = (axisN + 1) % 3, v = (axisN + 2) % 3;
    achGrid(A[v].map(b => A[u].map(a => { const p = [0, 0, 0]; p[axisN] = s * H[axisN]; p[u] = a; p[v] = b; return round(p); })), false, pos, idx);
  }
  const seam = y => {
    const pts = [], e = hy - r + r * 0.7071, out = r * 0.7071 + 0.12, ix = hx - r, iz = hz - r, q = 6;
    [[ix, iz, 0], [-ix, iz, 1], [-ix, -iz, 2], [ix, -iz, 3]].forEach(([x, z, n]) => {
      for(let i = 0; i <= q; i++){ const t = (n + i / q) * Math.PI / 2; pts.push([x + Math.cos(t) * out, y * (e + 0.1), z + Math.sin(t) * out]); }
      // straight run to the next corner
      const t = (n + 1) * Math.PI / 2, nx = [[-ix, iz], [-ix, -iz], [ix, -iz], [ix, iz]][n];
      for(let i = 1; i < 8; i++) pts.push([x + (nx[0] - x) * i / 8 + Math.cos(t) * out, y * (e + 0.1), z + (nx[1] - z) * i / 8 + Math.sin(t) * out]);
    });
    if(deform) pts.forEach(deform);
    return pts;
  };
  return {geo: achSolid(THREE, pos, idx, deform), seams: [seam(1), seam(-1)]};
}

function achPipe(THREE, pts, r, phone, closed){
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
  const len = curve.getLength();
  return new THREE.TubeGeometry(curve, Math.max(8, Math.round(len / (phone ? 9 : 5.6))), r, 3, closed);
}

/* ----- the back ----- */
const achLerp = (table, y) => {   // table of [y, value], smooth between
  if(y <= table[0][0]) return table[0][1];
  for(let i = 1; i < table.length; i++) if(y <= table[i][0]){
    const [a, va] = table[i - 1], [b, vb] = table[i], t = (y - a) / (b - a);
    return va + (vb - va) * t * t * (3 - 2 * t);
  }
  return table[table.length - 1][1];
};
const achSeg = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
};
// buttons in diamonds, and the folds that run between neighbours and out to the edges
function achTufts(){
  const rows = [[60, [-12, 0, 12]], [71.5, [-18, -6, 6, 18]], [83, [-12, 0, 12]], [94.5, [-18, -6, 6, 18]], [104, [-10, 0, 10]]];
  const buttons = rows.flatMap(([y, xs]) => xs.map(x => [x, y])), folds = [];
  for(const a of buttons) for(const b of buttons) if(b[1] > a[1] && b[1] - a[1] < 12 && Math.abs(b[0] - a[0]) < 9) folds.push([a, b]);
  for(const [x, y] of buttons){
    if(y === 60) folds.push([[x, y], [x * 1.1, 42]]);
    if(y === 104) folds.push([[x, y], [x * 1.25, 118]]);
    if(Math.abs(x) === 18) folds.push([[x, y], [x * 1.7, y + 6]], [[x, y], [x * 1.7, y - 6]]);
  }
  return {buttons, folds};
}

const ACH_BOTTOM = 40, ACH_RAKE = 0.14;
const achBackW = [[40, 29], [64, 27], [84, 28], [98, 29], [112, 26]];
const achBackTop = u => 103 + 10 * Math.pow(Math.max(0, 1 - u * u), 0.75) - 5 * Math.pow(Math.abs(u), 8);
const achBackZ = y => -23 - (y - ACH_BOTTOM) * ACH_RAKE;

// The padded back: a front face and a rear face over the same edge. u across (-1..1), v up (0..1).
function achBack(THREE, phone, tufted){
  const nu = phone ? (tufted ? 20 : 12) : (tufted ? 27 : 20), nv = phone ? (tufted ? 26 : 16) : (tufted ? 36 : 26);
  const tufts = tufted ? achTufts() : null;
  const at = (u, v) => { const top = achBackTop(u), y = ACH_BOTTOM + v * (top - ACH_BOTTOM); return [u * achLerp(achBackW, y), y]; };
  const edge = (u, v) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 5)), 0.42) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * v - 1), 9)), 0.42);
  const front = (u, v) => {
    const [x, y] = at(u, v), e = edge(u, v);
    // a swell at the small of the back, fuller in the plain version
    const lumbar = Math.exp(-(((y - 60) / 13) ** 2)) * (1 - u * u);
    let z = e * (5.6 + (tufted ? 0.8 : 3) * (1 - u * u)) + lumbar * (tufted ? 1 : 2.6);
    if(tufts){
      let d = 99, f = 99;
      for(const [bx, by] of tufts.buttons) d = Math.min(d, Math.hypot(x - bx, y - by));
      for(const [a, b] of tufts.folds) f = Math.min(f, achSeg(x, y, a, b));
      const dimple = Math.exp(-((d / 3.3) ** 2)), fold = Math.exp(-((f / 1.5) ** 2));
      z += e * (1.6 * Math.min(1, d / 7) - 4.2 * dimple - 1.5 * fold * (1 - dimple));
    }
    return [x, y, achBackZ(y) + z];
  };
  const rear = (u, v) => { const [x, y] = at(u, v); return [x, y, achBackZ(y) - edge(u, v) * 5.5]; };
  const spread = t => Math.sin(t * Math.PI / 2);   // more steps near the edges, where it turns
  const U = n => Array.from({length: n + 1}, (_, i) => { const t = i / n * 2 - 1; return 0.5 * t + 0.5 * spread(t); });
  const pos = [], idx = [];
  const us = U(nu), vs = U(nv).map(t => (t + 1) / 2);
  achGrid(vs.map(v => us.map(u => front(u, v))), false, pos, idx);
  const us2 = U(phone ? 8 : 10), vs2 = U(phone ? 12 : 14).map(t => (t + 1) / 2);
  // the rear is coarser, so it is its own sheet; the two edges meet, hidden under the piping
  achGrid(vs2.map(v => us2.map(u => rear(u, v)).reverse()), false, pos, idx);
  const geo = achSolid(THREE, pos, idx);
  if(tufts){
    const p = geo.attributes.position, shade = new Float32Array(p.count).fill(1);
    for(let i = 0; i < p.count; i++){
      const x = p.getX(i), y = p.getY(i);
      if(p.getZ(i) < achBackZ(y) + 1) continue;
      let d = 99, f = 99;
      for(const [bx, by] of tufts.buttons) d = Math.min(d, Math.hypot(x - bx, y - by));
      for(const [a, b] of tufts.folds) f = Math.min(f, achSeg(x, y, a, b));
      const dimple = Math.exp(-((d / 3.3) ** 2));
      shade[i] = 1 - 0.16 * dimple - 0.1 * Math.exp(-((f / 1.3) ** 2)) * (1 - dimple);
    }
    geo.userData.shade = shade;
  }
  // the welt round the sides and crown
  const welt = [];
  for(let i = 0; i <= 14; i++) welt.push(rear(-1, i / 14));
  for(let i = 1; i < 20; i++) welt.push(rear(spread(i / 10 - 1), 1));
  for(let i = 14; i >= 0; i--) welt.push(rear(1, i / 14));
  const buttons = tufts ? tufts.buttons.map(([x, y]) => {
    // find the button's place on the front face
    const w = achLerp(achBackW, y), u = x / w, v = (y - ACH_BOTTOM) / (achBackTop(u) - ACH_BOTTOM);
    return Math.abs(u) < 0.95 && v < 0.93 ? front(u, v) : null;
  }).filter(Boolean) : [];
  return {geo, welt, buttons};
}

/* ----- legs ----- */
function achLeg(THREE, phone, h){
  const pro = [[0, 0], [1.5, 0.1], [2.0, 0.9], [1.6, 2.0], [1.45, 2.4], [1.9, 3.2], [1.5, 3.9], [2.0, 6], [2.8, 0.62 * h], [3.3, 0.72 * h], [2.3, 0.76 * h], [3.2, 0.82 * h], [2.6, 0.86 * h], [3.4, 0.89 * h], [3.4, h]];
  const g = new THREE.LatheGeometry((phone ? pro.filter((_, i) => ![1, 3, 5, 11].includes(i)) : pro).map(([r, y]) => new THREE.Vector2(r, y)), phone ? 7 : 8);
  return g;
}

/* ----- baked contact shading ----- */
// Short rays from every corner; whatever they hit nearby darkens it. Run once per chair design.
function achBake(THREE, geo, colour, rays){
  const p = geo.attributes.position, n = geo.attributes.normal, I = geo.index.array, cell = 5, grid = new Map();
  const key = (x, y, z) => (x + 64) * 16384 + (y + 64) * 128 + z + 64;
  const tris = [];
  for(let i = 0; i < I.length; i += 3){
    const v = [I[i], I[i + 1], I[i + 2]].map(a => [p.getX(a), p.getY(a), p.getZ(a)]);
    const t = [v[0], v[1].map((c, k) => c - v[0][k]), v[2].map((c, k) => c - v[0][k])];
    tris.push(t);
    const lo = [0, 1, 2].map(k => Math.floor(Math.min(v[0][k], v[1][k], v[2][k]) / cell)), hi = [0, 1, 2].map(k => Math.floor(Math.max(v[0][k], v[1][k], v[2][k]) / cell));
    for(let x = lo[0]; x <= hi[0]; x++) for(let y = lo[1]; y <= hi[1]; y++) for(let z = lo[2]; z <= hi[2]; z++){
      const k = key(x, y, z); (grid.get(k) || grid.set(k, []).get(k)).push(tris.length - 1);
    }
  }
  const rnd = roomRand(5), dirs = Array.from({length: rays}, (_, i) => { const r = Math.sqrt((i + 0.5) / rays), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
  const hit = (o, d, [a, e1, e2], max) => {
    const px = d[1] * e2[2] - d[2] * e2[1], py = d[2] * e2[0] - d[0] * e2[2], pz = d[0] * e2[1] - d[1] * e2[0];
    const det = e1[0] * px + e1[1] * py + e1[2] * pz; if(Math.abs(det) < 1e-6) return max;
    const tx = o[0] - a[0], ty = o[1] - a[1], tz = o[2] - a[2], u = (tx * px + ty * py + tz * pz) / det; if(u < 0 || u > 1) return max;
    const qx = ty * e1[2] - tz * e1[1], qy = tz * e1[0] - tx * e1[2], qz = tx * e1[1] - ty * e1[0];
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if(v < 0 || u + v > 1) return max;
    const t = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det;
    return t > 0.05 && t < max ? t : max;
  };
  const MAX = 16, out = new Float32Array(p.count), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
  for(let i = 0; i < p.count; i++){
    N.fromBufferAttribute(n, i);
    T.set(Math.abs(N.y) < 0.9 ? 0 : 1, Math.abs(N.y) < 0.9 ? 1 : 0, 0).cross(N).normalize(); B.crossVectors(N, T);
    const o = [p.getX(i) + N.x * 0.35, p.getY(i) + N.y * 0.35, p.getZ(i) + N.z * 0.35];
    let sum = 0; const spin = rnd() * 6.283, cs = Math.cos(spin), sn = Math.sin(spin);
    for(const [dx, dy, dz] of dirs){
      const a = dx * cs - dy * sn, b = dx * sn + dy * cs;
      const d = [T.x * a + B.x * b + N.x * dz, T.y * a + B.y * b + N.y * dz, T.z * a + B.z * b + N.z * dz];
      let best = d[1] < -0.01 ? Math.min(MAX, -o[1] / d[1]) : MAX; if(best < 0) best = 0;
      let last = '';
      for(let s = 0; s <= MAX; s += cell * 0.6){
        if(s > best) break;
        const k = key(Math.floor((o[0] + d[0] * s) / cell), Math.floor((o[1] + d[1] * s) / cell), Math.floor((o[2] + d[2] * s) / cell));
        if(k === last) continue; last = k;
        const list = grid.get(k); if(list) for(const t of list) best = hit(o, d, tris[t], best);
      }
      sum += 1 - best / MAX;
    }
    out[i] = sum / rays;
  }
  // average with neighbours, so the few rays don't show as speckle
  for(let pass = 0; pass < 2; pass++){
    const acc = Float32Array.from(out), cnt = new Float32Array(p.count).fill(1);
    for(let i = 0; i < I.length; i += 3) for(let k = 0; k < 3; k++){ const a = I[i + k], b = I[i + (k + 1) % 3]; acc[a] += out[b]; cnt[a]++; acc[b] += out[a]; cnt[b]++; }
    for(let i = 0; i < p.count; i++) out[i] = acc[i] / cnt[i];
  }
  const shade = geo.userData.shade;
  for(let i = 0; i < p.count; i++){
    const k = Math.max(0.36, 1 - 0.85 * out[i]) * (shade ? shade[i] : 1);
    colour[i * 3] *= k; colour[i * 3 + 1] *= k; colour[i * 3 + 2] *= k * 0.6 + 0.4 * Math.sqrt(k);
  }
}

// joins coloured parts (indexed, smooth normals), bakes the shading, then gives each face its own flat uv
function achMerge(THREE, parts, rays, uvScale){
  const P = [], N = [], C = [], S = [], I = [], c = new THREE.Color();
  for(const {geo, colour} of parts){
    const base = P.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
    c.set(colour);
    for(let i = 0; i < p.count; i++){
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b);
      S.push(geo.userData.shade ? geo.userData.shade[i] : 1);
    }
    for(const i of geo.index.array) I.push(base + i);
    geo.dispose();
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  g.userData.shade = S;
  const col = Float32Array.from(C);
  achBake(THREE, g, col, rays);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const flat = g.toNonIndexed(); g.dispose();
  const p = flat.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for(let i = 0; i < p.count; i += 3){
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); b.cross(d);
    const ax = Math.abs(b.x), ay = Math.abs(b.y), az = Math.abs(b.z), [u, v] = ax > ay && ax > az ? [2, 1] : ay > az ? [0, 2] : [0, 1];
    for(let k = 0; k < 3; k++){ uv[(i + k) * 2] = p.getComponent(i + k, u) / uvScale; uv[(i + k) * 2 + 1] = p.getComponent(i + k, v) / uvScale; }
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}

/* ----- fabric, wood, floor shadow: drawn, not downloaded ----- */
function achVelvet(){
  const S = 256, [c, g] = roomCanvas(S, S), rnd = roomRand(91);
  g.fillStyle = '#E4E4E4'; g.fillRect(0, 0, S, S);
  const wrap = (fn, x, y) => { for(const dx of [-S, 0, S]) for(const dy of [-S, 0, S]) fn(x + dx, y + dy); };
  // soft patches where the pile leans one way or the other
  for(let i = 0; i < 70; i++){
    const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 34, tone = rnd() < 0.5 ? '255,255,255' : '150,150,150';
    wrap((px, py) => { const f = g.createRadialGradient(px, py, 0, px, py, r); f.addColorStop(0, `rgba(${tone},.16)`); f.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = f; g.fillRect(px - r, py - r, 2 * r, 2 * r); }, x, y);
  }
  g.lineWidth = 1;
  for(let i = 0; i < 9000; i++){
    const x = rnd() * S, y = rnd() * S, a = 1.35 + (rnd() - 0.5) * 0.9;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.42)' : 'rgba(90,90,90,.3)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2); g.stroke();
  }
  return c;
}
function achGrain(){
  const [c, g] = roomCanvas(128, 256), rnd = roomRand(17);
  g.fillStyle = '#D8D0C8'; g.fillRect(0, 0, 128, 256);
  for(let i = 0; i < 140; i++){
    const x = rnd() * 128;
    g.strokeStyle = rnd() < 0.7 ? 'rgba(60,32,16,.3)' : 'rgba(255,240,215,.35)'; g.lineWidth = 0.6 + rnd() * 2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 10 - 5, 80, x + rnd() * 10 - 5, 170, x, 256); g.stroke();
  }
  return c;
}
function achShadow(){
  const [c, g] = roomCanvas(256, 256);
  const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(0,0,0,${a})`); f.addColorStop(0.55, `rgba(0,0,0,${a * 0.7})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  blob(128, 128, 126, 124, 0.55); blob(128, 128, 104, 100, 0.45);
  // darker right under each foot (plane is 94 cm across)
  for(const x of [-33, 33]) for(const z of [-30, 29]) blob(128 + x * 2.72, 128 + z * 2.72, 13, 13, 0.75);
  return c;
}

/* ----- the chair ----- */
// style 'A': button-tufted, rolled arms. style 'B': smooth, slim pale welt, one plump seat cushion.
function buildArmchair(THREE, {style = 'A', phone = false, leg = 18} = {}){
  const A = style === 'A', soft = [], hard = [];
  const pipeColour = A ? ACH.pipeA : ACH.pipeB, pipeR = A ? 0.5 : 0.42;
  const cloth = (geo, colour = ACH.blue) => soft.push({geo, colour});
  const welt = (pts, closed = true, r = pipeR) => cloth(achPipe(THREE, pts, r, phone, closed), pipeColour);
  const lift = leg - 18;
  const up = q => { q[1] += lift; };

  // back
  const back = achBack(THREE, phone, A);
  back.geo.translate(0, lift, 0);
  soft.push({geo: back.geo, colour: ACH.blue});
  welt(back.welt.map(p => { const q = [...p]; up(q); return q; }), false);
  for(const [x, y, z] of back.buttons){
    const b = new THREE.SphereGeometry(1.35, 6, phone ? 3 : 4);
    b.scale(1, 1, 0.62); b.translate(x, y + lift, z + 0.35); cloth(b, ACH.button);
  }

  // apron: the upholstered box under the cushion, bowed a little at the front
  const apron = achCushion(THREE, [37, 8, 33], 3, phone ? [4, 1, 3] : [6, 1, 5], 2, q => {
    const x = q[0] / 37;
    if(q[2] > 0) q[2] += 3 * (1 - x * x) * (q[2] / 33);
    q[1] += 26 + lift;
  });
  cloth(apron.geo); welt(apron.seams[1]);

  // seat cushion: crowned on top, fuller in the sides, thicker in B
  const ch = A ? 6.2 : 7.4, cy = 34 + ch;
  const seat = achCushion(THREE, [27, ch, 29.5], A ? 4.4 : 5.8, phone ? [5, 1, 5] : [8, 1, 8], phone ? 2 : 3, q => {
    const x = q[0] / 27, y = q[1] / ch, z = q[2] / 29.5, mid = Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z);
    if(y > 0) q[1] += y * ((A ? 2.6 : 3.8) * Math.pow(mid, 0.6));
    const belly = 1 - y * y;
    q[0] *= 1 + 0.025 * belly * (1 - z * z); if(z > 0) q[2] += belly * (A ? 1 : 1.8) * (1 - x * x) + 2.6 * (1 - x * x) * z;
    q[1] += cy + lift; q[2] += 7;
  });
  cloth(seat.geo); welt(seat.seams[0]); welt(seat.seams[1]);

  for(const s of [-1, 1]){
    // arm: a side wall with a roll that curls outward, swept front to back
    const section = A
      ? [[27.5, 24], [27.6, 44], [27.4, 56], [29, 62.6], [34.4, 66], [40.6, 64.2], [43.4, 59], [41.6, 54], [38.4, 51.5], [37.8, 44], [38, 24], [33, 21.5]]
      : [[27.5, 24], [27.6, 46], [27.8, 57], [30.4, 62], [35, 63.8], [39.6, 62], [40.9, 56], [39.6, 48], [38.8, 38], [38.4, 24], [33, 21.5]];
    const ax = s;
    const arm = achPad(THREE, section, 32.5, A ? 3 : 3.6, A ? 1 : 1.6, phone ? 20 : 28, phone ? 1 : 3,
      (a, b, t) => [ax * a, b, 2 + t],
      q => {
        const front = Math.max(0, (q[2] - 2) / 32);
        if(!A) q[1] -= 3.2 * front * front * Math.max(0, (q[1] - 40) / 24);   // the arm dips as it comes forward
        q[1] += lift;
      }, [33.4, 30, A ? 58 : 56]);
    cloth(arm.geo);
    welt(arm.seams[1], true);
    if(A){   // the scroll's face: a button at the heart of the roll
      const b = new THREE.SphereGeometry(1.7, phone ? 8 : 12, phone ? 5 : 8);
      b.scale(1, 1, 0.55); b.translate(s * 35.2, 59 + lift, 35.6); cloth(b, ACH.button);
    }

    // wing: seen from the side (a = forwards, b = up), then flared out
    const outline = A
      ? [[-30, 46], [-30, 80], [-30.5, 100], [-26, 108.5], [-17, 108], [-10, 101], [-9.5, 92], [-11.5, 83], [-8, 74], [1, 67], [9, 63], [7, 54], [-12, 46]]
      : [[-30, 46], [-30, 80], [-30.5, 100], [-25, 108], [-17, 105], [-11, 95], [-8, 82], [-3, 72], [5, 65], [11, 61], [7, 53], [-12, 46]];
    const wing = achPad(THREE, outline, 4.2, 3.4, 1.1, phone ? 22 : 30, phone ? 1 : 2,
      (a, b, t) => [s * (30.5 + t), b, a],
      q => {
        const f = Math.max(0, q[2] + 30) / 30, h = Math.max(0, q[1] - 62) / 45;
        q[0] += s * (3.6 * f * f * (0.3 + h) + 1.2 * h);
        q[2] -= Math.max(0, q[1] - ACH_BOTTOM) * ACH_RAKE * 0.85;
        q[1] += lift;
      });
    cloth(wing.geo); welt(wing.seams[1]);

    // legs: turned at the front, plain raked ones behind
    const front = achLeg(THREE, phone, leg + 1.5); front.translate(s * 32, 0, 29); hard.push({geo: front, colour: ACH.wood});
    const rear = new THREE.CylinderGeometry(3, 1.5, leg + 3, phone ? 7 : 10, 3);
    const rp = rear.attributes.position;
    for(let i = 0; i < rp.count; i++){ const t = 0.5 - rp.getY(i) / (leg + 3); rp.setZ(i, rp.getZ(i) - 6 * t * t); rp.setY(i, rp.getY(i) + (leg + 3) / 2); }
    rear.computeVertexNormals(); rear.translate(s * 32, 0, -28); hard.push({geo: rear, colour: ACH.wood});
  }

  const map = roomTex(THREE, achVelvet());
  const velvet = new THREE.MeshPhysicalMaterial({vertexColors: true, map, bumpMap: map, bumpScale: 0.35, roughness: 0.9, specularIntensity: 0.25,
    sheen: 1, sheenRoughness: 0.48, sheenColor: new THREE.Color(ACH.sheen)});
  const grain = roomTex(THREE, achGrain());
  const wood = new THREE.MeshPhysicalMaterial({vertexColors: true, map: grain, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3});
  const group = new THREE.Group();
  const softGeo = achMerge(THREE, soft, phone ? 10 : 20, 22), hardGeo = achMerge(THREE, hard, 8, 14);
  const cm = new THREE.Mesh(softGeo, velvet), wm = new THREE.Mesh(hardGeo, wood);
  cm.name = 'velvet'; wm.name = 'wood';
  cm.castShadow = cm.receiveShadow = wm.castShadow = wm.receiveShadow = true;
  const shadowMap = new THREE.CanvasTexture(achShadow());
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(94, 94), new THREE.MeshBasicMaterial({map: shadowMap, transparent: true, depthWrite: false}));
  floor.name = 'contact'; floor.rotation.x = -Math.PI / 2; floor.position.y = 0.3;
  group.add(cm, wm, floor);
  group.userData.triangles = (softGeo.attributes.position.count + hardGeo.attributes.position.count) / 3 + 2;
  return group;
}
