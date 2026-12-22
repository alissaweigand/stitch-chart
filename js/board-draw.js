// How the board looks: the sage cutting mat, piece shadows, the selected piece's outline and numbers.
// All of it is screen-only: draw(true) and print never call these. Everything works on the visible range.
const MAT = '#8FA88A';
const MAT_MINOR = 'rgba(255,255,255,.16)', MAT_MAJOR = 'rgba(255,255,255,.42)', MAT_TEXT = 'rgba(255,255,255,.85)';
let selPiece = null;   // id of the selected piece record, or null (set by the Pieces tool)
let pieceDrag = null;  // while a piece is being dragged: {id, dq, dr, ...}. Nothing is stored until the drop.
let readerBand = null; // {pieceId, r0, r1}: rows of a piece (0 = its top row) a question from the reader is about

// Which island is on cell (q, r), with the dragged piece shown at its offset and its old spot as mat.
// Returns {occ, isl}: occ(q, r) -> island index, -2 for a stitch no cached island owns yet, or -1 for mat;
// isl the islands (the dragged one's box shifted). Whether a cell is a stitch is read from the live cells, so a
// Shape stroke shows while it is still being dragged; the island cache is only rebuilt when the stroke ends.
function occupancy(p, c){
  const C = p.cols, R = p.rows, cells = p.cells, fresh = c.owner.length===C*R, owner = fresh ? c.owner : new Int32Array(C*R).fill(-1), dk = pieceDrag && fresh ? c.ids.indexOf(pieceDrag.id) : -1;
  if(dk<0) return {dk, occ:(q, r) => { if(q<0 || r<0 || q>=C || r>=R) return -1; const i = r*C+q; return cells[i]===NS ? -1 : owner[i]>=0 ? owner[i] : -2; }, isl:c.islands};
  const dq = pieceDrag.dq, dr = pieceDrag.dr, I = c.islands[dk];
  const isl = c.islands.map((J, i) => i===dk ? Object.assign({}, J, {q0:J.q0+dq, q1:J.q1+dq, r0:J.r0+dr, r1:J.r1+dr}) : J);
  const occ = (q, r) => {
    const sq = q-dq, sr = r-dr;
    if(sq>=0 && sr>=0 && sq<C && sr<R && owner[sr*C+sq]===dk) return dk;
    if(q<0 || r<0 || q>=C || r>=R) return -1;
    const i = r*C+q; if(cells[i]===NS) return -1; const o = owner[i]; return o===dk ? -1 : o>=0 ? o : -2;
  };
  return {dk, occ, isl};
}

// The mat under everything, with 1 cm and 10 cm lines. 1 cm = gsts/10 stitches wide and grows/10 rows tall.
// area: the visible mat in board pixels (0, 0 = the board's top-left corner); it reaches well past the board.
function drawMat(x, p, cw, ch, area){
  const {x0:gx0, x1:gx1, y0:gy0, y1:gy1} = area;
  x.fillStyle = MAT; x.fillRect(gx0, gy0, gx1-gx0, gy1-gy0);
  if(!(p.gsts>0) || !(p.grows>0)) return;
  const sx = p.gsts/10*cw, sy = p.grows/10*ch;
  const lines = (color, major) => {
    x.strokeStyle = color; x.beginPath();
    for(let k=Math.ceil(gx0/sx); k*sx<=gx1+0.01; k++){ if((k%10===0)!==major) continue; const X = Math.round(k*sx)+0.5; x.moveTo(X, gy0); x.lineTo(X, gy1); }
    for(let k=Math.ceil(gy0/sy); k*sy<=gy1+0.01; k++){ if((k%10===0)!==major) continue; const Y = Math.round(k*sy)+0.5; x.moveTo(gx0, Y); x.lineTo(gx1, Y); }
    x.stroke();
  };
  x.save(); x.lineWidth = 1;
  if(sx>=5 && sy>=5) lines(MAT_MINOR, false);   // zoomed far out, 1 cm lines would only grey the mat
  lines(MAT_MAJOR, true);
  x.restore();
}

