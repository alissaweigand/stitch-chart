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
// The part of the chart area that nothing floats over, in page coordinates, with 8 px of air. The bottom bar, the
// edge tabs, the Show 3D tab and the reader's questions (a sheet on phones, a side panel otherwise) each cut it down.
function openArea(){
  const st = $('stage'), sr = st.getBoundingClientRect();
  let l = sr.left + st.clientLeft, t = sr.top + st.clientTop, r = l + st.clientWidth, b = t + st.clientHeight;
  const shown = id => $(id).checkVisibility({visibilityProperty:true}) ? $(id).getBoundingClientRect() : null;
  const bar = shown('bottomBar'), sheet = shown('readerPanel'), files = shown('filesTab'), settings = shown('drawerTab'), split = shown('splitTab');
  if(bar) b = Math.min(b, bar.top);
  if(sheet){ if(sheet.left > l + 1) r = Math.min(r, sheet.left); else b = Math.min(b, sheet.top); }
  if(files) l = Math.max(l, files.right);
  if(settings) r = Math.min(r, settings.left);
  if(split){ if(split.top < (t + b) / 2) t = Math.max(t, split.bottom); else b = Math.min(b, split.top); }
  return {l:l + 8, t:t + 8, r:r - 8, b:b - 8};
}
// The piece bubble sits above its piece, or below when there is no room, else at the nearest edge of the open area.
// Where even that is too small for all of it, it scrolls inside itself.
function placePieceBox(){
  const box = $('pieceBox'), rec = !pieceDrag && !knit && selRec(), I = rec && pieceIsland(cur, rec);
  box.style.visibility = I ? '' : 'hidden';
  if(!I || box.hidden) return;
  const work = $('stage').parentElement.getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect(), m = M(), a = openArea(), scrolled = box.scrollTop;
  // measured from the corner, so where it stood last time can't squeeze it
  Object.assign(box.style, {left:'0px', top:'0px', maxWidth:Math.max(60, a.r - a.l) + 'px', maxHeight:Math.max(56, a.b - a.t) + 'px'});
  const w = box.offsetWidth, h = box.offsetHeight;
  const top = wr.top + m.t + I.r0*cellH(cur), bottom = wr.top + m.t + (I.r1+1)*cellH(cur), mid = wr.left + m.l + (I.q0+I.q1+1)/2*cellW(cur);
  let y = top - h - 8;
  if(y < a.t && bottom + 24 + h <= a.b) y = bottom + 24;   // 24: clear of the stitch numbers under the piece
  box.style.left = Math.round(Math.max(a.l, Math.min(a.r - w, mid - w/2)) - work.left) + 'px';
  box.style.top = Math.round(Math.max(a.t, Math.min(a.b - h, y)) - work.top) + 'px';
  box.scrollTop = scrolled;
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

// ---- Add piece and Duplicate ----
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? Math.floor(+v) : lo));
// What each choice builds, with the name it gets. Builders live in home.js (only called on click, so load order is fine).
const PIECE_MAKERS = {
  front:  () => ({kind:'front',  name:'Front',     g:bodyPiece(false)}),
  back:   () => ({kind:'back',   name:'Back',      g:bodyPiece(true)}),
  sleeve: () => ({kind:'sleeve', name:null,        g:sleeve()}),
  rect:   () => ({kind:'rect',   name:'Rectangle', g:grid(clampInt($('rectW').value, 1, 976), clampInt($('rectH').value, 1, 4976))})
};
function addPieceOfKind(kind){
  if(!cur) return;
  if(sel) commitSel();
  const m = PIECE_MAKERS[kind]();
  pieceEdit(() => {
    const arm = kind==='sleeve' ? nextArm(cur) : undefined;
    const rec = addPiece(cur, {name: m.name || armName(arm), kind:m.kind, arm, round:false, cells:m.g.cells, cols:m.g.cols, rows:m.g.rows});
    selPiece = rec.id; return true;
  });
}
// Small drawn previews, built once the dialog first opens.
let previewsDrawn = false;
function drawChoicePreviews(){
  if(previewsDrawn) return; previewsDrawn = true;
  document.querySelectorAll('#addPieceDlg [data-kind]').forEach(b => {
    const g = b.dataset.kind==='rect' ? grid(4, 5) : PIECE_MAKERS[b.dataset.kind]().g;
    drawMini(b.querySelector('canvas'), g.cells, g.cols, g.rows, aspect(cur), 48, 56, cur);
  });
}
$('addPieceBtn').onclick = () => { if(!cur) return; drawChoicePreviews(); $('addPieceDlg').showModal(); };
document.querySelectorAll('#addPieceDlg [data-kind]').forEach(b => { b.onclick = () => { $('addPieceDlg').close(); addPieceOfKind(b.dataset.kind); }; });
['rectW', 'rectH'].forEach(id => { $(id).onchange = () => { $(id).value = clampInt($(id).value, 1, id==='rectW' ? 976 : 4976); }; });

$('pieceKnit').onclick = () => knitSelected();   // knit.js loads after this file
$('pieceDup').onclick = () => {
  const rec = selRec(); if(!rec) return;
  if(sel) commitSel();
  pieceEdit(() => { const c = duplicatePiece(cur, rec); if(!c) return false; selPiece = c.id; return true; });
};
