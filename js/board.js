// The board: one pattern grid holding pieces. Pieces are the 4-connected islands of stitch cells;
// only their records (names, kinds, progress) are stored, in p.pieces. Mat is NS.
const BOARD_MARGIN = 12;   // cells of mat on every side of the pieces
const PIECE_GAP = 6;       // cells between a new piece and its neighbour

// Where each cell's island was last worked out, so the next edit can tell which record owns which cells.
const islandCache = new WeakMap();   // pattern -> {cols, rows, owner, islands, ids}

function findIslands(p){
  const C = p.cols, R = p.rows, cells = p.cells, owner = new Int32Array(C*R).fill(-1), islands = [], stack = new Int32Array(C*R);
  for(let s=0; s<C*R; s++){
    if(owner[s]!==-1 || cells[s]===NS) continue;
    const k = islands.length; let sp = 0, n = 0, q0 = C, r0 = R, q1 = -1, r1 = -1;
    stack[sp++] = s; owner[s] = k;
    while(sp){
      const i = stack[--sp], q = i % C, r = (i - q) / C; n++;
      if(q<q0) q0 = q; if(q>q1) q1 = q; if(r<r0) r0 = r; if(r>r1) r1 = r;
      if(q>0   && owner[i-1]===-1 && cells[i-1]!==NS){ owner[i-1] = k; stack[sp++] = i-1; }
      if(q<C-1 && owner[i+1]===-1 && cells[i+1]!==NS){ owner[i+1] = k; stack[sp++] = i+1; }
      if(r>0   && owner[i-C]===-1 && cells[i-C]!==NS){ owner[i-C] = k; stack[sp++] = i-C; }
      if(r<R-1 && owner[i+C]===-1 && cells[i+C]!==NS){ owner[i+C] = k; stack[sp++] = i+C; }
    }
    islands.push({n, q0, r0, q1, r1});
  }
  return {owner, islands};
}

const boxOf = I => ({q:I.q0, r:I.r0, w:I.q1-I.q0+1, h:I.r1-I.r0+1});
function boxOverlap(I, b){
  const w = Math.min(I.q1, b.q+b.w-1) - Math.max(I.q0, b.q) + 1, h = Math.min(I.r1, b.r+b.h-1) - Math.max(I.r0, b.r) + 1;
  return w>0 && h>0 ? w*h : 0;
}
function nextPieceNumber(p){ let m = 1; (p.pieces||[]).forEach(r => { const t = /^Piece (\d+)$/.exec(r.name||''); if(t) m = Math.max(m, +t[1]); }); return m+1; }
const OLD_KINDS = {'sweater-front':'front', 'sweater-back':'back'};

// Give each island a record. pairs: [score, islandIndex, record], best first. Left-over islands become
// new "Piece n" records (inheriting `round` from the record they overlap most), left-over records are dropped.
function assignRecords(p, isl, pairs){
  pairs.sort((a,b) => b[0]-a[0] || isl.islands[b[1]].n - isl.islands[a[1]].n || a[1]-b[1]);
  const byIsland = new Array(isl.islands.length).fill(null), taken = new Set(), parent = new Array(isl.islands.length).fill(null);
  for(const [, i, rec] of pairs){
    if(!parent[i]) parent[i] = rec;
    if(byIsland[i] || taken.has(rec)) continue;
    byIsland[i] = rec; taken.add(rec);
  }
  let num = nextPieceNumber(p);
  const kept = (p.pieces||[]).filter(r => taken.has(r)), fresh = [];
  byIsland.forEach((rec, i) => {
    if(!rec){ rec = byIsland[i] = {id:uid(), name:'Piece ' + num++, kind:'other', round: !!(parent[i] && parent[i].round), note:'', box:null}; fresh.push(rec); }
    rec.box = boxOf(isl.islands[i]);
  });
  p.pieces = kept.concat(fresh);
  islandCache.set(p, {cols:p.cols, rows:p.rows, owner:isl.owner, islands:isl.islands, ids:byIsland.map(r => r.id)});
}
function matchByBox(p, isl){
  const pairs = [];
  isl.islands.forEach((I, i) => p.pieces.forEach(rec => { const o = rec.box ? boxOverlap(I, rec.box) : 0; if(o>0) pairs.push([o, i, rec]); }));
  assignRecords(p, isl, pairs);
}

