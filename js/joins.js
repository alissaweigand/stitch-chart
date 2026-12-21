/* ---------- joins on pieces knit in the round ---------- */
// Knit in the round there are no seams: the chart's left and right edges are the same place on the tube,
// and grey no-stitch gaps (where decreases took stitches away, as in a hat's crown) pull closed.
// So the joins are worked out from the cells, never stored, and follow every Shape edit.
const JOIN_COLOR = 'rgba(29,158,117,.6)';

// the edges of stitch cells that close up, within the given stitch/row range. Works on a piece view (or any
// pattern-shaped object): its own box is the chart, so its left and right edges meet and only mat inside it is a gap.
function joinEdges(p, q0 = 0, q1 = p.cols - 1, r0 = 0, r1 = p.rows - 1){
  if(!p.round) return [];
  const out = [], c = p.cells, C = p.cols, R = p.rows;
  const gap = (a, d) => a >= 0 && a < C && d >= 0 && d < R && c[d * C + a] === NS;
  for(let r = r0; r <= r1; r++) for(let q = q0; q <= q1; q++){
    if(c[r * C + q] === NS) continue;
    if(q === 0 || gap(q - 1, r)) out.push({q, r, side: 'left'});
    if(q === C - 1 || gap(q + 1, r)) out.push({q, r, side: 'right'});
    if(gap(q, r - 1)) out.push({q, r, side: 'top'});
    if(gap(q, r + 1)) out.push({q, r, side: 'bottom'});
  }
  return out;
}

// On a board, each round piece gets its joins from its own view, shifted to where the piece sits.
function drawJoins(x, p, cw, ch, q0, q1, r0, r1){
  let e = [];
  if(p.pieces && !p.board){
    for(const rec of p.pieces){
      if(!rec.round) continue;
      const v = pieceView(p, rec); if(!v) continue;
      const lo = Math.max(q0 - v.q0, 0), hi = Math.min(q1 - v.q0, v.cols - 1), top = Math.max(r0 - v.r0, 0), bot = Math.min(r1 - v.r0, v.rows - 1);
      if(lo > hi || top > bot) continue;   // piece is off screen
      for(const j of joinEdges(v, lo, hi, top, bot)) e.push({q: j.q + v.q0, r: j.r + v.r0, side: j.side});
    }
  } else e = joinEdges(p, q0, q1, r0, r1);
  if(!e.length) return;
  x.save(); x.strokeStyle = JOIN_COLOR; x.lineWidth = 1.5; x.setLineDash([4, 3]); x.beginPath();
  for(const {q, r, side} of e){
    const L = q * cw, R = (q + 1) * cw, T = r * ch, B = (r + 1) * ch;
    if(side === 'left'){ x.moveTo(L, T); x.lineTo(L, B); }
    else if(side === 'right'){ x.moveTo(R, T); x.lineTo(R, B); }
    else if(side === 'top'){ x.moveTo(L, T); x.lineTo(R, T); }
    else { x.moveTo(L, B); x.lineTo(R, B); }
  }
  x.stroke(); x.restore();
}
