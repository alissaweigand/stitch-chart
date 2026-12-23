/* ---------- a scarf or blanket lies folded on the mat instead of standing up ---------- */
// Which pieces: the only piece on its board, knit flat, a full rectangle that is not part of a sweater.
//   scarf:   at least 90 cm long and 4.5 times as long as wide. Three lengths side by side, flipping over at each
//            turn (front, back, front).
//   blanket: otherwise, at least 45 cm both ways. Turned face down and folded up, so its front ends on top: in half
//            each way, the long way in three when it is 100 cm or more.
// Everything else stays as before. The folds bend the cloth round real creases, so no length changes on the way.
// Sizes in cm. `a` runs along the knitting's long side and `b` across it, both from the middle.
const POSE_SCARF_LONG = 90, POSE_SCARF_RATIO = 4.5, POSE_BLANKET_SHORT = 45, POSE_THIRDS = 100, POSE_FILL = 0.97;
const POSE_THICK = 0.9;   // the cloth
const POSE_TURN = 0.2;    // share of the folding a blanket takes to turn face down
// The folding starts early and the camera takes longer to come down (camera-move.js), so that a long scarf is
// drawing itself in while the camera approaches, and never runs far out of the picture.
const POSE_FROM = 0.1, POSE_STEP = 0.8;

function poseKind(v, pieceCount, sw, rh){
  const kind = v.piece && v.piece.kind;
  if(pieceCount !== 1 || v.round || kind === 'front' || kind === 'back' || kind === 'sleeve') return null;
  // shaped pieces (necklines, triangles) don't fold like a rectangle
  if(v.cells.filter(c => c !== NS).length < POSE_FILL * v.cols * v.rows) return null;
  const w = v.cols * sw, h = v.rows * rh, long = Math.max(w, h), short = Math.min(w, h);
  if(long >= POSE_SCARF_LONG && long >= POSE_SCARF_RATIO * short) return 'scarf';
  return short >= POSE_BLANKET_SHORT ? 'blanket' : null;
}

const poseEase = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

// One fold of the point p = {a, b, h}: what lies beyond the line n.(a, b) = c is turned back over it, round an
// axis at height P. Layers turn on circles round the same centre, so none passes through another.
// A fold is made by rolling: the line starts at the piece's far edge and travels to its place, so the cloth
// stays low on the table instead of swinging through the air. Returns how far round the bend the point is (0..1).
// a0: the point's place along the knitting, for a fold through several layers (f.soft).
function poseFold(p, f, c, a0){
  const d = f.n[0] * p.a + f.n[1] * p.b - c;
  if(d <= 0) return 0;
  const r = Math.max(0.05, f.P - p.h);
  // The outer layers go a longer way round, so their ends stop short. That step is eased over a few cm along the
  // fold (f.soft, the layer's height there): taken all at once it would stretch the cloth at the earlier creases.
  const len = Math.PI * (f.soft ? f.P - f.soft(a0) : r), turn = Math.PI * d / len;
  const at = d < len ? r * Math.sin(turn) : len - d, up = d < len ? r * (1 - Math.cos(turn)) : 2 * r;
  p.a += f.n[0] * (at - d); p.b += f.n[1] * (at - d); p.h += up;
  return Math.min(1, d / len);
}