// On open: old patterns become one record per island; records saved with the pattern are matched by box.
function ensurePieces(p){
  const isl = findIslands(p);
  if(!Array.isArray(p.pieces)){
    const order = isl.islands.map((I,i) => i).sort((a,b) => isl.islands[b].n - isl.islands[a].n || a-b);
    p.pieces = order.map((i, k) => k===0
      ? {id:uid(), name:p.name, kind:OLD_KINDS[p.kind] || p.kind || 'other', round:!!p.round, note:p.note || '', box:boxOf(isl.islands[i]), knit: p.knit ? JSON.parse(JSON.stringify(p.knit)) : undefined}
      : {id:uid(), name:'Piece ' + (k+1), kind:'other', round:!!p.round, note:'', box:boxOf(isl.islands[i])});
    p.pieces.forEach(r => { if(r.knit===undefined) delete r.knit; });
  }
  islandCache.delete(p);
  matchByBox(p, isl);
  padBoard(p);
}

// After edits: records follow the cells they owned before the edit.
function refreshPieces(p){
  if(!p || !Array.isArray(p.pieces)) return;
  const isl = findIslands(p), old = islandCache.get(p);
  if(!old || old.cols!==p.cols || old.rows!==p.rows || old.ids.some(id => !p.pieces.some(r => r.id===id))){ matchByBox(p, isl); return; }
  const byId = new Map(p.pieces.map(r => [r.id, r])), counts = isl.islands.map(() => new Map()), N = p.cols*p.rows;
  for(let i=0; i<N; i++){
    const a = isl.owner[i]; if(a<0) continue; const b = old.owner[i]; if(b<0) continue;
    const m = counts[a], id = old.ids[b]; m.set(id, (m.get(id)||0) + 1);
  }
  const pairs = [];
  counts.forEach((m, i) => m.forEach((n, id) => pairs.push([n, i, byId.get(id)])));
  assignRecords(p, isl, pairs);
}
function forgetIslands(p){ islandCache.delete(p); }   // after undo: the records came from a snapshot, so match by box

function cacheFor(p){ let c = islandCache.get(p); if(!c){ refreshPieces(p); c = islandCache.get(p); } return c; }
function pieceAt(p, q, r){
  if(!p.pieces || q<0 || r<0 || q>=p.cols || r>=p.rows) return null;
  const c = cacheFor(p); if(!c) return null; const k = c.owner[r*p.cols+q]; if(k<0) return null;
  return p.pieces.find(x => x.id===c.ids[k]) || null;
}
function pieceIsland(p, rec){
  const c = cacheFor(p); if(!c) return null; const k = c.ids.indexOf(rec.id); return k<0 ? null : c.islands[k];
}

