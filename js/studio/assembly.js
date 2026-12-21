/* ---------- the pieces as 3D meshes that lift off the mat and join ---------- */
// buildAssembly(THREE, board, layout, opts) -> {group, setT, setHover, setRound, setInsideOut, seamKeys, seamMid,
// seamNormal, seamGap, pieces, centre, radius, dispose}. World is cm, y up, table top at y = 0, mat at 0.1.
//
// Every piece is a grid of vertices, one per stitch corner (a round piece gets one quad per run of stitches
// instead, like the 3D view's tube). A vertex has a flat spot on the mat and a garment spot. The garment spot comes
// from the maths in garment-shape.js:
//   - front and back wrap one body cross-section (lens to ellipse); the armholes are simply where a piece has no
//     stitches, and the shoulders flatten into a ridge where front meets back;
//   - a sleeve is a tube hanging about 35 degrees out from the underarm; its cap rows are arcs that start and end
//     on the armhole (the points of the body's arm edge at the same fraction along it), so they always meet;
//   - after placing, every body seam is pulled onto the middle of its two edges, matched by fraction along each
//     edge, so edges of different lengths still close end to end.
// t: below 0.35 flat on the mat; 0.35 to 0.6 lift (still flat) to a sheet hanging where the piece will be;
// 0.6 to 1 blend flat -> garment.
const ASM_FLAT_Y = 0.25, ASM_ARM_ANGLE = 35 * Math.PI / 180, ASM_SNAP_K = 5;

