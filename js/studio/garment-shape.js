/* ---------- garment shapes: where each flat point goes when the pieces join ---------- */
// Pure maths for the studio's assembly (js/studio/assembly.js): which seams a board has, the cross-section a
// body or sleeve wraps round (a lens at r = 0, an ellipse at r = 1, same length all the way), and the small
// helpers the placement uses. Lengths are cm. Nothing here touches three.js.

// Seam parts: boardSeams groups pairs by letter; E and F hold both the body's side seam and a sleeve's own
// underarm seam, so they split into `<letter>-body` and `<letter>-sleeve`. A to D keep their letter.
// pairs: [[edgeA, edgeB], ...] as boardSeams gives them (cells in board coordinates); pieces: the ids they join.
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
  return out;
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
