// The chart editor: palette, drawing, painting tools, selection, resizing, side panel.
/* ---------- palette ---------- */
function renderPalette(){
  const el = $('palette'); el.innerHTML = '';
  cur.palette.forEach((c,i) => {
    const yarn = yarnOf(cur, c), shown = displayColour(cur, c, {contrast: view.contrast});
    const b = document.createElement('button'); b.className = 'sw' + (i===swatch?' on':'') + (isExtraSwatch(i, swatch)?' extra':''); b.style.background = shown; b.setAttribute('aria-label', yarn ? yarn.name : `Colour ${i+1}`); b.setAttribute('aria-pressed', i===swatch);
    b.title = yarn ? `${yarn.name} — press and hold, or right-click, to change yarn` : `Colour ${i+1} — double-click to change it, press and hold for yarns`;
    const k = document.createElement('span'); k.className='k'; k.textContent = i===5 ? '✎' : i+1; b.append(k);
    const inp = document.createElement('input'); inp.type='color'; inp.value=/^#[0-9a-f]{6}$/i.test(shown) ? shown : '#000000'; inp.tabIndex=-1; inp.style.pointerEvents='none';
    inp.oninput = () => { cur.palette[i] = inp.value; b.style.background = inp.value; touch(); };
    b.append(inp);
    b.onclick = () => {
      const again = i===swatch && tool!=='erase' && tool!=='pick' && layer!=='picture';   // tapping the chosen colour shows them all
      swatch = i; if(tool==='erase'||tool==='pick'||layer==='picture') setTool('paint'); renderPalette(); el.classList.toggle('open', again && !el.classList.contains('open'));
    };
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
    // the wrapper is the full chart size (that's what scrolls). Knitting, the canvas is only as big as the view and
    // sticks in place; on the design board it covers the whole visible mat, so the mat's lines run edge to edge.
    const stage = $('stage'), wrap = $('cvWrap'); dpr = window.devicePixelRatio||1;
    const table = !p.board;
    const view0 = table && onTable ? viewPos() : null;   // read before the board changes size
    wrap.style.width = W+'px'; wrap.style.height = H+'px';
    stage.style.scrollbarWidth = table ? 'none' : '';   // the range runs past the board for dragging, so bars would mislead
    if(table) keepView(p, view0); else { wrap.style.margin = ''; onTable = false; }
    vw = table ? stage.clientWidth : Math.min(W, stage.clientWidth); vh = table ? stage.clientHeight : Math.min(H, stage.clientHeight);
    c.style.width = vw+'px'; c.style.height = vh+'px';
    c.style.position = table ? 'absolute' : ''; c.style.left = c.style.top = '';
    if(table){
      const sr = stage.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      ox = sr.left + stage.clientLeft - wr.left; oy = sr.top + stage.clientTop - wr.top;
      c.style.left = ox+'px'; c.style.top = oy+'px';
    } else {
      const cr = c.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); ox = Math.max(0, cr.left-wr.left); oy = Math.max(0, cr.top-wr.top);
    }
  }
  c.width = Math.max(1, Math.round(vw*dpr)); c.height = Math.max(1, Math.round(vh*dpr));
  x.setTransform(dpr,0,0,dpr,-ox*dpr,-oy*dpr);
  // visible stitch range (everything when exporting)
  const q0 = Math.max(0, Math.floor((ox-m.l)/cw)), q1 = Math.min(p.cols-1, Math.floor((ox+vw-m.l)/cw));
  const r0 = Math.max(0, Math.floor((oy-m.t)/ch)), r1 = Math.min(p.rows-1, Math.floor((oy+vh-m.t)/ch));
  const css = getComputedStyle(document.documentElement);
  const col = n => css.getPropertyValue(n).trim();
  const mat = !forExport && !p.board;   // the board look: sage mat, shadows, piece-only grid (not in print, export or piece views)
  x.fillStyle = forExport ? '#FFFFFF' : mat ? MAT : col('--panel'); if(mat) x.fillRect(ox, oy, vw, vh); else x.fillRect(0,0,W,H);
  x.save(); x.translate(m.l, m.t);
  if(mat){ drawMat(x, p, cw, ch, {x0:ox-m.l, y0:oy-m.t, x1:ox-m.l+vw, y1:oy-m.t+vh}); drawPieceDecor(x, p, cw, ch, selPiece, q0, q1, r0, r1); }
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
  if(mat && !pieceDrag && readerBand) drawReaderBand(x, p, cw, ch);   // the rows a question from the reader is about
  if(mat && !pieceDrag) drawSeams(x, p, cw, ch, q0, q1, r0, r1);   // lettered seams between sweater pieces (hidden while a piece is dragged: they'd lag behind it)
  if(!forExport && layer==='picture' && ir && p.image.visible){ x.save(); x.strokeStyle = col('--accent'); x.lineWidth = 2; x.setLineDash([6,4]); x.strokeRect(ir.x, ir.y, ir.w, ir.h); x.restore(); }
  x.restore();
  if(mat && !knit){ if(p.numbers) drawBoardNumbers(x, p, cw, ch, m, pieceDrag ? null : selPiece, q0, q1, r0, r1, {x:ox, y:oy}); }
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
  if(!forExport){ syncZoomRange(); let filled = 0, total = 0; for(const c of p.cells){ if(c!==NS){ total++; if(c) filled++; } } $('stCount').textContent = `${filled} of ${total} stitches filled`; placePieceBox(); }
  return c;
}

