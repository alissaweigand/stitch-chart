// The files panel: the library slides over the mat instead of taking a column. Other code only toggles
// `.open` on #library (library.js, editor.js, home.js); this file adds the ways to close it and moves focus.
(() => {
  const panel = $('library'), tab = $('filesTab');
  const isOpen = () => panel.classList.contains('open');
  const close = () => panel.classList.remove('open');
  let shown = false, opener = tab;
  new MutationObserver(() => {
    if(isOpen() === shown) return;
    shown = isOpen(); tab.setAttribute('aria-expanded', shown); $('libToggle').setAttribute('aria-expanded', shown);
    if(shown){
      opener = document.activeElement === $('libToggle') || !tab.offsetParent ? $('libToggle') : tab;
      $('filesClose').focus();
    } else if(document.activeElement === document.body || panel.contains(document.activeElement)) opener.focus();
  }).observe(panel, {attributes:true, attributeFilter:['class']});

  tab.onclick = () => { panel.classList.add('open'); $('side').classList.remove('open'); };
  $('filesClose').onclick = close;
  // capture phase, so a press on the chart only puts the panel away and never paints a stitch
  document.addEventListener('pointerdown', ev => {
    if(!isOpen() || ev.target.closest('#library,#filesTab,#libToggle,dialog')) return;
    close();
    if(ev.target.closest('#stage')){ ev.preventDefault(); ev.stopPropagation(); }
  }, true);
  document.addEventListener('keydown', ev => {
    if(ev.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    ev.preventDefault(); ev.stopPropagation(); close();
  }, true);
})();