function buildAssembly(THREE, board, layout, opts){
  opts = opts || {};
  const group = new THREE.Group(); group.name = 'assembly';
  const rmap = {}, R = key => rmap[key] ?? (opts.seamRound || {})[key] ?? 0.7;
  const sw = 10 / board.gsts, rh = 10 / board.grows, V3 = THREE.Vector3;
  const knitOpt = opts.knitType;
  let hover = 40, curT = 0, insideOut = !!opts.insideOut;

  // ---- pieces
  const P = [];
  (board.pieces || []).forEach(rec => {
    const v = pieceView(board, rec); if(!v || !v.cells.some(c => c !== NS)) return;
    P.push({rec, id:rec.id, kind:rec.kind, v, cols:v.cols, rows:v.rows, q0:v.q0, r0:v.r0, round:!!v.round, role:'float', W1:v.cols + 1, tiles:[]});
  });
  const byId = id => P.find(p => p.id === id);
  const live = (p, q, r) => q >= 0 && r >= 0 && q < p.cols && r < p.rows && p.v.cells[r * p.cols + q] !== NS;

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
    return {piece:p, a, pos:[]};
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
      p.jcs = e.cap.length && p.capL && p.capR ? e.cap[0].r + 1 : 0;
    } else p.jcs = 0;
    p.hanging = !!(p.jcs);
  });
  P.forEach(p => { if(p.round) p.role = 'tube'; });
  P.forEach(p => { if(p.role === 'float' && !p.round) p.role = 'sheet'; });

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
      for(let j = 0; j <= p.rows; j++) for(let i = 0; i <= p.cols; i++){ qf.push(i); jf.push(j); }
      p.tiles = p.texF.map(t => {
        const index = [], uv = [], W1 = p.W1;
        for(let j = t.row0; j <= t.row0 + t.rows; j++) for(let i = 0; i <= p.cols; i++) uv.push(i / p.cols, 1 - (j - t.row0) / t.rows);
        for(let r = t.row0; r < t.row0 + t.rows; r++) for(let q = 0; q < p.cols; q++){
          if(v.cells[r * p.cols + q] === NS) continue;
          const a = (r - t.row0) * W1 + q, b = a + 1, d = a + W1, c = d + 1;
          index.push(a, d, b, b, d, c);   // winding that faces up when flat
        }
        return {start:t.row0 * W1, count:(t.rows + 1) * W1, index:new Uint32Array(index), uv:new Float32Array(uv), t};
      });
    }
    p.qf = Float32Array.from(qf); p.jf = Float32Array.from(jf); p.n = qf.length;
    p.flat = new Float32Array(p.n * 3);
    for(let k = 0; k < p.n; k++){ const [x, z] = flatXZ(p, p.qf[k], p.jf[k]); p.flat[3 * k] = x; p.flat[3 * k + 1] = ASM_FLAT_Y; p.flat[3 * k + 2] = z; }
    p.base = new Float32Array(p.n * 3); p.garm = new Float32Array(p.n * 3); p.cur = new Float32Array(p.n * 3);
  });

  // ---- bilinear point on a grid piece's garment surface
  function surf(p, arr, qa, ja){
    const i0 = gsClamp(Math.floor(qa), 0, p.cols - 1), j0 = gsClamp(Math.floor(ja), 0, p.rows - 1), fi = qa - i0, fj = ja - j0, o = [0, 0, 0];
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

  // ---- body: front and back wrap one cross-section; rows are reached by height above the hem
  [front, back].forEach(p => {
    if(!p) return;
    const v = p.v, {L, R: Rt, T} = rowExtents(v), rows = p.rows, cols = p.cols;
    let rt = -1, rb = -1; for(let r = 0; r < rows; r++) if(L[r] >= 0){ if(rt < 0) rt = r; rb = r; }
    const ul = [], ur = [];
    for(let j = 0; j <= rows; j++){
      let lo = 1e9, hi = -1e9; [j - 1, j].forEach(r => { if(r >= 0 && r < rows && L[r] >= 0){ lo = Math.min(lo, L[r]); hi = Math.max(hi, Rt[r] + 1); } });
      ul.push(lo); ur.push(hi);
    }
    const raL = firstNarrowing(L, 1, rb, rt), raR = firstNarrowing(Rt, -1, rb, rt);
    // the width the body wraps is the width below the armhole: above it the armhole is just missing stitches
    p.refL = ul.map((x, j) => raL >= 0 ? ul[Math.max(j, raL + 1)] : x);
    p.refR = ur.map((x, j) => raR >= 0 ? ur[Math.max(j, raR + 1)] : x);
    // top of the shoulder per column (neck columns borrow the nearest shoulder column)
    const sh = pieceEdges(v, p.kind).shoulder, known = new Array(cols).fill(-1);
    sh.forEach(list => list.forEach(c => { if(known[c.q] < 0 || c.r < known[c.q]) known[c.q] = c.r; }));
    if(!known.some(x => x >= 0)) for(let q = 0; q < cols; q++) known[q] = T[q];
    const col = new Array(cols);
    for(let q = 0; q < cols; q++){ let best = -1, bd = 1e9; for(let k = 0; k < cols; k++) if(known[k] >= 0 && Math.abs(k - q) < bd){ bd = Math.abs(k - q); best = known[k]; } col[q] = best < 0 ? rt : best; }
    p.shTop = col;   // row index of the shoulder top above each cell column
  });
  if(front && back) back.hs = gsClamp(front.rows / back.rows, 0.6, 1.6);
  if(front) front.hs = 1;
  const heightOf = (p, j) => (p.rows - j) * rh * p.hs;
  const widthAt = (p, h) => {   // cm the body piece wraps at height h
    const j = gsClamp(p.rows - h / (rh * p.hs), 0, p.rows), j0 = Math.floor(j), j1 = Math.min(p.rows, j0 + 1), t = j - j0;
    const w = k => (p.refR[k] - p.refL[k]) * sw; return gsLerp(w(j0), w(j1), t);
  };
  function computeBody(p){
    const other = p === front ? back : front, A = R('A'), B = R('B'), rE = R('E-body'), rF = R('F-body');
    for(let j = 0; j <= p.rows; j++){
      const h = heightOf(p, j), wref = (p.refR[j] - p.refL[j]), Pm = (widthAt(p, h) + widthAt(other, h)) || 1;
      const fE = crossSection(Pm, rE), fF = rE === rF ? fE : crossSection(Pm, rF);
      for(let i = 0; i <= p.cols; i++){
        const u = (i - p.refL[j]) / (wref || 1), s = p === front ? 0.5 * u : 0.5 + 0.5 * u;
        const ss = gsClamp(s, 0, 1), a = fE(ss), b = fF === fE ? a : fF(ss), wF = ss <= .5 ? gsSmooth(ss / .5) : 1 - gsSmooth((ss - .5) / .5);
        let x = gsLerp(a.x, b.x, wF), z = gsLerp(a.z, b.z, wF);
        // flatten towards a ridge near the shoulder: front and back meet there, so their depth goes to zero
        const col = gsClamp(Math.round(i - .5), 0, p.cols - 1), hb = (p.rows - p.shTop[col]) * rh * p.hs - h;
        const xf = p === front ? u : 1 - u, rs = gsLerp(A, B, gsSmooth((xf - .3) / .4));
        const tau = hb <= 0 ? 0 : gsTaper(hb / gsLerp(4, 9, rs), rs);
        const flatX = ss <= .5 ? -Pm / 4 + ss * Pm : Pm / 4 - (ss - .5) * Pm;
        x = tau * x + (1 - tau) * flatX; z = tau * z;
        const k = 3 * (j * p.W1 + i); p.base[k] = x; p.base[k + 1] = h; p.base[k + 2] = z;
      }
    }
  }

  // ---- sleeves
  sleeves.forEach(p => {
    const v = p.v, {L, R: Rt} = rowExtents(v), rows = p.rows; p.vl = []; p.vr = [];
    for(let j = 0; j <= rows; j++){
      let lo = -1e9, hi = 1e9, ulo = 1e9, uhi = -1e9;
      [j - 1, j].forEach(r => { if(r >= 0 && r < rows && L[r] >= 0){ lo = Math.max(lo, L[r]); hi = Math.min(hi, Rt[r] + 1); ulo = Math.min(ulo, L[r]); uhi = Math.max(uhi, Rt[r] + 1); } });
      if(hi - lo < 1){ lo = ulo; hi = uhi; }   // a step wider than the overlap: use the wider row
      p.vl.push(lo); p.vr.push(hi);
    }
  });
  // which anchor of a sleeve's own cap half each vertex row ends on (static)
  sleeves.forEach(p => {
    if(!p.hanging) return;
    const nearest = (pr, q, j) => { let best = 0, bd = 1e9; pr.A.a.forEach((x, k) => { const d = (x.qa - q) ** 2 + (x.ja - j) ** 2; if(d < bd){ bd = d; best = k; } }); return pr.A.a[best].f; };
    p.fL = []; p.fR = []; p.jtop = pieceEdges(p.v, 'sleeve').cap.reduce((m, c) => Math.min(m, c.r), 1e9);
    for(let j = 0; j < p.jcs; j++){ p.fL.push(nearest(p.capL, p.vl[j], j)); p.fR.push(nearest(p.capR, p.vr[j], j)); }
  });
  function computeSleeve(p){
    const rs = R(p.underKey), rc = R(p.capKey), rows = p.rows, jcs = p.jcs, n = p.sgn || -1, left = p.arm === 'left';
    const width = j => Math.max(0.05, (p.vr[j] - p.vl[j]) * sw);
    const j0 = p.hanging ? jcs : 0;
    // centreline of the ring rows: starts at the underarm (hanging) or at the origin (a lone tube)
    const cl = [], ex = [];
    let c = [0, 0, 0];
    if(p.hanging){
      const U = [0, 1, 2].map(k => (chainAt(p.capL.B, 0)[k] + chainAt(p.capR.B, 0)[k]) / 2), W0 = crossSection(width(jcs), rs).W;
      c = [U[0] + n * W0 / 2, U[1], U[2]];
    }
    for(let j = j0; j <= rows; j++){
      const d = (j - j0) * rh, beta = p.hanging ? ASM_ARM_ANGLE * gsSmooth(d / 8) : 0;
      cl[j] = c.slice(); ex[j] = [n * Math.cos(beta), Math.sin(beta), 0];
      const bm = p.hanging ? ASM_ARM_ANGLE * gsSmooth((d + rh / 2) / 8) : 0;
      c = [c[0] + n * Math.sin(bm) * rh, c[1] - Math.cos(bm) * rh, c[2]];
    }
    // below the cap the tube eases out to the sleeve's full width over about 5 cm, so the bind-off ledge at the
    // underarm doesn't become a cliff in the cloth
    const ringP = j => p.hanging ? gsLerp(width(jcs), width(j), gsSmooth((j - jcs) / 14)) : width(j);
    for(let j = j0; j <= rows; j++){
      const f = crossSection(ringP(j), rs), span = Math.max(1e-6, p.vr[j] - p.vl[j]);
      for(let i = 0; i <= p.cols; i++){
        const u = gsClamp((i - p.vl[j]) / span, 0, 1), q = f(left ? u : 1 - u), k = 3 * (j * p.W1 + i);
        p.base[k] = cl[j][0] + ex[j][0] * q.x; p.base[k + 1] = cl[j][1] + ex[j][1] * q.x; p.base[k + 2] = cl[j][2] + q.z;
      }
    }
    if(!p.hanging) return;
    // cap rows: an arc of the same section, from the armhole point at the row's left end to the one at its right end
    for(let j = 0; j < jcs; j++){
      if(j === p.jtop){   // the dome's top edge runs along the loop itself: back arm point, shoulder point, front arm point
        const span = Math.max(1e-6, p.vr[j] - p.vl[j]);
        for(let i = 0; i <= p.cols; i++){
          const u = gsClamp((i - p.vl[j]) / span, 0, 1), q = u < .5 ? chainAt(p.capL.B, gsLerp(p.fL[j], 1, u / .5)) : chainAt(p.capR.B, gsLerp(1, p.fR[j], (u - .5) / .5)), k = 3 * (j * p.W1 + i);
          p.base[k] = q[0]; p.base[k + 1] = q[1]; p.base[k + 2] = q[2];
        }
        continue;
      }
      const PL = chainAt(p.capL.B, p.fL[j]), PR = chainAt(p.capR.B, p.fR[j]);
      // the arc's own length is the row's width; the rest of a full ring would be about the chord between its ends
      const w = width(j), chord = Math.hypot(PR[0] - PL[0], PR[1] - PL[1], PR[2] - PL[2]), P0 = w + chord;
      const rr = gsLerp(rs, rc, 1 - j / Math.max(1, jcs)), fr = crossSection(P0, rr);
      const delta = Math.min(0.5, w / (2 * P0)), a = left ? 0.5 - delta : 0.5 + delta, b = left ? 0.5 + delta : 0.5 - delta;
      const A = fr(a), B = fr(b), flare = gsSmooth((j - p.jtop) / 8);   // the dome top lies down on the shoulder
      const cw = [PR[0] - PL[0], PR[1] - PL[1], PR[2] - PL[2]], cl2 = chord, dz = B.z - A.z, sz = left ? -1 : 1;
      // local +z points along the chord (towards the right end for the right sleeve, away from it for the left);
      // with no chord to go by it stays world +z, so rows never flip over
      let ez = cl2 > 1e-6 ? cw.map(x => sz * x / cl2) : [0, 0, 1];
      const wg = gsSmooth(cl2 / 1.5); ez = [0, 1, 2].map(m => gsLerp(m === 2 ? 1 : 0, ez[m], wg)); { const l = Math.hypot(...ez) || 1; ez = ez.map(x => x / l); }
      const dot = n * ez[0]; let e1 = [n - dot * ez[0], -dot * ez[1], -dot * ez[2]]; const l1 = Math.hypot(...e1) || 1; e1 = e1.map(x => x / l1);
      const zs = Math.abs(dz) > 1e-3 ? gsLerp(1, gsClamp(cl2 / Math.abs(dz), 0.3, 3), wg) : 1;
      const M = [(PL[0] + PR[0]) / 2, (PL[1] + PR[1]) / 2, (PL[2] + PR[2]) / 2], xm = (A.x + B.x) / 2, zm = (A.z + B.z) / 2, span = Math.max(1e-6, p.vr[j] - p.vl[j]);
      for(let i = 0; i <= p.cols; i++){
        const u = gsClamp((i - p.vl[j]) / span, 0, 1), s = left ? 0.5 + (u - .5) * 2 * delta : 0.5 - (u - .5) * 2 * delta, q = fr(s), k = 3 * (j * p.W1 + i);
        for(let m = 0; m < 3; m++) p.base[k + m] = M[m] + (q.x - xm) * flare * e1[m] + (q.z - zm) * zs * ez[m];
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
    for(let pass = 0, worst = 1; pass < passes && worst > 0.04; pass++){   // stop once the edges are within 0.4 mm of each other
      worst = 0;
      const acc = new Map();
      pieceList.forEach(p => acc.set(p, {num:new Float32Array(p.n * 3), den:new Float32Array(p.n), tap:new Float32Array(p.n)}));
      jobs.forEach(([A, B, wt, ma, mb]) => {
        placeChain(A, arrOf(A.piece)); placeChain(B, arrOf(B.piece));
        [[A, B, ma], [B, A, mb]].forEach(([me, you, mv]) => { if(!mv) return; me.a.forEach((x, k) => {
          const y = chainAt(you, x.f), m = me.pos[k], wf = wt(x.f), d = [0, 1, 2].map(c => (y[c] - m[c]) * mv * wf);
          worst = Math.max(worst, Math.hypot(...d) / mv);
          const p = me.piece, ac = acc.get(p);
          for(let j = Math.max(0, Math.floor(x.ja) - K); j <= Math.min(p.rows, Math.ceil(x.ja) + K); j++) for(let i = Math.max(0, Math.floor(x.qa) - K); i <= Math.min(p.cols, Math.ceil(x.qa) + K); i++){
            const dist = Math.hypot(i - x.qa, j - x.ja); if(dist >= K) continue;
            const t = 1 - dist / K, dd = Math.max(0, dist - 0.45), w = t * t / (dd * dd + 0.01), vi = j * p.W1 + i;   // anchors sit mid-edge, 0.5 from their vertices
            for(let c = 0; c < 3; c++) ac.num[3 * vi + c] += w * d[c];
            ac.den[vi] += w; if(t > ac.tap[vi]) ac.tap[vi] = t;
          }
        }); });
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
    ['C', 'D'].forEach(key => { const s = part(key); if(s && s.pairs.length === 2) jobs.push([s.pairs[0].B, s.pairs[1].B, f => 1 - gsSmooth(f / 0.3), .5, .5]); });
    relax([front, back], jobs, ASM_SNAP_K, 4);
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
    const o = {map:null, side, alphaTest:0.5, roughness:0.9, metalness:0};
    const tex = new THREE.CanvasTexture(tile.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso; o.map = tex;
    if(tile.bump){ const b = new THREE.CanvasTexture(tile.bump); b.anisotropy = maxAniso; o.bumpMap = b; o.bumpScale = 3; }
    return new THREE.MeshStandardMaterial(o);
  }
  const pieces = P.map(p => {
    const mesh = new THREE.Group(); mesh.name = 'piece-' + p.kind; mesh.userData.id = p.id;
    p.tiles.forEach((t, ti) => {
      if(!t.index.length) return;
      const g = new THREE.BufferGeometry();
      t.pos = new THREE.BufferAttribute(new Float32Array(t.count * 3), 3); t.nor = new THREE.BufferAttribute(new Float32Array(t.count * 3), 3);
      g.setAttribute('position', t.pos); g.setAttribute('normal', t.nor); g.setAttribute('uv', new THREE.BufferAttribute(t.uv, 2)); g.setIndex(new THREE.BufferAttribute(t.index, 1));
      const gb = new THREE.BufferGeometry(); gb.setAttribute('position', t.pos); gb.setAttribute('normal', t.nor); gb.setIndex(g.index);
      const buv = t.uv.slice(); for(let k = 0; k < buv.length; k += 2) buv[k] = 1 - buv[k]; gb.setAttribute('uv', new THREE.BufferAttribute(buv, 2));   // the back texture is already mirrored
      t.fm = new THREE.Mesh(g, mat(t.t, insideOut ? THREE.BackSide : THREE.FrontSide)); t.bm = new THREE.Mesh(gb, mat(p.texB[ti], insideOut ? THREE.FrontSide : THREE.BackSide));
      t.fm.userData.face = 'front'; t.bm.userData.face = 'back';
      [t.fm, t.bm].forEach(m => { m.castShadow = true; m.frustumCulled = false; mesh.add(m); });
    });
    group.add(mesh);
    return {id:p.id, kind:p.kind, mesh};
  });

  // ---- t -> positions (local to the group, which sits at [0, hover, 0])
  const ease = x => gsSmooth(x);
  function write(withNormals){
    const lift = ease((curT - 0.35) / 0.25), join = ease((curT - 0.6) / 0.4);
    P.forEach(p => {
      const d = delta.get(p), cur = p.cur, f = p.flat, g = p.garm;
      const ox = lift * d[0], oy = lift * d[1], oz = lift * d[2];
      for(let k = 0; k < p.n; k++){
        const i = 3 * k, sx = f[i] + ox, sy = f[i + 1] + oy, sz = f[i + 2] + oz;
        cur[i] = sx + join * (g[i] + off[0] - sx); cur[i + 1] = sy + join * (g[i + 1] + off[1] + hover - sy) - hover; cur[i + 2] = sz + join * (g[i + 2] + off[2] - sz);
      }
      p.tiles.forEach(t => { if(!t.pos) return; t.pos.array.set(cur.subarray(3 * t.start, 3 * (t.start + t.count))); t.pos.needsUpdate = true; });
      if(withNormals) p.tiles.forEach(t => { if(t.fm){ t.fm.geometry.computeVertexNormals(); t.nor.needsUpdate = true; } });
    });
    group.position.y = hover;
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
    const j = gsClamp(Math.round(ja), 0, p.rows), o = [0, 0, 0]; let n = 0;
    for(let k = 0; k < p.n; k++) if(Math.round(p.jf[k]) === j){ for(let c = 0; c < 3; c++) o[c] += p.garm[3 * k + c]; n++; }
    return n ? o.map(x => x / n) : o;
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
    setDeltas(); write(true);
  }
  function setHover(y){ hover = y; assembly.centre = [0, y, 0]; setDeltas(); write(curT >= 0.6); }
  function setInsideOut(on){
    insideOut = !!on;
    P.forEach(p => p.tiles.forEach(t => { if(!t.fm) return;
      t.fm.material.side = insideOut ? THREE.BackSide : THREE.FrontSide; t.bm.material.side = insideOut ? THREE.FrontSide : THREE.BackSide;
      t.fm.material.needsUpdate = t.bm.material.needsUpdate = true; }));
  }
  function dispose(){
    group.traverse(m => { if(!m.isMesh) return; m.geometry.dispose(); const t = m.material; if(t.map) t.map.dispose(); if(t.bumpMap) t.bumpMap.dispose(); t.dispose(); });
    group.clear();
  }
  const assembly = {group, setT, setHover, setRound, setInsideOut, seamKeys, seamMid, seamNormal, seamGap, pieces, centre:[0, hover, 0], radius, dispose};
  group.position.y = hover;
  return assembly;
}
