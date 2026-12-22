// The Settings drawer (#side): opening and closing it, the one-line summary on each folded section, and
// where its knitting side goes. Other code only toggles `.open` on #side; this file follows that.
const DRAWER_SECS = {yarns:'yarnSec', size:'sizeSec', picture:'picSec', pattern:'patSec'};
function openDrawer(section){
  closeReader(); $('library').classList.remove('open'); $('side').classList.add('open');
  if(section) $(DRAWER_SECS[section]).open = true;
}
function closeDrawer(){ $('side').classList.remove('open'); }

(() => {
  const side = $('side'), tab = $('drawerTab');
  const isOpen = () => side.classList.contains('open');
  const knitting = () => !$('knitbar').hidden;
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const summaries = () => {
    if(!cur || !isOpen()) return;
    const rec = selRec(), I = rec && pieceIsland(cur, rec), pics = (cur.images || []).length;
    $('yarnSecSum').textContent = store.yarns.length ? many(store.yarns.length, 'yarn') : '';
    $('sizeSecSum').textContent = I ? `${I.q1 - I.q0 + 1} \u00d7 ${I.r1 - I.r0 + 1}` : '';
    $('picSecSum').textContent = pics ? many(pics, 'picture') : 'none yet';
  };
  let shown = false;
  new MutationObserver(() => {
    if(isOpen() === shown) return;
    shown = isOpen(); tab.setAttribute('aria-expanded', shown);
    summaries();
    if(knitting()){ draw(); drawPreview(); return; }   // knitting opens it by itself: leave focus where it is
    if(shown) $('sideToggle').focus({preventScroll: true});
    else if(document.activeElement === document.body || side.contains(document.activeElement)) tab.focus({preventScroll: true});
  }).observe(side, {attributes: true, attributeFilter: ['class']});

  tab.onclick = () => openDrawer();
  $('sideToggle').onclick = closeDrawer;
  // a press on the mat only puts the drawer away, it never paints (knitting: rows are tapped with it open)
  document.addEventListener('pointerdown', ev => {
    if(!isOpen() || knitting() || !ev.target.closest('#stage')) return;
    closeDrawer(); ev.preventDefault(); ev.stopPropagation();
  }, true);
  document.addEventListener('keydown', ev => {
    if(ev.key !== 'Escape' || ev.defaultPrevented || !isOpen() || knitting() || document.querySelector('dialog[open]')) return;
    ev.preventDefault(); ev.stopPropagation(); closeDrawer();
  }, true);

  // Knitting: the drawer holds the knitting settings, open from the start on a wide screen. Print moves with
  // it, so the knitted piece can still be printed.
  let wasKnitting = false;
  new MutationObserver(() => {
    if(knitting() === wasKnitting) return;
    wasKnitting = knitting();
    $('drawerTitle').textContent = wasKnitting ? 'Knitting' : 'Settings';
    if(wasKnitting) $('knitSide').append($('shareRow')); else $('patSec').querySelector('.counts').after($('shareRow'));
    side.classList.toggle('open', wasKnitting && innerWidth >= 900);
    if(cur){ draw(); if(wasKnitting) drawPreview(); }
  }).observe($('knitbar'), {attributes: true, attributeFilter: ['hidden']});

  touchHooks.push(summaries);
  patternHooks.push(summaries);
  // a failed save must not hide in a closed drawer
  new MutationObserver(() => { const t = $('stSaved').textContent; if(t.startsWith('Could not')) toast(t); }).observe($('stSaved'), {childList: true});
  // the mat changes size when a column or the 3D pane comes or goes
  new ResizeObserver(() => { if(cur) draw(); }).observe($('stage'));
})();
