/* ---------- joins on pieces knit in the round ---------- */
// Knit in the round there are no seams: the chart's left and right edges are the same place on the tube,
// and grey no-stitch gaps (where decreases took stitches away, as in a hat's crown) pull closed.
// So the joins are worked out from the cells, never stored, and follow every Shape edit.
const JOIN_COLOR = 'rgba(29,158,117,.6)';

// the edges of stitch cells that close up, within the given stitch/row range
function joinEdges(p, q0 = 0, q1 = p.cols - 1, r0 = 0, r1 = p.rows - 1){
  if(!p.round) return [];
  // On a board the piece's own box stands in for the chart: its left and right edges close up, and only mat
  // inside the box is a gap (mat outside it is just the edge of the piece, as the chart's top and bottom were).
  const out = [], c = p.cells, C = p.cols, info = p.pieces ? cacheFor(p) : null;
  for(let r = r0; r <= r1; r++) for(let q = q0; q <= q1; q++){
    if(c[r * C + q] === NS) continue;
    const b = info ? info.islands[info.owner[r * C + q]] : {q0: 0, q1: C - 1, r0: 0, r1: p.rows - 1};
    const gap = (a, d) => a >= b.q0 && a <= b.q1 && d >= b.r0 && d <= b.r1 && c[d * C + a] === NS;
    if(q === b.q0 || gap(q - 1, r)) out.push({q, r, side: 'left'});
    if(q === b.q1 || gap(q + 1, r)) out.push({q, r, side: 'right'});
    if(gap(q, r - 1)) out.push({q, r, side: 'top'});
    if(gap(q, r + 1)) out.push({q, r, side: 'bottom'});
  }
  return out;
}

function drawJoins(x, p, cw, ch, q0, q1, r0, r1){
  const e = joinEdges(p, q0, q1, r0, r1); if(!e.length) return;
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
