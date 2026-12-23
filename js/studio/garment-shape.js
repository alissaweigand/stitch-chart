/* ---------- garment shapes: where each flat point goes when the pieces join ---------- */
// Pure maths for the studio's assembly (js/studio/assembly.js): which seams a board has, the cross-section a
// body or sleeve wraps round (a lens at r = 0, an ellipse at r = 1, same length all the way), and the small
// helpers the placement uses, plus the invisible form a sweater is worn on and the sleeve's line and tube.
// Lengths are cm. Nothing here touches three.js.

// Seam parts: boardSeams groups pairs by letter; E and F hold both the body's side seam and a sleeve's own
// underarm seam, so they split into `<letter>-body` and `<letter>-sleeve`. A to D keep their letter.
// pairs: [[edgeA, edgeB], ...] as boardSeams gives them (cells in board coordinates); pieces: the ids they join.
// A sleeve with a flat top (no shaped cap) has no C or D on the board; flatTopSeams adds them.
function seamParts(board){
  const out = [];
  boardSeams(board).forEach(s => {
    const groups = new Map();
    s.pairs.forEach(([a, b]) => {
      const ra = pieceAt(board, a[0].q, a[0].r), rb = pieceAt(board, b[0].q, b[0].r);
      if(!ra || !rb) return;
      const key = s.letter === 'E' || s.letter === 'F' ? s.letter + (ra.id === rb.id ? '-sleeve' : '-body') : s.letter;
      if(!groups.has(key)) groups.set(key, {key, letter:s.letter, pairs:[], pieces:[]});
      const g = groups.get(key); g.pairs.push([a, b]);
      [ra.id, rb.id].forEach(id => { if(!g.pieces.includes(id)) g.pieces.push(id); });
    });
    groups.forEach(g => out.push(g));
  });
  flatTopSeams(board, out);
  return out.sort((a, b) => a.key.localeCompare(b.key));
}
// A flat-topped sleeve is sewn into the armhole by its top row, half to the front and half to the back.
function flatTopSeams(board, out){
  const view = id => { const rec = (board.pieces || []).find(r => r.id === id); return rec && pieceView(board, rec); };
  const onBoard = (v, cells) => cells.map(c => ({q:c.q + v.q0, r:c.r + v.r0}));
  const [F, B] = ['front', 'back'].map(kind => { const rec = (board.pieces || []).find(r => r.kind === kind), v = rec && view(rec.id);
    return v && {id:rec.id, arm:pieceEdges(v, kind).arm.map(a => onBoard(v, a))}; });
  if(!F || !B) return;
  // E is the wearer's right sleeve, sewn in by C; F the left, by D
  [['E-sleeve', 'C', 1, 0], ['F-sleeve', 'D', 0, 1]].forEach(([under, key, first, second]) => {
    const u = out.find(g => g.key === under), v = u && view(u.pieces[0]);
    if(!v || out.some(g => g.key === key) || pieceEdges(v, 'sleeve').cap.length) return;
    const top = onBoard(v, rowExtents(v).T.map((r, q) => ({q, r})).filter(c => c.r >= 0));
    const h = Math.ceil(top.length / 2), left = top.slice(0, h), right = top.slice(h).reverse();   // each from the underarm up
    // C takes the right half to the front, D the left
    const pairs = [[first ? right : left, F.arm[first ? 0 : 1]], [first ? left : right, B.arm[first ? 1 : 0]]].filter(([a, b]) => a.length && b.length);
    if(pairs.length === 2) out.push({key, letter:key, pairs, pieces:[u.pieces[0], F.id, B.id]});
  });
}