// Soft shadows under every piece (with the blank-stitch colour filled in, so pictures and the shadow sit right),
// and a highlight outline just outside the selected piece.
function drawPieceDecor(x, p, cw, ch, selId, q0=0, q1=p.cols-1, r0=0, r1=p.rows-1){
  const c = cacheFor(p); if(!c) return;
  const C = p.cols, {occ, isl} = occupancy(p, c), empty = getComputedStyle(document.documentElement).getPropertyValue('--cell-empty').trim() || '#FFFDF8';
  x.save();
  x.shadowColor = 'rgba(40,55,40,.30)'; x.shadowBlur = 7; x.shadowOffsetX = 1.5; x.shadowOffsetY = 3;
  x.fillStyle = empty; x.beginPath();
  for(let r=r0; r<=r1; r++){
    let s = -1;
    for(let q=q0; q<=q1+1; q++){
      const on = q<=q1 && occ(q,r)!==-1;
      if(on && s<0) s = q;
      else if(!on && s>=0){ x.rect(s*cw, r*ch, (q-s)*cw, ch); s = -1; }
    }
  }
  x.fill(); x.restore();
  const rec = selId ? p.pieces.find(z => z.id===selId) : null, k = rec ? c.ids.indexOf(rec.id) : -1;
  if(k<0) return;
  const t = 2.5, at = (q, r) => occ(q,r)===k;
  const qa = Math.max(q0, isl[k].q0), qb = Math.min(q1, isl[k].q1), ra = Math.max(r0, isl[k].r0), rb = Math.min(r1, isl[k].r1);
  x.save(); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent-bright').trim() || '#C8102E'; x.globalAlpha = .95;
  for(let r=ra; r<=rb; r++) for(let q=qa; q<=qb; q++){
    if(!at(q,r)) continue;
    if(!at(q,r-1)) x.fillRect(q*cw-(at(q-1,r-1)||at(q-1,r)?0:t), r*ch-t, cw+(at(q-1,r)?0:t)+(at(q+1,r)?0:t), t);
    if(!at(q,r+1)) x.fillRect(q*cw-(at(q-1,r)?0:t), (r+1)*ch, cw+(at(q-1,r)?0:t)+(at(q+1,r)?0:t), t);
    if(!at(q-1,r)) x.fillRect(q*cw-t, r*ch, t, ch);
    if(!at(q+1,r)) x.fillRect((q+1)*cw, r*ch, t, ch);
  }
  x.restore();
}

// The dashed amber band: the stitches in those rows, a dashed line above and below, and the row numbers
// counted from the bottom as they are knitted.
function drawReaderBand(x, p, cw, ch){
  const rec = (p.pieces||[]).find(z => z.id===readerBand.pieceId), I = rec && pieceIsland(p, rec), c = I && cacheFor(p);
  if(!c) return;
  const k = c.ids.indexOf(rec.id), top = I.r0 + readerBand.r0, bottom = Math.min(I.r1, I.r0 + readerBand.r1);
  x.save();
  x.fillStyle = 'rgba(232,170,40,.30)';
  for(let r=top; r<=bottom; r++) for(let q=I.q0; q<=I.q1; q++) if(c.owner[r*p.cols+q]===k) x.fillRect(q*cw, r*ch, cw+0.5, ch);
  x.strokeStyle = '#8A5F0C'; x.lineWidth = 2; x.setLineDash([6,4]);
  for(const [r, y] of [[top, top*ch], [bottom, (bottom+1)*ch]]){
    let a = I.q0, b = I.q1; while(a<b && c.owner[r*p.cols+a]!==k) a++; while(b>a && c.owner[r*p.cols+b]!==k) b--;
    x.beginPath(); x.moveTo(a*cw, y); x.lineTo((b+1)*cw, y); x.stroke();
  }
  const n = I.r1 - I.r0 + 1, from = n - (bottom - I.r0), to = n - readerBand.r0, label = from===to ? `row ${from}?` : `rows ${from}\u2013${to}?`;
  x.setLineDash([]); x.font = '600 12px Figtree, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText(label).width + 16, mx = (I.q0 + I.q1 + 1)/2*cw, my = (top + bottom + 1)/2*ch;
  x.fillStyle = '#FFFDF8'; x.beginPath(); x.roundRect(mx - w/2, my - 10, w, 20, 10); x.fill();
  x.fillStyle = '#3B2F26'; x.fillText(label, mx, my + 0.5);
  x.restore();
}

