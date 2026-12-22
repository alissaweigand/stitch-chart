// Knitting mode: row by row, run chips, the finished-look preview, keeping the screen on.
/* ---------- knitting mode ---------- */
let knit = false;
function knitOpts(){ const o = (cur && cur.knit && cur.knit.opts) || {}; const round = o.round!=null ? !!o.round : !!(cur && cur.round); return {rowsFrom: o.rowsFrom || 'bottom', firstSide: o.firstSide || 'front', round, stitchFrom: round ? 'right' : 'left', mirror:true}; }
// the side facing you alternates every row: odd rows are the side you started on, even rows the other one
function sideOf(n){ const o = knitOpts(); if(o.round) return 'front'; return ((n%2===1) === (o.firstSide==='front')) ? 'front' : 'back'; }
function rowNum(r){ return knitOpts().rowsFrom==='bottom' ? cur.rows - r : r + 1; }
function rowIdx(n){ return knitOpts().rowsFrom==='bottom' ? cur.rows - n : n - 1; }
function isMirrored(r){ if(!knit) return false; const o = knitOpts(); return !o.round && o.mirror && rowNum(r)%2===0; }
function cellColor(r,q){ const qq = isMirrored(r) ? cur.cols-1-q : q; return cur.cells[r*cur.cols+qq]; }
function readDir(n){ const o = knitOpts(); if(o.round) return 'right'; if(o.mirror) return o.stitchFrom; return n%2===1 ? o.stitchFrom : (o.stitchFrom==='left' ? 'right' : 'left'); }
function howChanged(){
  const round = document.querySelector('#kdlg [name=kHow]:checked').value==='round';
  $('kIntro').textContent = round
    ? 'Every round is shown as drawn, and you read it right to left as you knit around. The front always faces you.'
    : 'Row 1 is shown as drawn. Every even row is flipped, so every row reads left to right as you knit back and forth.';
  $('kSideField').hidden = round; $('kCopyField').hidden = round;
}
function openKnitDialog(){
  const o = knitOpts(), d = $('kdlg');
  d.querySelectorAll('[name=rowsFrom]').forEach(i => i.checked = i.value===o.rowsFrom);
  d.querySelectorAll('[name=firstSide]').forEach(i => i.checked = i.value===o.firstSide);
  d.querySelectorAll('[name=kHow]').forEach(i => { i.checked = i.value===(o.round ? 'round' : 'flat'); i.onchange = howChanged; });
  $('kSaveCopy').checked = false; howChanged();
  d.returnValue = ''; d.showModal();
  d.onclose = () => {
    if(d.returnValue!=='ok'){ if(!knit && cur && cur.board) cur = cur.board; return; }   // cancelled before knitting began: back to the board
    const round = d.querySelector('[name=kHow]:checked').value==='round';
    const opts = {rowsFrom: d.querySelector('[name=rowsFrom]:checked').value, firstSide: d.querySelector('[name=firstSide]:checked').value, round, stitchFrom:'left', mirror:true};
    cur.round = round;
    startKnit(opts); if(!round && $('kSaveCopy').checked) saveMirroredCopy();
  };
}
let wakeLock = null; const wakeOK = 'wakeLock' in navigator;
async function keepAwake(on){
  try{
    if(on && !wakeLock && wakeOK && document.visibilityState==='visible'){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if(!on && wakeLock){ const w = wakeLock; wakeLock = null; await w.release(); }
  }catch(e){}
}
document.addEventListener('visibilitychange', () => { if(knit && document.visibilityState==='visible') keepAwake(true); });
const PICK_MSG = 'Tap a piece first, then Knit this piece.';
// Knit one piece: cur becomes its view until stopKnit. The record's own knit progress is used, so it resumes.
function knitPiece(rec){
  const b = cur && (cur.board || cur); if(!b || !rec) return;
  const v = pieceView(b, rec); if(!v) return;
  if(sel) commitSel();
  studioCancelOpen();   // a 3D view still on its way must not open over knitting
  cur = v; b.lastKnit = rec.id;
  if(rec.knit && rec.knit.opts) startKnit(rec.knit.opts); else openKnitDialog();
}
function knitSelected(){
  if(!cur) return;
  const recs = cur.pieces || [], rec = selRec() || (recs.length===1 ? recs[0] : null);
  if(!rec){ toast(PICK_MSG); return; }
  knitPiece(rec);
}
function startKnit(opts){
  keepAwake(true);
  cur.knit = cur.knit || {}; cur.knit.opts = opts; cur.knit.row = Math.min(Math.max(1, cur.knit.row||1), cur.rows);
  knit = true; layer = 'stitches'; $('layerBtn').classList.remove('on');
  $('toolbar').hidden = true; $('knitbar').hidden = false; $('knitRuns').hidden = false; $('sideBody').hidden = true; $('knitSide').hidden = false;
  $('knitBtn').hidden = true; $('exportBtn').hidden = true; cv.className = 'knit';
  // A guessed shape is never knitted unnoticed.
  const unsure = readerWarning(cur.board || cur, cur.piece);
  $('readerBanner').textContent = unsure; $('readerBanner').hidden = !unsure; closeReader();
  updateKnit(); touch();
}
function stopKnit(){
  if(cur && cur.board) cur = cur.board;   // leaving knit mode always puts the board back as cur
  const was = knit; knit = false; keepAwake(false); $('readerBanner').hidden = true;
  $('toolbar').hidden = false; $('knitbar').hidden = true; $('knitRuns').hidden = true; $('knitSide').hidden = true;
  if(cur){ $('sideBody').hidden = false; $('knitBtn').hidden = false; $('exportBtn').hidden = false; $('printBtn').hidden = false; $('view3dBtn').hidden = false; cv.className = ''; if(was){ syncPieceFields(); draw(); } }
}
function isDone(n){ return !!(cur && cur.knit && cur.knit.done && cur.knit.done[n]); }
function toggleDone(n){ cur.knit.done = cur.knit.done || {}; if(cur.knit.done[n]) delete cur.knit.done[n]; else cur.knit.done[n] = 1; updateKnit(); }
function markDoneNext(){ cur.knit.done = cur.knit.done || {}; cur.knit.done[cur.knit.row] = 1; if(cur.knit.runs) delete cur.knit.runs[cur.knit.row]; if(cur.knit.row < cur.rows) cur.knit.row++; else toast('That was the last row — design finished!'); updateKnit(); touch(); }
function knitStep(d){ const n = cur.knit.row + d; if(n<1 || n>cur.rows) return; cur.knit.row = n; updateKnit(); touch(); }
function updateKnit(){
  const n = cur.knit.row, o = knitOpts(), dir = readDir(n), r = rowIdx(n);
  const doneCount = Object.keys((cur.knit.done||{})).filter(k => +k>=1 && +k<=cur.rows).length;
  $('knitRowLabel').textContent = `Row ${n} of ${cur.rows} (${doneCount} done)`;
  $('knitDir').textContent = o.round ? 'In the round: read right to left' : n%2===0 ? 'Even row: shown flipped, read left to right' : 'Odd row: as designed, read left to right';
  const side = sideOf(n), fc = $('knitFace'); fc.className = 'face ' + side; fc.textContent = side==='front' ? 'Front facing you' : 'Back facing you';
  // catch rows that were skipped without being checked off
  const missed = []; for(let i=1;i<n;i++) if(!isDone(i)) missed.push(i);
  const sk = $('knitSkipped'); sk.hidden = !missed.length;
  if(missed.length){ sk.textContent = missed.length===1 ? `Row ${missed[0]} isn\u2019t checked off` : `${missed.length} earlier rows aren\u2019t checked off (first: row ${missed[0]})`; sk.title = 'Go to that row'; sk.onclick = () => { cur.knit.row = missed[0]; updateKnit(); touch(); }; }
  $('knitPrev').disabled = n<=1; $('knitNext').textContent = n>=cur.rows ? 'Last row' : 'Row done, next';
  $('knitSummary').textContent = (cur.note ? cur.note + ' ' : '') + (o.round ? `Knitting in the round: every round is shown as drawn and read right to left, with the front facing you. ` : '') + (wakeOK ? 'Your screen stays on while you knit. ' : '') + (o.round ? 'Tick the box beside a round when it\u2019s done, or click a round to jump to it.' : `Row 1 is the ${o.rowsFrom==='bottom' ? 'bottom' : 'top'} row of the design, worked with the ${o.firstSide} facing you; the side facing you swaps every row. Odd rows are shown as drawn; even rows are flipped left-to-right, so every row reads left to right. Tick the box beside a row when it’s done, or click a row to jump to it. Arrow keys move between rows.`);
  // stitch runs for this row, in reading order
  let seq = []; for(let q=0;q<cur.cols;q++) seq.push(cellColor(r,q)||'');
  if(dir==='right') seq.reverse();
  while(seq.length && seq[0]===NS) seq.shift(); while(seq.length && seq[seq.length-1]===NS) seq.pop();
  const runs = []; seq.forEach(c => { if(runs.length && runs[runs.length-1].c===c) runs[runs.length-1].n++; else runs.push({c, n:1}); });
  const real = runs.filter(rn => rn.c!==NS);
  $('knitSaveCopy').closest('section').hidden = o.round; $('pvBack').hidden = o.round; if(o.round && pvSide==='back'){ pvSide = 'front'; $('pvFront').classList.add('on'); $('pvBack').classList.remove('on'); }
  const el = $('knitRuns'); el.innerHTML = ''; const lbl = document.createElement('span'); lbl.className='lbl'; lbl.textContent = `Row ${n}, ${dir==='left' ? 'left → right' : 'right → left'}:`; el.append(lbl);
  cur.knit.runs = cur.knit.runs || {}; const ticks = cur.knit.runs[n] = (cur.knit.runs[n] && cur.knit.runs[n].length===real.length) ? cur.knit.runs[n] : real.map(() => false);
  let ri = 0;
  runs.forEach(rn => {
    if(rn.c===NS){ const g = document.createElement('span'); g.className = 'run gap'; g.textContent = `gap of ${rn.n}`; g.title = 'No stitches here'; el.append(g); return; }
    const i = ri++;
    const s = document.createElement('span'); s.className = 'run' + (ticks[i] ? ' done' : ''); s.title = 'Click when these stitches are knit';
    const sw = document.createElement('i'); sw.style.background = rn.c ? displayColour(cur, rn.c) : 'var(--cell-empty)'; const yn = yarnOf(cur, rn.c); if(yn) s.title = yn.name;
    const b = document.createElement('b'); b.textContent = rn.n; s.append(sw, b);
    if(!rn.c){ const t = document.createElement('span'); t.textContent = 'blank'; s.append(t); }
    const chk = document.createElement('span'); chk.className = 'chk'; chk.textContent = ticks[i] ? '✓' : ''; s.append(chk);
    s.onclick = () => { ticks[i] = !ticks[i]; if(ticks.every(Boolean)) { markDoneNext(); return; } updateKnit(); touch(); };
    el.append(s);
  });
  drawPreview();
  draw();
  // keep the active row in view
  const stage = $('stage'), y = M().t + r*cellH(cur) + 20; if(y < stage.scrollTop + 40 || y > stage.scrollTop + stage.clientHeight - 60) { const to = Math.max(0, y - stage.clientHeight/2); stage.scrollTo({top: to, behavior: Math.abs(to - stage.scrollTop) > stage.clientHeight*2 ? 'auto' : 'smooth'}); }
}
function saveMirroredCopy(){
  const o = knitOpts(), b = cur.board || cur, c = JSON.parse(JSON.stringify(b)); c.id = uid(); c.name = cur.name + ' (even rows flipped)'; c.updated = Date.now(); delete c.knit; delete c.lastKnit;
  c.round = !!cur.round; c.images = []; c.cols = cur.cols; c.rows = cur.rows; delete c.pieces;   // the copy is a plain pattern of this piece; it becomes its own board when opened
  const cells = new Array(cur.cols*cur.rows).fill('');
  for(let r=0;r<cur.rows;r++){ const n = o.rowsFrom==='bottom' ? cur.rows - r : r + 1; const flip = o.mirror && n%2===0; for(let q=0;q<cur.cols;q++) cells[r*cur.cols+q] = cur.cells[r*cur.cols + (flip ? cur.cols-1-q : q)]; }
  c.cells = cells; store.patterns.push(c); save(); renderTree(); toast('Mirrored copy saved to your library.');
}
$('knitBtn').onclick = knitSelected; $('knitOpts').onclick = openKnitDialog;
$('knitBack').onclick = stopKnit; $('knitPrev').onclick = () => knitStep(-1); $('knitNext').onclick = markDoneNext;
$('knitRestart').onclick = () => { cur.knit.row = 1; cur.knit.done = {}; cur.knit.runs = {}; updateKnit(); touch(); };
// small preview of the finished piece: Front is the design as drawn; Back is the double-knit reverse
let pvSide = 'front';
function drawPreview(){
  if(!knit || !cur) return;
  const c = $('pvCv'), box = $('pvBox'), p = cur, a = aspect(p), boxW = Math.max(120, (box.clientWidth || 238) - 2);
  // full panel width; a long scarf scrolls inside the box instead of shrinking to a sliver
  let cw = boxW/p.cols, ch = cw*a; if(p.rows*ch < 120 && p.rows*ch < 440){ /* short designs stay as they are */ }
  const W = Math.round(p.cols*cw), H = Math.max(1, Math.round(p.rows*ch)), dpr = Math.min(window.devicePixelRatio||1, 30000/H);
  c.width = Math.round(W*dpr); c.height = Math.round(H*dpr); c.style.height = H+'px'; c.style.width = W+'px';
  const x = c.getContext('2d'); x.setTransform(dpr,0,0,dpr,0,0);
  const css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  x.fillStyle = col('--cell-empty'); x.fillRect(0,0,W,H);
  const used = [...new Set(p.cells.filter(v => v!==NS))]; const two = used.length===2; const swap = v => two ? (v===used[0] ? used[1] : used[0]) : v;
  const back = pvSide==='back';
  const bm = document.createElement('canvas'); bm.width = p.cols; bm.height = p.rows; const bx = bm.getContext('2d'), img = bx.createImageData(p.cols, p.rows), d = img.data, rgb = {};
  const toRgb = v => rgb[v] || (rgb[v] = /^#[0-9a-f]{6}$/i.test(v) ? [parseInt(v.slice(1,3),16), parseInt(v.slice(3,5),16), parseInt(v.slice(5,7),16)] : (() => { bx.fillStyle = v; const h = bx.fillStyle; return /^#/.test(h) ? [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)] : [128,128,128]; })());
  for(let r=0;r<p.rows;r++) for(let q=0;q<p.cols;q++){ let v = p.cells[r*p.cols + (back ? p.cols-1-q : q)]; if(v===NS) v = '#E9ECF1'; else if(back) v = swap(v); if(v && v!=='#E9ECF1') v = displayColour(p, v); if(v){ const c3 = toRgb(v), k = (r*p.cols+q)*4; d[k]=c3[0]; d[k+1]=c3[1]; d[k+2]=c3[2]; d[k+3]=255; } }
  bx.putImageData(img, 0, 0); x.imageSmoothingEnabled = false; x.drawImage(bm, 0, 0, W, H);
  if(cur.knit){ const ri = rowIdx(cur.knit.row); const yy = ri*ch + ch/2; if(yy < box.scrollTop + 30 || yy > box.scrollTop + box.clientHeight - 30) box.scrollTop = Math.max(0, yy - box.clientHeight/2); x.strokeStyle = col('--accent'); x.lineWidth = 2; x.strokeRect(1, ri*ch, W-2, Math.max(2, ch)); x.fillStyle = col('--panel'); x.globalAlpha = .45; for(let r=0;r<p.rows;r++) if(isDone(rowNum(r))) x.fillRect(0, r*ch, W, ch+0.5); x.globalAlpha = 1; }
  $('pvNote').textContent = back ? (two ? 'Back of a double-knit piece: mirrored, with the two colors swapped.' : 'Back of the piece: mirrored. (Colors swap only when the design uses exactly two.)') : 'Front, exactly as you designed it (no rows flipped). The outline is the row you’re on.';
}
$('pvFront').onclick = () => { pvSide = 'front'; $('pvFront').classList.add('on'); $('pvBack').classList.remove('on'); drawPreview(); };
$('pvBack').onclick = () => { pvSide = 'back'; $('pvBack').classList.add('on'); $('pvFront').classList.remove('on'); drawPreview(); };
window.addEventListener('resize', () => { if(knit) drawPreview(); });
$('knitSaveCopy').onclick = saveMirroredCopy;

