/* ---------- 3D above, chart below: a handle shares the height between them ---------- */
const SPLIT_KEY = 'stitchchart:split';
let split = 0;          // share of the height the 3D view gets: 0 = chart only, 1 = 3D only
let lastSplit = Math.min(.94, Math.max(.06, +localStorage.getItem(SPLIT_KEY) || .55));
let pane3dOn = false;   // the 3D view has been opened for this pattern
const MIN_3D_PX = 96;   // below this the 3D view's close button and controls get cut off, so it snaps shut

function getSplit(){ return split; }

// the height --split shares out: not the chart's oak edge, which keeps its thickness whatever the share
function splitHeight(){
  const s = getComputedStyle($('stage'));
  return $('pane3d').offsetHeight + $('stage').offsetHeight - parseFloat(s.borderTopWidth) - parseFloat(s.borderBottomWidth);
}

function setSplit(f, snap, remember = true){
  f = Math.max(0, Math.min(1, +f || 0));
  if(snap){
    const total = splitHeight(), low = Math.max(.06, total ? MIN_3D_PX / total : 0);
    f = f < low ? 0 : f > .94 ? 1 : f;
  }
  split = f;
  if(remember && f > 0 && f < 1) rememberSplit(f);
  layoutSplit();
}

function rememberSplit(f){ lastSplit = f; try { localStorage.setItem(SPLIT_KEY, f); } catch(e){} }

function layoutSplit(){
  const edge = split <= 0 || split >= 1;
  document.querySelector('.work').style.setProperty('--split', pane3dOn ? split : 0);
  $('pane3d').hidden = !pane3dOn || split <= 0;
  $('splitHandle').hidden = !pane3dOn || edge;
  $('splitHandle').setAttribute('aria-valuenow', Math.round(split * 100));
  $('splitHandle').setAttribute('aria-valuetext', `3D view ${Math.round(split * 100)}% of the height`);
  const tab = $('splitTab');
  tab.hidden = !pane3dOn || !edge;
  tab.textContent = split <= 0 ? 'Show 3D' : 'Show chart';
  tab.classList.toggle('bottom', split >= 1);
}

// called by the 3D view when it opens or closes
function showPane3d(on){
  pane3dOn = on;
  if(on && (split <= 0 || split >= 1)) split = lastSplit;
  if(!on) split = 0;
  layoutSplit();
}

(() => {
  const h = $('splitHandle');
  let drag = null;
  h.addEventListener('pointerdown', e => {
    h.setPointerCapture(e.pointerId);
    drag = {y: e.clientY, from: split, total: splitHeight(), moved: false};
  });
  h.addEventListener('pointermove', e => {
    if(!drag) return;
    const dy = e.clientY - drag.y;
    if(Math.abs(dy) > 4) drag.moved = true;
    if(drag.moved) setSplit(drag.from + dy / drag.total, false, false);   // remember only where the drag ends
  });
  const end = () => {
    if(!drag) return;
    if(drag.moved){ setSplit(split, true); if((split <= 0 || split >= 1) && drag.from > 0 && drag.from < 1) rememberSplit(drag.from); }
    else setSplit(split > 0 && split < 1 ? 0 : lastSplit);   // a tap hides the 3D, or brings it back
    drag = null;
  };
  h.addEventListener('pointerup', end);
  h.addEventListener('pointercancel', end);
  h.addEventListener('keydown', e => {
    const step = {ArrowDown: .05, ArrowUp: -.05}[e.key];
    if(step){ e.preventDefault(); setSplit(split + step, true); }
    else if(e.key === 'Home'){ e.preventDefault(); setSplit(0); }
    else if(e.key === 'End'){ e.preventDefault(); setSplit(1); }
    else if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); setSplit(0); }
    else return;
    if(split <= 0 || split >= 1) $('splitTab').focus({preventScroll: true});   // the handle hides at an edge; keep focus close by
  });
  $('splitTab').onclick = () => { setSplit(lastSplit); if(split > 0 && split < 1) $('splitHandle').focus({preventScroll: true}); };
})();