// cm along the top and left margins; the selected piece's own numbers (rows from its bottom up its right
// side, stitches from its right along its bottom). Drawn in canvas coordinates, m = M().
function drawBoardNumbers(x, p, cw, ch, m, selId, q0=0, q1=p.cols-1, r0=0, r1=p.rows-1, view={x:0, y:0}){
  x.save(); x.fillStyle = MAT_TEXT; x.font = '11px Figtree, sans-serif'; x.textBaseline = 'middle';
  if(p.gsts>0 && p.grows>0){
    const sx = p.gsts/10*cw, sy = p.grows/10*ch;
    const kx = Math.max(10, 10*Math.ceil(44/(sx*10))), ky = Math.max(10, 10*Math.ceil(18/(sy*10)));   // label every kx cm / ky cm, never crowded
    x.textAlign = 'center';
    for(let k=Math.max(kx, Math.ceil(q0*cw/sx/kx)*kx); k*sx<=(q1+1)*cw; k+=kx) x.fillText(k, m.l + k*sx, Math.max(m.t-11, view.y+11));
    x.textAlign = 'right';
    for(let k=Math.max(ky, Math.ceil(r0*ch/sy/ky)*ky); k*sy<=(r1+1)*ch; k+=ky) x.fillText(k, Math.max(m.l-6, view.x+30), m.t + k*sy);
  }
  const rec = selId ? (p.pieces||[]).find(z => z.id===selId) : null, I = rec && pieceIsland(p, rec);
  // Under 4 px a stitch the gap between pieces is too narrow for numbers: they would land on the neighbour.
  if(I && cw>=4){
    const step = p.major>0 ? p.major : (cw>=12?5:10);
    x.textAlign = 'center';
    for(let q=Math.max(q0, I.q0); q<=Math.min(q1, I.q1); q++){ const n = I.q1-q+1; if(n%step===0 || n===1) x.fillText(n, m.l + (q+.5)*cw, m.t + (I.r1+1)*ch + 11); }
    x.textAlign = 'left';
    for(let r=Math.max(r0, I.r0); r<=Math.min(r1, I.r1); r++){ const n = I.r1-r+1; if(n%step===0 || n===1) x.fillText(n, m.l + (I.q1+1)*cw + 6, m.t + (r+.5)*ch); }
  }
  x.restore();
}

// Grid lines only where they touch a stitch. A line is "major" when it falls on a multiple of p.major
// counted from its piece's bottom-right (and on the piece's left and top edge), as stitches are counted.
function drawPieceGrid(x, p, cw, ch, q0, q1, r0, r1, minorColor, majorColor){
  const c = cacheFor(p); if(!c) return;
  const {occ, isl} = occupancy(p, c), M = p.major, at = occ;
  const minor = new Path2D(), major = new Path2D();
  for(let r=r0; r<=r1+1; r++) for(let q=q0; q<=q1+1; q++){
    const here = q<=q1 && r<=r1 ? at(q,r) : -1, left = r<=r1 ? at(q-1,r) : -1, up = q<=q1 ? at(q,r-1) : -1;
    if(here!==-1 || up!==-1){   // the edge above cell (q, r)
      const I = isl[here>=0 ? here : up], P = I && M>0 && (r===I.r0 || (I.r1+1-r)%M===0) ? major : minor, Y = Math.round(r*ch)+0.5;
      P.moveTo(Math.round(q*cw), Y); P.lineTo(Math.round((q+1)*cw), Y);
    }
    if(here!==-1 || left!==-1){   // the edge left of cell (q, r)
      const I = isl[here>=0 ? here : left], P = I && M>0 && (q===I.q0 || (I.q1+1-q)%M===0) ? major : minor, X = Math.round(q*cw)+0.5;
      P.moveTo(X, Math.round(r*ch)); P.lineTo(X, Math.round((r+1)*ch));
    }
  }
  // zoomed out, full-strength lines would hide the colourwork: fainter below 10 px, stitch lines gone below 4
  x.save(); x.globalAlpha = cw>=10 ? 1 : .45;
  if(cw>=4){ x.lineWidth = 1; x.strokeStyle = minorColor; x.stroke(minor); }
  x.lineWidth = cw>=10 ? 1.5 : 1; x.strokeStyle = majorColor; x.stroke(major);
  x.restore();
}