// One half of the closed curve, from the seam at s = 0 (x = -W/2) over the front (+z) to the seam at s = 0.5
// (x = +W/2), for a unit-wide piece. u runs 0..1 along the half. The lens is a shallow circular arc (depth 15 %
// of the width, crisp corners); the ellipse is 60 % deep. Mixing them point by point keeps both corners fixed.
const GS_LENS_DEPTH = 0.15, GS_ROUND_DEPTH = 0.6, GS_SAMPLES = 240;
const gsSectionCache = new Map();
function gsUnitSection(r){
  const key = Math.round(Math.min(1, Math.max(0, r)) * 1000); let hit = gsSectionCache.get(key);
  if(hit) return hit;
  const k = key / 1000, th0 = 2 * Math.atan(GS_LENS_DEPTH), Rl = 0.5 / Math.sin(th0), half = [];
  for(let i = 0; i <= GS_SAMPLES; i++){
    const u = i / GS_SAMPLES, phi = Math.PI * u, a = th0 * (1 - 2 * u);
    const lx = -Rl * Math.sin(a), lz = Rl * (Math.cos(a) - Math.cos(th0));   // circular arc
    const ex = -0.5 * Math.cos(phi), ez = GS_ROUND_DEPTH / 2 * Math.sin(phi);   // half ellipse
    half.push([(1 - k) * lx + k * ex, (1 - k) * lz + k * ez]);
  }
  const pts = half.concat(half.slice(0, -1).reverse().map(([x, z]) => [x, -z]));   // back half mirrors the front
  const cum = [0]; for(let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  hit = {pts, cum, len:cum[cum.length - 1]};
  gsSectionCache.set(key, hit); return hit;
}
// crossSection(perimeter, r) -> s => {x, z}: s in [0, 1) by arc length, seams at s = 0 and 0.5, front at +z.
// The returned function also carries `.W` and `.D` (width and depth in cm).
function crossSection(perimeter, r){
  const U = gsUnitSection(r), k = perimeter / U.len, n = U.pts.length - 1;
  const f = s => {
    s = s - Math.floor(s); const a = s * U.len;
    let lo = 0, hi = n; while(hi - lo > 1){ const m = (lo + hi) >> 1; if(U.cum[m] <= a) lo = m; else hi = m; }
    const t = (a - U.cum[lo]) / ((U.cum[hi] - U.cum[lo]) || 1), p = U.pts[lo], q = U.pts[hi];
    return {x:(p[0] + (q[0] - p[0]) * t) * k, z:(p[1] + (q[1] - p[1]) * t) * k};
  };
  const xs = U.pts.map(p => p[0]), zs = U.pts.map(p => p[1]);
  f.W = (Math.max(...xs) - Math.min(...xs)) * k; f.D = (Math.max(...zs) - Math.min(...zs)) * k;
  return f;
}

const gsClamp = (x, a, b) => Math.min(b, Math.max(a, x));
const gsSmooth = x => { x = gsClamp(x, 0, 1); return x * x * (3 - 2 * x); };
const gsLerp = (a, b, t) => a + (b - a) * t;
// How far round the shoulder's cross-section has opened at x = distance below the shoulder / zone height:
// a straight wedge when pointed (crisp ridge), a quarter sine wave when round (smooth curve over the shoulder;
// not a quarter ellipse, whose vertical start would stretch the top row of stitches).
function gsTaper(x, r){
  x = gsClamp(x, 0, 1);
  return (1 - r) * x + r * Math.sin(Math.PI / 2 * x);
}

// Vertex normals of an indexed mesh, straight on the arrays: the same result as three's computeVertexNormals at a
// fraction of the time, which matters while a handle is being dragged.
function gsNormals(pos, index, nor){
  nor.fill(0);
  for(let i = 0; i < index.length; i += 3){
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = pos[a] - pos[b], vy = pos[a + 1] - pos[b + 1], vz = pos[a + 2] - pos[b + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    nor[a] += x; nor[a + 1] += y; nor[a + 2] += z; nor[b] += x; nor[b + 1] += y; nor[b + 2] += z; nor[c] += x; nor[c + 1] += y; nor[c + 2] += z;
  }
  for(let i = 0; i < nor.length; i += 3){ const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
}

/* ---- the invisible form ---- */
// A sweater reads as worn when it wraps a body it never shows. The tables are for a body 50 cm wide with the
// underarm 36 cm and the neck 60 cm above the hem; gsForm stretches them to the piece's own width and armhole.
const GS_HALF = [[0,21.8],[5,23.2],[20,21.8],[36,23],[46,20.6],[52,20.8],[57,21]];
const GS_FRONT = [[0,8.2],[5,9],[20,8.8],[40,10.4],[52,8.8],[60,7]];
const GS_BACK = [[0,7.6],[5,8.6],[20,7],[40,9.6],[52,8.5],[60,6]];
const GS_SLOPE = Math.tan(19 * Math.PI / 180);
function gsKey(tab, x){
  if(x <= tab[0][0]) return tab[0][1];
  for(let i = 1; i < tab.length; i++) if(x <= tab[i][0]) return gsLerp(tab[i - 1][1], tab[i][1], gsSmooth((x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0])));
  return tab[tab.length - 1][1];
}
// {width, under, top} of the body piece in cm; armhole false means the sides are never opened
function gsForm({width, under, top, armhole}){
  const k = width / 50, proto = y => y < under ? y * 36 / under : 36 + (y - under) * 24 / Math.max(1, top - under);
  return {k, under, top, ky:top / 60, proto,
    half:y => gsKey(GS_HALF, proto(y)) * k,
    depth:(y, front) => gsKey(front ? GS_FRONT : GS_BACK, proto(y)) * k,
    // half depth of the armhole opening: nothing at the underarm (front meets back there), closing again at the shoulder
    armZ:y => armhole ? 5.6 * k * gsSmooth((y - under) / (0.25 * (top - under))) * gsSmooth((top - 2 - y) / (0.4 * (top - under))) : 0};
}

/* ---- the sleeve: a centreline from the underarm and a tube round it ---- */
const gsAdd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const gsSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const gsDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const gsNorm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const gsMix = (a, b, t) => [gsLerp(a[0], b[0], t), gsLerp(a[1], b[1], t), gsLerp(a[2], b[2], t)];
// The line starts at `from` (cm `len` up the flat sleeve, its underarm row) and walks down to the cuff: 36 degrees
// out, easing to 25 below the elbow and coming a little forward. side is -1 for the wearer's right arm (-x).
// Returns h => {c, d}: the point and downward direction at flat height h.
function gsArmLine(side, from, len){
  const dir = (a, f) => { a *= Math.PI / 180; f *= Math.PI / 180; return gsNorm([side * Math.sin(a), -Math.cos(a) * Math.cos(f), Math.sin(f) * Math.cos(a)]); };
  const d1 = dir(36, 3), d2 = dir(25, 20), step = len / 80, pts = [];
  let p = from;
  for(let i = 0; i <= 80; i++){
    const h = len - i * step, d = gsNorm(gsMix(d1, d2, gsSmooth((0.675 * len - h) / (0.325 * len))));
    pts.push({c:p, d}); p = gsAdd(p, d, step);
  }
  return h => {
    const x = gsClamp((len - h) / step, 0, 79.999), a = Math.floor(x), t = x - a;
    return {c:gsMix(pts[a].c, pts[a + 1].c, t), d:gsNorm(gsMix(pts[a].d, pts[a + 1].d, t))};
  };
}
// A point on the tube. theta: 0 outward, +PI/2 forward, +-PI the underarm seam. width is the flat row (cm), which
// is the way round. r 0 flattens the tube, 1 makes it round. rib: the cuff grips harder.
// Folds die before the seam so its two edges stay one.
function gsTube(side, line, theta, h, width, r, len, rib){
  const {c, d} = line(h);
  let e1 = [side, 0, 0]; e1 = gsNorm(gsAdd(e1, d, -gsDot(e1, d)));
  let e2 = [0, 0, 1]; e2 = gsNorm(gsAdd(gsAdd(e2, d, -gsDot(e2, d)), e1, -gsDot(e2, e1)));
  const ky = len / 40, H = h / ky, bump = (at, w) => Math.exp(-(((H - at) / w) ** 2));
  let rad = width / (2 * Math.PI);
  rad *= 1 - (rib ? 0.2 : 0.1) * (1 - gsSmooth((H - 4.2) / 2.6));   // the cuff
  rad *= 1 + 0.09 * bump(8.6, 2.6);                                  // one soft bunch above it
  const oa = Math.cos(theta), fa = Math.sin(theta), seam = gsSmooth((Math.PI - Math.abs(theta)) / 0.6);
  let f = 0.75 * Math.sin((H - 20.5) * 0.95 + theta * 0.5) * bump(20.5, 4.2) * gsSmooth(-oa * 0.55 + fa * 0.85 + 0.35);   // two broad folds in the crook of the elbow
  f += 0.6 * Math.sin((H - 31) * 0.62 - theta * 1.1) * bump(31, 4.5) * gsSmooth(0.35 - oa);                               // drag under the arm
  rad += f * 0.65 * seam;
  const sag = 0.9 * bump(18, 8) * Math.max(0, -oa);
  return gsAdd(gsAdd(gsAdd(c, e1, oa * rad * gsLerp(1.15, 0.92, r) - sag * 0.6), e2, fa * rad * gsLerp(0.45, 1.05, r)), [0, 1, 0], -sag);
}
