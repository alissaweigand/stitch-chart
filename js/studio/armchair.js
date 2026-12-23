/* ---------- the two blue armchairs: one chair, and where the pair stands ---------- */
// A smooth-backed wingback in deep blue velvet with slim piping, one plump seat cushion and turned legs.
// Upholstery is two soft primitives (a padded outline and a rounded cushion), bent into shape, piped along
// their own edges, then given baked contact shading. Centimetres; the chair faces +z and stands on y = 0.
// Nothing here runs at load time; needs roomCanvas, roomTex, roomRand (room.js, books.js).

const ACH = {blue: '#2C467A', pipe: '#5170A8', sheen: '#7E9CDD', wood: '#7A4522'};
// A curve is cut where it bends: a new point every `len` cm or `turn` radians, whichever comes first. That keeps
// the outlines round without spending triangles on the straight runs.
const ACH_PIPE = {full: {len: 9, turn: 0.3}, phone: {len: 14, turn: 0.52}};

// n + 1 points along a dense line (n if it is closed), crowded into the bends
function achAlong(THREE, dense, {len, turn}, count){
  const at = [0];
  for(let i = 1; i < dense.length; i++){
    const a = dense[i].clone().sub(dense[i - 1]), b = i + 1 < dense.length ? dense[i + 1].clone().sub(dense[i]) : a;
    at.push(at[i - 1] + a.length() / len + a.angleTo(b) / turn);
  }
  const total = at[at.length - 1], n = count || Math.ceil(total), out = [];
  for(let k = 0, i = 1; k <= n; k++){
    const want = total * k / n;
    while(i < dense.length - 1 && at[i] < want) i++;
    out.push(dense[i - 1].clone().lerp(dense[i], (want - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  }
  return out;
}
const achCurve = (THREE, pts, closed) =>
  new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)), closed, 'centripetal').getPoints(pts.length * 24);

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

// Sews a face shut: its last ring is long and very thin, so its two sides are zipped together from the bottom up.
// `base` is where that ring's points start; `flip` is for the rear face, which turns the other way.
function achClose(O, base, flip, idx){
  const n = O.length, low = O.reduce((m, p, i) => p.y < O[m].y ? i : m, 0), high = O.reduce((m, p, i) => p.y > O[m].y ? i : m, 0);
  const chain = step => { const c = [low]; while(c[c.length - 1] !== high) c.push((c[c.length - 1] + step + n) % n); return c; };
  const a = chain(1), b = chain(-1);
  const add = (x, y, z) => idx.push(base + x, base + (flip ? z : y), base + (flip ? y : z));
  for(let i = 0, j = 0; i < a.length - 1 || j < b.length - 1;){
    if(j >= b.length - 1 || (i < a.length - 1 && O[a[i + 1]].y <= O[b[j + 1]].y)){ add(a[i], a[i + 1], b[j]); i++; }
    else { add(a[i], b[j + 1], b[j]); j++; }
  }
}

