/* ---------- the pieces as 3D meshes that lift off the mat and join ---------- */
// buildAssembly(THREE, board, layout, opts) -> {group, setT, setHover, setRound, setInsideOut, setStand, lying, seamKeys, seamMid,
// seamNormal, seamGap, armLine, pieces, centre, radius, setFlat, dispose}. World is cm, y up, table top at y = 0, mat at 0.1.
//
// Every piece is a grid of vertices, one per stitch corner but never more than about 120 x 160 (past that every
// second or third corner is used; the texture still has every stitch). A round piece gets one quad per run of
// stitches instead, like the 3D view's tube). A vertex has a flat spot on the mat and a garment spot. The garment spot comes
// from the maths in garment-shape.js:
//   - front and back are worn on an invisible form: chest, waist and hem, shoulders on a 19 degree line, a neck
//     you can look into, curved armholes left open, a few broad folds, and ribbing pulled in where piece.rib says
//     there is some;
//   - a sleeve is a tube from the underarm, 36 degrees out easing to 25 below a soft elbow; its cap rows are curves
//     from the tube into the armhole (the body's arm edge at the same fraction along it), so they always meet;
//   - after placing, every body seam is pulled onto the middle of its two edges, matched by fraction along each
//     edge, so edges of different lengths still close end to end.
// t: below 0.35 flat on the mat; 0.35 to 0.6 lift (still flat) to a sheet hanging where the piece will be;
// 0.6 to 1 blend flat -> garment.
const ASM_FLAT_Y = 0.25, ASM_SNAP_K = 5, ASM_MAX_COLS = 120, ASM_MAX_ROWS = 160, ASM_PHONE_COLS = 90, ASM_PHONE_ROWS = 120;