/* ---------- fitting the board to the mat ---------- */
function piecesBox(p){
  const I = cacheFor(p).islands;
  return I.length ? {q0:Math.min(...I.map(i => i.q0)), q1:Math.max(...I.map(i => i.q1)), r0:Math.min(...I.map(i => i.r0)), r1:Math.max(...I.map(i => i.r1))} : {q0:0, q1:p.cols-1, r0:0, r1:p.rows-1};
}
// the part of the mat the bottom bar doesn't cover
function matRoom(){
  const st = $('stage'), bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-space')) || 0;
  return {w:st.clientWidth, h:Math.max(80, st.clientHeight - bar)};
}
// The zoom that shows every piece, with air round them for their numbers and the selected piece's bubble.
function fitZoom(p){
  const room = matRoom(), b = piecesBox(p);
  return Math.min((room.w - 64) / (b.q1 - b.q0 + 1), (room.h - Math.min(150, room.h/4)) / ((b.r1 - b.r0 + 1) * aspect(p)));
}
/* ---------- where the board sits on the mat ---------- */
// A "view" is the point of the board's wrapper at the mat's top-left corner, in px (negative: mat shows before
// the board). The stage scrolls, so the wrapper gets margins that make the scroll range fit the limits below.
function viewPos(){
  const st = $('stage'), sr = st.getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect();
  return {x: sr.left + st.clientLeft - wr.left, y: sr.top + st.clientTop - wr.top};
}
function centredView(p){
  const b = piecesBox(p), m = M(), room = matRoom();
  return {x: m.l + (b.q0 + b.q1 + 1) / 2 * cellW(p) - room.w / 2, y: m.t + (b.r0 + b.r1 + 1) / 2 * cellH(p) - room.h / 2};
}
// How far the view may be dragged: half the pieces' box each way (or half the mat, if that is less)
// always shows, so a dragged board is never lost behind a phone's toolbar.
function viewLimits(p){
  const b = piecesBox(p), m = M(), room = matRoom();
  const range = (a0, a1, size) => { const keep = Math.min(a1 - a0, size) / 2; return [a0 + keep - size, a1 - keep]; };
  return {x: range(m.l + b.q0 * cellW(p), m.l + (b.q1 + 1) * cellW(p), room.w), y: range(m.t + b.r0 * cellH(p), m.t + (b.r1 + 1) * cellH(p), room.h)};
}
// Show this view. The range also reaches wherever the view already is, so nothing is ever yanked back.
function placeView(x, y){
  const st = $('stage'), wrap = $('cvWrap'), room = matRoom(), lim = viewLimits(cur);
  const W = parseFloat(wrap.style.width), H = parseFloat(wrap.style.height), px = n => Math.max(0, Math.ceil(n));
  const l = px(Math.max(-lim.x[0], -x)), t = px(Math.max(-lim.y[0], -y));
  // under the reader's sheet on a phone, the stylesheet's own bottom margin lets any row scroll clear of it
  const sheet = $('stage').closest('.app').classList.contains('reading') && matchMedia('(max-width:600px)').matches;
  Object.assign(wrap.style, {marginLeft: l + 'px', marginTop: t + 'px', marginRight: px(Math.max(lim.x[1], x) + room.w - W) + 'px',
    marginBottom: sheet ? '' : px(Math.max(lim.y[1], y) + room.h - H) + 'px'});
  st.scrollLeft = l + x; st.scrollTop = t + y;
}
// Each redraw of the design board: hold the view through size changes, keep the middle in the middle when the
// mat changes size, and come back to the same place after knitting.
let onTable = false, spot = null;
function keepView(p, held){
  if(!$('stage').clientWidth) return;
  const room = matRoom(), same = spot && spot.id===p.id;
  // after the mat changes size, what's on screen may already be clamped (or gone, with no width at all): trust the last spot
  const sized = same && (spot.w!==room.w || spot.h!==room.h);
  const v = (!sized && held) || (same ? {x:spot.x, y:spot.y} : centredView(p));
  if(same){ v.x -= (room.w - spot.w) / 2; v.y -= (room.h - spot.h) / 2; }
  placeView(v.x, v.y); onTable = true;
  spot = Object.assign(viewPos(), {id:p.id, w:room.w, h:room.h});
}
// Drag the view towards (x, y), stopping at the limits.
function panTo(x, y){
  const now = viewPos(), lim = viewLimits(cur), clamp = (v, [lo, hi], at) => Math.max(Math.min(lo, at), Math.min(Math.max(hi, at), v));
  placeView(clamp(x, lim.x, now.x), clamp(y, lim.y, now.y));
}
// The board grew or shrank at its top or left by this many stitches: keep what's on screen where it was.
function shiftView(dq, dr){
  if(!dq && !dr) return;
  const v = viewPos(); placeView(v.x + dq * cellW(cur), v.y + dr * cellH(cur)); draw();
}
function centreBoard(){
  draw();
  const v = centredView(cur); placeView(v.x, v.y);
  draw();
}
// How far out she can zoom: 2 px stitches, or less if it takes less to see the whole board (a sweater on a phone).
const zoomFloor = p => Math.max(.5, Math.min(2, Math.floor(fitZoom(p) * 10) / 10));
// the slider and the size field stop at the same place; called when the board or the mat's size may have changed
function syncZoomRange(){
  const lo = zoomFloor(cur), z = $('zoom');
  if(+z.min === lo) return;
  z.min = $('cellWpx').min = lo; z.step = $('cellWpx').step = lo < 2 ? 0.1 : 1;
  z.value = cur.zoom;
}
function fitBoard(){
  if(!cur) return;
  cur.zoom = Math.max(.5, Math.min(16, Math.floor(fitZoom(cur) * 10) / 10));   // a whole sweater or a long scarf on a phone needs less than the slider's 2
  syncControls(); draw(); centreBoard();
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
function snap(){ return {slid:gridShift(cur), reader:cur.importSource && JSON.parse(JSON.stringify({importSource:cur.importSource, gsts:cur.gsts, grows:cur.grows, preset:cur.preset})), cells:cur.cells.slice(), cols:cur.cols, rows:cur.rows, pieces:JSON.parse(JSON.stringify(cur.pieces||[])), pos:cur.images.map(I => [I.id, I.x, I.y]), palette:cur.palette.slice(), yarns:JSON.parse(JSON.stringify(cur.yarns || {}))}; }
// Undo takes back cells and which pieces exist, never a name, knitting progress, round/flat or note: those
// stay as they are now for every record that still exists. A record that was removed comes back as it was.
const LIVE_FIELDS = ['name', 'knit', 'round', 'note', 'arm'];
function keepLiveFields(snapRecs, liveRecs){
  const live = new Map((liveRecs || []).map(r => [r.id, r]));
  return snapRecs.map(r => {
    const o = JSON.parse(JSON.stringify(r)), l = live.get(r.id);
    if(l) for(const k of LIVE_FIELDS){ if(l[k]===undefined) delete o[k]; else o[k] = l[k]; }
    return o;
  });
}
function restore(s){ if(s.reader) Object.assign(cur, s.reader); cur.cells = s.cells; cur.cols = s.cols; cur.rows = s.rows; gridSlid.set(cur, s.slid); if(s.pieces){ cur.pieces = keepLiveFields(s.pieces, cur.pieces); forgetIslands(cur); refreshPieces(cur); } if(s.palette){ cur.palette = s.palette; cur.yarns = s.yarns; renderPalette(); } (s.pos||[]).forEach(([id,x,y]) => { const I = cur.images.find(i => i.id===id); if(I && x!=null){ I.x = x; I.y = y; } }); syncPieceFields(); }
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
// Zoom to z so the stitch under `from` ends up under (clientX, clientY); `from` differs only while two
// fingers move. The held stitch is remembered, so many small steps don't add up the scroll's rounding.
let held = null;
function setZoom(z, clientX, clientY, from = {x:clientX, y:clientY}){
  const wrap = $('cvWrap'), m = M(), r0 = wrap.getBoundingClientRect();
  const again = held && held.p===cur && held.zoom===cur.zoom && Math.hypot(held.x-from.x, held.y-from.y) < .5 && Math.hypot(held.left-r0.left, held.top-r0.top) < .5;
  const sx = again ? held.sx : (from.x-r0.left-m.l)/cellW(cur), sy = again ? held.sy : (from.y-r0.top-m.t)/cellH(cur);
  cur.zoom = z; syncControls(); draw();                  // draw resizes the wrapper
  // how far the view must move to put the held stitch under a screen point
  const r1 = wrap.getBoundingClientRect(), off = (cx, cy) => ({x: r1.left + m.l + sx*cellW(cur) - cx, y: r1.top + m.t + sy*cellH(cur) - cy});
  const d = off(clientX, clientY);
  if(cur.board){ const st = $('stage'); st.scrollLeft += d.x; st.scrollTop += d.y; }
  else {
    // With a stitch under the fingers, zooming holds it exactly and only the fingers' own travel stops at the
    // limits. Over bare mat beside the board there is nothing to hold, so the limits decide.
    const now = viewPos(), lim = viewLimits(cur), on = sx>=0 && sy>=0 && sx<=cur.cols && sy<=cur.rows, k = off(from.x, from.y);
    const clamp = (v, [lo, hi], keep) => Math.max(Math.min(lo, keep), Math.min(Math.max(hi, keep), v));
    placeView(clamp(now.x + d.x, lim.x, on ? now.x + k.x : now.x), clamp(now.y + d.y, lim.y, on ? now.y + k.y : now.y));
  }
  draw(); touch();
  const r2 = wrap.getBoundingClientRect();
  held = {p:cur, zoom:z, x:clientX, y:clientY, sx, sy, left:r2.left, top:r2.top};
}
// The slider and size field zoom about the middle of the mat that shows.
function zoomToValue(z){
  const st = $('stage'), sr = st.getBoundingClientRect(), room = matRoom();
  setZoom(z, sr.left + st.clientLeft + room.w/2, sr.top + st.clientTop + room.h/2);
}
// zExact keeps the unrounded zoom so tiny pinch steps still add up at small sizes (cur.zoom is rounded to 0.1).
let zExact = 0;
function zoomChartAt(factor, clientX, clientY, from){
  if(!cur || !(factor>0)) return;
  if(Math.abs(Math.round(zExact*10)/10 - cur.zoom) > 0.001) zExact = cur.zoom;
  const next = Math.max(Math.min(zoomFloor(cur), zExact), Math.min(80, zExact*factor)), rounded = Math.round(next*10)/10;
  zExact = next;
  const still = !from || (from.x===clientX && from.y===clientY);
  if(rounded===cur.zoom && still) return;              // at the clamp (or no visible change): nothing moves
  setZoom(rounded, clientX, clientY, from);
}
// Dragging bare mat moves the view, and so does space + drag over anything. A press on the mat that never
// travels is still a tap, and does what the tool in hand would have done.
let pan = null, spaceHeld = false;
function onMat(ev){
  if(layer==='picture') return imageAt(ev) < 0;
  const c = cellAt(ev); if(!c) return true;
  if(tool==='shape') return false;                     // Shape draws new pieces on the mat
  if(tool==='select' && sel && sel.lifted && inSel(c)) return false;
  return cur.cells[c.r*cur.cols+c.q]===NS;
}
function setSpace(on){ spaceHeld = on; cv.style.cursor = on ? 'grab' : ''; }
// Was the focused thing reached with the keyboard? :focus-visible can't say: Chrome turns it on for a mouse-clicked
// button the moment space goes down.
let lastKey = false, keyFocus = false;
document.addEventListener('keydown', ev => { if(ev.code!=='Space') lastKey = true; }, true);
document.addEventListener('pointerdown', () => { lastKey = keyFocus = false; }, true);
document.addEventListener('focusin', () => { keyFocus = lastKey; });
document.addEventListener('keydown', ev => {
  if(ev.code!=='Space' || !cur || knit || !$('home').hidden || ev.target.closest('input,select,textarea,dialog,#pane3d,#studio')) return;
  if(keyFocus && ev.target.matches('button,[tabindex],a')) return;   // keyboard users press things with space
  ev.preventDefault(); if(!spaceHeld) setSpace(true);
});
document.addEventListener('keyup', ev => { if(ev.code==='Space' && spaceHeld){ ev.preventDefault(); setSpace(false); } });
window.addEventListener('blur', () => setSpace(false));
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
      pan = null;
      if(!pinch){ cancelStroke(); const [a,b] = [...tps.values()]; pinch = {d:Math.hypot(a.x-b.x,a.y-b.y)||1, mx:(a.x+b.x)/2, my:(a.y+b.y)/2}; }
      return;
    }
  }
  if(!knit && !cur.board && (spaceHeld || onMat(ev))){
    pan = {id:ev.pointerId, x:ev.clientX, y:ev.clientY, view:viewPos(), moved:false, tap: spaceHeld ? null : ev};
    return;
  }
  toolDown(ev);
});
function toolDown(ev){
  // a tap on the bare mat round the board drops a selection, and starts nothing
  if(!knit && tool==='select' && layer!=='picture'){ const r = $('cvWrap').getBoundingClientRect(); if(ev.clientX<r.left || ev.clientX>r.right || ev.clientY<r.top || ev.clientY>r.bottom){ commitSel(); return; } }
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
}
cv.addEventListener('pointermove', ev => {
  if(!cur) return;
  if(pinch && tps.has(ev.pointerId)){
    tps.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
    const [a,b] = [...tps.values()], d = Math.hypot(a.x-b.x,a.y-b.y)||1, mx = (a.x+b.x)/2, my = (a.y+b.y)/2;
    zoomChartAt(d/pinch.d, mx, my, {x:pinch.mx, y:pinch.my}); pinch.d = d; pinch.mx = mx; pinch.my = my; return;
  }
  if(tps.has(ev.pointerId)) tps.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
  if(pan && pan.id===ev.pointerId){
    const dx = ev.clientX-pan.x, dy = ev.clientY-pan.y;
    if(!pan.moved && Math.hypot(dx, dy) < (ev.pointerType==='touch' ? 8 : 4)) return;   // a wobbly tap is still a tap
    pan.moved = true; cv.style.cursor = 'grabbing';
    panTo(pan.view.x - dx, pan.view.y - dy); return;
  }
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
function announceCarve(changed){
  const ids = carveIds; carveIds = null;
  if(!ids || !changed || !cur || !cur.pieces) return;
  // Every Shape stroke that changed cells gets its mat border back (a piece grown or cut at the edge too).
  const cols = cur.cols, rows = cur.rows, sh = padBoard(cur);
  if(sel && (sh.dq || sh.dr)){ sel.x += sh.dq; sel.y += sh.dr; }
  if(sh.dq || sh.dr || cur.cols!==cols || cur.rows!==rows){ draw(); shiftView(sh.dq, sh.dr); touch(); }
  const fresh = cur.pieces.filter(r => !ids.has(r.id)); if(!fresh.length) return;
  const sz = rec => { const I = pieceIsland(cur, rec); return I ? I.n : 0; };
  const best = fresh.reduce((a, b) => sz(b) > sz(a) ? b : a);
  selectPiece(best.id); toast('New piece: ' + best.name);
}
const endStroke = ev => {
  if(tps.delete(ev.pointerId) && tps.size<2) pinch = null;
  if(pinch) return;
  if(pan && pan.id===ev.pointerId){
    const {moved, tap} = pan; pan = null; cv.style.cursor = spaceHeld ? 'grab' : '';
    if(moved || !tap || ev.type!=='pointerup') return;
    toolDown(tap);
  }
  strokeLive = false;
  if(pieceDrag) piecesUp();
  if(selDrag){
    if(selDrag.kind==='draw'){ if(sel.w===1 && sel.h===1 && selDrag.had) sel = null; else liftSel(); }
    selDrag = null; draw();
  }
  if(ptrs.has(ev.pointerId)){ ptrs.delete(ev.pointerId); startGesture(); syncImageControls(); touch(); }
  if(painting){ painting=false; if(!strokeChanged) undo.pop(); touch(); announceCarve(strokeChanged); renderTree(); }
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

// The restored grid may start higher or further left than this one: move the view with it, so nothing jumps.
function stepBack(from, to){
  if(!from.length || cur.board) return;
  const was = gridShift(cur);
  to.push(snap()); restore(from.pop());
  if(cur.importSource) syncControls();
  draw(); shiftView(gridShift(cur).q - was.q, gridShift(cur).r - was.r);
  touch(); renderTree();
}
function doUndo(){ stepBack(undo, redo); }
function doRedo(){ stepBack(redo, undo); }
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
$('layerBtn').onclick = () => { if(!cur || !cur.image){ toast('Add a picture first.'); return; } setLayer(layer==='picture' ? 'stitches' : 'picture'); if(layer==='picture') closeDrawer(); };

/* ---------- side controls ---------- */
$('zoom').oninput = () => zoomToValue(+$('zoom').value);
$('cellWpx').onchange = () => zoomToValue(Math.max(zoomFloor(cur), Math.min(80, +$('cellWpx').value || cur.zoom)));
$('cellHpx').onchange = () => { const h = Math.max(1, +$('cellHpx').value || 1), b = cur.board || cur; b.grows = +(b.gsts * b.zoom / h).toFixed(2); b.preset = 'custom'; syncControls(); draw(); touch(); };
$('preset').onchange = () => { const v = $('preset').value, b = cur.board || cur; b.preset = v; if(PRESETS[v]){ [b.gsts, b.grows] = PRESETS[v]; $('gsts').value = b.gsts; $('grows').value = b.grows; } updateRatioInfo(); draw(); touch(); };
const gaugeChange = () => { const b = cur.board || cur; b.gsts = Math.max(1, +$('gsts').value||1); b.grows = Math.max(1, +$('grows').value||1); b.preset = 'custom'; $('preset').value = 'custom'; updateRatioInfo(); draw(); touch(); };
$('gsts').onchange = gaugeChange; $('grows').onchange = gaugeChange;
$('major').onchange = () => { (cur.board || cur).major = +$('major').value; draw(); touch(); };
$('numbers').onchange = () => { (cur.board || cur).numbers = $('numbers').checked; draw(); touch(); };
$('patName').onchange = () => { const b = cur.board || cur; b.name = $('patName').value.trim() || 'Untitled pattern'; $('patName').value = b.name; touch(); renderTree(); };
$('moveTo').onchange = () => { const b = cur.board || cur; b.folderId = $('moveTo').value || null; const f = store.folders.find(x=>x.id===b.folderId); $('crumb').textContent = (f?f.name:'Unfiled')+' /'; touch(); renderTree(); };
$('dupBtn').onclick = () => { const c = JSON.parse(JSON.stringify(cur)); c.id = uid(); c.name = cur.name + ' copy'; c.updated = Date.now(); store.patterns.push(c); save(); openPattern(c); };
$('clearBtn').onclick = () => confirm2('Clear every stitch in this chart?', () => { pushUndo(); cur.cells = cur.cells.map(c => c===NS ? NS : ''); draw(); touch(); renderTree(); }, 'Clear');
$('delBtn').onclick = () => deletePattern(cur);
$('newPatBtn').onclick = () => openPattern(newPattern(null));
$('newFolderBtn').onclick = () => prompt2('New folder', '', v => { store.folders.push({id:uid(), name:v, updated:Date.now()}); save(); renderTree(); fillMoveTo(); });
$('libToggle').onclick = () => { $('library').classList.toggle('open'); $('side').classList.remove('open'); };

