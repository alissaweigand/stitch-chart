// How the board looks: the sage cutting mat, piece shadows, the selected piece's outline and numbers.
// All of it is screen-only: draw(true) and print never call these. Everything works on the visible range.
const MAT = '#8FA88A';
const MAT_MINOR = 'rgba(255,255,255,.16)', MAT_MAJOR = 'rgba(255,255,255,.42)', MAT_TEXT = 'rgba(255,255,255,.85)';
let selPiece = null;   // id of the selected piece record, or null (set by the Pieces tool)

// The mat under everything, with 1 cm and 10 cm lines. 1 cm = gsts/10 stitches wide and grows/10 rows tall.
function drawMat(x, p, cw, ch, q0, q1, r0, r1){
  const W = p.cols*cw, H = p.rows*ch;
  x.fillStyle = MAT; x.fillRect(0, 0, W, H);
  if(!(p.gsts>0) || !(p.grows>0)) return;
  const sx = p.gsts/10*cw, sy = p.grows/10*ch, gx0 = q0*cw, gx1 = (q1+1)*cw, gy0 = r0*ch, gy1 = (r1+1)*ch;
  const lines = (color, major) => {
    x.strokeStyle = color; x.beginPath();
    for(let k=Math.ceil(gx0/sx); k*sx<=gx1+0.01; k++){ if((k%10===0)!==major) continue; const X = Math.round(k*sx)+0.5; x.moveTo(X, gy0); x.lineTo(X, gy1); }
    for(let k=Math.ceil(gy0/sy); k*sy<=gy1+0.01; k++){ if((k%10===0)!==major) continue; const Y = Math.round(k*sy)+0.5; x.moveTo(gx0, Y); x.lineTo(gx1, Y); }
    x.stroke();
  };
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.lineWidth = 1;
  lines(MAT_MINOR, false); lines(MAT_MAJOR, true);
  x.restore();
}

// Soft shadows under every piece (with the blank-stitch colour filled in, so pictures and the shadow sit right),
// and a highlight outline just outside the selected piece.
function drawPieceDecor(x, p, cw, ch, selId, q0=0, q1=p.cols-1, r0=0, r1=p.rows-1){
  const c = cacheFor(p); if(!c) return;
  const C = p.cols, owner = c.owner, empty = getComputedStyle(document.documentElement).getPropertyValue('--cell-empty').trim() || '#FFFDF8';
  x.save();
  x.shadowColor = 'rgba(40,55,40,.30)'; x.shadowBlur = 7; x.shadowOffsetX = 1.5; x.shadowOffsetY = 3;
  x.fillStyle = empty; x.beginPath();
  for(let r=r0; r<=r1; r++){
    let s = -1;
    for(let q=q0; q<=q1+1; q++){
      const on = q<=q1 && owner[r*C+q]>=0;
      if(on && s<0) s = q;
      else if(!on && s>=0){ x.rect(s*cw, r*ch, (q-s)*cw, ch); s = -1; }
    }
  }
  x.fill(); x.restore();
  const rec = selId ? p.pieces.find(z => z.id===selId) : null, k = rec ? c.ids.indexOf(rec.id) : -1;
  if(k<0) return;
  const t = 2.5, at = (q, r) => q>=0 && r>=0 && q<C && r<p.rows && owner[r*C+q]===k;
  const qa = Math.max(q0, c.islands[k].q0), qb = Math.min(q1, c.islands[k].q1), ra = Math.max(r0, c.islands[k].r0), rb = Math.min(r1, c.islands[k].r1);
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

// cm along the top and left margins; the selected piece's own numbers (rows from its bottom up its right
// side, stitches from its right along its bottom). Drawn in canvas coordinates, m = M().
function drawBoardNumbers(x, p, cw, ch, m, selId, q0=0, q1=p.cols-1, r0=0, r1=p.rows-1){
  x.save(); x.fillStyle = MAT_TEXT; x.font = '11px Figtree, sans-serif'; x.textBaseline = 'middle';
  if(p.gsts>0 && p.grows>0){
    const sx = p.gsts/10*cw, sy = p.grows/10*ch;
    const kx = Math.max(10, 10*Math.ceil(44/(sx*10))), ky = Math.max(10, 10*Math.ceil(18/(sy*10)));   // label every kx cm / ky cm, never crowded
    x.textAlign = 'center';
    for(let k=Math.max(kx, Math.ceil(q0*cw/sx/kx)*kx); k*sx<=(q1+1)*cw; k+=kx) x.fillText(k, m.l + k*sx, m.t-11);
    x.textAlign = 'right';
    for(let k=Math.max(ky, Math.ceil(r0*ch/sy/ky)*ky); k*sy<=(r1+1)*ch; k+=ky) x.fillText(k, m.l-6, m.t + k*sy);
  }
  const rec = selId ? (p.pieces||[]).find(z => z.id===selId) : null, I = rec && pieceIsland(p, rec);
  if(I){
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
  const C = p.cols, R = p.rows, owner = c.owner, isl = c.islands, M = p.major;
  const at = (q, r) => q>=0 && r>=0 && q<C && r<R ? owner[r*C+q] : -1;
  const minor = new Path2D(), major = new Path2D();
  for(let r=r0; r<=r1+1; r++) for(let q=q0; q<=q1+1; q++){
    const here = q<=q1 && r<=r1 ? at(q,r) : -1, left = r<=r1 ? at(q-1,r) : -1, up = q<=q1 ? at(q,r-1) : -1;
    if(here>=0 || up>=0){   // the edge above cell (q, r)
      const I = isl[here>=0 ? here : up], P = M>0 && (r===I.r0 || (I.r1+1-r)%M===0) ? major : minor, Y = Math.round(r*ch)+0.5;
      P.moveTo(Math.round(q*cw), Y); P.lineTo(Math.round((q+1)*cw), Y);
    }
    if(here>=0 || left>=0){   // the edge left of cell (q, r)
      const I = isl[here>=0 ? here : left], P = M>0 && (q===I.q0 || (I.q1+1-q)%M===0) ? major : minor, X = Math.round(q*cw)+0.5;
      P.moveTo(X, Math.round(r*ch)); P.lineTo(X, Math.round((r+1)*ch));
    }
  }
  x.lineWidth = 1; x.strokeStyle = minorColor; x.stroke(minor);
  x.lineWidth = 1.5; x.strokeStyle = majorColor; x.stroke(major);
}