function buildAssembly(THREE, board, layout, opts){
  opts = opts || {};
  const group = new THREE.Group(); group.name = 'assembly';
  const rmap = {}, R = key => rmap[key] ?? (opts.seamRound || {})[key] ?? 0.7;
  const sw = 10 / board.gsts, rh = 10 / board.grows, V3 = THREE.Vector3;
  const knitOpt = opts.knitType;
  let stand = 0;   // a folded piece stood up ("Stand up"): 0 lying .. 1 hanging like any other flat piece
  let hover = 40, curT = 0, insideOut = !!opts.insideOut;

  // ---- pieces
  const P = [];
  (board.pieces || []).forEach(rec => {
    const v = pieceView(board, rec); if(!v || !v.cells.some(c => c !== NS)) return;
    P.push({rec, id:rec.id, kind:rec.kind, v, cols:v.cols, rows:v.rows, q0:v.q0, r0:v.r0, round:!!v.round, role:'float', tiles:[]});
  });
  const byId = id => P.find(p => p.id === id);
  const live = (p, q, r) => q >= 0 && r >= 0 && q < p.cols && r < p.rows && p.v.cells[r * p.cols + q] !== NS;

  const hexOf = c => {
    if(typeof c === 'string' && c.startsWith('y:')){ const y = ((board.yarns || []).find(y => y.id === c.slice(2)) || {}); c = y.hex || (y.colours && y.colours[0]); }
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#D9C6A1';   // blank stitches are the bare wool
  };

  // ---- seams, as chains of anchor points (flat cell coordinates, with a fraction along the edge)
  const parts = seamParts(board).filter(s => s.pairs.every(([a, b]) => ownerOf(a) && ownerOf(b)));
  function ownerOf(cells){
    const c = cells[0]; return P.find(p => live(p, c.q - p.q0, c.r - p.r0));
  }
  function chainOf(cells){
    const p = ownerOf(cells), a = cells.map(c => {
      const q = c.q - p.q0, r = c.r - p.r0, pts = [];
      if(!live(p, q - 1, r)) pts.push([q, r + .5]);
      if(!live(p, q + 1, r)) pts.push([q + 1, r + .5]);
      if(!live(p, q, r - 1)) pts.push([q + .5, r]);
      if(!live(p, q, r + 1)) pts.push([q + .5, r + 1]);
      if(!pts.length) pts.push([q + .5, r + .5]);
      return {qa:pts.reduce((s, x) => s + x[0], 0) / pts.length, ja:pts.reduce((s, x) => s + x[1], 0) / pts.length, f:0};
    });
    let len = 0; const cum = [0];
    for(let k = 1; k < a.length; k++){ len += Math.hypot((a[k].qa - a[k - 1].qa) * sw, (a[k].ja - a[k - 1].ja) * rh); cum.push(len); }
    a.forEach((x, k) => { x.f = len > 0 ? cum[k] / len : (a.length > 1 ? k / (a.length - 1) : 0); });
    return {piece:p, a, pos:[], len};
  }
  const S = parts.map(s => ({key:s.key, letter:s.letter, pieces:s.pieces, pairs:s.pairs.map(([a, b]) => ({A:chainOf(a), B:chainOf(b)}))}));
  const seamKeys = S.map(s => s.key);
  const part = key => S.find(s => s.key === key);

  // roles: front + back join into a body; a sleeve whose cap is joined to it hangs from the armhole
  const sideSeam = part('E-body') || part('F-body') || part('A') || part('B');
  const front = sideSeam && byId(sideSeam.pieces[0]), back = sideSeam && byId(sideSeam.pieces[1]);
  if(front && back){ front.role = back.role = 'body'; front.side = 'front'; back.side = 'back'; }
  const sleeves = [];
  P.forEach(p => {
    if(p.kind !== 'sleeve' || p.round) return;
    const under = S.find(s => /-sleeve$/.test(s.key) && s.pieces[0] === p.id);
    const caps = S.filter(s => (s.key === 'C' || s.key === 'D') && s.pieces[0] === p.id);
    const arm = under ? (under.letter === 'E' ? 'right' : 'left') : caps.length ? (caps[0].key === 'C' ? 'right' : 'left') : null;
    if(!arm) return;
    p.arm = arm; p.sgn = arm === 'right' ? -1 : 1; p.underKey = (arm === 'right' ? 'E' : 'F') + '-sleeve'; p.capKey = arm === 'right' ? 'C' : 'D';
    p.role = 'sleeve'; sleeves.push(p);
    if(front && back && caps.length){
      const e = pieceEdges(p.v, 'sleeve'), mid = p.cols / 2;
      caps[0].pairs.forEach(pr => { const left = pr.A.a.reduce((s, x) => s + x.qa, 0) / pr.A.a.length < mid; if(left) p.capL = pr; else p.capR = pr; });
      // (a flat-topped sleeve has no cap: its top row is what goes into the armhole)
      const top = e.cap.length ? e.cap[0].r : Math.min(...rowExtents(p.v).T.filter(r => r >= 0));
      p.jcs = p.capL && p.capR ? top + 1 : 0;
      p.jtop = e.cap.reduce((m, c) => Math.min(m, c.r), top);
    } else p.jcs = 0;
    p.hanging = !!(p.jcs);
  });
  P.forEach(p => { if(p.round) p.role = 'tube'; });
  P.forEach(p => { if(p.role === 'float' && !p.round) p.role = 'sheet'; });

  // ---- a scarf or blanket lies folded on the mat instead (pose.js)
  const lone = P.length === 1 && P[0].role === 'sheet' ? P[0] : null;
  const lie = lone && poseKind(lone.v, (board.pieces || []).length, sw, rh);
  if(lie) lone.pose = posePiece(THREE, lone, lie, sw, rh, ASM_FLAT_Y, hexOf);

  // ---- flat spots
  const flatXZ = (p, qf, jf) => [(p.q0 + qf - board.cols / 2) * sw, (p.r0 + jf - board.rows / 2) * rh];

  // ---- vertex layout: grids for flat pieces, run quads for tubes; both fill p.qf, p.jf (flat cell coords)
  // and p.tiles (index, uv, start, count per texture tile)
  const knit = p => knitOpt || defaultKnitType(p.v);
  P.forEach(p => {
    const v = p.v, ppr = v3dPpr(v), rowPx = v3dRowPx(v, ppr), kt = knit(p);
    p.texF = buildTextures(v, {side:'front', knitType:kt, ppr, rowPx});
    p.texB = buildTextures(v, {side:'back', knitType:kt, ppr, rowPx});
    const qf = [], jf = [], idx = [];   // idx[t] / uv[t] per tile
    if(p.round){
      const rings = roundRings(v), TAU = Math.PI * 2; p.rings = rings;
      p.tubePos = [];
      p.tiles = p.texF.map(t => {
        const start = qf.length, index = [], uv = [];
        for(let r = t.row0; r < t.row0 + t.rows; r++){
          const lv = []; for(let q = 0; q < p.cols; q++) if(v.cells[r * p.cols + q] !== NS) lv.push(q);
          const n = lv.length; if(!n) continue;
          const rb = rings.ringR(r + 1), rt = rings.ringR(r), yb = rings.y[r + 1] - rings.H / 2, yt = rings.y[r] - rings.H / 2;
          const vb = 1 - (r - t.row0 + 1) / t.rows, vt = 1 - (r - t.row0) / t.rows, step = Math.max(1, Math.floor(n / 48));
          for(let k = 0; k < n;){
            let e = k + 1; while(e < n && e - k < step && lv[e] === lv[e - 1] + 1) e++;
            const a0 = TAU * (k / n - .5), a1 = TAU * (e / n - .5), q0 = lv[k], q1 = lv[e - 1] + 1, base = qf.length;
            [[a0, rb, yb, q0, r + 1, vb], [a1, rb, yb, q1, r + 1, vb], [a1, rt, yt, q1, r, vt], [a0, rt, yt, q0, r, vt]].forEach(([a, rr, yy, q, j, vv]) => {
              qf.push(q); jf.push(j); p.tubePos.push(rr * Math.sin(a), yy, rr * Math.cos(a)); uv.push(q / p.cols, vv);
            });
            index.push(base - start, base - start + 1, base - start + 2, base - start, base - start + 2, base - start + 3);
            k = e;
          }
        }
        return {start, count:qf.length - start, index:new Uint32Array(index), uv:new Float32Array(uv), t};
      });
    } else {
      // vertex columns and rows: every stitch corner, or every second or third when the piece is big. Rows always
      // include each texture tile's edges and the sleeve's cap rows, so tiles meet and the cap logic lands on a row.
      const phone = opts.quality === 'phone';
      // a folded piece is flat between its creases, so it needs a point only every cm or so (and close at the creases)
      const cm = p.pose ? 1.2 : 0;
      const sx = Math.max(1, Math.floor(cm / sw), Math.ceil(p.cols / (phone ? ASM_PHONE_COLS : ASM_MAX_COLS))), sy = Math.max(1, Math.floor(cm / rh), Math.ceil(p.rows / (phone ? ASM_PHONE_ROWS : ASM_MAX_ROWS)));
      const xset = new Set([p.cols]), yset = new Set([p.rows]);
      for(let i = 0; i < p.cols; i += sx) xset.add(i);
      for(let j = 0; j < p.rows; j += sy) yset.add(j);
      p.texF.forEach(t => { yset.add(t.row0); yset.add(t.row0 + t.rows); });
      if(p.hanging){ yset.add(p.jcs); yset.add(p.jtop); }
      if(p.pose){ p.pose.lines('x').forEach(i => xset.add(i)); p.pose.lines('y').forEach(j => yset.add(j)); }
      p.xs = [...xset].sort((a, b) => a - b); p.ys = [...yset].sort((a, b) => a - b);
      p.W1 = p.xs.length; p.H1 = p.ys.length;
      p.xi = new Int32Array(p.cols + 1); p.yi = new Int32Array(p.rows + 1);
      p.xs.forEach((q, k) => { p.xi[q] = k; }); for(let q = 1; q <= p.cols; q++) if(!xset.has(q)) p.xi[q] = p.xi[q - 1];
      p.ys.forEach((q, k) => { p.yi[q] = k; }); for(let q = 1; q <= p.rows; q++) if(!yset.has(q)) p.yi[q] = p.yi[q - 1];
      for(let jj = 0; jj < p.H1; jj++) for(let ii = 0; ii < p.W1; ii++){ qf.push(p.xs[ii]); jf.push(p.ys[jj]); }
      const liveBlock = (q0, q1, r0, r1) => { for(let r = r0; r < r1; r++) for(let q = q0; q < q1; q++) if(v.cells[r * p.cols + q] !== NS) return true; return false; };
      p.tiles = p.texF.map(t => {
        const index = [], uv = [], W1 = p.W1, j0 = p.yi[t.row0], j1 = p.yi[t.row0 + t.rows];
        for(let jj = j0; jj <= j1; jj++) for(let ii = 0; ii < W1; ii++) uv.push(p.xs[ii] / p.cols, 1 - (p.ys[jj] - t.row0) / t.rows);
        for(let jj = j0; jj < j1; jj++) for(let ii = 0; ii < W1 - 1; ii++){
          if(!liveBlock(p.xs[ii], p.xs[ii + 1], p.ys[jj], p.ys[jj + 1])) continue;
          const a = (jj - j0) * W1 + ii, b = a + 1, d = a + W1, c = d + 1;
          index.push(a, d, b, b, d, c);   // winding that faces up when flat
        }
        return {start:j0 * W1, count:(j1 - j0 + 1) * W1, index:new Uint32Array(index), uv:new Float32Array(uv), t};
      });
    }
    p.qf = Float32Array.from(qf); p.jf = Float32Array.from(jf); p.n = qf.length;
    p.flat = new Float32Array(p.n * 3);
    for(let k = 0; k < p.n; k++){ const [x, z] = flatXZ(p, p.qf[k], p.jf[k]); p.flat[3 * k] = x; p.flat[3 * k + 1] = ASM_FLAT_Y; p.flat[3 * k + 2] = z; }
    p.base = new Float32Array(p.n * 3); p.garm = new Float32Array(p.n * 3); p.cur = new Float32Array(p.n * 3);
  });

  // ---- bilinear point on a grid piece's garment surface
  function surf(p, arr, qa, ja){
    const i0 = Math.min(p.W1 - 2, p.xi[gsClamp(Math.floor(qa), 0, p.cols)]), j0 = Math.min(p.H1 - 2, p.yi[gsClamp(Math.floor(ja), 0, p.rows)]);
    const fi = gsClamp((qa - p.xs[i0]) / (p.xs[i0 + 1] - p.xs[i0]), 0, 1), fj = gsClamp((ja - p.ys[j0]) / (p.ys[j0 + 1] - p.ys[j0]), 0, 1), o = [0, 0, 0];
    [[0, 0, (1 - fi) * (1 - fj)], [1, 0, fi * (1 - fj)], [0, 1, (1 - fi) * fj], [1, 1, fi * fj]].forEach(([di, dj, w]) => {
      const k = 3 * ((j0 + dj) * p.W1 + i0 + di); o[0] += w * arr[k]; o[1] += w * arr[k + 1]; o[2] += w * arr[k + 2];
    });
    return o;
  }
  // point at fraction f along a chain whose anchors have positions in chain.pos
  function chainAt(ch, f){
    const a = ch.a, pos = ch.pos; if(!a.length) return [0, 0, 0];
    if(f <= a[0].f) return pos[0];
    for(let k = 1; k < a.length; k++) if(f <= a[k].f){
      const t = (f - a[k - 1].f) / ((a[k].f - a[k - 1].f) || 1), p0 = pos[k - 1], p1 = pos[k];
      return [gsLerp(p0[0], p1[0], t), gsLerp(p0[1], p1[1], t), gsLerp(p0[2], p1[2], t)];
    }
    return pos[a.length - 1];
  }
  const placeChain = (ch, arr) => { ch.pos = ch.a.map(x => surf(ch.piece, arr, x.qa, x.ja)); };

  // ---- body: front and back are worn on the invisible form (garment-shape.js); rows are reached by height above the hem
  [front, back].forEach(p => {
    if(!p) return;
    const v = p.v, {L, R: Rt, T} = rowExtents(v), rows = p.rows, cols = p.cols;
    let rt = -1, rb = -1; for(let r = 0; r < rows; r++) if(L[r] >= 0){ if(rt < 0) rt = r; rb = r; }
    const e = pieceEdges(v, p.kind);
    // the sides s = -1 and +1 run up the side edge and then the armhole edge; above the armhole they hold its width
    // (the stepped shoulders are inside it, and must not be stretched out to the side)
    const sideOf = (arm, E) => {
      const out = E.slice();
      if(arm.length){ const rc = Math.min(...arm.map(c => c.r)); for(let r = 0; r < rc; r++) out[r] = E[rc]; }
      return out;
    };
    const eL = sideOf(e.arm[0] || [], L), eR = sideOf(e.arm[1] || [], Rt);
    p.hl = []; p.hr = [];
    for(let j = 0; j <= rows; j++){
      let lo = 0, hi = 0, n = 0;
      for(let r = j - 3; r <= j + 2; r++){ const k = gsClamp(r, rt, rb); if(eL[k] >= 0){ lo += eL[k]; hi += eR[k] + 1; n++; } }
      p.hl.push(n ? lo / n : 0); p.hr.push(n ? hi / n : cols);
    }
    const ra = [0, 1].map(k => (e.arm[k] || []).length ? Math.max(...e.arm[k].map(c => c.r)) : -1);
    p.underRow = ra[0] >= 0 || ra[1] >= 0 ? Math.max(...ra) + 1 : -1;
    // top of the shoulder per column (neck columns borrow the nearest shoulder column)
    const sh = e.shoulder, known = new Array(cols).fill(-1);
    sh.forEach(list => list.forEach(c => { if(known[c.q] < 0 || c.r < known[c.q]) known[c.q] = c.r; }));
    if(!known.some(x => x >= 0)) for(let q = 0; q < cols; q++) known[q] = T[q];
    const col = new Array(cols);
    for(let q = 0; q < cols; q++){ let best = -1, bd = 1e9; for(let k = 0; k < cols; k++) if(known[k] >= 0 && Math.abs(k - q) < bd){ bd = Math.abs(k - q); best = known[k]; } col[q] = best < 0 ? rt : best; }
    p.shTop = col;   // row index of the shoulder top above each cell column
    p.colTop = T;
    // The stepped shoulder is sewn along one smooth sloping line: a straight line through each shoulder's tops
    // (least squares), carried on to the columns beside it. lineY is that line's height, in rows above the hem.
    p.lineY = new Float32Array(cols);
    p.fitLine = (mid, neck) => {
    const fits = sh.map(list => {
      const tops = new Map(); list.forEach(c => { if(Math.abs(c.q + .5 - mid) >= neck && (!tops.has(c.q) || c.r < tops.get(c.q))) tops.set(c.q, c.r); });
      const pts = [...tops].map(([q, r]) => [q + .5, rows - r]); if(!pts.length) return null;
      const n = pts.length, mx = pts.reduce((a, x) => a + x[0], 0) / n, my = pts.reduce((a, x) => a + x[1], 0) / n;
      let sxx = 0, sxy = 0; pts.forEach(([x, y]) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); });
      const b = sxx > 1e-9 ? sxy / sxx : 0;
      return {lo:pts[0][0], hi:pts[0][0], a:my - b * mx, b, pts, at(x){ return this.a + this.b * gsClamp(x, this.lo, this.hi); }};
    }).filter(Boolean);
    fits.forEach(f => { f.lo = Math.min(...f.pts.map(x => x[0])); f.hi = Math.max(...f.pts.map(x => x[0])); });
    for(let q = 0; q < cols; q++){
      let best = null, bd = 1e9; fits.forEach(f => { const d = q + .5 < f.lo ? f.lo - q - .5 : q + .5 > f.hi ? q + .5 - f.hi : 0; if(d < bd){ bd = d; best = f; } });
      p.lineY[q] = best ? best.at(q + .5) : rows - col[q];
    }
    return fits;
    };
    // the neck is between the two shoulders
    const mid = p.mid = (p.hl[rows] + p.hr[rows]) / 2;
    const inner = p.fitLine(mid, 0).map(f => Math.abs(f.lo - mid) < Math.abs(f.hi - mid) ? f.lo : f.hi);
    p.neckHalf = inner.length ? inner.reduce((a, x) => a + Math.abs(x - mid) + .5, 0) / inner.length : cols / 6;
  });
  // A piece with no neck shaping (many written patterns leave the back straight) has "shoulders" that run to the
  // centre. Sewn like that, the other piece's neck corners would be dragged together, so both use the wider neck and
  // the shoulder seams stop at its edge.
  if(front && back){
    const neck = Math.max(front.neckHalf * sw, back.neckHalf * sw, 0.14 * front.cols * sw);
    [front, back].forEach(p => { p.neckHalf = neck / sw; p.fitLine(p.mid, p.neckHalf - 1); });
    ['A', 'B'].forEach(key => { const s = part(key); if(s) s.pairs.forEach(pr => [pr.A, pr.B].forEach(c => {
      const p = c.piece, a = c.a.filter(x => Math.abs(x.qa - p.mid) >= p.neckHalf - 1);
      if(a.length < 2) return;
      let len = 0; const cum = [0];
      for(let k = 1; k < a.length; k++){ len += Math.hypot((a[k].qa - a[k - 1].qa) * sw, (a[k].ja - a[k - 1].ja) * rh); cum.push(len); }
      a.forEach((x, k) => { x.f = len > 0 ? cum[k] / len : k / (a.length - 1); });
      c.a = a; c.len = len;
    })); });
  }
  if(front && back) back.hs = gsClamp(front.rows / back.rows, 0.6, 1.6);
  if(front) front.hs = 1;

  // ---- the form, scaled from the front piece's own width and armhole height
  let form = null, shoulder = null;
  if(front && back){
    const p = front, rows = p.rows, lines = Array.from(p.lineY), top = Math.max(...lines) * rh;
    const armhole = p.underRow >= 0, under = armhole ? (rows - p.underRow) * rh : top * 0.6;
    const at = gsClamp(Math.round(rows - under / rh), 0, rows);
    form = gsForm({width:(p.hr[rows] - p.hl[rows]) * sw, under:Math.min(under, top - 4), top, armhole});
    // the neck's half width on the form, and the height of the shoulder line where the neck starts
    const halfTop = Math.max(1, (p.hr[0] - p.hl[0]) * sw / 2), stretch = form.half(top - 3) / halfTop;
    const flatNeck = p.neckHalf * sw, mid = (p.hl[rows] + p.hr[rows]) / 2;
    const q = gsClamp(Math.round(mid + p.neckHalf - .5), 0, p.cols - 1);
    shoulder = {N:flatNeck * stretch, stretch, NY:p.lineY[q] * rh, at};
    shoulder.y = x => shoulder.NY - Math.max(0, Math.abs(x) - shoulder.N) * GS_SLOPE;
  }
  function computeBody(p){
    const A = R('A'), B = R('B'), rE = R('E-body'), rF = R('F-body'), cs = p.cols, isF = p === front, n = isF ? 1 : -1;
    const tshH = q => (p.rows - p.shTop[q]) * rh * p.hs, lnH = q => p.lineY[gsClamp(q, 0, cs - 1)] * rh * p.hs;
    const topH = q => q >= 0 && q < cs && p.colTop[q] >= 0 ? (p.rows - p.colTop[q]) * rh * p.hs : -1;
    const kx = form.k, ky = form.ky;
    for(let jj = 0; jj < p.H1; jj++){
      const j = p.ys[jj], h = (p.rows - j) * rh * p.hs, cx = (p.hl[j] + p.hr[j]) / 2;
      for(let ii = 0; ii < p.W1; ii++){
        const i = p.xs[ii], halfC = Math.max(1, i < cx ? cx - p.hl[j] : p.hr[j] - cx);
        // Shoulder: the stepped top edge is brought down (or up) onto the smooth seam line; the shift fades out over
        // about 8 cm, and nothing may stand above the line.
        const col = gsClamp(Math.round(i - .5), 0, cs - 1), tsh = tshH(col), dep = tsh - h;
        const lnv = (lnH(i - 1) + lnH(i)) / 2, hh = Math.min(h - (tsh - lnH(col)) * (dep <= 0 ? 1 : 1 - gsSmooth(dep / 8)), lnv);
        // s runs -1 to 1 from the side at -x to the side at +x, xf is the flat distance from the centre line
        const s = n * gsClamp((i - cx) / halfC, -1, 1), xf = n * (i - cx) * sw, half = halfC * sw;
        const h0 = 0.85 * form.under, up = gsSmooth((hh - h0) / Math.max(1, lnv - h0));
        let y = hh + (shoulder.y(xf * shoulder.stretch) - lnv) * up;
        const th = s * Math.PI / 2, A0 = form.half(y), xN = Math.sign(s) * Math.abs(Math.sin(th)) ** 0.9;
        const x = gsLerp(xN * A0, gsClamp(xf, -half, half) * A0 / half, gsSmooth((form.proto(y) - 40) / 14));
        // how round the two sides are: E is the wearer's right (-x), F the left
        const re = gsLerp(rE, rF, gsSmooth((s + 1) / 2)), deep = gsLerp(0.5, 1.15, re);
        const az = form.armZ(y) * deep, D = form.depth(y, isF) * deep;
        let z = az + (D - az) * Math.max(0, Math.cos(th)) ** gsLerp(1.1, 0.55, re);
        // Toward the top edge the two halves come together. Beside the neck that is the shoulder seam; at the neck
        // the front edge comes forward and the back edge goes back, so you can look inside.
        const inNeck = Math.abs(i - cx) < p.neckHalf;
        let d = lnv - hh;
        if(inNeck){
          const a = topH(i - 1), b = topH(i), t = a < 0 ? b : b < 0 ? a : (a + b) / 2;
          if(t >= 0) d = Math.max(0, d - Math.max(0, lnv - t) * gsSmooth((p.neckHalf - Math.abs(i - cx)) / (0.85 * p.neckHalf)));
        }
        const N3 = shoulder.N * 1.05, nk = Math.abs(x) < N3 ? 1 - (x / N3) ** 2 : 0;
        const rs = gsLerp(A, B, gsSmooth(((isF ? s : -s) / 2 + 0.2) / 0.4));
        const tau = d <= 0 ? 0 : gsTaper(d / gsLerp(4, 11, rs), rs);
        z = gsLerp((isF ? 6.6 : -4.2) * kx * nk, n * z, tau) - (1 - tau);
        // ribbing pulls in; soft folds above it and off the underarm, fading out before the side seams
        const H = y / ky, side = Math.abs(s), pull = 1 - (p.rec.rib ? 0.11 : 0.05) * gsSmooth((7.2 - H) / 2.4), fold = (c, w) => Math.exp(-(((H - c) / w) ** 2));
        // a blouse over the hem and one drag from each underarm
        const f = 0.6 * fold(9.6 + 1.4 * side, 2.2) - 0.25 * fold(14.5 + 2 * side, 2.6)
          + 0.7 * Math.sin((H - 27) * 0.42 + side * 5) * fold(29 - 6 * (1 - side), 5.5) * gsSmooth((side - 0.45) / 0.4);
        z += n * f * tau * (1 - side ** 6);
        // a set-in armhole: seen from the front, the seam scoops in above the underarm and comes out to the shoulder
        const au = gsClamp((y - form.under) / Math.max(1, form.top - 2 - form.under), 0, 1);
        const scye = p.underRow >= 0 ? 3 * kx * Math.sin(Math.PI * au ** 0.75) * side ** 4 : 0;
        const k = 3 * (jj * p.W1 + ii); p.base[k] = (x - Math.sign(x) * scye) * pull; p.base[k + 1] = y; p.base[k + 2] = z * pull;
      }
    }
  }

  // ---- sleeves
  sleeves.forEach(p => {
    const v = p.v, {L, R: Rt, T} = rowExtents(v), rows = p.rows; p.vl = []; p.vr = [];
    for(let j = 0; j <= rows; j++){
      let lo = -1e9, hi = 1e9, ulo = 1e9, uhi = -1e9;
      [j - 1, j].forEach(r => { if(r >= 0 && r < rows && L[r] >= 0){ lo = Math.max(lo, L[r]); hi = Math.min(hi, Rt[r] + 1); ulo = Math.min(ulo, L[r]); uhi = Math.max(uhi, Rt[r] + 1); } });
      if(hi - lo < 1){ lo = ulo; hi = uhi; }   // a step wider than the overlap: use the wider row
      p.vl.push(lo); p.vr.push(hi);
    }
    p.colTop = T;
  });
  // Round the arm, theta is 0 on top of the sleeve and +-PI at the underarm seam, + being the front. Low columns are
  // the front of the left sleeve and the back of the right one, so the stitches face out.
  const widthOf = (p, j) => Math.max(0.05, (p.vr[j] - p.vl[j]) * sw);
  const thetaOf = (p, i, j) => (p.arm === 'left' ? -1 : 1) * Math.PI * gsClamp((i - (p.vl[j] + p.vr[j]) / 2) / Math.max(0.05, (p.vr[j] - p.vl[j]) / 2), -1, 1);
  // Where each angle round the cap lands on the armhole: the cap edge and the armhole are matched by fraction of
  // their lengths, from the underarm (PI) to the shoulder (0).
  sleeves.forEach(p => {
    if(!p.hanging) return;
    const jU = p.jcs;
    p.capMap = [[p.capL, 1], [p.capR, -1]].map(([pr]) => {
      const pts = pr.A.a.map(a => [Math.abs(thetaOf(p, a.qa, jU)), a.f]).sort((a, b) => b[0] - a[0]);
      let f = 0; pts.forEach(q => { f = q[1] = Math.max(f, q[1]); });
      return [[Math.PI, 0]].concat(pts, [[0, 1]]);
    });
  });
  const along = (map, th) => {
    for(let k = 1; k < map.length; k++) if(th >= map[k][0]){
      const [t0, f0] = map[k - 1], [t1, f1] = map[k];
      return gsLerp(f0, f1, gsClamp((t0 - th) / ((t0 - t1) || 1), 0, 1));
    }
    return 1;
  };
  // Never let a sleeve sink into the body
  function clearBody(p, q){
    if(q[1] > -3 && q[1] < form.under - 0.5){
      const need = form.half(Math.max(0, q[1])) - 0.4, x = q[0] * p.sgn;
      if(x < need) q[0] = need * p.sgn;
    }
    return q;
  }
  // a sleeve on its own (no body to hang from) is a plain tube straight down
  function computeLoose(p, rs){
    for(let jj = 0; jj < p.H1; jj++){
      const j = p.ys[jj], f = crossSection(widthOf(p, j), rs), span = Math.max(1e-6, p.vr[j] - p.vl[j]);
      for(let ii = 0; ii < p.W1; ii++){
        const u = gsClamp((p.xs[ii] - p.vl[j]) / span, 0, 1), q = f(p.arm === 'left' ? u : 1 - u), k = 3 * (jj * p.W1 + ii);
        p.base[k] = (p.sgn || -1) * q.x; p.base[k + 1] = (p.rows - j) * rh; p.base[k + 2] = q.z;
      }
    }
  }
  function computeSleeve(p){
    const rs = R(p.underKey), rc = R(p.capKey);
    if(!p.hanging){ computeLoose(p, rs); return; }
    const side = p.sgn, jU = p.jcs, len = (p.rows - jU) * rh, ky = len / 40, H0 = len - 9 * ky, wU = widthOf(p, jU);
    const chains = [p.capL.B, p.capR.B], frontChain = p.arm === 'left' ? 0 : 1;   // which half of the cap goes to the front
    // the underarm, where front and back meet, then out to the middle of the sleeve
    const U = gsMix(chainAt(chains[0], 0), chainAt(chains[1], 0), .5); U[2] = -0.5;
    const out = [side * Math.cos(36 * Math.PI / 180), Math.sin(36 * Math.PI / 180), 0];
    const start = gsAdd(U, out, 0.86 * wU / (2 * Math.PI));
    // The line's shape never changes (only where it starts), and the tube round it only with the sleeve's own
    // roundness: both are kept, so dragging a body handle stays quick.
    if(!p.line0) p.line0 = gsArmLine(side, [0, 0, 0], len);
    const line = h => { const a = p.line0(h); return {c:gsAdd(a.c, start), d:a.d}; };
    p.line = line; p.len = len;
    if(!p.tube || p.tube.rs !== rs){
      const rel = new Float32Array(p.n * 3);
      for(let jj = 0; jj < p.H1; jj++){
        const j = p.ys[jj], h = (p.rows - j) * rh; if(h > H0) continue;
        for(let ii = 0; ii < p.W1; ii++) rel.set(gsTube(side, p.line0, thetaOf(p, p.xs[ii], j), h, widthOf(p, j), rs, len, p.rec.rib), 3 * (jj * p.W1 + ii));
      }
      p.tube = {rs, rel};
    }
    // the way round the sleeve at flat height h: the cap leaves the tube at the tube's own width there, not the
    // widest row's, or it would stand out from the arm in a step
    const rowW = h => { const jf = gsClamp(p.rows - h / rh, 0, p.rows), j = Math.min(p.rows - 1, Math.floor(jf)); return gsLerp(widthOf(p, j), widthOf(p, j + 1), jf - j); };
    const ring = (th, h) => clearBody(p, gsTube(side, line, th, h, rowW(h), rs, len, p.rec.rib));
    const shoulderIn = [-side * Math.cos(19 * Math.PI / 180), Math.sin(19 * Math.PI / 180), 0];
    // the cap rows of one angle share their two ends
    const ends = new Map();
    const capEnds = th => {
      const key = Math.round(th * 500); let e = ends.get(key); if(e) return e;
      const P0 = ring(th, H0), Pm = ring(th, H0 - 1);
      const c = (th >= 0) === (frontChain === 0) ? 0 : 1, P1 = chainAt(chains[c], along(p.capMap[c], Math.abs(th)));
      // leave the tube the way it was going, arrive along the cloth of the shoulder (inward at the top, straight under the arm)
      const gap = Math.hypot(...gsSub(P1, P0)), up = (1 + Math.cos(th)) / 2;
      const T0 = gsNorm(gsSub(P0, Pm)).map(x => x * gap);
      const T1 = gsNorm(gsMix(gsNorm(gsSub(P1, P0)), shoulderIn, up * up * 0.9)).map(x => x * gap * (gsLerp(0.15, 0.6, rc) + 0.4 * up));
      ends.set(key, e = [P0, T0, P1, T1]); return e;
    };
    // the height of the cap's edge above each vertex column
    const topH = p.xs.map(i => {
      let sum = 0, n = 0; [i - 1, i].forEach(q => { if(q >= 0 && q < p.cols && p.colTop[q] >= 0){ sum += (p.rows - p.colTop[q]) * rh; n++; } });
      return n ? sum / n : len;
    });
    for(let jj = 0; jj < p.H1; jj++){
      const j = p.ys[jj], h = (p.rows - j) * rh, cap = h > len;
      for(let ii = 0; ii < p.W1; ii++){
        const i = p.xs[ii], th = thetaOf(p, i, cap ? jU : j), k = 3 * (jj * p.W1 + ii);
        let q;
        if(h <= H0) q = clearBody(p, [p.tube.rel[k] + start[0], p.tube.rel[k + 1] + start[1], p.tube.rel[k + 2] + start[2]]);
        else {
          const top = Math.max(len, topH[ii]), t = gsClamp((h - H0) / (top - H0), 0, 1), t2 = t * t, t3 = t2 * t;
          const [P0, T0, P1, T1] = capEnds(th);
          q = [0, 1, 2].map(m => P0[m] * (2 * t3 - 3 * t2 + 1) + T0[m] * (t3 - 2 * t2 + t) + P1[m] * (3 * t2 - 2 * t3) + T1[m] * (t3 - t2));
          if(t < 0.7) clearBody(p, q);
        }
        p.base[k] = q[0]; p.base[k + 1] = q[1]; p.base[k + 2] = q[2];
      }
    }
  }

  // ---- sheets and tubes standing beside the garment
  P.forEach(p => {
    if(p.role === 'tube'){ p.base.set(p.tubePos); }
    else if(p.role === 'sheet'){
      for(let k = 0; k < p.n; k++){ p.base[3 * k] = p.qf[k] * sw; p.base[3 * k + 1] = (p.rows - p.jf[k]) * rh; p.base[3 * k + 2] = 0; }
    }
  });

  // ---- pull body seams together: both edges move to the middle of the pair, matched by fraction
  // Pull seam edges together. jobs: [chainA, chainB, weightByFraction, moveA, moveB]; moveX is how much of the
  // distance that side travels (0.5 and 0.5 meet in the middle; 1 and 0 leave B where it is). Each anchor's move is
  // spread over the vertices within K cells, so the cloth follows its edge instead of tearing. A few passes
  // tighten what the spreading leaves over. Positions are read from, and written to, arr(piece).
  const arrOf = p => p.role === 'body' ? p.garm : p.base;
  function relax(pieceList, jobs, K, passes){
    for(let pass = 0; pass < passes; pass++){
      // first see how far apart the edges still are; stop once they are within 1 mm
      const moves = []; let worst = 0;
      jobs.forEach(([A, B, wt, ma, mb]) => {
        placeChain(A, arrOf(A.piece)); placeChain(B, arrOf(B.piece));
        [[A, B, ma], [B, A, mb]].forEach(([me, you, mv]) => { if(!mv) return; me.a.forEach((x, k) => {
          const y = chainAt(you, x.f), m = me.pos[k], wf = wt(x.f), d = [(y[0] - m[0]) * mv * wf, (y[1] - m[1]) * mv * wf, (y[2] - m[2]) * mv * wf];
          worst = Math.max(worst, Math.hypot(...d) / mv); moves.push([me.piece, x, d]);
        }); });
      });
      if(worst <= 0.1) break;
      const acc = new Map();
      pieceList.forEach(p => { const b = p.acc || (p.acc = {num:new Float32Array(p.n * 3), den:new Float32Array(p.n), tap:new Float32Array(p.n)}); b.num.fill(0); b.den.fill(0); b.tap.fill(0); acc.set(p, b); });
      moves.forEach(([p, x, d]) => {
        const ac = acc.get(p), ii0 = p.xi[Math.max(0, Math.floor(x.qa - K))], ii1 = Math.min(p.W1 - 1, p.xi[Math.min(p.cols, Math.ceil(x.qa + K))] + 1);
        const jj0 = p.yi[Math.max(0, Math.floor(x.ja - K))], jj1 = Math.min(p.H1 - 1, p.yi[Math.min(p.rows, Math.ceil(x.ja + K))] + 1);
        for(let jj = jj0; jj <= jj1; jj++) for(let ii = ii0; ii <= ii1; ii++){
          const ex = p.xs[ii] - x.qa, ey = p.ys[jj] - x.ja, dist = Math.sqrt(ex * ex + ey * ey); if(dist >= K) continue;
          const t = 1 - dist / K, dd = Math.max(0, dist - 0.45), w = t * t / (dd * dd + 0.01), vi = jj * p.W1 + ii;   // anchors sit mid-edge, 0.5 from their vertices
          ac.num[3 * vi] += w * d[0]; ac.num[3 * vi + 1] += w * d[1]; ac.num[3 * vi + 2] += w * d[2];
          ac.den[vi] += w; if(t > ac.tap[vi]) ac.tap[vi] = t;
        }
      });
      acc.forEach((ac, p) => { const arr = arrOf(p); for(let vi = 0; vi < p.n; vi++) if(ac.den[vi] > 0){ const f = gsClamp(ac.tap[vi] * 1.2, 0, 1) / ac.den[vi]; for(let c = 0; c < 3; c++) arr[3 * vi + c] += ac.num[3 * vi + c] * f; } });
    }
  }
  function snapBodies(){
    [front, back].forEach(p => { if(p) p.garm.set(p.base); });
    if(!(front && back)) return;
    const jobs = [];
    ['A', 'B', 'E-body', 'F-body'].forEach(key => { const s = part(key); if(s) s.pairs.forEach(pr => jobs.push([pr.A, pr.B, () => 1, .5, .5])); });
    // the bottom of each armhole is closed up: front and back arm edges meet at the underarm and part gradually,
    // so the sleeve's tube has one point to start from
    ['C', 'D'].forEach(key => { const s = part(key); if(s && s.pairs.length === 2) jobs.push([s.pairs[0].B, s.pairs[1].B, f => 1 - gsSmooth(f / 0.12), .5, .5]); });
    relax([front, back], jobs, ASM_SNAP_K, 8);
    S.forEach(s => s.pairs.forEach(({A, B}) => { [A, B].forEach(c => { if(c.piece === front || c.piece === back) placeChain(c, c.piece.garm); }); }));
  }
  // a sleeve's cap edge goes onto the armhole it is sewn to (the body stays put); its underarm edges meet
  function snapSleeve(p){
    const jobs = [];
    if(p.hanging) [p.capL, p.capR].forEach(pr => jobs.push([pr.A, pr.B, () => 1, 1, 0]));
    const u = part(p.underKey); if(u) u.pairs.forEach(pr => jobs.push([pr.A, pr.B, () => 1, .5, .5]));
    relax([p], jobs, 4, 4);
  }
  // a piece standing beside the garment keeps the offset it was placed at, so a recompute lands in the same spot
  function commit(p){
    const pl = p.place; if(!pl){ p.garm.set(p.base); return; }
    for(let k = 0; k < p.n; k++) for(let c = 0; c < 3; c++) p.garm[3 * k + c] = p.base[3 * k + c] + pl[c];
  }
  function buildGarment(){
    if(front && back){ computeBody(front); computeBody(back); snapBodies(); }
    sleeves.forEach(p => { computeSleeve(p); snapSleeve(p); commit(p); });
  }
  P.forEach(p => { if(p.role === 'tube') p.base.set(p.tubePos); else if(p.role === 'sheet'){
    for(let k = 0; k < p.n; k++){ p.base[3 * k] = p.qf[k] * sw; p.base[3 * k + 1] = (p.rows - p.jf[k]) * rh; p.base[3 * k + 2] = 0; } } });
  buildGarment();
  P.forEach(p => { if(p.role === 'tube' || p.role === 'sheet') commit(p); });

  // ---- the joined group sits centred on the origin; everything else stands in a row beside it
  const joined = P.filter(p => p.role === 'body' || (p.role === 'sleeve' && p.hanging));
  const floaters = P.filter(p => !joined.includes(p));
  const box = ps => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; ps.forEach(p => { for(let k = 0; k < p.n; k++) for(let c = 0; c < 3; c++){ const x = p.garm[3 * k + c]; if(x < b[c]) b[c] = x; if(x > b[3 + c]) b[3 + c] = x; } }); return b; };
  let cursor = 0, cy = 0;
  if(joined.length){ const b = box(joined); cy = (b[1] + b[4]) / 2; cursor = b[3] + 12; }
  const slots = floaters.map(p => { const b = box([p]); return {p, b, w:b[3] - b[0]}; });
  if(!joined.length) cursor = -(slots.reduce((s, x) => s + x.w, 0) + 12 * Math.max(0, slots.length - 1)) / 2;
  slots.forEach(({p, b, w}) => {
    p.place = [cursor + w / 2 - (b[0] + b[3]) / 2, -(b[1] + b[4]) / 2 + (joined.length ? cy : 0), -(b[2] + b[5]) / 2];
    commit(p); cursor += w + 12;
  });
  const cb = box(joined.length ? joined : P), off = P.length ? [-(cb[0] + cb[3]) / 2, -(cb[1] + cb[4]) / 2, -(cb[2] + cb[5]) / 2] : [0, 0, 0];
  if(lie){   // it rests on the table where pose.js puts it, not in the air
    lone.mid = new Float32Array(lone.n * 3); lone.back = new Float32Array(lone.n * 3); lone.sheet = new Float32Array(lone.n * 3);
    lone.dressed = lone.pose.dress();
    [lone.flatX, lone.flatZ] = lone.pose.flatCentre(board.cols, board.rows);
  }
  let radius = 1; P.forEach(p => { for(let k = 0; k < p.n; k++) radius = Math.max(radius, Math.hypot(p.garm[3 * k] + off[0], p.garm[3 * k + 1] + off[1], p.garm[3 * k + 2] + off[2])); });
  // the flat sheet each piece becomes during the lift: the same flat piece, hanging over where its garment spot is
  const delta = new Map();
  function setDeltas(){
    P.forEach(p => {
      let fx = 0, fz = 0, gx = 0, gy = 0, gz = 0;
      for(let k = 0; k < p.n; k++){ fx += p.flat[3 * k]; fz += p.flat[3 * k + 2]; gx += p.garm[3 * k]; gy += p.garm[3 * k + 1]; gz += p.garm[3 * k + 2]; }
      const n = p.n || 1, stack = p.side === 'front' ? 5 : p.side === 'back' ? -5 : 0;   // front and back sheets would overlap exactly: stack them
      delta.set(p, [(gx + off[0] * n - fx) / n, (gy + off[1] * n) / n + hover - ASM_FLAT_Y + stack, (gz + off[2] * n - fz) / n]);
    });
  }
  setDeltas();

  // ---- meshes
  const maxAniso = opts.anisotropy || 4;
  function mat(tile, side){
    const o = {map:null, side, alphaTest:0.5, roughness:0.9, metalness:0, shadowSide:THREE.DoubleSide};
    const tex = new THREE.CanvasTexture(tile.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso; o.map = tex;
    if(tile.bump){ const b = new THREE.CanvasTexture(tile.bump); b.anisotropy = maxAniso; o.bumpMap = b; o.bumpScale = 1.6; }
    return new THREE.MeshStandardMaterial(o);
  }
  // the front face can show the chart itself, for the moment the room takes over from the design screen
  function flatMat(tile, side){
    const m = mat(tile, side), flatMap = {value: m.map};
    studioFlatMix(m, flatMap);
    m.userData.flatMap = flatMap;
    return m;
  }
  const pieces = P.map(p => {
    const mesh = new THREE.Group(); mesh.name = 'piece-' + p.kind; mesh.userData.id = p.id;
    p.tiles.forEach((t, ti) => {
      if(!t.index.length) return;
      const g = new THREE.BufferGeometry();
      t.pos = new THREE.BufferAttribute(new Float32Array(t.count * 3), 3); t.nor = new THREE.BufferAttribute(new Float32Array(t.count * 3), 3);
      g.setAttribute('position', t.pos); g.setAttribute('normal', t.nor); g.setAttribute('uv', new THREE.BufferAttribute(t.uv, 2)); g.setIndex(new THREE.BufferAttribute(t.index, 1));
      // a folded piece has thickness, so its back faces are their own points
      t.bpos = p.pose ? new THREE.BufferAttribute(new Float32Array(t.count * 3), 3) : t.pos;
      const gb = new THREE.BufferGeometry(); gb.setAttribute('position', t.bpos); gb.setAttribute('normal', t.nor); gb.setIndex(g.index);
      const buv = t.uv.slice(); for(let k = 0; k < buv.length; k += 2) buv[k] = 1 - buv[k]; gb.setAttribute('uv', new THREE.BufferAttribute(buv, 2));   // the back texture is already mirrored
      t.fm = new THREE.Mesh(g, flatMat(t.t, insideOut ? THREE.BackSide : THREE.FrontSide)); t.bm = new THREE.Mesh(gb, mat(p.texB[ti], insideOut ? THREE.FrontSide : THREE.BackSide));
      t.fm.userData.face = 'front'; t.bm.userData.face = 'back';
      // one face casts the shadow for both: they are the same triangles
      t.fm.castShadow = true;
      [t.fm, t.bm].forEach(m => { m.frustumCulled = false; mesh.add(m); });
    });
    if(p.dressed) mesh.add(...p.dressed.meshes);
    group.add(mesh);
    return {id:p.id, kind:p.kind, mesh};
  });

  // ---- thickness: bands round the neck, hem and cuffs in the colours of the edge stitches, and a thin cord along
  // each armhole seam, a shade darker
  // closed loops in the joined shape's own space; each point remembers the stitch beside it
  function trimLoops(){
    if(!(front && back)) return [];
    const at = (p, qa, ja) => { const g = surf(p, p.garm, qa, ja); return [g[0] + off[0], g[1] + off[1], g[2] + off[2]]; };
    const cell = (p, q, r) => p.v.cells[gsClamp(r, 0, p.rows - 1) * p.cols + gsClamp(q, 0, p.cols - 1)];
    // columns of one body edge, left to right: topmost stitch for the neck, lowest for the hem
    const edge = (p, q0, q1, bottom) => {
      const out = [];
      for(let q = Math.max(0, q0); q <= Math.min(p.cols - 1, q1); q++){
        let r = bottom ? p.rows - 1 : 0; while(r >= 0 && r < p.rows && cell(p, q, r) === NS) r += bottom ? -1 : 1;
        if(r < 0 || r >= p.rows) continue;
        out.push({pt:at(p, q + .5, bottom ? r + 1 : r), c:cell(p, q, r)});
      }
      return out;
    };
    const neck = p => { const mid = (p.hl[p.rows] + p.hr[p.rows]) / 2; return edge(p, Math.floor(mid - p.neckHalf), Math.ceil(mid + p.neckHalf) - 1); };
    const k = form.k, loops = [
      {r:0.85 * k, list:neck(front).concat(neck(back))},
      {r:0.5 * k, list:edge(front, 0, front.cols - 1, true).concat(edge(back, 0, back.cols - 1, true))}
    ];
    sleeves.forEach(p => {
      if(!p.hanging) return;
      const list = [], jj = p.H1 - 1, r = p.rows - 1;
      for(let ii = 0; ii < p.W1; ii++){
        const i = 3 * (jj * p.W1 + ii), q = gsClamp(p.xs[ii], 0, p.cols - 1);
        if(p.xs[ii] < p.vl[p.rows] || p.xs[ii] > p.vr[p.rows]) continue;
        list.push({pt:[p.garm[i] + off[0], p.garm[i + 1] + off[1], p.garm[i + 2] + off[2]], c:cell(p, q, r)});
      }
      loops.push({r:0.55 * k, list});
    });
    sleeves.forEach(p => {
      if(!p.hanging) return;
      // an anchor sits on a stitch's edge, so look round it for the stitch that is really there
      const near = a => [[0, 0], [-1, 0], [0, -1], [-1, -1]].map(([x, y]) => cell(p, Math.floor(a.qa) + x, Math.floor(a.ja) + y)).find(c => c !== NS);
      const half = pr => pr.A.a.map(a => ({pt:at(p, a.qa, a.ja), c:near(a)}));
      loops.push({r:0.42 * k, seam:true, list:half(p.capL).concat(half(p.capR).reverse())});
    });
    return loops.map(l => {
      const list = l.list.filter((x, i) => { const y = l.list[(i + 1) % l.list.length].pt; return Math.hypot(x.pt[0] - y[0], x.pt[1] - y[1], x.pt[2] - y[2]) > 0.3; });
      // stepped stitch edges would make a jagged band: ease each point towards its neighbours
      let points = list.map(x => x.pt);
      for(let pass = 0; pass < 4; pass++) points = points.map((q, i) => { const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length]; return q.map((v, m) => 0.5 * v + 0.25 * (a[m] + b[m])); });
      return {r:l.r, seam:l.seam, points, colours:list.map(x => x.c)};
    }).filter(l => l.points.length > 3);
  }
  const loops0 = trimLoops();
  const trim = loops0.length ? buildGarmentTrim(THREE, loops0, (l, i) => l.seam ? '#' + new THREE.Color(hexOf(l.colours[i])).multiplyScalar(0.8).getHexString() : hexOf(l.colours[i])) : null;
  if(trim) trim.meshes.forEach(m => group.add(m));

  // ---- t -> positions (local to the group, which sits at [0, hover, 0])
  const ease = x => gsSmooth(x);
  function write(withNormals){
    const lift = ease((curT - 0.35) / 0.25), join = ease((curT - 0.6) / 0.4);
    // flat on the mat, lifted, then into its garment spot
    const hang = (p, out) => {
      const d = delta.get(p), f = p.flat, g = p.garm;
      const ox = lift * d[0], oy = lift * d[1], oz = lift * d[2];
      for(let k = 0; k < p.n; k++){
        const i = 3 * k, sx = f[i] + ox, sy = f[i + 1] + oy, sz = f[i + 2] + oz;
        out[i] = sx + join * (g[i] + off[0] - sx); out[i + 1] = sy + join * (g[i + 1] + off[1] + hover - sy) - hover; out[i + 2] = sz + join * (g[i + 2] + off[2] - sz);
      }
    };
    P.forEach(p => {
      if(p.pose){ if(stand) hang(p, p.sheet); return writeLying(p); }
      const cur = p.cur;
      hang(p, cur);
      p.tiles.forEach(t => { if(!t.pos) return; t.pos.array.set(cur.subarray(3 * t.start, 3 * (t.start + t.count))); t.pos.needsUpdate = true; });
      if(withNormals) p.tiles.forEach(t => { if(t.fm){ gsNormals(t.pos.array, t.index, t.nor.array); t.nor.needsUpdate = true; } });
    });
    group.position.y = hover;
    if(trim) trim.setOpacity(ease((curT - 0.88) / 0.12));   // late, when the cloth has almost arrived under them
  }
  // a lying piece stays on the mat and folds there, while the camera steps back
  function writeLying(p){
    // standing up, it unfolds on the way
    const k = gsClamp((curT - POSE_FROM) / (1 - POSE_FROM), 0, 1) * (1 - stand);
    p.pose.place(p.mid, k, p.flatX, p.flatZ);
    p.dressed.update(p.mid, p.cur, p.back, k, hover, p.sheet, stand);
    p.tiles.forEach(t => {
      if(!t.fm) return;
      t.pos.array.set(p.cur.subarray(3 * t.start, 3 * (t.start + t.count))); t.pos.needsUpdate = true;
      t.bpos.array.set(p.back.subarray(3 * t.start, 3 * (t.start + t.count))); t.bpos.needsUpdate = true;
      gsNormals(t.pos.array, t.index, t.nor.array); t.nor.needsUpdate = true;
    });
  }
  // while everything is flat the normals don't change, so only the joining (and the step back out of it) recomputes them
  function setT(t){
    const prev = curT; curT = gsClamp(t, 0, 1);
    write(curT >= 0.6 || prev >= 0.6);
  }
  write(true);

  // ---- queries
  function mid(key){
    const s = part(key); if(!s) return null; const {A, B} = s.pairs[0];
    placeChain(A, A.piece.garm); placeChain(B, B.piece.garm);
    return {s, p:chainAt(A, .5).map((x, c) => (x + chainAt(B, .5)[c]) / 2), A, B};
  }
  function seamMid(key){
    const m = mid(key); if(!m) return new V3();
    group.updateMatrixWorld(true); return new V3(m.p[0] + off[0], m.p[1] + off[1], m.p[2] + off[2]).applyMatrix4(group.matrixWorld);
  }
  function rowMean(p, ja){
    const jj = p.yi[gsClamp(Math.round(ja), 0, p.rows)], o = [0, 0, 0];
    for(let ii = 0; ii < p.W1; ii++) for(let c = 0; c < 3; c++) o[c] += p.garm[3 * (jj * p.W1 + ii) + c];
    return o.map(x => x / p.W1);
  }
  function seamNormal(key){
    const m = mid(key); if(!m) return new V3(0, 0, 1);
    const ca = rowMean(m.A.piece, m.A.a[Math.floor(m.A.a.length / 2)].ja), cb = rowMean(m.B.piece, m.B.a[Math.floor(m.B.a.length / 2)].ja);
    const c = ca.map((x, k) => (x + cb[k]) / 2), n = new V3(m.p[0] - c[0], m.p[1] - c[1], m.p[2] - c[2]);
    if(key === 'A' || key === 'B') n.y += Math.max(1, n.length());
    if(n.lengthSq() < 1e-9) n.set(0, 0, 1);
    return n.normalize().transformDirection(group.matrixWorld);
  }
  function seamGap(key){
    const s = part(key); if(!s) return 0; let worst = 0;
    s.pairs.forEach(({A, B}) => {
      placeChain(A, A.piece.garm); placeChain(B, B.piece.garm);
      for(let i = 0; i <= 40; i++){ const f = i / 40, a = chainAt(A, f), b = chainAt(B, f); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
    });
    return worst;
  }

  // ---- roundness: only the pieces that depend on the seam are recomputed
  function setRound(key, r){
    rmap[key] = gsClamp(r, 0, 1);
    if(/^(A|B|E-body|F-body)$/.test(key)) buildGarment();   // the body moved, and the sleeves hang from it
    else sleeves.forEach(p => { if(p.underKey === key || p.capKey === key){ computeSleeve(p); snapSleeve(p); commit(p); } });
    if(trim) trim.update(trimLoops());
    setDeltas(); write(true);
  }
  // the arm's line on the joined sweater, in world space
  function armLine(arm){
    const p = sleeves.find(q => q.arm === arm && q.hanging); if(!p) return null;
    group.updateMatrixWorld(true);
    const at = h => new V3(...p.line(h).c).add(new V3(...off)).applyMatrix4(group.matrixWorld).toArray();
    return {underarm:at(p.len), elbow:at(p.len * 0.52), cuff:at(0)};
  }
  function setHover(y){ hover = y; assembly.centre = [0, y, 0]; setDeltas(); write(curT >= 0.6); }
  // whichever face is inside the garment is in shade
  // (folded, it has no inside: both faces stay in full light; the shade comes as it stands up)
  const white = new THREE.Color('#FFFFFF'), dim = new THREE.Color('#B09C8B');
  const shade = () => P.forEach(p => p.tiles.forEach(t => { if(!t.fm) return;
    const inner = p.pose ? stand : 1;
    t.fm.material.color.copy(white).lerp(dim, insideOut ? inner : 0); t.bm.material.color.copy(white).lerp(dim, insideOut ? 0 : inner); }));
  shade();
  function setInsideOut(on){
    insideOut = !!on; shade();
    P.forEach(p => p.tiles.forEach(t => { if(!t.fm) return;
      t.fm.material.side = insideOut ? THREE.BackSide : THREE.FrontSide; t.bm.material.side = insideOut ? THREE.FrontSide : THREE.BackSide;
      t.fm.material.needsUpdate = t.bm.material.needsUpdate = true; }));
  }
  function setStand(s){ stand = gsClamp(s, 0, 1); shade(); write(true); }
  // draw(view, row0, rows) gives the chart's picture of one tile of a piece
  function setFlat(draw){
    P.forEach(p => p.tiles.forEach(t => {
      if(!t.fm) return;
      const u = t.fm.material.userData.flatMap, tex = new THREE.CanvasTexture(draw(p.v, t.t.row0, t.t.rows));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
      if(u.value !== t.fm.material.map) u.value.dispose();
      u.value = tex;
    }));
  }
  function dispose(){
    P.forEach(p => p.tiles.forEach(t => { if(t.fm && t.fm.material.userData.flatMap.value !== t.fm.material.map) t.fm.material.userData.flatMap.value.dispose(); }));
    if(trim) trim.dispose();
    if(lie) lone.dressed.dispose();
    group.traverse(m => { if(!m.isMesh || m.name === 'trim' || m.name === 'edge' || m.name === 'poseShadow') return; m.geometry.dispose(); const t = m.material; if(t.map) t.map.dispose(); if(t.bumpMap) t.bumpMap.dispose(); t.dispose(); });
    group.clear();
  }
  const assembly = {group, setT, setHover, setRound, setInsideOut, setStand, setFlat, seamKeys, seamMid, seamNormal, seamGap, armLine, pieces, centre:[0, hover, 0], radius, dispose,
    lying: lie ? {kind: lie, ...lone.dressed.size, upright: {w: lone.cols * sw, h: lone.rows * rh}} : null};
  group.position.y = hover;
  return assembly;
}