// A padded panel: a 2D outline given thickness, its edges rolled over with radius r, both faces domed.
// to3(a, b, t) maps outline coordinates and thickness into the chair; `rings` are the steps across each face.
// The faces close onto the upright line `spine` = [x, lowest, highest], so a tall shape never folds over.
// Returns the two seam rings, for piping.
function achPad(THREE, outline, {half, r, dome, n, bevel, rings, spine}, to3, deform){
  const O = achAlong(THREE, achCurve(THREE, outline, true), {len: 6, turn: 0.35}, n).slice(0, n);
  let area = 0; for(let i = 0; i < n; i++){ const p = O[i], q = O[(i + 1) % n]; area += p.x * q.y - q.x * p.y; }
  const sign = area > 0 ? 1 : -1;
  const inward = O.map((p, i) => { const a = O[(i + n - 1) % n], b = O[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return [-sign * dy / l, sign * dx / l]; });
  const ring = (inset, shrink, t) => O.map((p, i) => {
    const a = p.x + inward[i][0] * inset, b = p.y + inward[i][1] * inset, sy = Math.max(spine[1], Math.min(spine[2], b));
    return to3(spine[0] + (a - spine[0]) * shrink, sy + (b - sy) * shrink, t);
  });
  const face = side => {
    const list = [];
    for(let k = 0; k <= bevel; k++){ const t = k / bevel * Math.PI / 2; list.push(ring(r * (1 - Math.cos(t)), 1, side * (half - r + r * Math.sin(t)))); }
    for(const s of rings) list.push(ring(r, s, side * (half + dome * (1 - s * s))));
    return list;
  };
  const rows = [...face(-1).reverse(), ...face(1)], pos = [], idx = [];
  achGrid(rows, true, pos, idx);
  achClose(O, 0, true, idx); achClose(O, (rows.length - 1) * n, false, idx);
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

// a slim three-sided cord through the given points; `lines` keeps what was drawn
function achPipe(THREE, pts, phone, closed, lines){
  let way = achAlong(THREE, achCurve(THREE, pts, closed), phone ? ACH_PIPE.phone : ACH_PIPE.full);
  const n = way.length - 1;
  const curve = new THREE.Curve();
  curve.getPoint = curve.getPointAt = (t, out = new THREE.Vector3()) => out.copy(way[Math.round(t * n)]);
  curve.getTangent = curve.getTangentAt = (t, out = new THREE.Vector3()) => {
    const i = Math.round(t * n), a = closed ? way[(i + n - 1) % n] : way[Math.max(0, i - 1)], b = closed ? way[(i + 1) % n] : way[Math.min(n, i + 1)];
    return out.copy(b).sub(a).normalize();
  };
  lines.push({closed, points: (closed ? way.slice(0, n) : way).map(p => p.toArray())});
  return new THREE.TubeGeometry(curve, n, 0.42, 3, closed);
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
const ACH_BOTTOM = 40, ACH_RAKE = 0.14;
const achBackW = [[40, 29], [64, 27], [84, 28], [98, 29], [112, 26]];   // half width at each height: a slight waist
const achBackTop = u => 103 + 10 * Math.pow(Math.max(0, 1 - u * u), 0.75) - 5 * Math.pow(Math.abs(u), 8);   // the arched crown
const achBackZ = y => -23 - (y - ACH_BOTTOM) * ACH_RAKE;

// the smooth padded back: fullest across the shoulders, with a swell at the small of the back
function achBack(THREE, phone){
  const side = [40, 52, 64, 74, 84, 94].map(y => [achLerp(achBackW, y), y]), crown = [1, 0.93, 0.75, 0.5, 0.25].map(u => [u * achLerp(achBackW, achBackTop(u)), achBackTop(u)]);
  const mirrored = list => list.map(([x, y]) => [-x, y]).reverse();
  const outline = [[0, 40], [14, 40], ...side, ...crown, [0, achBackTop(0)], ...mirrored(crown), ...mirrored(side), [-14, 40]];
  return achPad(THREE, outline, {half: 5.5, r: 4.5, dome: 2.6, n: phone ? 24 : 38, bevel: phone ? 2 : 3,
      rings: phone ? [0.6, 0.02] : [0.76, 0.42, 0.02], spine: [0, 54, 88]},
    (x, y, t) => [x, y, achBackZ(y) + (t > 0 ? t : t * 0.7)],
    q => { const lumbar = Math.exp(-(((q[1] - 60) / 13) ** 2)) * Math.max(0, 1 - (q[0] / 29) ** 2); if(q[2] > achBackZ(q[1])) q[2] += 2.6 * lumbar; });
}

/* ----- legs ----- */
// turned: a small foot, a long swelling shaft and two beads under the seat
function achLeg(THREE, phone, h){
  const pro = [[0, 0], [1.5, 0.1], [2.0, 0.9], [1.6, 2.0], [1.45, 2.4], [1.9, 3.2], [1.5, 3.9], [2.0, 6], [2.8, 0.62 * h], [3.3, 0.72 * h], [2.3, 0.76 * h], [3.2, 0.82 * h], [2.6, 0.86 * h], [3.4, 0.89 * h], [3.4, h]];
  return new THREE.LatheGeometry((phone ? pro.filter((_, i) => ![1, 3, 5, 11].includes(i)) : pro).map(([r, y]) => new THREE.Vector2(r, y)), phone ? 6 : 8);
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
  for(let i = 0; i < p.count; i++){
    const k = Math.max(0.36, 1 - 0.85 * out[i]) ;
    colour[i * 3] *= k; colour[i * 3 + 1] *= k; colour[i * 3 + 2] *= k * 0.6 + 0.4 * Math.sqrt(k);
  }
}

// joins coloured parts (indexed, smooth normals), bakes the shading, then gives each face its own flat uv
function achMerge(THREE, parts, rays, uvScale){
  const P = [], N = [], C = [], I = [], c = new THREE.Color();
  for(const {geo, colour} of parts){
    const base = P.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
    c.set(colour);
    for(let i = 0; i < p.count; i++){
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b);
    }
    for(const i of geo.index.array) I.push(base + i);
    geo.dispose();
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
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
// the soft shadow on the floor, darker right under each foot
const ACH_SHADOW = {w: 88, d: 86};
function achShadow(){
  const [c, g] = roomCanvas(256, 256), kx = 256 / ACH_SHADOW.w, kz = 256 / ACH_SHADOW.d;
  const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(0,0,0,${a})`); f.addColorStop(0.55, `rgba(0,0,0,${a * 0.7})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  blob(128, 128, 126, 124, 0.55); blob(128, 128, 104, 100, 0.45);
  for(const x of [-32, 32]) for(const z of [-30, 29]) blob(128 + x * kx, 128 + z * kz, 13, 13, 0.75);
  return c;
}

/* ----- the chair ----- */
// The baked shapes and drawn pictures, kept between rooms (the baking is slow). Never drawn themselves (each chair
// gets copies), so nothing here sits on the graphics card.
const achKept = new Map();
function achMake(THREE, phone, leg){
  const soft = [], hard = [], lines = [];
  const cloth = (geo, colour = ACH.blue) => soft.push({geo, colour});
  const welt = (pts, closed = true) => cloth(achPipe(THREE, pts, phone, closed, lines), ACH.pipe);
  const lift = leg - 18;
  const up = q => { q[1] += lift; };

  const back = achBack(THREE, phone);
  back.geo.translate(0, lift, 0); cloth(back.geo);
  welt(back.seams[0].map(([x, y, z]) => [x, y + lift, z]));

  // apron: the upholstered box under the cushion, bowed a little at the front
  const apron = achCushion(THREE, [37, 8, 33], 3, phone ? [4, 1, 3] : [6, 1, 5], 2, q => {
    const x = q[0] / 37;
    if(q[2] > 0) q[2] += 3 * (1 - x * x) * (q[2] / 33);
    q[1] += 26 + lift;
  });
  cloth(apron.geo); welt(apron.seams[1]);

  // the plump seat cushion: crowned on top, full in the sides
  const ch = 7.4;
  const seat = achCushion(THREE, [27, ch, 29.5], 5.8, phone ? [4, 1, 4] : [6, 1, 6], phone ? 2 : 3, q => {
    const x = q[0] / 27, y = q[1] / ch, z = q[2] / 29.5, mid = Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z), belly = 1 - y * y;
    if(y > 0) q[1] += y * 3.8 * Math.pow(mid, 0.6);
    q[0] *= 1 + 0.025 * belly * (1 - z * z); if(z > 0) q[2] += belly * 1.8 * (1 - x * x) + 2.6 * (1 - x * x) * z;
    q[1] += 34 + ch + lift; q[2] += 7;
  });
  cloth(seat.geo); welt(seat.seams[0]); welt(seat.seams[1]);

  for(const s of [-1, 1]){
    // arm: a side wall with a roll that curls outward, dipping as it comes forward
    const section = [[27.5, 24], [27.6, 46], [27.8, 57], [30.4, 62], [35, 63.8], [39.6, 62], [40.9, 56], [39.6, 48], [38.8, 38], [38.4, 24], [33, 21.5]];
    const arm = achPad(THREE, section, {half: 32.5, r: 3.6, dome: 1.1, n: phone ? 19 : 30, bevel: phone ? 1 : 2,
        rings: phone ? [0.55, 0.02] : [0.72, 0.42, 0.02], spine: [33.4, 30, 56]},
      (a, b, t) => [s * a, b, 2 + t],
      q => { const front = Math.max(0, (q[2] - 2) / 32); q[1] -= 3.2 * front * front * Math.max(0, (q[1] - 40) / 24); up(q); });
    cloth(arm.geo); welt(arm.seams[1]);

    // wing: seen from the side (a = forwards, b = up), then flared out
    const outline = [[-30, 46], [-30, 80], [-30.5, 100], [-25, 108], [-17, 105], [-11, 95], [-8, 82], [-3, 72], [5, 65], [11, 61], [7, 53], [-12, 46]];
    const wing = achPad(THREE, outline, {half: 4.2, r: 3.4, dome: 1.1, n: phone ? 20 : 32, bevel: phone ? 1 : 2,
        rings: phone ? [0.55, 0.02] : [0.6, 0.02], spine: [-18, 54, 88]},
      (a, b, t) => [s * (30.5 + t), b, a],
      q => {
        const f = Math.max(0, q[2] + 30) / 30, h = Math.max(0, q[1] - 62) / 45;
        q[0] += s * (3.6 * f * f * (0.3 + h) + 1.2 * h);
        q[2] -= Math.max(0, q[1] - ACH_BOTTOM) * ACH_RAKE * 0.85;
        up(q);
      });
    cloth(wing.geo); welt(wing.seams[1]);

    // legs: turned at the front, plain raked ones behind
    const front = achLeg(THREE, phone, leg + 1.5); front.translate(s * 32, 0, 29); hard.push({geo: front, colour: ACH.wood});
    const rear = new THREE.CylinderGeometry(3, 1.5, leg + 3, phone ? 6 : 8, 3);
    const rp = rear.attributes.position;
    for(let i = 0; i < rp.count; i++){ const t = 0.5 - rp.getY(i) / (leg + 3); rp.setZ(i, rp.getZ(i) - 6 * t * t); rp.setY(i, rp.getY(i) + (leg + 3) / 2); }
    rear.computeVertexNormals(); rear.translate(s * 32, 0, -28); hard.push({geo: rear, colour: ACH.wood});
  }

  return {velvet: achMerge(THREE, soft, phone ? 10 : 20, 22), wood: achMerge(THREE, hard, 8, 14),
    cloth: achVelvet(), grain: achGrain(), shadow: achShadow(), lines};
}
// one chair on its own, as a group of `velvet`, `wood` and `contact`. `leg` is the height of the legs.
function buildArmchair(THREE, {phone = false, leg = 18} = {}){
  const key = `${phone} ${leg}`;
  if(!achKept.has(key)) achKept.set(key, achMake(THREE, phone, leg));
  const kept = achKept.get(key);
  const map = roomTex(THREE, kept.cloth);
  const velvet = new THREE.MeshPhysicalMaterial({vertexColors: true, map, bumpMap: map, bumpScale: 0.35, roughness: 0.9, specularIntensity: 0.25,
    sheen: 1, sheenRoughness: 0.48, sheenColor: new THREE.Color(ACH.sheen)});
  const wood = new THREE.MeshPhysicalMaterial({vertexColors: true, map: roomTex(THREE, kept.grain), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3});
  const cm = new THREE.Mesh(kept.velvet.clone(), velvet), wm = new THREE.Mesh(kept.wood.clone(), wood);
  cm.name = 'velvet'; wm.name = 'wood';
  cm.receiveShadow = wm.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ACH_SHADOW.w, ACH_SHADOW.d),
    new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(kept.shadow), transparent: true, depthWrite: false}));
  floor.name = 'contact'; floor.rotation.x = -Math.PI / 2; floor.position.y = 0.3;
  const group = new THREE.Group();
  group.add(cm, wm, floor);
  group.userData.piping = kept.lines;
  return group;
}

// one in each back corner, turned a little towards the table; the second is a copy sharing the first one's shapes
function extrasChairs(THREE, plan){
  const {x, z} = plan.chair;
  // raised on longer legs, so the seat and arms show above the table's edge
  const one = buildArmchair(THREE, {phone: plan.phone, leg: 42});
  // the corner is dim: a little light of their own keeps the blue and the wood readable
  one.getObjectByName('velvet').material.emissive.set(0x040A1C);
  one.getObjectByName('wood').material.emissive.set(0x0E0703);
  one.getObjectByName('contact').position.y = 1.2;   // above the rug
  const size = 0.85;   // fits between the desk and the table's far edge
  return [one, one.clone()].map((group, i) => {
    const s = i ? 1 : -1;
    group.name = s < 0 ? 'armchair-left' : 'armchair-right';
    group.position.set(s * x, ROOM_FLOOR_Y, z); group.rotation.y = -s * 0.2; group.scale.setScalar(size);
    group.getObjectByName('contact').rotation.z = s * 0.2;   // square to the walls
    return group;
  });
}