// The folded shape of a W x L piece. zones: where the creases are, as ranges of a and b that need close vertices.
function posePlan(kind, W, L){
  const plan = {kind, W, L, thick: POSE_THICK, folds: [], zones: {a: [], b: []}};
  if(kind === 'scarf'){
    // the three lengths lean apart just enough to overlap only near the turns
    const th = Math.max(16, Math.min(28, Math.asin(Math.min(1, 3 * W / (0.4 * L))) * 90 / Math.PI)) * Math.PI / 180;
    const T = plan.gap = 1.4, len = Math.PI * T / 2, n = [Math.cos(th), -Math.sin(th)], n2 = [-n[0], -n[1]];
    const d2 = [-Math.cos(2 * th), Math.sin(2 * th)];                  // which way the middle length runs
    const p2 = [-L / 6 + d2[0] * L / 3, d2[1] * L / 3];                 // the middle of the second crease
    plan.folds.push({n, c: -n[0] * L / 6 - len / 2, P: T / 2},
      {n: n2, c: n2[0] * p2[0] + n2[1] * p2[1] - len / 2, P: 1.5 * T, only: a => a > 0});
    plan.d2 = d2; plan.yaw = th;
    const spread = W / 2 * Math.tan(th) + len;
    plan.zones.a.push([-L / 6 - spread, -L / 6 + spread], [L / 6 - spread, L / 6 + spread]);
  } else {
    const T = plan.gap = 1.2, len = h => Math.PI * h;
    const zone = (axis, at, r) => plan.zones[axis].push([at - len(r) - 1, at + len(r) + 1]);
    let layers = 2, high;
    const step = (a, at) => poseEase((a - at) / 11 + 0.5);
    if(L >= POSE_THIRDS){
      plan.folds.push({n: [1, 0], c: L / 6 - len(T / 2) / 2, P: T / 2}, {n: [-1, 0], c: L / 6 - len(T) / 2, P: T});
      zone('a', L / 6, T); zone('a', -L / 6, T); layers = 3;
      high = a => T * step(a, L / 6) + 2 * T * step(-a, L / 6);
    } else {
      plan.folds.push({n: [1, 0], c: -len(T / 2) / 2, P: T / 2}); zone('a', 0, T / 2);
      high = a => T * step(a, 0);
    }
    // several layers at once: each bends from the same line, round the same axis. The line is set back so the top
    // and bottom edges meet; the layers inside, which go a shorter way round, stop a little short, out of sight.
    const P = (layers - 0.5) * T;
    plan.folds.push({n: [0, 1], c: -len(P) / 2, P, soft: high});
    plan.zones.b.push([-len(P) / 2 - 1, len(P) / 2 + 1]);
    // first of all it is rolled over, face down, so that it is the front that ends on top
    plan.turn = {n: [0, 1], c: -W / 2 - len(T / 2), P: T / 2, from: W / 2};
    plan.yaw = -Math.PI / 2 - 0.16;   // the long way across the view, a little askew, the open edges in front
  }
  // where each fold's line starts: just at the far edge of what it is going to move
  plan.folds.forEach((f, i) => {
    f.from = f.c;
    for(let x = 0; x <= 40; x++) for(let y = 0; y <= 40; y++){
      const a = (x / 40 - .5) * L, b = (y / 40 - .5) * W;
      if(f.only && !f.only(a)) continue;
      const p = {a, b, h: 0};
      if(plan.turn){ poseFold(p, plan.turn, plan.turn.c); p.b += W; p.h = 0; }
      plan.folds.slice(0, i).forEach(g => { if(!g.only || g.only(a)) poseFold(p, g, g.c, a); });
      f.from = Math.max(f.from, f.n[0] * p.a + f.n[1] * p.b);
    }
  });
  // where the middle of it all ends up, to bring it to the middle of the mat
  plan.centre = [0, 0];
  const lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for(let i = 0; i <= 40; i++) for(let j = 0; j <= 40; j++){
    const q = poseAt(plan, (i / 40 - .5) * L, (j / 40 - .5) * W, 1);
    [q[0], q[2]].forEach((x, c) => { lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); });
  }
  plan.centre = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  return plan;
}

