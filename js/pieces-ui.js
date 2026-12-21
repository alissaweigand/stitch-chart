// The Pieces tool and the side panel's piece box: tap selects, drag moves, rename, remove, size fields.
const GAP_MSG = 'Pieces need a gap of mat between them';
const selRec = () => cur && selPiece ? (cur.pieces || []).find(r => r.id===selPiece) || null : null;

// Show the selected piece's box and size; hide both when nothing is selected (the board sizes itself).
function syncPieceFields(){
  if(!cur) return;
  let rec = selRec();
  if(selPiece && !rec) selPiece = null;   // gone (undo, remove)
  const I = rec && pieceIsland(cur, rec);
  $('pieceBox').hidden = !rec; $('sizeFields').hidden = !rec;
  if(!rec) return;
  if(document.activeElement!==$('pieceName')) $('pieceName').value = rec.name;
  $('cols').value = I ? I.q1-I.q0+1 : rec.box.w; $('rows').value = I ? I.r1-I.r0+1 : rec.box.h;
}
function selectPiece(id){
  selPiece = id && cur && (cur.pieces || []).some(r => r.id===id) ? id : null;
  syncPieceFields(); draw();
}

// Run an edit that changes cells as one undo step. fn returns false to refuse; then nothing is kept.
function pieceEdit(fn){
  const saved = redo; pushUndo();
  if(!fn()){ undo.pop(); redo = saved; return false; }
  touch(); renderTree(); syncPieceFields(); draw(); return true;
}

function piecesDown(ev){
  const c = cellAt(ev), rec = c ? pieceAt(cur, c.q, c.r) : null;
  selectPiece(rec ? rec.id : null);
  pieceDrag = rec ? {id:rec.id, q:c.q, r:c.r, dq:0, dr:0} : null;
}
function piecesMove(ev){
  if(!pieceDrag) return;
  const c = cellClamp(ev); pieceDrag.dq = c.q - pieceDrag.q; pieceDrag.dr = c.r - pieceDrag.r; draw();
}
function piecesUp(){
  const d = pieceDrag; pieceDrag = null; if(!d) return;
  const rec = cur.pieces.find(r => r.id===d.id);
  if(rec && (d.dq || d.dr) && !pieceEdit(() => movePiece(cur, rec, d.dq, d.dr))) toast(GAP_MSG);
  draw();
}

$('pieceName').oninput = () => { const rec = selRec(), v = $('pieceName').value.trim(); if(rec && v){ rec.name = v; touch(); } };
$('pieceName').onchange = () => { const rec = selRec(); if(rec) $('pieceName').value = rec.name; };
$('pieceRemove').onclick = () => {
  const rec = selRec(); if(!rec) return;
  confirm2(`Remove “${rec.name}” from the board? Undo brings it back.`, () => {
    if(sel) commitSel();
    pieceEdit(() => { removePiece(cur, rec); selPiece = null; return true; });
  }, 'Remove');
};

// The size fields change the selected piece, not the board.
function fieldResize(){
  const rec = selRec(); if(!rec) return;
  if(sel) commitSel();
  const I = pieceIsland(cur, rec), w = Math.min(976, Math.max(1, +$('cols').value | 0)), h = Math.min(4976, Math.max(1, +$('rows').value | 0));
  if(I && (w!==I.q1-I.q0+1 || h!==I.r1-I.r0+1) && !pieceEdit(() => resizePiece(cur, rec, w, h))) toast(GAP_MSG);
  syncPieceFields();
}
$('cols').onchange = fieldResize; $('rows').onchange = fieldResize;