// Resize so there are BOARD_MARGIN cells of mat on every side of the stitches. Pictures and boxes move
// with the stitches. (A selection on screen is the caller's to move by the returned shift.)
function padBoard(p){
  let q0 = p.cols, r0 = p.rows, q1 = -1, r1 = -1;
  for(let r=0; r<p.rows; r++) for(let q=0, i=r*p.cols; q<p.cols; q++, i++) if(p.cells[i]!==NS){ if(q<q0) q0 = q; if(q>q1) q1 = q; if(r<r0) r0 = r; if(r>r1) r1 = r; }
  if(q1<0) return {dq:0, dr:0};   // an empty board stays as it is
  const nc = q1-q0+1 + 2*BOARD_MARGIN, nr = r1-r0+1 + 2*BOARD_MARGIN, dq = BOARD_MARGIN - q0, dr = BOARD_MARGIN - r0;
  if(!dq && !dr && nc===p.cols && nr===p.rows) return {dq:0, dr:0};
  const cells = new Array(nc*nr).fill(NS);
  for(let r=r0; r<=r1; r++) for(let q=q0; q<=q1; q++) cells[(r+dr)*nc + q+dq] = p.cells[r*p.cols+q];
  const a = aspect(p);
  (p.images||[]).forEach(I => { if(typeof I.x==='number'){ I.x += dq; I.y += dr*a; } });
  (p.pieces||[]).forEach(rec => { if(rec.box){ rec.box.q += dq; rec.box.r += dr; } });
  p.cells = cells; p.cols = nc; p.rows = nr;
  islandCache.delete(p); refreshPieces(p);
  if(cur===p) syncPieceFields();   // the size fields show the selected piece, not the board
  return {dq, dr};
}

// ---- Editing pieces: move, remove, resize. Each works on a copy and only commits if it succeeds. ----
// True if any cell in `cells` (flat indexes into a grid nc wide, nr tall) lies within one cell (sides or corners)
// of a stitch that is not `mine`. Pieces need at least 1 cell of mat between them.
function touchesOther(grid, nc, nr, mine, cells){
  for(const i of cells){
    const q = i % nc, r = (i - q) / nc;
    for(let dr=-1; dr<=1; dr++) for(let dq=-1; dq<=1; dq++){
      const a = q+dq, b = r+dr; if(a<0 || b<0 || a>=nc || b>=nr) continue;
      const k = b*nc + a; if(grid[k]!==NS && !mine[k]) return true;
    }
  }
  return false;
}
// Swap in a new grid; pictures and every box shift by (ox, oy) with the stitches, then the board is padded again.
function commitGrid(p, cells, nc, nr, ox, oy){
  const a = aspect(p);
  (p.images||[]).forEach(I => { if(typeof I.x==='number'){ I.x += ox; I.y += oy*a; } });
  (p.pieces||[]).forEach(rec => { if(rec.box){ rec.box.q += ox; rec.box.r += oy; } });
  p.cells = cells; p.cols = nc; p.rows = nr;
  islandCache.delete(p); padBoard(p);
}
function pieceCells(p, rec){
  const c = cacheFor(p), k = c ? c.ids.indexOf(rec.id) : -1; if(k<0) return null;
  const out = []; for(let i=0; i<c.owner.length; i++) if(c.owner[i]===k) out.push(i);
  return out;
}

// Move a piece by (dq, dr) cells. False (nothing changed) if it would touch or overlap another piece.
// Moving past an edge is fine: the grid grows first, and padBoard then puts the margin back.
function movePiece(p, rec, dq, dr){
  const mineIdx = pieceCells(p, rec); if(!mineIdx) return false;
  if(!dq && !dr) return true;
  const C = p.cols, R = p.rows;
  let q0 = C, r0 = R, q1 = -1, r1 = -1;
  mineIdx.forEach(i => { const q = i % C + dq, r = (i - i % C) / C + dr; if(q<q0) q0 = q; if(q>q1) q1 = q; if(r<r0) r0 = r; if(r>r1) r1 = r; });
  const ox = Math.max(0, -q0), oy = Math.max(0, -r0), nc = Math.max(C, q1+1) + ox, nr = Math.max(R, r1+1) + oy;
  const cells = new Array(nc*nr).fill(NS), mine = new Uint8Array(nc*nr), isMine = new Uint8Array(C*R);
  mineIdx.forEach(i => { isMine[i] = 1; });
  for(let i=0; i<C*R; i++){ if(isMine[i] || p.cells[i]===NS) continue; const q = i % C, r = (i - q) / C; cells[(r+oy)*nc + q+ox] = p.cells[i]; }
  const moved = [];
  mineIdx.forEach(i => { const q = i % C, r = (i - q) / C, k = (r+dr+oy)*nc + q+dq+ox; moved.push(k); mine[k] = 1; });
  if(touchesOther(cells, nc, nr, mine, moved)) return false;   // checked before the piece lands, so a landing on another piece counts
  mineIdx.forEach((i, j) => { cells[moved[j]] = p.cells[i]; });
  rec.box.q += dq; rec.box.r += dr;
  commitGrid(p, cells, nc, nr, ox, oy);
  return true;
}

