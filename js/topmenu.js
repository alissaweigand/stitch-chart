/* ---------- phone top bar: 3D, Print, Export and Settings in a ⋯ menu, so the pattern name has room ---------- */
// each item clicks the real top-bar button, so the actions live in one place
const MORE_ITEMS = [['view3dBtn', '3D view'], ['printBtn', 'Print / PDF'], ['exportBtn', 'Export PNG'], ['sideToggle', 'Settings']];

const moreItems = () => [...$('moreMenu').children].filter(b => !b.hidden);

function openMoreMenu(){
  // list only what would work right now: a hidden button (no pattern, knit mode) means no item
  [...$('moreMenu').children].forEach(b => { b.hidden = $(b.dataset.for).hidden; });
  $('moreMenu').hidden = false;
  $('moreBtn').setAttribute('aria-expanded', 'true');
  const first = moreItems()[0]; if(first) first.focus({preventScroll: true});
}

function closeMoreMenu(focusBtn){
  if($('moreMenu').hidden) return;
  $('moreMenu').hidden = true;
  $('moreBtn').setAttribute('aria-expanded', 'false');
  if(focusBtn) $('moreBtn').focus({preventScroll: true});
}

(() => {
  const btn = $('moreBtn'), menu = $('moreMenu');
  MORE_ITEMS.forEach(([id, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.tabIndex = -1; b.textContent = label; b.dataset.for = id;
    b.setAttribute('role', 'menuitem');
    b.onclick = () => { closeMoreMenu(false); $(id).click(); };
    menu.append(b);
  });
  btn.onclick = () => { if(menu.hidden) openMoreMenu(); else closeMoreMenu(false); };
  document.addEventListener('pointerdown', e => { if(!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeMoreMenu(false); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !menu.hidden){ e.preventDefault(); closeMoreMenu(true); } });
  menu.addEventListener('keydown', e => {
    const list = moreItems(), i = list.indexOf(document.activeElement);
    const to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1}[e.key];
    if(to === undefined || !list.length) return;
    e.preventDefault(); list[(to + list.length) % list.length].focus({preventScroll: true});
  });
})();
