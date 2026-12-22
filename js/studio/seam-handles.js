/* ---------- roundness handles on the joined seams ---------- */
// Up = more pointed, down = rounder; saved in board.seamRound (missing key = 0.7).
// Each handle stands just outside the sweater, as near its seam as there is room, with a short line to the seam, so
// the controls never cover the knitting. (A stand-in assembly with no meshes keeps them on the seams themselves.)
const SEAM_GAP = 6, SEAM_EDGE = 8, SEAM_STEP = 8, SEAM_STAY = 40;

// the box [left, top, right, bottom] the cloth fills on screen
function seamGarmentBox(assembly, camera, w, h){
  const box = [1e9, 1e9, -1e9, -1e9];
  const v = camera.position.clone();
  assembly.group.updateMatrixWorld(true);
  assembly.group.traverse(m => {
    if(!m.isMesh || !m.geometry.index) return;
    const pos = m.geometry.attributes.position, index = m.geometry.index.array;
    for(let i = 0; i < index.length; i += 3){   // one corner of every triangle outlines it closely enough
      v.fromBufferAttribute(pos, index[i]).applyMatrix4(m.matrixWorld).project(camera);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      if(x < box[0]) box[0] = x; if(y < box[1]) box[1] = y; if(x > box[2]) box[2] = x; if(y > box[3]) box[3] = y;
    }
  });
  return box;
}
// the free place for a w x h handle nearest to the seam at (ax, ay), or null
function seamSpot(ax, ay, w, h, W, H, taken){
  const clear = (x, y) => taken.every(r => x >= r[2] + SEAM_GAP || x + w <= r[0] - SEAM_GAP || y >= r[3] + SEAM_GAP || y + h <= r[1] - SEAM_GAP);
  let best = null, bd = Infinity;
  for(let y = SEAM_EDGE; y <= H - SEAM_EDGE - h; y += SEAM_STEP) for(let x = SEAM_EDGE; x <= W - SEAM_EDGE - w; x += SEAM_STEP){
    const d = Math.hypot(Math.max(x - ax, 0, ax - x - w), Math.max(y - ay, 0, ay - y - h)) + 0.01 * Math.hypot(x + w / 2 - ax, y + h / 2 - ay);
    if(d < bd && clear(x, y)){ bd = d; best = [x, y]; }
  }
  return best;
}
function mountSeamHandles(layer, assembly, camera, board, onChange){
  const DEFAULT = 0.7, STEP = 0.1, DRAG_PX = 200, SAVE_MS = 300;
  const COLORS = {A: '#B4592F', B: '#B4592F', C: '#5B3A6B', D: '#5B3A6B', E: '#1D9E75', F: '#1D9E75'};
  const clamp = r => Math.round(Math.min(1, Math.max(0, r)) * 100) / 100;   // 2 decimals: no 0.6000000001 in saved boards
  const items = [];
  let shown = true, lastSave = 0;

  function roundOf(key){ const v = board.seamRound && board.seamRound[key]; return typeof v === 'number' ? v : DEFAULT; }
  function apply(it, r, save){
    r = clamp(r); it.r = r;
    it.el.setAttribute('aria-valuenow', Math.round(r * 100));
    assembly.setRound(it.key, r);
    // Only touched keys are written, so an old pattern gains just the seams edited.
    if(!board.seamRound) board.seamRound = {};
    board.seamRound[it.key] = r;
    // touch() saves the whole pattern, so a drag does it at most every 300 ms and once more on release.
    const now = performance.now();
    if(save === 'now' || now - lastSave >= SAVE_MS){ lastSave = now; touch(); }
    if(onChange) onChange(it.key, r);
  }

  assembly.seamKeys.forEach(key => {
    const letter = key[0], part = key.slice(2);   // 'E-sleeve' -> 'E', 'sleeve'
    const el = document.createElement('div');
    el.className = 'seam-handle'; el.dataset.key = key; el.tabIndex = 0; el.setAttribute('role', 'slider');
    el.setAttribute('aria-label', `Seam ${letter}${part ? ', ' + part : ''}: rounder or more pointed`);
    el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100);
    el.style.setProperty('--seam-color', COLORS[letter] || '#5B3A6B');
    el.innerHTML = '<button type="button" class="seam-up" tabindex="-1" aria-label="More pointed">▲</button>'
      + '<span class="seam-label"></span>'
      + '<button type="button" class="seam-down" tabindex="-1" aria-label="Rounder">▼</button>';
    el.querySelector('.seam-label').textContent = part ? `${letter} ${part}` : letter;
    const it = {key, el, r: roundOf(key), vis: false};
    el.setAttribute('aria-valuenow', Math.round(it.r * 100));
    el.querySelector('.seam-up').addEventListener('click', () => apply(it, it.r - STEP, 'now'));
    el.querySelector('.seam-down').addEventListener('click', () => apply(it, it.r + STEP, 'now'));
    el.addEventListener('keydown', e => {
      if(e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); apply(it, it.r - STEP, 'now'); }
      else if(e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); apply(it, it.r + STEP, 'now'); }
    });
    // Drag the label up or down: 200 px covers the whole range.
    const lab = el.querySelector('.seam-label');
    let drag = null;
    lab.addEventListener('pointerdown', e => {
      drag = {y: e.clientY, r: it.r, id: e.pointerId, moved: false};
      try { lab.setPointerCapture(e.pointerId); } catch(_){}
      el.classList.add('dragging'); e.preventDefault();
    });
    lab.addEventListener('pointermove', e => {
      if(!drag || e.pointerId !== drag.id) return;
      drag.moved = true; apply(it, drag.r + (e.clientY - drag.y) / DRAG_PX);
    });
    const end = e => {
      if(!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved; drag = null; el.classList.remove('dragging');
      if(moved) { lastSave = performance.now(); touch(); }
    };
    lab.addEventListener('pointerup', end); lab.addEventListener('pointercancel', end);
    it.line = document.createElement('div'); it.line.className = 'seam-line'; it.line.hidden = true;
    it.line.style.setProperty('--seam-color', el.style.getPropertyValue('--seam-color'));
    layer.append(it.line, el); items.push(it);
  });

  let box = null, boxKey = '';
  // the other controls on screen, in the layer's own coordinates
  function fixed(){
    const o = layer.getBoundingClientRect();
    return ['studioBack', 'studioBar'].map(id => document.getElementById(id)).filter(e => e && e.offsetWidth)
      .map(e => { const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]; });
  }
  function update(){
    const w = layer.clientWidth, h = layer.clientHeight, dbg = [];
    camera.updateMatrixWorld();
    const seen = items.map(it => {
      const p = assembly.seamMid(it.key), n = assembly.seamNormal(it.key);
      // Facing away: the seam's outward normal points along the camera-to-seam direction.
      const away = n.x * (p.x - camera.position.x) + n.y * (p.y - camera.position.y) + n.z * (p.z - camera.position.z) > 0;
      const s = p.clone().project(camera);
      const on = shown && !away && s.z < 1 && Math.abs(s.x) <= 1.1 && Math.abs(s.y) <= 1.1;
      if(on !== it.vis){ it.vis = on; it.el.hidden = !on; }
      it.line.hidden = !on;
      return {it, on, x: (s.x + 1) / 2 * w, y: (1 - s.y) / 2 * h};
    });
    const group = assembly.group;
    if(group && seen.some(s => s.on)){
      // measured again only when the view or the sweater has turned: not while a handle reshapes it, so they hold still
      const key = [w, h, ...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, group.rotation.x, group.rotation.y, group.position.y].map(v => v.toFixed(3)).join();
      if(key !== boxKey){ boxKey = key; box = seamGarmentBox(assembly, camera, w, h); }
      const taken = [box, ...fixed()];
      // a handle being dragged stays under the finger; the ones nearest their seams choose first
      const near = s => Math.min(s.x - box[0], box[2] - s.x, s.y - box[1], box[3] - s.y);
      const order = seen.filter(s => s.on).sort((a, b) => (b.it.el.classList.contains('dragging') - a.it.el.classList.contains('dragging')) || near(a) - near(b));
      order.forEach(s => {
        const it = s.it, hw = it.el.offsetWidth, hh = it.el.offsetHeight, was = it.at;
        const free = at => taken.every(r => at.x >= r[2] || at.x + hw <= r[0] || at.y >= r[3] || at.y + hh <= r[1]);
        const stay = was && (it.el.classList.contains('dragging') || (Math.hypot(s.x - was.ax, s.y - was.ay) < SEAM_STAY && free(was)));
        if(!stay){ const spot = seamSpot(s.x, s.y, hw, hh, w, h, taken) || [s.x - hw / 2, s.y - hh / 2]; it.at = {x: spot[0], y: spot[1], ax: s.x, ay: s.y}; }
        const {x, y} = it.at;
        taken.push([x, y, x + hw, y + hh]);
        it.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        const ex = Math.max(x, Math.min(x + hw, s.x)), ey = Math.max(y, Math.min(y + hh, s.y));   // where the line leaves the handle
        it.line.style.width = Math.hypot(s.x - ex, s.y - ey).toFixed(1) + 'px';
        it.line.style.transform = `translate(${ex.toFixed(1)}px,${ey.toFixed(1)}px) rotate(${Math.atan2(s.y - ey, s.x - ex).toFixed(3)}rad)`;
        dbg.push({key: it.key, visible: true, x: x + hw / 2, y: y + hh / 2, r: it.r});
      });
    } else seen.filter(s => s.on).forEach(s => {
      s.it.line.hidden = true;
      s.it.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%)`;
      dbg.push({key: s.it.key, visible: true, x: s.x, y: s.y, r: s.it.r});
    });
    seen.filter(s => !s.on).forEach(s => dbg.push({key: s.it.key, visible: false, x: s.x, y: s.y, r: s.it.r}));
    if(window.studioDebug) studioDebug.handles = dbg;
  }
  items.forEach(it => { it.el.hidden = true; });
  function setVisible(on){ shown = !!on; update(); }
  function dispose(){ items.forEach(it => { it.el.remove(); it.line.remove(); }); items.length = 0; }
  return {update, setVisible, dispose};
}
