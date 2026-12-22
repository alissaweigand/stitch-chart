/* ---------- seams between sweater pieces ---------- */
// Lettered seams A-F with numbered ticks, worked out from the pieces' kinds and shapes (never stored), so they
// follow every Shape edit. Board only: drawn by `draw`, never in print, export or knit mode.
const SEAM_COLORS = {A:'rgba(180,89,47,.85)', B:'rgba(180,89,47,.85)', C:'rgba(91,58,107,.85)', D:'rgba(91,58,107,.85)', E:'rgba(29,158,117,.85)', F:'rgba(29,158,117,.85)'};

// Rows are counted in view coordinates: row 0 is the top. Per row the outermost stitch on each side, per column the topmost.
function rowExtents(v){
  const C = v.cols, R = v.rows, L = new Array(R).fill(-1), Rt = new Array(R).fill(-1), T = new Array(C).fill(-1);
  for(let r=0; r<R; r++) for(let q=0; q<C; q++) if(v.cells[r*C+q]!==NS){ if(L[r]<0) L[r] = q; Rt[r] = q; if(T[q]<0) T[q] = r; }
  return {L, R:Rt, T};
}
// The outline cells of one side from row `from` up to row `to` (from >= to), one per row, plus the cells of a
// sideways step wider than one stitch, so the path stays connected. d: +1 for the left side, -1 for the right.
function walkSide(E, d, from, to){
  const out = [];
  for(let r=from; r>=to; r--){
    out.push({q:E[r], r});
    if(r>to){
      const u = d*(E[r-1]-E[r]);
      if(u>1) for(let k=1; k<u; k++) out.push({q:E[r]+d*k, r});            // the next row starts further in: top of this row shows
      else if(u<-1) for(let k=-1; k>u; k--) out.push({q:E[r]+d*k, r:r-1});  // the next row reaches further out
    }
  }
  return out;
}
// First row going up (from just above `from`) whose outermost stitch is further in than the row below's.
function firstNarrowing(E, d, from, top){
  for(let r=from-1; r>=top; r--) if(d*E[r]>d*E[r+1]) return r;
  return -1;
}
function pieceEdges(v, kind){
  const {L, R, T} = rowExtents(v);
  let rt = -1, rb = -1; for(let r=0; r<v.rows; r++) if(L[r]>=0){ if(rt<0) rt = r; rb = r; }
  if(rt<0) return kind==='sleeve' ? {cap:[], under:[[], []]} : {side:[[], []], arm:[[], []], shoulder:[[], []]};
  const sides = [[L, 1], [R, -1]];
  if(kind==='sleeve'){
    let maxW = 0, wr = rb; for(let r=0; r<v.rows; r++){ const w = R[r]-L[r]+1; if(L[r]>=0 && w>=maxW){ maxW = w; wr = r; } }   // lowest row at the widest
    let cs = -1; for(let r=wr-1; r>=rt; r--) if(R[r]-L[r] < R[r+1]-L[r+1]){ cs = r; break; }
    if(cs<0) return {cap:[], under:sides.map(([E, d]) => walkSide(E, d, rb, rt))};
    const left = walkSide(L, 1, cs, rt), right = walkSide(R, -1, cs, rt), top = [];
    for(let q=L[rt]+1; q<R[rt]; q++) top.push({q, r:rt});
    return {cap:left.concat(top, right.reverse()), under:sides.map(([E, d]) => walkSide(E, d, rb, cs+1))};
  }
  const out = {side:[], arm:[], shoulder:[]}, mid = (v.cols-1)/2;
  sides.forEach(([E, d]) => {
    const ra = firstNarrowing(E, d, rb, rt);
    let rc = rt;   // the armhole's top row: the end of the longest run of one outer stitch above its start
    if(ra<0){ out.side.push(walkSide(E, d, rb, rt)); out.arm.push([]); }
    else {
      let best = 0, run = 0; for(let r=ra; r>=rt; r--){ run = r<ra && E[r]===E[r+1] ? run+1 : 1; if(run>best){ best = run; rc = r; } }
      out.side.push(walkSide(E, d, rb, ra+1)); out.arm.push(walkSide(E, d, ra, rc));
    }
    // shoulder: topmost stitch of each column inward from the corner, until the top row is reached and the next column falls below it
    const sh = []; let reached = false;
    for(let c=E[rc]; c>=0 && c<v.cols && d*(c-mid)<=0.5 && T[c]>=0; c+=d){
      sh.push({q:c, r:T[c]}); if(T[c]===rt) reached = true;
      const n = c+d; if(reached && !(n>=0 && n<v.cols && T[n]===rt)) break;
    }
    out.shoulder.push(sh);
  });
  return out;
}

