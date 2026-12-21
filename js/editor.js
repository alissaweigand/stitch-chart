// The chart editor: palette, drawing, painting tools, selection, resizing, side panel.
/* ---------- palette ---------- */
function renderPalette(){
  const el = $('palette'); el.innerHTML = '';
  cur.palette.forEach((c,i) => {
    const yarn = yarnOf(cur, c), shown = displayColour(cur, c, {contrast: view.contrast});
    const b = document.createElement('button'); b.className = 'sw' + (i===swatch?' on':''); b.style.background = shown;
    b.title = yarn ? `${yarn.name} — press and hold, or right-click, to change yarn` : `Colour ${i+1} — double-click to change it, press and hold for yarns`;
    const k = document.createElement('span'); k.className='k'; k.textContent = i===5 ? '✎' : i+1; b.append(k);
    const inp = document.createElement('input'); inp.type='color'; inp.value=/^#[0-9a-f]{6}$/i.test(shown) ? shown : '#000000'; inp.tabIndex=-1; inp.style.pointerEvents='none';
    inp.oninput = () => { cur.palette[i] = inp.value; b.style.background = inp.value; touch(); };
    b.append(inp);
    b.onclick = () => { swatch = i; if(tool==='erase'||tool==='pick'||layer==='picture') setTool('paint'); renderPalette(); };
    b.ondblclick = () => yarn ? openSwatchYarns(i) : inp.click();
    b.oncontextmenu = e => { e.preventDefault(); openSwatchYarns(i); };
    let hold = null;
    b.onpointerdown = () => { hold = setTimeout(() => { hold = null; openSwatchYarns(i); }, 550); };
    b.onpointerup = b.onpointerleave = () => { if(hold){ clearTimeout(hold); hold = null; } };
    el.append(b);
  });
}
let layer = 'stitches';
function setLayer(l){
  layer = (l==='picture' && cur && cur.image) ? 'picture' : 'stitches';
  $('layerBtn').classList.toggle('on', layer==='picture');
  document.querySelectorAll('.tools button[data-tool]').forEach(b => b.classList.toggle('on', layer==='stitches' && b.dataset.tool===tool));
  $('cv').className = layer==='picture' ? 'layer' : (tool==='pick' ? 'pick' : (tool==='select' ? 'select' : (tool==='pieces' ? 'pieces' : '')));
  if(cur) draw();
}
function setTool(t){ if(sel) commitSel(); tool = t; setLayer('stitches'); }

