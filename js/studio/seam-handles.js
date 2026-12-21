/* ---------- roundness handles on the joined seams ---------- */
// Up = more pointed, down = rounder; saved in board.seamRound (missing key = 0.7).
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
    layer.appendChild(el); items.push(it);
  });

  function update(){
    const w = layer.clientWidth, h = layer.clientHeight, dbg = [];
    camera.updateMatrixWorld();
    items.forEach(it => {
      const p = assembly.seamMid(it.key), n = assembly.seamNormal(it.key);
      // Facing away: the seam's outward normal points along the camera-to-seam direction.
      const away = n.x * (p.x - camera.position.x) + n.y * (p.y - camera.position.y) + n.z * (p.z - camera.position.z) > 0;
      const s = p.clone().project(camera);
      const on = shown && !away && s.z < 1 && Math.abs(s.x) <= 1.1 && Math.abs(s.y) <= 1.1;
      const x = (s.x + 1) / 2 * w, y = (1 - s.y) / 2 * h;
      if(on !== it.vis){ it.vis = on; it.el.hidden = !on; }
      if(on) it.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      dbg.push({key: it.key, visible: on, x, y, r: it.r});
    });
    if(window.studioDebug) studioDebug.handles = dbg;
  }
  items.forEach(it => { it.el.hidden = true; });
  function setVisible(on){ shown = !!on; update(); }
  function dispose(){ items.forEach(it => it.el.remove()); items.length = 0; }
  return {update, setVisible, dispose};
}
