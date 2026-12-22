// Import a written pattern: the dialog, and turning the reader's pieces into a board.
// The text is read on this device only; it is kept on the pattern as p.importSource.

// The first line usually carries the pattern's name; anything long or label-like doesn't.
function importName(text){
  const first = text.split('\n').map(s => s.trim()).find(Boolean) || '';
  return first && first.length <= 60 && !/[:=]|^(back|front|sleeves?|sizes?|gauge|tension)\b/i.test(first) ? first : 'Imported sweater';
}
// "Rows 1–15 are k2 p2 rib". A source line can hold several steps, so rows are counted
// by shaping up to each noted step rather than taken from rowsByLine.
function importNote(steps, gauge){
  return steps.map((st, i) => {
    if(!st.note) return '';
    const from = shapePiece(steps.slice(0, i), gauge).rows + 1, to = shapePiece(steps.slice(0, i + 1), gauge).rows;
    return to >= from ? `Rows ${from}\u2013${to} are ${st.note}.` : '';
  }).filter(Boolean).join(' ');
}
// Returns {p, questions}: the new pattern and how many things the reader wasn't sure of.
// Throws a plain sentence, having made nothing, when the pattern can't be turned into pieces.
function importPattern(text, size){
  if(!text.trim()) throw new Error('Paste the pattern first, or add a PDF or photo of it.');
  const read = readPattern(text, {size});
  if(read.refusal) throw new Error(read.refusal);
  const parts = [];
  for(const piece of read.pieces){
    const g = shapePiece(piece.steps, read.gauge);
    if(!g.cols || !g.rows) throw new Error(`I couldn't work out any rows for the ${piece.name}, so nothing was made. Check that it has a “Cast on” line.`);
    const part = {name: piece.name, kind: piece.kind, g, note: importNote(piece.steps, read.gauge)};
    if(piece.kind === 'sleeve' && piece.count === 2)
      parts.push({...part, name: 'Left sleeve', arm: 'left'}, {...part, name: 'Right sleeve', arm: 'right', mirror: true});
    else parts.push(part);
  }
  const p = boardFrom(importName(text), parts, null);
  if(read.gauge){
    p.gsts = read.gauge.sts; p.grows = read.gauge.rows;
    p.preset = p.gsts === 20 && p.grows === 28 ? '20x28' : 'custom';
  }
  p.importSource = {text, size: read.size, answers: {}, version: 1};
  save(); renderTree(); fillMoveTo(); hideHome(); openPattern(p);
  if(read.questions.length) openReader();
  showWholeImport(p);
  return {p, questions: read.questions.length};
}

/* ---------- where the pieces stand, and how far in ---------- */
const MIN_ZOOM = 2;   // the editor's smallest stitch
function piecesBox(p){
  const all = p.pieces.map(rec => pieceIsland(p, rec));
  return {q0: Math.min(...all.map(I => I.q0)), q1: Math.max(...all.map(I => I.q1)), r0: Math.min(...all.map(I => I.r0)), r1: Math.max(...all.map(I => I.r1))};
}
// The largest stitch at which every piece is in the chart area at once.
function zoomToFit(p){
  const st = $('stage'), b = piecesBox(p), m = M(), edge = 2 * 24 + 8;   // the chart's margin, and a little air
  const sheet = innerWidth <= 600 && !$('readerPanel').hidden ? $('readerPanel').offsetHeight : 0;
  return Math.min((st.clientWidth - edge - m.l - m.r) / (b.q1 - b.q0 + 1),
    (st.clientHeight - sheet - edge - m.t - m.b) / ((b.r1 - b.r0 + 1) * aspect(p)));
}
// Sweater pieces in one row are very wide. When that can't be shown whole even at the smallest stitch,
// the sleeves move under the Back and Front.
function stackSleeves(p){
  const [back, front, left, right] = p.pieces;
  [[left, back], [right, front]].forEach(([sleeve, above]) => {
    if(!sleeve || sleeve.kind !== 'sleeve') return;
    const S = pieceIsland(p, sleeve), A = pieceIsland(p, above);
    movePiece(p, sleeve, A.q0 + Math.floor(((A.q1 - A.q0) - (S.q1 - S.q0)) / 2) - S.q0, A.r1 + 1 + PIECE_GAP - S.r0);
  });
}
function showWholeImport(p){
  if(zoomToFit(p) < MIN_ZOOM) stackSleeves(p);
  p.zoom = Math.max(MIN_ZOOM, Math.min(p.zoom, Math.floor(zoomToFit(p) * 10) / 10));
  save(); syncControls(); draw();
  const st = $('stage'), b = piecesBox(p), m = M(), wrap = $('cvWrap');
  const sheet = innerWidth <= 600 && !$('readerPanel').hidden ? $('readerPanel').offsetHeight : 0;
  st.scrollLeft = wrap.offsetLeft + m.l + (b.q0 + b.q1 + 1) / 2 * cellW(p) - st.clientWidth / 2;
  st.scrollTop = wrap.offsetTop + m.t + (b.r0 + b.r1 + 1) / 2 * cellH(p) - (st.clientHeight - sheet) / 2;
  draw(); revealBand();
}

/* ---------- the dialog ---------- */
let importSize = 0;
function importSay(msg, warn){ const m = $('importMsg'); m.textContent = msg; m.hidden = !msg; m.classList.toggle('warn', !!warn); }
function importSizes(){
  const sizes = readPattern($('importText').value).sizes, box = $('importSizeList');
  if(importSize >= sizes.length) importSize = 0;
  $('importSizes').hidden = sizes.length < 2;
  box.textContent = '';
  sizes.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = s.label;
    b.setAttribute('aria-pressed', i === importSize);
    b.onclick = () => { importSize = i; [...box.children].forEach((c, k) => c.setAttribute('aria-pressed', k === i)); };
    box.append(b);
  });
}
function importTab(name){
  for(const t of ['Paste', 'Pdf', 'Photo']){
    $('importTab' + t).setAttribute('aria-selected', t === name);
    const panel = $('importPanel' + t); if(panel) panel.hidden = t !== name;
  }
}
async function importFile(input){
  const file = input.files[0]; if(!file) return;
  input.value = '';   // so choosing the same file again reads it again
  importSay('Reading…');
  $('importMake').disabled = true;
  try{
    const {text, warnings} = await readPatternText(file);
    if(text){ $('importText').value = text; $('importText').scrollTop = 0; importSizes(); }
    importSay(warnings.join(' '), true);
  }catch(e){ importSay(e.message, true); }
  $('importMake').disabled = false;
}

$('importPatternBtn').onclick = () => {
  $('importText').value = ''; importSize = 0; importSizes(); importSay(''); importTab('Paste');
  $('importDlg').showModal();
};
for(const t of ['Paste', 'Pdf', 'Photo']) $('importTab' + t).onclick = () => importTab(t);
$('importText').oninput = () => { importSizes(); importSay(''); };
for(const id of ['importPdf', 'importPhoto']){
  const input = $(id);
  $(id + 'Btn').onclick = () => input.click();
  input.onchange = () => importFile(input);
}
$('importMake').onclick = () => {
  let made;
  try{ made = importPattern($('importText').value, importSize); }
  catch(e){ importSay(e.message, true); return; }
  $('importDlg').close();
  const n = made.questions;
  toast(n ? `The reader has ${n} question${n === 1 ? '' : 's'}.` : 'Back, front and both sleeves are on the board.');
};