/* ---------- drawing ---------- */
const cv = $('cv'), ctx = cv.getContext('2d');
const M = () => ({l: knit ? 50 : (cur.numbers ? 30 : 6), t: cur.numbers ? 24 : 6, r: cur.numbers ? 30 : 6, b: cur.numbers ? 22 : 6});
// The picture's position and size are stored in "stitch widths", so it keeps its size and place
// when the chart gains or loses stitches, and scales with the chart zoom without drifting.
function fitWidth(mode, im){
  const p = cur; im = im || refImgOf(); if(!im) return null;
  const gw = p.cols, gh = p.rows*aspect(p);
  return im.naturalWidth * (mode==='cover' ? Math.max : Math.min)(gw/im.naturalWidth, gh/im.naturalHeight);
}
function fitImageFor(I, im, mode){
  const p = cur; if(!im || !I) return;
  I.w = fitWidth(mode, im); I.h = I.w * im.naturalHeight/im.naturalWidth;
  I.x = (p.cols-I.w)/2; I.y = (p.rows*aspect(p)-I.h)/2;
}
function fitImage(mode){ fitImageFor(cur.image, refImgOf(), mode); }
function imageRectOf(I){
  if(!I || !refImgOf(I) || I.w==null) return null;
  const u = cellW(cur); return {x:I.x*u, y:I.y*u, w:I.w*u, h:I.h*u};
}
function imageRect(){ return imageRectOf(cur.image); }
function scaleImage(f, cx, cy){ // scale about a point in stitch-width units (default: the picture's center)
  const I = cur.image; if(!I || I.w==null) return;
  const nw = Math.min(I.w*f, cur.cols*20); f = Math.max(0.5, nw)/I.w;
  if(cx==null){ cx = I.x + I.w/2; cy = I.y + I.h/2; }
  I.x = cx - (cx-I.x)*f; I.y = cy - (cy-I.y)*f; I.w *= f; I.h *= f;
}
function syncImageControls(){
  const I = cur && cur.image; if(!I || !refImgOf() || I.w==null) return;
  const pct = Math.round(I.w/fitWidth('fit')*100);
  $('imgScale').value = Math.min(400, Math.max(10, pct)); $('scVal').textContent = pct;
}
function draw(forExport){
  if(!cur) return; const p = cur, cw = cellW(p), ch = cellH(p), m = M();
  const W = p.cols*cw + m.l + m.r, H = p.rows*ch + m.t + m.b;
  const c = forExport ? document.createElement('canvas') : cv; const x = c.getContext('2d');
  let dpr, ox = 0, oy = 0, vw = W, vh = H;
  if(forExport){ dpr = Math.min(2, 16000/W, 16000/H, Math.sqrt(120e6/(W*H))); }
  else {
    // the wrapper is the full chart size (that's what scrolls); the canvas is only as big as the view and sticks in place
    const stage = $('stage'), wrap = $('cvWrap'); dpr = window.devicePixelRatio||1;
    wrap.style.width = W+'px'; wrap.style.height = H+'px';
    vw = Math.min(W, stage.clientWidth); vh = Math.min(H, stage.clientHeight);
    c.style.width = vw+'px'; c.style.height = vh+'px';
    const cr = c.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); ox = Math.max(0, cr.left-wr.left); oy = Math.max(0, cr.top-wr.top);
  }
  c.width = Math.max(1, Math.round(vw*dpr)); c.height = Math.max(1, Math.round(vh*dpr));
  x.setTransform(dpr,0,0,dpr,-ox*dpr,-oy*dpr);
  // visible stitch range (everything when exporting)
  const q0 = Math.max(0, Math.floor((ox-m.l)/cw)), q1 = Math.min(p.cols-1, Math.floor((ox+vw-m.l)/cw));
  const r0 = Math.max(0, Math.floor((oy-m.t)/ch)), r1 = Math.min(p.rows-1, Math.floor((oy+vh-m.t)/ch));
  const css = getComputedStyle(document.documentElement);
  const col = n => css.getPropertyValue(n).trim();
  const mat = !forExport && !p.board;   // the board look: sage mat, shadows, piece-only grid (not in print, export or piece views)
  x.fillStyle = forExport ? '#FFFFFF' : mat ? MAT : col('--panel'); x.fillRect(0,0,W,H);
  x.save(); x.translate(m.l, m.t);
  if(mat){ drawMat(x, p, cw, ch, q0, q1, r0, r1); drawPieceDecor(x, p, cw, ch, selPiece, q0, q1, r0, r1); }
  else { x.fillStyle = forExport ? '#FFFFFF' : col('--cell-empty'); x.fillRect(0,0,p.cols*cw,p.rows*ch); }
  const ir = imageRect();
  if(!forExport){ x.save(); x.beginPath(); x.rect(0,0,p.cols*cw,p.rows*ch); x.clip();
    p.images.forEach(I => { const r2 = imageRectOf(I); if(r2 && I.visible){ x.globalAlpha = I.opacity; x.drawImage(refImgOf(I), r2.x, r2.y, r2.w, r2.h); } });
    x.restore(); }
  const dc = mat && pieceDrag ? cacheFor(p) : null, dk = dc ? dc.ids.indexOf(pieceDrag.id) : -1;
  for(let r=r0;r<=r1;r++) for(let q=q0;q<=q1;q++){ const cc0 = cellColor(r,q); if(mat && cc0===NS) continue; if(dk>=0 && dc.owner[r*p.cols+q]===dk) continue; const cc = (sel && sel.lifted && inSrc(q,r) && cc0!==NS) ? '' : cc0; if(cc) paintCell(x, p, cc, q*cw, r*ch, cw+0.5, ch+0.5, q, r, {contrast: view.contrast && !forExport}); }
  if(dk>=0){   // the piece being dragged, where it would land
    const I = dc.islands[dk], dq = pieceDrag.dq, dr = pieceDrag.dr;
    for(let r=I.r0;r<=I.r1;r++) for(let q=I.q0;q<=I.q1;q++){ if(dc.owner[r*p.cols+q]!==dk) continue; const cc = p.cells[r*p.cols+q]; if(cc && cc!==NS) paintCell(x, p, cc, (q+dq)*cw, (r+dr)*ch, cw+0.5, ch+0.5, q+dq, r+dr, {contrast: view.contrast}); }
  }
  if(sel && !forExport){ // floating selection and its outline
    if(sel.lifted) for(let j=0;j<sel.h;j++) for(let i=0;i<sel.w;i++){ const cc = sel.cells[j*sel.w+i]; if(cc && cc!==NS) paintCell(x, p, cc, (sel.x+i)*cw, (sel.y+j)*ch, cw+0.5, ch+0.5, sel.x+i, sel.y+j, {contrast: view.contrast}); }
    x.save(); x.strokeStyle = col('--accent'); x.lineWidth = 2; x.setLineDash([5,3]); x.strokeRect(sel.x*cw+1, sel.y*ch+1, sel.w*cw-2, sel.h*ch-2); x.restore();
  }
  if(knit && !forExport){
    const n = cur.knit.row, ri = rowIdx(n);
    x.fillStyle = col('--panel'); x.globalAlpha = .55;
    for(let r=r0;r<=r1;r++){ if(isDone(rowNum(r))) x.fillRect(0, r*ch, p.cols*cw, ch); }
    x.globalAlpha = 1; x.strokeStyle = col('--accent'); x.lineWidth = 3; x.strokeRect(1.5, ri*ch+1.5, p.cols*cw-3, ch-3);
  }
  // grid lines
  if(mat) drawPieceGrid(x, p, cw, ch, q0, q1, r0, r1, col('--grid-minor'), col('--grid-major'));
  else {
  x.lineWidth = 1; x.strokeStyle = forExport ? '#B8BEC9' : col('--grid-minor'); x.beginPath();
  const gy0 = r0*ch, gy1 = (r1+1)*ch, gx0 = q0*cw, gx1 = (q1+1)*cw;
  for(let q=q0;q<=q1+1;q++){ const X = Math.round(q*cw)+0.5; x.moveTo(X,gy0); x.lineTo(X,gy1); }
  for(let r=r0;r<=r1+1;r++){ const Y = Math.round(r*ch)+0.5; x.moveTo(gx0,Y); x.lineTo(gx1,Y); }
  x.stroke();
  if(p.major>0){
    x.strokeStyle = forExport ? '#5B6475' : col('--grid-major'); x.lineWidth = 1.5; x.beginPath();
    for(let q=q0;q<=q1+1;q++){ if(((p.cols-q)%p.major===0) || q===0){ const X = Math.round(q*cw)+0.5; x.moveTo(X,gy0); x.lineTo(X,gy1); } }
    for(let r=r0;r<=r1+1;r++){ if(((p.rows-r)%p.major===0) || r===0){ const Y = Math.round(r*ch)+0.5; x.moveTo(gx0,Y); x.lineTo(gx1,Y); } }
    x.stroke();
  }
  }
  if(!forExport) drawJoins(x, p, cw, ch, q0, q1, r0, r1);   // round pieces: where edges and gaps close up
  if(mat && !pieceDrag) drawSeams(x, p, cw, ch, q0, q1, r0, r1);   // lettered seams between sweater pieces (hidden while a piece is dragged: they'd lag behind it)
  if(!forExport && layer==='picture' && ir && p.image.visible){ x.save(); x.strokeStyle = col('--accent'); x.lineWidth = 2; x.setLineDash([6,4]); x.strokeRect(ir.x, ir.y, ir.w, ir.h); x.restore(); }
  x.restore();
  if(mat && !knit){ if(p.numbers) drawBoardNumbers(x, p, cw, ch, m, pieceDrag ? null : selPiece, q0, q1, r0, r1); }
  else if(p.numbers || knit){
    const o = knit ? knitOpts() : {rowsFrom:'bottom', stitchFrom:'right'};
    x.fillStyle = forExport ? '#5B6475' : col('--ink2'); x.font = '11px Figtree, sans-serif'; x.textBaseline='middle';
    const step = p.major>0 ? p.major : (cw>=12?5:10);
    x.textAlign='center';
    for(let q=1;q<=p.cols;q++){ const n = o.stitchFrom==='right' ? p.cols-q+1 : q; if(n%step===0 || n===1){ const X = m.l + (q-0.5)*cw; x.fillText(n, X, m.t-11); x.fillText(n, X, m.t + p.rows*ch + 11); } }
    for(let r=r0+1;r<=r1+1;r++){ const n = o.rowsFrom==='bottom' ? p.rows-r+1 : r; const isCur = knit && n===cur.knit.row; if(n%step===0 || n===1 || isCur){ const Y = m.t + (r-0.5)*ch; if(isCur){ x.fillStyle = col('--accent'); x.font = '600 11px Figtree, sans-serif'; } x.textAlign='right'; x.fillText(n, m.l-6, Y); x.textAlign='left'; x.fillText(n, m.l + p.cols*cw + 6, Y); if(isCur){ x.fillStyle = forExport ? '#5B6475' : col('--ink2'); x.font = '11px Figtree, sans-serif'; } } }
  }
  if(knit && !forExport){ // a checkbox beside every row
    const s = Math.max(8, Math.min(16, ch-3)), X = 10;
    for(let r=r0;r<=r1;r++){
      const n = rowNum(r), Y = m.t + (r+0.5)*ch - s/2, done = isDone(n);
      x.fillStyle = done ? col('--accent') : col('--panel'); x.fillRect(X, Y, s, s);
      x.lineWidth = 1.5; x.strokeStyle = done ? col('--accent') : col('--grid-major'); x.strokeRect(X+.5, Y+.5, s-1, s-1);
      if(done){ x.strokeStyle = col('--accent-ink'); x.lineWidth = 2; x.beginPath(); x.moveTo(X+s*.22, Y+s*.52); x.lineTo(X+s*.42, Y+s*.74); x.lineTo(X+s*.78, Y+s*.28); x.stroke(); }
    }
  }
  if(!forExport){ let filled = 0, total = 0; for(const c of p.cells){ if(c!==NS){ total++; if(c) filled++; } } $('stCount').textContent = `${filled} of ${total} stitches filled`; }
  return c;
}