// Where the point (a, b) of the cloth is at k (0 flat .. 1 folded): [x, height above the flat piece, z].
// flatYaw: which way the piece lies on the chart (0: knitted up the chart, PI/2: across it).
function poseAt(plan, a, b, k, flatYaw){
  const p = {a, b, h: 0}, folding = plan.turn ? (k - POSE_TURN) / (1 - POSE_TURN) : k;
  const along = (f, x) => f.from + (f.c - f.from) * x;
  let lift = 0;
  if(plan.turn){
    const t = plan.turn;
    // it is slid back as it rolls, so it ends where it lay
    if(k < POSE_TURN){ const x = poseEase(k / POSE_TURN); poseFold(p, t, along(t, x)); p.b += plan.W * x; }
    else {
      // all of it is face down now and one layer up: count from there, and let it settle onto the table
      poseFold(p, t, t.c); p.b += plan.W; p.h = 0; lift = 2 * t.P * (1 - poseEase((k - POSE_TURN) / 0.08));
    }
  }
  const n = plan.folds.length, part = i => poseEase(folding * n - i);
  const bend = plan.folds.map((f, i) => folding > i / n && (!f.only || f.only(a)) ? poseFold(p, f, along(f, part(i)), a) : 0);
  if(plan.kind === 'scarf'){
    // the lengths are one layer higher each only where they really lie over each other; elsewhere on the mat
    const T = plan.gap, near = d => poseEase(1 - (d - plan.W / 2) / 12);
    const on1 = near(Math.abs(p.b)), d2 = plan.d2, on2 = near(Math.abs(d2[0] * p.b - d2[1] * (p.a + plan.L / 6)));
    const down2 = T - T * on1, down3 = 2 * T - on2 * (T * on1 + T);
    const down = a > 0 ? down2 + (down3 - down2) * bend[1] : down2 * bend[0];
    p.h = Math.max(0, p.h - down * part(1));
  }
  const s = poseEase(k), from = flatYaw || 0, yaw = from + (plan.yaw - from) * s, cos = Math.cos(yaw), sin = Math.sin(yaw);
  return [p.b * cos + p.a * sin - plan.centre[0] * s, p.h + lift, -p.a * cos + p.b * sin - plan.centre[1] * s];
}

// Sets up the folding of assembly piece p (one vertex per p.qf, p.jf). The front faces are placed by write();
// update() gives the cloth its thickness (front and back faces either side of the folded sheet, strips to close
// the edges) and lays a soft shadow under it.
function posePiece(THREE, p, kind, sw, rh, baseY, hexOf){
  const w = p.cols * sw, h = p.rows * rh, upright = h >= w;
  const plan = posePlan(kind, Math.min(w, h), Math.max(w, h)), yaw0 = upright ? 0 : Math.PI / 2;
  const centre = [(p.q0 + p.cols / 2), (p.r0 + p.rows / 2)];
  const ab = (q, j) => upright ? [(p.rows / 2 - j) * rh, (q - p.cols / 2) * sw] : [(q - p.cols / 2) * sw, (j - p.rows / 2) * rh];
  // the stitch columns and rows that need their own vertices for the creases to bend smoothly
  const lines = axis => {
    const n = axis === 'x' ? p.cols : p.rows, s = axis === 'x' ? sw : rh;
    const zones = plan.zones[(axis === 'x') === upright ? 'b' : 'a'], out = [];
    for(let i = 0; i <= n; i += Math.max(1, Math.floor(0.7 / s))){
      const c = (axis === 'y' && upright ? n / 2 - i : i - n / 2) * s;
      if(zones.some(z => c >= z[0] && c <= z[1])) out.push(i);
    }
    return out;
  };
  return {plan, lines,
    // world x, y, z of the middle of the cloth under every vertex at k
    place(out, k, flatX, flatZ){
      const mid = baseY + POSE_THICK / 2 * Math.min(1, 4 * k), stay = 1 - poseEase(k);
      for(let v = 0; v < p.n; v++){
        const [a, b] = ab(p.qf[v], p.jf[v]), q = poseAt(plan, a, b, k, yaw0);
        out[3 * v] = q[0] + flatX * stay; out[3 * v + 1] = mid + q[1]; out[3 * v + 2] = q[2] + flatZ * stay;
      }
    },
    flatCentre: (cols, rows) => [(centre[0] - cols / 2) * sw, (centre[1] - rows / 2) * rh],
    dress(){ return poseDress(THREE, p, hexOf, baseY); },
  };
}