// Ticks on a pair: the same count on both edges, evenly spread. Tick i (1..n) at round(i/(n+1) * (len-1)).
function seamTicks(a, b){
  const n = Math.max(2, Math.floor(Math.min(a.length, b.length)/10));
  const on = e => { const o = []; for(let i=1; i<=n; i++){ const pt = e[Math.round(i/(n+1)*(e.length-1))]; o.push({q:pt.q, r:pt.r, n:i}); } return o; };
  return [on(a), on(b)];
}

const seamBadges = [];   // centres of the badges drawn last ({letter, x, y, r}, in board pixels), for tests
const seamCache = new WeakMap();   // island cache object (new on every board edit) -> {key, seams}
function boardSeams(p){
  const c = cacheFor(p); if(!c || !p.pieces) return [];
  const key = p.pieces.map(r => r.id + r.kind + (r.arm || '')).join('|'), hit = seamCache.get(c);
  if(hit && hit.key===key) return hit.seams;
  const edges = new Map(), recs = p.pieces;
  const first = kind => recs.find(r => r.kind===kind);
  const front = first('front'), back = first('back');
  const get = rec => { if(!rec) return null; if(!edges.has(rec.id)){
    const v = pieceView(p, rec); if(!v){ edges.set(rec.id, null); return null; }
    const e = pieceEdges(v, rec.kind), sh = pt => ({q:pt.q+v.q0, r:pt.r+v.r0}), mv = a => a.map(sh);
    edges.set(rec.id, rec.kind==='sleeve' ? {cap:mv(e.cap), under:e.under.map(mv)} : {side:e.side.map(mv), arm:e.arm.map(mv), shoulder:e.shoulder.map(mv)});
  } return edges.get(rec.id); };
  // sleeves by arm; one without an arm (an old pattern) takes the arm still free, left first
  const sleeves = recs.filter(r => r.kind==='sleeve'), arms = {};
  sleeves.forEach(r => { if(r.arm && !arms[r.arm]) arms[r.arm] = r; });
  sleeves.filter(r => !r.arm).forEach(r => { const free = ['left', 'right'].find(a => !arms[a]); if(free) arms[free] = r; });
  const F = get(front), B = get(back), SL = get(arms.left), SR = get(arms.right);
  const halves = s => { const h = Math.ceil(s.cap.length/2); return {left:s.cap.slice(0, h), right:s.cap.slice(h).reverse()}; };   // each from the underarm up
  const S = {A:[], B:[], C:[], D:[], E:[], F:[]};
  if(F && B){
    S.A.push([F.shoulder[0], B.shoulder[1]]); S.B.push([F.shoulder[1], B.shoulder[0]]);
    S.E.push([F.side[0], B.side[1]]); S.F.push([F.side[1], B.side[0]]);
  }
  if(SR && SR.cap.length){ const h = halves(SR); if(F) S.C.push([h.right, F.arm[0]]); if(B) S.C.push([h.left, B.arm[1]]); }
  if(SL && SL.cap.length){ const h = halves(SL); if(F) S.D.push([h.left, F.arm[1]]); if(B) S.D.push([h.right, B.arm[0]]); }
  if(SR) S.E.push([SR.under[0], SR.under[1]]);
  if(SL) S.F.push([SL.under[0], SL.under[1]]);
  const seams = [];
  Object.keys(S).forEach(letter => {
    const pairs = S[letter].filter(([a, b]) => a && b && a.length && b.length);
    if(pairs.length) seams.push({letter, color:SEAM_COLORS[letter], pairs, ticks:[].concat(...pairs.map(([a, b]) => seamTicks(a, b)))});
  });
  seamCache.set(c, {key, seams});
  return seams;
}