let scrollRaf = 0;
$('stage').addEventListener('scroll', () => { if(scrollRaf) return; scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; draw(); }); }, {passive:true});
window.addEventListener('resize', () => draw());

/* ---------- editing ---------- */
function cellAt(ev){
  const rect = $('cvWrap').getBoundingClientRect(), m = M();
  const q = Math.floor((ev.clientX-rect.left-m.l)/cellW(cur)), r = Math.floor((ev.clientY-rect.top-m.t)/cellH(cur));
  if(q<0||r<0||q>=cur.cols||r>=cur.rows) return null; return {q,r};
}
function snap(){ return {cells:cur.cells.slice(), cols:cur.cols, rows:cur.rows, pieces:JSON.parse(JSON.stringify(cur.pieces||[])), pos:cur.images.map(I => [I.id, I.x, I.y]), palette:cur.palette.slice(), yarns:JSON.parse(JSON.stringify(cur.yarns || {}))}; }
function restore(s){ cur.cells = s.cells; cur.cols = s.cols; cur.rows = s.rows; if(s.pieces){ cur.pieces = JSON.parse(JSON.stringify(s.pieces)); forgetIslands(cur); refreshPieces(cur); } if(s.palette){ cur.palette = s.palette; cur.yarns = s.yarns; renderPalette(); } (s.pos||[]).forEach(([id,x,y]) => { const I = cur.images.find(i => i.id===id); if(I && x!=null){ I.x = x; I.y = y; } }); syncPieceFields(); }
function pushUndo(){ undo.push(snap()); const lim = Math.max(8, Math.min(60, Math.floor(4e6/(cur.cols*cur.rows)))); while(undo.length>lim) undo.shift(); redo = []; }
function setCell(q,r,val){ const i = r*cur.cols+q; if(cur.cells[i]===NS && tool!=='shape') return false; if(cur.cells[i]!==val){ cur.cells[i]=val; return true; } return false; }
function flood(q,r,val){
  const target = cur.cells[r*cur.cols+q]; if(target===val || target===NS) return;
  const st=[[q,r]], C=cur.cols, R=cur.rows;
  while(st.length){ const [a,b] = st.pop(); if(a<0||b<0||a>=C||b>=R) continue; const i=b*C+a; if(cur.cells[i]!==target) continue; cur.cells[i]=val; st.push([a+1,b],[a-1,b],[a,b+1],[a,b-1]); }
}
let painting = false, strokeChanged = false, strokeVal = '';
/* ---------- rectangle selection ---------- */
let sel = null, selDrag = null; // sel: {x,y,w,h, lifted, sx,sy (where it came from), cells}
function cellClamp(ev){ const rect = $('cvWrap').getBoundingClientRect(), m = M(); return {q: Math.max(0, Math.min(cur.cols-1, Math.floor((ev.clientX-rect.left-m.l)/cellW(cur)))), r: Math.max(0, Math.min(cur.rows-1, Math.floor((ev.clientY-rect.top-m.t)/cellH(cur))))}; }
function inSel(c){ return sel && c.q>=sel.x && c.q<sel.x+sel.w && c.r>=sel.y && c.r<sel.y+sel.h; }
function inSrc(q,r){ return q>=sel.sx && q<sel.sx+sel.w && r>=sel.sy && r<sel.sy+sel.h; }
function liftSel(){ sel.lifted = true; sel.sx = sel.x; sel.sy = sel.y; sel.cells = []; for(let j=0;j<sel.h;j++) for(let i=0;i<sel.w;i++) sel.cells.push(cur.cells[(sel.y+j)*cur.cols + sel.x+i] || ''); }
// Select moves colours, never shapes: mat in the box stays mat and never lands on a stitch, and a stitch
// left behind stays a (blank) stitch, so deleting inside a piece blanks it instead of cutting a hole.
// Reshaping is the Shape tool's job; moving whole pieces is the Pieces tool's.
function vacate(cells, vac){ for(const i of vac) cells[i] = ''; }
function sourceStitches(){ const v = []; for(let j=0;j<sel.h;j++) for(let i=0;i<sel.w;i++){ const k = (sel.sy+j)*cur.cols + sel.sx+i; if(cur.cells[k]!==NS) v.push(k); } return v; }
function commitSel(){
  if(sel && sel.lifted && (sel.x!==sel.sx || sel.y!==sel.sy)){
    pushUndo();
    const vac = sourceStitches(), landed = new Set();
    for(let j=0;j<sel.h;j++) for(let i=0;i<sel.w;i++){ const cc = sel.cells[j*sel.w+i], k = (sel.y+j)*cur.cols + sel.x+i; if(cc===NS) continue;
      if(cc || cur.cells[k]===NS){ cur.cells[k] = cc; landed.add(k); } }   // a blank stitch only lands on mat (elsewhere it's see-through, as before)
    vacate(cur.cells, vac.filter(k => !landed.has(k)));
    touch(); renderTree();
  }
  sel = null; selDrag = null; cv.classList.remove('over'); if(cur) draw();
}
function deleteSel(){ if(!sel || !sel.lifted) return; pushUndo(); vacate(cur.cells, sourceStitches()); sel = null; draw(); touch(); renderTree(); }
function nudgeSel(dq, dr){ if(!sel || !sel.lifted) return; sel.x = Math.max(0, Math.min(cur.cols-sel.w, sel.x+dq)); sel.y = Math.max(0, Math.min(cur.rows-sel.h, sel.y+dr)); draw(); }
// Picture layer: pointers are tracked so one finger drags and two fingers pinch, only when over the picture.
const ptrs = new Map(); let gesture = null;
function unitPos(ev){ const rect = $('cvWrap').getBoundingClientRect(), m = M(), u = cellW(cur); return {x:(ev.clientX-rect.left-m.l)/u, y:(ev.clientY-rect.top-m.t)/u}; }
function imageAt(ev){
  const p = unitPos(ev), hit = I => I && I.visible && refImgOf(I) && I.w!=null && p.x>=I.x && p.x<=I.x+I.w && p.y>=I.y && p.y<=I.y+I.h;
  if(hit(cur.image)) return cur.active;
  for(let i=cur.images.length-1;i>=0;i--) if(hit(cur.images[i])) return i;
  return -1;
}
function overImage(ev){ return imageAt(ev) >= 0; }
function startGesture(){
  const I = cur.image, list = [...ptrs.values()];
  if(list.length>=2){ const a=list[0], b=list[1]; gesture = {kind:'pinch', d:Math.hypot(a.x-b.x,a.y-b.y)||1, mx:(a.x+b.x)/2, my:(a.y+b.y)/2, img:{x:I.x,y:I.y,w:I.w,h:I.h}}; }
  else if(list.length===1){ const a=list[0]; gesture = {kind:'drag', x:a.x, y:a.y, ix:I.x, iy:I.y}; }
  else gesture = null;
}
// Zoom the chart so the stitch under (clientX, clientY) stays under it. zExact keeps the unrounded
// zoom so tiny pinch steps still add up at small sizes (cur.zoom itself is rounded to 0.1).
let zExact = 0;
function zoomChartAt(factor, clientX, clientY){
  if(!cur || !(factor>0)) return;
  if(Math.abs(Math.round(zExact*10)/10 - cur.zoom) > 0.001) zExact = cur.zoom;
  const next = Math.max(2, Math.min(80, zExact*factor)), rounded = Math.round(next*10)/10;
  zExact = next;
  if(rounded===cur.zoom) return;                       // at the clamp (or no visible change): nothing moves
  const wrap = $('cvWrap'), stage = $('stage'), m = M(), r0 = wrap.getBoundingClientRect();
  const sx = (clientX-r0.left-m.l)/cellW(cur), sy = (clientY-r0.top-m.t)/cellH(cur);   // stitch under the point
  cur.zoom = rounded; syncControls(); draw();            // draw resizes the wrapper so the scroll range is right
  const r1 = wrap.getBoundingClientRect();
  stage.scrollLeft += (r1.left + m.l + sx*cellW(cur)) - clientX;
  stage.scrollTop  += (r1.top  + m.t + sy*cellH(cur)) - clientY;
  draw(); touch();
}
// Two fingers on the chart pinch-zoom it. A stroke the first finger already started is undone.
const tps = new Map(); let pinch = null, strokeLive = false;
function cancelStroke(){
  if(pieceDrag){ pieceDrag = null; draw(); }
  if(strokeLive){ restore(undo.pop()); strokeLive = false; painting = false; draw(); touch(); renderTree(); }
  if(selDrag){ if(selDrag.kind==='move'){ sel.x = selDrag.x; sel.y = selDrag.y; } else if(sel && !sel.lifted) sel = (selDrag.had ? sel : null); selDrag = null; draw(); }
}
cv.addEventListener('pointerdown', ev => {
  if(!cur || ev.button===2) return;
  try{ cv.setPointerCapture(ev.pointerId); }catch(e){}   // synthetic or already-gone pointers can't be captured
  if(ev.pointerType==='touch'){
    tps.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
    if(tps.size>=2 && !gesture){                          // a picture pinch over the picture keeps its own path
      if(!pinch){ cancelStroke(); const [a,b] = [...tps.values()]; pinch = {d:Math.hypot(a.x-b.x,a.y-b.y)||1, mx:(a.x+b.x)/2, my:(a.y+b.y)/2}; }
      return;
    }
  }
  if(knit){
    const rect = $('cvWrap').getBoundingClientRect(), m = M(), px = ev.clientX-rect.left, py = ev.clientY-rect.top, r = Math.floor((py-m.t)/cellH(cur));
    if(r>=0 && r<cur.rows){ if(px < m.l) toggleDone(rowNum(r)); else if(px < m.l + cur.cols*cellW(cur)){ cur.knit.row = rowNum(r); updateKnit(); } touch(); }
    return;
  }
  if(layer==='picture'){
    if(!gesture){ const i = imageAt(ev); if(i<0) return; if(i!==cur.active){ cur.active = i; syncControls(); draw(); } } // clicking empty chart does nothing on this layer
    ptrs.set(ev.pointerId, unitPos(ev)); startGesture(); return;
  }
  if(tool==='pieces'){ piecesDown(ev); return; }
  if(tool==='select'){
    const c = cellClamp(ev);
    if(sel && sel.lifted && inSel(c)) selDrag = {kind:'move', q:c.q, r:c.r, x:sel.x, y:sel.y};
    else { const had = !!(sel && sel.lifted); commitSel(); selDrag = {kind:'draw', q:c.q, r:c.r, had}; sel = {x:c.q, y:c.r, w:1, h:1, lifted:false}; }
    draw(); return;
  }
  const c = cellAt(ev); if(!c) return;
  const under = pieceAt(cur, c.q, c.r); if(under && under.id!==selPiece) selectPiece(under.id);   // the last piece touched counts as selected
  if(tool==='pick'){ const v = cur.cells[c.r*cur.cols+c.q]; if(v && v!==NS){ cur.palette[5]=v; swatch=5; renderPalette(); setTool('paint'); touch(); toast('Color copied to the custom swatch.'); } return; }
  carveIds = tool==='shape' && cur.pieces ? new Set(cur.pieces.map(r => r.id)) : null;   // to spot pieces this stroke makes
  pushUndo(); strokeLive = true; strokeChanged = false; painting = true; lastCell = c;
  strokeVal = tool==='erase' ? '' : tool==='shape' ? (cur.cells[c.r*cur.cols+c.q]===NS ? '' : NS) : cur.palette[swatch];
  if(tool==='bucket'){ flood(c.q,c.r,cur.palette[swatch]); strokeChanged = true; painting=false; }
  else strokeChanged = setCell(c.q,c.r, strokeVal) || strokeChanged;
  draw(); touch();
});
cv.addEventListener('pointermove', ev => {
  if(!cur) return;
  if(pinch && tps.has(ev.pointerId)){
    tps.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
    const [a,b] = [...tps.values()], d = Math.hypot(a.x-b.x,a.y-b.y)||1, mx = (a.x+b.x)/2, my = (a.y+b.y)/2;
    $('stage').scrollLeft -= mx-pinch.mx; $('stage').scrollTop -= my-pinch.my;   // two fingers also pan
    zoomChartAt(d/pinch.d, mx, my); pinch.d = d; pinch.mx = mx; pinch.my = my; return;
  }
  if(tps.has(ev.pointerId)) tps.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
  const c = cellAt(ev); $('stPos').textContent = c ? `Stitch ${cur.cols-c.q}, row ${rowNum(c.r)} \u00b7 ${sideOf(rowNum(c.r))} facing you when knitting` : '';
  if(layer==='picture'){
    cv.classList.toggle('over', overImage(ev) || !!gesture);
    if(!ptrs.has(ev.pointerId) || !gesture) return;
    ptrs.set(ev.pointerId, unitPos(ev)); const I = cur.image, list = [...ptrs.values()];
    if(gesture.kind==='pinch' && list.length>=2){
      const a=list[0], b=list[1], f = (Math.hypot(a.x-b.x,a.y-b.y)||1)/gesture.d, mx=(a.x+b.x)/2, my=(a.y+b.y)/2, g=gesture.img;
      I.w = g.w*f; I.h = g.h*f; I.x = mx - (gesture.mx-g.x)*f; I.y = my - (gesture.my-g.y)*f;
    } else if(gesture.kind==='drag'){ const a = list[0]; I.x = gesture.ix + (a.x-gesture.x); I.y = gesture.iy + (a.y-gesture.y); }
    draw(); return;
  }
  if(tool==='pieces'){ piecesMove(ev); return; }
  if(tool==='select'){
    if(!selDrag){ cv.classList.toggle('over', !!(sel && sel.lifted && inSel(cellClamp(ev)))); return; }
    const c2 = cellClamp(ev);
    if(selDrag.kind==='draw'){ sel.x = Math.min(selDrag.q, c2.q); sel.y = Math.min(selDrag.r, c2.r); sel.w = Math.abs(c2.q-selDrag.q)+1; sel.h = Math.abs(c2.r-selDrag.r)+1; }
    else { sel.x = Math.max(0, Math.min(cur.cols-sel.w, selDrag.x + c2.q-selDrag.q)); sel.y = Math.max(0, Math.min(cur.rows-sel.h, selDrag.y + c2.r-selDrag.r)); }
    draw(); return;
  }
  if(!painting || !c) return;
  // fill every stitch between the last point and this one, so fast drags don't leave gaps
  const val = strokeVal, a = lastCell || c, steps = Math.max(Math.abs(c.q-a.q), Math.abs(c.r-a.r), 1); let ch2 = false;
  for(let i=1;i<=steps;i++){ if(setCell(Math.round(a.q + (c.q-a.q)*i/steps), Math.round(a.r + (c.r-a.r)*i/steps), val)) ch2 = true; }
  lastCell = c; if(ch2){ strokeChanged = true; draw(); }
});
let lastCell = null, carveIds = null;
// A Shape stroke that cut or filled the mat into new islands: select the biggest new piece and say so.
// The board pads itself after piece edits, so a piece made inside the margin gets its margin back
// (painting anywhere else never resizes the board).
function announceCarve(){
  const ids = carveIds; carveIds = null;
  if(!ids || !cur || !cur.pieces) return;
  const fresh = cur.pieces.filter(r => !ids.has(r.id)); if(!fresh.length) return;
  const sz = rec => { const I = pieceIsland(cur, rec); return I ? I.n : 0; };
  const best = fresh.reduce((a, b) => sz(b) > sz(a) ? b : a);
  const sh = padBoard(cur);
  if(sel && (sh.dq || sh.dr)){ sel.x += sh.dq; sel.y += sh.dr; }
  selectPiece(best.id); toast('New piece: ' + best.name);
}
const endStroke = ev => {
  if(tps.delete(ev.pointerId) && tps.size<2) pinch = null;
  if(pinch) return;
  strokeLive = false;
  if(pieceDrag) piecesUp();
  if(selDrag){
    if(selDrag.kind==='draw'){ if(sel.w===1 && sel.h===1 && selDrag.had) sel = null; else liftSel(); }
    selDrag = null; draw();
  }
  if(ptrs.has(ev.pointerId)){ ptrs.delete(ev.pointerId); startGesture(); syncImageControls(); touch(); }
  if(painting){ painting=false; if(!strokeChanged) undo.pop(); touch(); announceCarve(); renderTree(); }
};
cv.addEventListener('pointerup', endStroke); cv.addEventListener('pointercancel', endStroke);
cv.addEventListener('contextmenu', e => e.preventDefault());
// Scroll wheel / trackpad pinch (browsers send a pinch as wheel + ctrlKey). Over a selected picture it resizes the
// picture; otherwise Ctrl/⌘ + wheel zooms the chart and plain scrolling scrolls.
$('stage').addEventListener('wheel', ev => {   // the whole stage, so pinching beside a small chart still zooms it
  if(!cur) return;
  const i = layer==='picture' ? imageAt(ev) : -1;
  if(i>=0){
    ev.preventDefault(); if(i!==cur.active){ cur.active = i; syncControls(); }
    const p = unitPos(ev);
    scaleImage(ev.deltaY < 0 ? 1.08 : 1/1.08, p.x, p.y);
    syncImageControls(); draw(); touch(); return;
  }
  if(!(ev.ctrlKey || ev.metaKey)) return;
  ev.preventDefault();                                   // keeps the browser's own page zoom away from the chart
  const dy = Math.max(-100, Math.min(100, ev.deltaY * (ev.deltaMode===1 ? 16 : 1)));
  zoomChartAt(Math.exp(-dy*0.005), ev.clientX, ev.clientY);
}, {passive:false});
// Safari sends trackpad pinch as gesture events instead
let gScale = 1;
$('stage').addEventListener('gesturestart', ev => { ev.preventDefault(); gScale = 1; });
$('stage').addEventListener('gesturechange', ev => {
  ev.preventDefault(); if(!cur) return;
  const f = ev.scale/gScale; gScale = ev.scale;
  const i = layer==='picture' ? imageAt(ev) : -1;
  if(i>=0){ const p = unitPos(ev); scaleImage(f, p.x, p.y); syncImageControls(); draw(); touch(); }
  else zoomChartAt(f, ev.clientX, ev.clientY);
});
$('stage').addEventListener('gestureend', ev => ev.preventDefault());