function poseDress(THREE, p, hexOf, baseY){
  const meshes = [], W = p.W1, H = p.H1;
  // round the outline once: top row, right side, bottom row, left side
  const ring = [];
  for(let i = 0; i < W - 1; i++) ring.push(i);
  for(let j = 0; j < H - 1; j++) ring.push(j * W + W - 1);
  for(let i = W - 1; i > 0; i--) ring.push((H - 1) * W + i);
  for(let j = H - 1; j > 0; j--) ring.push(j * W);
  const n = ring.length, pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3), col = new Float32Array(n * 6), index = [];
  const cell = v => {
    const q = Math.min(p.cols - 1, Math.floor(p.qf[v])), r = Math.min(p.rows - 1, Math.floor(p.jf[v]));
    return p.v.cells[r * p.cols + q];
  };
  ring.forEach((v, i) => {
    const c = new THREE.Color(hexOf(cell(v))).multiplyScalar(0.8);
    c.toArray(col, 6 * i); c.toArray(col, 6 * i + 3);
    const a = 2 * i, b = 2 * ((i + 1) % n);
    if(cell(v) !== NS) index.push(a, a + 1, b, b, a + 1, b + 1);   // no edge where a stitch or two are left out
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(index);
  const edge = new THREE.Mesh(g, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide}));
  edge.name = 'edge'; edge.frustumCulled = false; meshes.push(edge);

  // the soft shadow: the folded outline seen from above, blurred, fading in as it folds
  const xz = new Float32Array(p.n * 3);
  p.pose.place(xz, 1, 0, 0);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for(let v = 0; v < p.n; v++){ x0 = Math.min(x0, xz[3 * v]); x1 = Math.max(x1, xz[3 * v]); z0 = Math.min(z0, xz[3 * v + 2]); z1 = Math.max(z1, xz[3 * v + 2]); }
  const pad = 7, px = 4;   // cm round it, pixels per cm
  const c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0 + 2 * pad) * px); c.height = Math.ceil((z1 - z0 + 2 * pad) * px);
  const x = c.getContext('2d'), far = c.width + 50;
  x.shadowColor = '#000'; x.shadowBlur = 3 * px; x.shadowOffsetX = far;
  // drawn off the canvas, so only the blurred shadow lands on it; one path per stretch keeps overlaps solid
  const at = v => [(xz[3 * v] - x0 + pad) * px - far, (xz[3 * v + 2] - z0 + pad) * px];
  for(let j = 0; j < H - 1; j++) for(let i = 0; i < W - 1; i++){
    const a = j * W + i; x.beginPath();
    [a, a + 1, a + W + 1, a + W].forEach(v => x.lineTo(...at(v)));
    x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2 * pad, z1 - z0 + 2 * pad).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({map: tex, color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, opacity: 0}));
  shade.name = 'poseShadow'; meshes.push(shade);

  const faces = [];
  for(let j = 0; j < H - 1; j++) for(let i = 0; i < W - 1; i++){ const a = j * W + i; faces.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const nor = new Float32Array(p.n * 3);
  // pts: the folded outline, for the camera to frame
  return {meshes, size: {w: x1 - x0, d: z1 - z0, h: Math.max(...Array.from({length: p.n}, (_, v) => xz[3 * v + 1])),
    pts: ring.map(v => [xz[3 * v], xz[3 * v + 1], xz[3 * v + 2]])},
    // mid: the folded sheet. Fills front and back half the cloth's thickness either side of it.
    // hover: how far the assembly's group is raised, which everything in it has to take off.
    // sheet, stand: where each point is when the piece is stood up, and how far it has gone there (0..1).
    update(mid, front, back, k, hover, sheet, stand){
      gsNormals(mid, faces, nor);
      const t = POSE_THICK / 2 * Math.min(1, 4 * k);
      for(let v = 0; v < 3 * p.n; v++){ front[v] = mid[v] + nor[v] * t; back[v] = mid[v] - nor[v] * t; }
      for(let v = 1; v < 3 * p.n; v += 3){ front[v] -= hover; back[v] -= hover; }
      if(stand) for(let v = 0; v < 3 * p.n; v++){ front[v] += (sheet[v] - front[v]) * stand; back[v] += (sheet[v] - back[v]) * stand; }
      ring.forEach((v, i) => {
        for(let m = 0; m < 3; m++){ pos.array[6 * i + m] = front[3 * v + m]; pos.array[6 * i + 3 + m] = back[3 * v + m]; }
      });
      pos.needsUpdate = true; g.computeVertexNormals();
      edge.visible = k > 0 && stand < 1;
      shade.position.set((x0 + x1) / 2, baseY - 0.01 - hover, (z0 + z1) / 2);
      shade.material.opacity = 0.5 * poseEase(2 * k - 1) * (1 - stand); shade.visible = k > 0.5 && stand < 1;
    },
    dispose(){ meshes.forEach(m => { m.geometry.dispose(); if(m.material.map) m.material.map.dispose(); m.material.dispose(); }); },
  };
}
