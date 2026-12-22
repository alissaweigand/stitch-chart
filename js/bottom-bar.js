// The bottom bar's colours: four swatches show (the chosen one always among them); tapping the chosen
// one opens all of them in a glass card above the bar. renderPalette (editor.js) asks which to tuck away.
const BAR_COLOURS = 4;
const isExtraSwatch = (i, chosen) => chosen < BAR_COLOURS ? i >= BAR_COLOURS : i >= BAR_COLOURS - 1 && i !== chosen;
const closeColours = () => $('palette').classList.remove('open');
// Capture phase, so the press that puts the card away doesn't also paint.
document.addEventListener('pointerdown', ev => {
  if(!$('palette').classList.contains('open') || ev.target.closest('#palette,dialog')) return;
  closeColours();
  if(ev.target.closest('#stage')){ ev.preventDefault(); ev.stopPropagation(); }
}, true);
document.addEventListener('keydown', ev => {
  if(ev.key !== 'Escape' || !$('palette').classList.contains('open') || document.querySelector('dialog[open]')) return;
  ev.preventDefault(); ev.stopPropagation(); closeColours();
}, true);