function doUndo(){ if(!undo.length || cur.board) return; redo.push(snap()); restore(undo.pop()); draw(); touch(); renderTree(); }
function doRedo(){ if(!redo.length || cur.board) return; undo.push(snap()); restore(redo.pop()); draw(); touch(); renderTree(); }
$('undoBtn').onclick = doUndo; $('redoBtn').onclick = doRedo;

document.addEventListener('keydown', ev => {
  if(!cur || !$('home').hidden || ev.target.matches('input,select,textarea')) return;
  if(ev.defaultPrevented || ev.target.closest('#pane3d,#splitHandle,#splitTab')) return;   // keys meant for the 3D view or the handle
  const k = ev.key.toLowerCase();
  if(knit){ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); markDoneNext(); } else if(ev.key==='ArrowRight'||ev.key==='ArrowUp'){ ev.preventDefault(); knitStep(1); } else if(ev.key==='ArrowLeft'||ev.key==='ArrowDown'){ ev.preventDefault(); knitStep(-1); } else if(ev.key==='Escape') stopKnit(); return; }
  if((ev.ctrlKey||ev.metaKey) && k==='z'){ ev.preventDefault(); ev.shiftKey ? doRedo() : doUndo(); return; }
  if((ev.ctrlKey||ev.metaKey) && k==='y'){ ev.preventDefault(); doRedo(); return; }
  if(tool==='select' && sel){
    if(ev.key==='Escape'){ commitSel(); return; }
    if(ev.key==='Delete' || ev.key==='Backspace'){ ev.preventDefault(); deleteSel(); return; }
    if(ev.key==='ArrowLeft'){ ev.preventDefault(); nudgeSel(-1,0); return; } if(ev.key==='ArrowRight'){ ev.preventDefault(); nudgeSel(1,0); return; }
    if(ev.key==='ArrowUp'){ ev.preventDefault(); nudgeSel(0,-1); return; } if(ev.key==='ArrowDown'){ ev.preventDefault(); nudgeSel(0,1); return; }
  }
  if(k==='b') setTool('paint'); else if(k==='g') setTool('bucket'); else if(k==='e') setTool('erase'); else if(k==='i') setTool('pick'); else if(k==='s') setTool('select'); else if(k==='x') setTool('shape'); else if(k==='p' && !ev.ctrlKey && !ev.metaKey) setTool('pieces'); else if(k==='m') setLayer(layer==='picture' ? 'stitches' : 'picture');
  else if(/^[1-6]$/.test(k)){ swatch = +k-1; if(tool!=='bucket') setTool('paint'); renderPalette(); }
});
document.querySelectorAll('.tools button[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('layerBtn').onclick = () => { if(!cur || !cur.image){ toast('Add a picture first.'); return; } setLayer(layer==='picture' ? 'stitches' : 'picture'); };

/* ---------- resize grid ---------- */
function resizeGrid(nc, nr){
  nc = Math.max(1, Math.min(1000, nc|0)); nr = Math.max(1, Math.min(5000, nr|0));
  if(nc===cur.cols && nr===cur.rows) return;
  pushUndo();
  const old = cur.cells, oc = cur.cols, or = cur.rows, nw = new Array(nc*nr).fill(NS);   // on a board everything but a stitch is mat
  // Treat everything drawn as one piece: find its bounding box, keep that box where it was
  // (relative to the chart), and if the new edge would cut into it, slide the whole thing away from that edge.
  let x0=oc, y0=or, x1=-1, y1=-1;
  for(let r=0;r<or;r++) for(let q=0;q<oc;q++) if(old[r*oc+q]!==NS){ if(q<x0)x0=q; if(q>x1)x1=q; if(r<y0)y0=r; if(r>y1)y1=r; }
  let dx=0, dy=0;
  if(x1>=0){
    const place = (start, size, oldN, newN) => {
      let s = Math.round(((start+size/2)/oldN)*newN - size/2);
      return size<=newN ? Math.max(0, Math.min(newN-size, s)) : Math.round((newN-size)/2);
    };
    dx = place(x0, x1-x0+1, oc, nc) - x0; dy = place(y0, y1-y0+1, or, nr) - y0;
    for(let r=y0;r<=y1;r++) for(let q=x0;q<=x1;q++){ const v = old[r*oc+q]; if(v===NS) continue; const nq=q+dx, nq2=r+dy; if(nq>=0 && nq<nc && nq2>=0 && nq2<nr) nw[nq2*nc+nq] = v; }
  }
  cur.images.forEach(I => { if(I.w!=null){ I.x += dx; I.y += dy*aspect(cur); } }); // pictures ride along with the drawing
  cur.cells = nw; cur.cols = nc; cur.rows = nr; draw(); touch(); renderTree();
}

/* ---------- side controls ---------- */
$('zoom').oninput = () => { cur.zoom = +$('zoom').value; syncControls(); draw(); touch(); };
$('cellWpx').onchange = () => { cur.zoom = Math.max(2, Math.min(80, +$('cellWpx').value || cur.zoom)); syncControls(); draw(); touch(); };
$('cellHpx').onchange = () => { const h = Math.max(1, +$('cellHpx').value || 1); cur.grows = +(cur.gsts * cur.zoom / h).toFixed(2); cur.preset = 'custom'; syncControls(); draw(); touch(); };
$('preset').onchange = () => { const v = $('preset').value; cur.preset = v; if(PRESETS[v]){ [cur.gsts, cur.grows] = PRESETS[v]; $('gsts').value = cur.gsts; $('grows').value = cur.grows; } updateRatioInfo(); draw(); touch(); };
const gaugeChange = () => { cur.gsts = Math.max(1, +$('gsts').value||1); cur.grows = Math.max(1, +$('grows').value||1); cur.preset = 'custom'; $('preset').value = 'custom'; updateRatioInfo(); draw(); touch(); };
$('gsts').onchange = gaugeChange; $('grows').onchange = gaugeChange;
$('major').onchange = () => { cur.major = +$('major').value; draw(); touch(); };
$('numbers').onchange = () => { cur.numbers = $('numbers').checked; draw(); touch(); };
$('patName').onchange = () => { cur.name = $('patName').value.trim() || 'Untitled pattern'; $('patName').value = cur.name; touch(); renderTree(); };
$('moveTo').onchange = () => { cur.folderId = $('moveTo').value || null; const f = store.folders.find(x=>x.id===cur.folderId); $('crumb').textContent = (f?f.name:'Unfiled')+' /'; touch(); renderTree(); };
$('dupBtn').onclick = () => { const c = JSON.parse(JSON.stringify(cur)); c.id = uid(); c.name = cur.name + ' copy'; c.updated = Date.now(); store.patterns.push(c); save(); openPattern(c); };
$('clearBtn').onclick = () => confirm2('Clear every stitch in this chart?', () => { pushUndo(); cur.cells = cur.cells.map(c => c===NS ? NS : ''); draw(); touch(); renderTree(); }, 'Clear');
$('delBtn').onclick = () => deletePattern(cur);
$('newPatBtn').onclick = () => openPattern(newPattern(null));
$('newFolderBtn').onclick = () => prompt2('New folder', '', v => { store.folders.push({id:uid(), name:v, updated:Date.now()}); save(); renderTree(); fillMoveTo(); });
$('libToggle').onclick = () => { $('library').classList.toggle('open'); $('side').classList.remove('open'); };
$('sideToggle').onclick = () => { $('side').classList.toggle('open'); $('library').classList.remove('open'); };