// Its cells become mat. The record goes with them.
function removePiece(p, rec){
  const idx = pieceCells(p, rec); if(!idx) return;
  idx.forEach(i => { p.cells[i] = NS; });
  p.pieces = p.pieces.filter(r => r!==rec);
  islandCache.delete(p); padBoard(p); refreshPieces(p);
}

// Make a piece w stitches wide and h rows tall. Rows come or go at the top, over the columns of its current top
// row; columns at the left edge, over the rows of its current leftmost column. False if it would touch another piece.
function resizePiece(p, rec, w, h){
  const idx = pieceCells(p, rec), I = pieceIsland(p, rec); if(!idx || !I) return false;
  w = Math.max(1, w|0); h = Math.max(1, h|0);
  const C = p.cols, R = p.rows, curW = I.q1-I.q0+1, curH = I.r1-I.r0+1;
  if(w===curW && h===curH) return true;
  const ox = Math.max(0, w-curW), oy = Math.max(0, h-curH), nc = C+ox, nr = R+oy;
  const cells = new Array(nc*nr).fill(NS), mine = new Uint8Array(nc*nr), isMine = new Uint8Array(C*R), added = [];
  idx.forEach(i => { isMine[i] = 1; });
  for(let i=0; i<C*R; i++){ if(p.cells[i]===NS) continue; const q = i % C, r = (i - q) / C, k = (r+oy)*nc + q+ox; cells[k] = p.cells[i]; if(isMine[i]) mine[k] = 1; }
  const top = I.r0 + oy;
  if(h>curH){
    for(let q=0; q<nc; q++) if(mine[top*nc+q]) for(let j=1; j<=h-curH; j++){ const k = (top-j)*nc + q; cells[k] = ''; mine[k] = 1; added.push(k); }
  } else if(h<curH){
    for(let r=top; r<top+curH-h; r++) for(let q=0; q<nc; q++){ const k = r*nc+q; if(mine[k]){ cells[k] = NS; mine[k] = 0; } }
  }
  let left = nc;   // the leftmost column now (rows may have just been cut)
  for(let k=0; k<nc*nr; k++) if(mine[k]){ const q = k % nc; if(q<left) left = q; }
  const wNow = (() => { let right = -1; for(let k=0; k<nc*nr; k++) if(mine[k]){ const q = k % nc; if(q>right) right = q; } return right-left+1; })();
  if(w>wNow){
    for(let r=0; r<nr; r++) if(mine[r*nc+left]) for(let j=1; j<=w-wNow; j++){ const k = r*nc + left-j; cells[k] = ''; mine[k] = 1; added.push(k); }
  } else if(w<wNow){
    for(let r=0; r<nr; r++) for(let q=left; q<left+wNow-w; q++){ const k = r*nc+q; if(mine[k]){ cells[k] = NS; mine[k] = 0; } }
  }
  if(touchesOther(cells, nc, nr, mine, added)) return false;
  let q0 = nc, r0 = nr, q1 = -1, r1 = -1;
  for(let k=0; k<nc*nr; k++) if(mine[k]){ const q = k % nc, r = (k-q)/nc; if(q<q0) q0 = q; if(q>q1) q1 = q; if(r<r0) r0 = r; if(r>r1) r1 = r; }
  rec.box = {q:q0-ox, r:r0-oy, w:q1-q0+1, h:r1-r0+1};   // commitGrid shifts every box by (ox, oy), so give ours in the old grid's terms
  commitGrid(p, cells, nc, nr, ox, oy);
  return true;
}
