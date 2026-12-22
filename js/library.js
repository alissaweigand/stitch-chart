// Folders and patterns: the library panel, dialogs, opening and closing a pattern.
/* ---------- library ---------- */
function renderTree(){
  const t = $('tree');
  // the open project's Name and Folder fields move under its row: park them before the list is rebuilt
  const open = openProject, focused = open.contains(document.activeElement) ? document.activeElement : null;
  open.hidden = true; t.after(open); t.innerHTML = '';
  if(!store.patterns.length && !store.folders.length){ t.innerHTML = '<div class="empty">No patterns yet. Start one with “New pattern”.</div>'; return; }
  const groups = [{id:null,name:'Unfiled'}].concat(store.folders);
  groups.forEach(f => {
    const pats = store.patterns.filter(p => (p.folderId||null) === f.id).sort((a,b)=>b.updated-a.updated);
    if(f.id===null && !pats.length) return;
    const el = document.createElement('div'); el.className = 'folder' + (store.open[f.id||'_']===false ? ' closed':'');
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = `<span class="tw">▾</span><span class="name"></span><span class="rowbtns"></span>`;
    row.querySelector('.name').textContent = f.name + (pats.length ? ` (${pats.length})` : '');
    row.querySelector('.name').onclick = () => { store.open[f.id||'_'] = el.classList.contains('closed'); save(); renderTree(); };
    if(f.id){
      const b = row.querySelector('.rowbtns');
      b.append(mkBtn('+', 'New pattern in this folder', () => openPattern(newPattern(f.id))));
      b.append(mkBtn('✎', 'Rename folder', () => prompt2('Rename folder', f.name, v => { f.name = v; f.updated = Date.now(); save(); renderTree(); })));
      b.append(mkBtn('🗑', 'Delete folder (patterns move to Unfiled)', () => confirm2(`Delete folder “${f.name}”? Its patterns move to Unfiled.`, () => { store.patterns.forEach(p=>{ if(p.folderId===f.id){ p.folderId=null; p.updated = Date.now(); } }); store.folders = store.folders.filter(x=>x!==f); (store.deleted = store.deleted || {})[f.id] = Date.now(); save(); renderTree(); fillMoveTo(); })));
    }
    el.append(row);
    const items = document.createElement('div'); items.className = 'items';
    if(!pats.length){ const e = document.createElement('div'); e.className='empty'; e.style.padding='4px 8px'; e.textContent='Empty'; items.append(e); }
    pats.forEach(p => {
      const d = document.createElement('div'); d.className = 'pat' + (cur && (cur.board || cur).id===p.id ? ' active':'');
      const th = document.createElement('canvas'); th.className='thumb'; drawThumb(th, p);
      const nm = document.createElement('span'); nm.className='nm'; nm.textContent = p.name;
      const meta = document.createElement('span'); meta.className='meta'; meta.textContent = (p.pieces || []).length > 1 ? `${p.pieces.length} pieces` : (p.pieces && p.pieces[0] && p.pieces[0].box ? `${p.pieces[0].box.w}×${p.pieces[0].box.h}` : `${p.cols}×${p.rows}`);
      const bb = document.createElement('span'); bb.className='rowbtns';
      const on = d.classList.contains('active');
      bb.append(mkBtn('✎', 'Rename pattern', () => on ? $('patName').select() : prompt2('Rename pattern', p.name, v => { p.name = v; p.updated = Date.now(); save(); renderTree(); })));
      bb.append(mkBtn('🗑','Delete pattern', ev => { ev.stopPropagation(); deletePattern(p); }));
      d.append(th, nm, meta, bb);
      d.onclick = () => openPattern(p);
      items.append(d);
      if(on){ open.hidden = false; items.append(open); if(focused) focused.focus({preventScroll:true}); }
    });
    el.append(items); t.append(el);
  });
}
const openProject = $('openProject');
function mkBtn(txt, title, fn){ const b = document.createElement('button'); b.className='quiet'; b.textContent=txt; b.title=title; b.setAttribute('aria-label', title); b.onclick = ev => { ev.stopPropagation(); fn(ev); }; return b; }
function drawThumb(c, p){
  const s = 22; c.width = s; c.height = s; const x = c.getContext('2d');
  const nx = Math.min(s, p.cols), ny = Math.min(s, p.rows), sx = s/nx, sy = s/ny;
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const r = Math.floor((j+0.5)/ny*p.rows), q = Math.floor((i+0.5)/nx*p.cols), col = p.cells[r*p.cols+q]; if(col && col!==NS){ x.fillStyle=displayColour(p, col); x.fillRect(i*sx, j*sy, Math.ceil(sx), Math.ceil(sy)); } }
}
function prompt2(title, value, cb){
  $('dlgTitle').textContent = title; $('dlgInput').value = value || '';
  const dlg = $('dlg'); dlg.returnValue = ''; dlg.showModal(); $('dlgInput').select();
  dlg.onclose = () => { if(dlg.returnValue==='ok' && $('dlgInput').value.trim()) cb($('dlgInput').value.trim()); };
}
function confirm2(msg, cb, okText){
  $('cdlgMsg').textContent = msg; $('cdlgOk').textContent = okText || 'Delete';
  const d = $('cdlg'); d.returnValue = ''; d.showModal();
  d.onclose = () => { if(d.returnValue==='ok') cb(); };
}
function deletePattern(p){
  confirm2(`Delete “${p.name}”? This can't be undone.`, () => {
    store.patterns = store.patterns.filter(x=>x!==p); (store.deleted = store.deleted || {})[p.id] = Date.now(); save();
    if(cur && (cur.board || cur)===p) closePattern();
    renderTree();
  });
}
function fillMoveTo(){
  const s = $('moveTo'); s.innerHTML = '<option value="">Unfiled</option>';
  store.folders.forEach(f => { const o = document.createElement('option'); o.value=f.id; o.textContent=f.name; s.append(o); });
  if(cur) s.value = cur.folderId || '';
}