// Draw the seams of the visible range. Lines run along the outside of the edge cells, 3 px; each edge gets a
// letter badge at its middle point and ticks with numbers (numbers skipped when a cell is under 4 px tall).
function drawSeams(x, p, cw, ch, q0 = 0, q1 = p.cols-1, r0 = 0, r1 = p.rows-1){
  if(!p.pieces) return;
  const seams = boardSeams(p); if(!seams.length) return;
  const C = p.cols, R = p.rows, ns = (q, r) => q<0 || r<0 || q>=C || r>=R || p.cells[r*C+q]===NS, vis = pt => pt.q>=q0-1 && pt.q<=q1+1 && pt.r>=r0-1 && pt.r<=r1+1;
  // direction pointing out of the piece at a cell: sum of the sides that face mat
  const outward = pt => ({x:(ns(pt.q+1, pt.r) ? 1 : 0) - (ns(pt.q-1, pt.r) ? 1 : 0), y:(ns(pt.q, pt.r+1) ? 1 : 0) - (ns(pt.q, pt.r-1) ? 1 : 0)});
  const anchor = pt => { const o = outward(pt), l = Math.hypot(o.x, o.y) || 1, u = o.x || o.y ? {x:o.x/l, y:o.y/l} : {x:0, y:-1};
    return {x:(pt.q+.5+u.x*.5*(o.x ? 1 : 0))*cw, y:(pt.r+.5+u.y*.5*(o.y ? 1 : 0))*ch, ux:u.x, uy:u.y}; };
  x.save(); x.lineWidth = 3; x.lineCap = 'butt';
  seams.forEach(s => {
    x.strokeStyle = s.color; x.beginPath();
    s.pairs.forEach(pr => pr.forEach(e => e.forEach(pt => {
      if(!vis(pt)) return;
      const X0 = pt.q*cw, X1 = X0+cw, Y0 = pt.r*ch, Y1 = Y0+ch, o = 1.5;   // half the line width, so it sits outside the cell
      if(ns(pt.q-1, pt.r)){ x.moveTo(X0-o, Y0-o); x.lineTo(X0-o, Y1+o); }
      if(ns(pt.q+1, pt.r)){ x.moveTo(X1+o, Y0-o); x.lineTo(X1+o, Y1+o); }
      if(ns(pt.q, pt.r-1)){ x.moveTo(X0-o, Y0-o); x.lineTo(X1+o, Y0-o); }
      if(ns(pt.q, pt.r+1)){ x.moveTo(X0-o, Y1+o); x.lineTo(X1+o, Y1+o); }
    })));
    x.stroke();
    x.beginPath(); s.ticks.forEach(t => t.forEach(pt => { if(!vis(pt)) return; const a = anchor(pt); x.moveTo(a.x-a.ux*1.5, a.y-a.uy*1.5); x.lineTo(a.x+a.ux*4.5, a.y+a.uy*4.5); })); x.lineWidth = 2; x.stroke(); x.lineWidth = 3;
  });
  if(ch>=4){
    x.font = '11px Figtree, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    seams.forEach(s => s.ticks.forEach(t => t.forEach(pt => {
      if(!vis(pt)) return; const a = anchor(pt), tx = a.x+a.ux*11, ty = a.y+a.uy*11;
      x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.9)'; x.strokeText(pt.n, tx, ty); x.fillStyle = s.color.replace('.85', '1'); x.fillText(pt.n, tx, ty);
    })));
  }
  // One badge per edge, at its middle. It sits out in the mat when the mat there has room for the whole badge
  // plus 3 px before the next stitch (neighbouring pieces are only PIECE_GAP cells apart), else inside the piece.
  // If that spot would touch an earlier badge, try the other side, then slide along the edge.
  seamBadges.length = 0;
  const clash = (bx, by) => seamBadges.some(o => Math.hypot(o.x-bx, o.y-by) < 18+2);
  seams.forEach(s => s.pairs.forEach(pr => pr.forEach(e => {
    if(cw<2.5) return;   // the whole board on a phone: the badges would be bigger than the pieces; the seam lines stay
    let spot = null;
    for(let t=0; t<=10 && !spot; t++){
      const idx = Math.max(0, Math.min(e.length-1, Math.floor(e.length/2) + (t%2 ? 1 : -1) * Math.ceil(t/2) * Math.max(1, Math.round(e.length/20))));
      const pt = e[idx]; if(!vis(pt)) continue; const a = anchor(pt);
      const horiz = a.ux!==0 && Math.abs(a.ux)>=Math.abs(a.uy), step = horiz ? Math.sign(a.ux) : Math.sign(a.uy), size = horiz ? cw : ch;
      let k = 0; for(let q = pt.q + (horiz ? step : 0), r = pt.r + (horiz ? 0 : step); ns(q, r) && k<12; k++){ if(horiz) q += step; else r += step; }
      const out = k*size >= 3+18+3, pref = out ? 1 : -1;
      for(const side of [pref, -pref]){
        if(side>0 && !out) continue;   // no room out there
        const off = side*(1.5+3+9), bx = a.x+a.ux*off, by = a.y+a.uy*off;
        if(!clash(bx, by)){ spot = {x:bx, y:by}; break; }
      }
    }
    if(!spot) return;
    seamBadges.push({letter:s.letter, x:spot.x, y:spot.y, r:9});
    x.fillStyle = s.color; x.beginPath(); x.arc(spot.x, spot.y, 9, 0, Math.PI*2); x.fill();
    x.fillStyle = '#FFFFFF'; x.font = '600 12px Figtree, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.letter, spot.x, spot.y+.5);
  })));
  x.restore();
}