/* ---------- open / close ---------- */
function migrateImages(p){
  if(!p.kind) p.kind = 'other';
  if(!Array.isArray(p.seams)) p.seams = [];
  if(!p.images){ p.images = p.image ? [Object.assign({id:uid()}, p.image)] : []; }
  if(Object.prototype.hasOwnProperty.call(p,'image') && Object.getOwnPropertyDescriptor(p,'image').get) return;
  delete p.image; p.images.forEach(I => { I.id = I.id || uid(); }); p.active = Math.max(0, Math.min(p.active||0, p.images.length-1));
  // p.image always means "the highlighted picture"; it is not saved (the images array is)
  Object.defineProperty(p, 'image', {enumerable:false, configurable:true,
    get(){ return p.images[p.active] || null; },
    set(v){ if(v==null){ p.images.splice(p.active,1); p.active = Math.max(0, Math.min(p.active, p.images.length-1)); } else { v.id = v.id || uid(); if(p.images[p.active]) p.images[p.active] = v; else p.images.push(v); p.active = p.images.indexOf(v); } }});
}
function openPattern(p){
  cur = p; migrateImages(p); ensurePieces(p); undo = []; redo = []; sel = null; selDrag = null; pieceDrag = null; selPiece = p.pieces.length===1 ? p.pieces[0].id : null;   // a one-piece board starts with its piece selected
  $('welcome').hidden = true; $('cvWrap').hidden = false; $('toolbar').hidden = false; $('status').hidden = false;
  $('titleWrap').hidden = false; $('exportBtn').hidden = false; $('printBtn').hidden = false; $('view3dBtn').hidden = false; $('sideEmpty').hidden = true; $('sideBody').hidden = false;
  $('patName').value = p.name;
  const f = store.folders.find(x=>x.id===p.folderId); $('crumb').textContent = (f ? f.name : 'Unfiled') + ' /';
  syncControls(); fillMoveTo(); renderPalette(); loadRefImage(); renderTree(); stopKnit(); setLayer('stitches'); draw();
  patternHooks.forEach(f => f(p));
  $('library').classList.remove('open');
  // a new project is zoomed to show every piece; a saved one keeps its zoom, with the pieces in the middle
  if(p.fit){ delete p.fit; fitBoard(); } else centreBoard();
}
function closePattern(){
  stopKnit(); $('knitBtn').hidden = true;
  cur = null; selPiece = null; pieceDrag = null; $('pieceBox').hidden = true; $('welcome').hidden = false; $('cvWrap').hidden = true; $('toolbar').hidden = true; $('status').hidden = true;
  $('titleWrap').hidden = true; $('exportBtn').hidden = true; $('printBtn').hidden = true; $('view3dBtn').hidden = true; $('sideEmpty').hidden = false; $('sideBody').hidden = true;
  patternHooks.forEach(f => f(null));
}
function syncControls(){
  const p = cur;
  syncPieceFields(); syncZoomRange(); $('zoom').value = p.zoom; $('cellWpx').value = p.zoom; $('cellHpx').value = +cellH(p).toFixed(1);
  $('preset').value = p.preset; $('gsts').value = p.gsts; $('grows').value = p.grows; updateRatioInfo();
  $('major').value = p.major; $('numbers').checked = p.numbers;
  const has = !!p.image; $('imgHas').hidden = !has; renderImgList();
  if(has){ $('imgThumb').src = p.image.src; $('imgVisible').checked = p.image.visible; $('opacity').value = Math.round(p.image.opacity*100); $('opVal').textContent = Math.round(p.image.opacity*100); syncImageControls(); }
}
function updateRatioInfo(){
  const a = aspect(cur);
  $('ratioInfo').textContent = `Each stitch is drawn ${a.toFixed(2)}× as tall as it is wide (${cur.gsts} sts : ${cur.grows} rows).`;
  const pv = $('ratioPrev'); const base = 70; if(a<=1){ pv.style.width=base+'px'; pv.style.height=(base*a)+'px'; } else { pv.style.height=base+'px'; pv.style.width=(base/a)+'px'; }
}
const imgEls = {}; // id -> loaded Image element
function refImgOf(I){ I = I || (cur && cur.image); const e = I && imgEls[I.id]; return e && e.ok ? e : null; }
function loadRefImage(){
  if(!cur) return;
  cur.images.forEach(I => {
    if(imgEls[I.id] && imgEls[I.id].src===I.src) return;
    const im = new Image(); imgEls[I.id] = im;
    im.onload = () => {
      im.ok = true;
      if(I.w==null){ // first load, or an older pattern: place it to fit the chart
        fitImageFor(I, im, 'fit');
        if(I.scale){ const f = I.scale, cx = I.x+I.w/2, cy = I.y+I.h/2; I.w*=f; I.h*=f; I.x = cx-I.w/2 + (I.ox||0)*cur.cols; I.y = cy-I.h/2 + (I.oy||0)*cur.rows*aspect(cur); delete I.scale; delete I.ox; delete I.oy; }
        touch();
      }
      syncImageControls(); renderImgList(); draw();
    };
    im.src = I.src;
  });
}
function renderImgList(){
  const el = $('imgList'); el.innerHTML = ''; if(!cur) return;
  cur.images.forEach((I,i) => {
    const row = document.createElement('div'); row.className = 'imgrow' + (i===cur.active ? ' on' : '');
    const im = document.createElement('img'); im.src = I.src; im.alt = '';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = I.name || `Picture ${i+1}`;
    const eye = document.createElement('button'); eye.className = 'quiet eye' + (I.visible ? ' on' : ''); eye.textContent = I.visible ? '\u{1F441}' : '\u{1F441}'; eye.title = I.visible ? 'Hide' : 'Show';
    eye.style.textDecoration = I.visible ? 'none' : 'line-through';
    eye.onclick = ev => { ev.stopPropagation(); I.visible = !I.visible; if(!I.visible && i===cur.active) setLayer('stitches'); syncControls(); draw(); touch(); };
    row.append(im, nm, eye);
    row.onclick = () => { cur.active = i; syncControls(); draw(); touch(); };
    row.ondblclick = () => prompt2('Rename picture', I.name || `Picture ${i+1}`, v => { I.name = v; renderImgList(); touch(); });
    el.append(row);
  });
}

