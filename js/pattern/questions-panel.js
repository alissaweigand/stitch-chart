// "Questions from the reader": the panel beside an imported board. What the reader couldn't follow, what it
// assumed, and the pattern line by line in plain English. Answering is done by rebuild.js.
const reader = {open: null, form: null, plain: false, shown: ''};   // the open card, its input, the view

const el = (tag, cls, txt) => { const e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; };
const btn = (txt, onclick, cls) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = onclick; return b; };
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const sleeves = name => name === 'Sleeve' ? 'Sleeves' : name;

// The original words; "..." alone says nothing, so then the whole line is shown.
function cardWords(r, q){
  const w = quoted(q.ask);
  return /[a-z0-9]/i.test(w) ? w : (r.text.split('\n')[q.line - 1] || w).trim();
}
function pieceRec(name){ return importedPiece(cur, name, name === 'Sleeve' ? 'left' : null); }

// Show the amber band over some rows of a piece, and bring them into view.
function showBand(name, rows){
  const rec = name && rows && pieceRec(name);
  readerBand = rec ? {pieceId: rec.id, r0: rows[0], r1: rows[1]} : null;
  if(rec) selPiece = rec.id;
  syncPieceFields(); draw(); revealBand();
}
function revealBand(){
  const rec = readerBand && cur.pieces.find(x => x.id === readerBand.pieceId), I = rec && pieceIsland(cur, rec);
  if(!I) return;
  const st = $('stage'), sr = st.getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect(), panel = $('readerPanel').getBoundingClientRect(), m = M();
  const x = wr.left + m.l + (I.q0 + I.q1 + 1) / 2 * cellW(cur), y = wr.top + m.t + (I.r0 + (readerBand.r0 + readerBand.r1 + 1) / 2) * cellH(cur);
  // On a phone the panel is a sheet over the lower part of the chart, with the bottom bar above it.
  const bottom = innerWidth <= 600 ? Math.min(sr.bottom, panel.top, $('toolbar').firstElementChild.getBoundingClientRect().top) : sr.bottom;
  if(x < sr.left + 40 || x > sr.right - 40) st.scrollLeft += x - (sr.left + sr.right) / 2;
  if(y < sr.top + 30 || y > bottom - 30) st.scrollTop += y - (sr.top + bottom) / 2;
  draw();
}
function bandFor(r, q){
  const piece = q.piece && r.pieces.find(p => p.name === q.piece);
  return piece ? [q.piece, piece.shape.rowsByLine[q.line]] : [null, null];
}

function openQuestion(r, q){
  reader.open = q ? questionKey(q) : null; reader.form = null;
  renderReader();
  showBand(...(q ? bandFor(r, q) : [null, null]));
}

// Every answer goes through here: rebuild, say what happened, and open the next question.
function answer(change){
  let changed;
  try{ changed = answerReader(cur, change); }
  catch(e){ toast(e.message); return; }
  const r = readImported(cur.importSource);
  openQuestion(r, r.questions[0]);
  toast(changed ? 'Pieces updated. Undo puts them back.' : 'Noted. The shape stays the same.');
}

function numberForm(label, value, use){
  const box = el('form', 'reader-form'), l = el('label', null, label), i = el('input');
  i.type = 'number'; i.min = 0; i.max = 2000; i.required = true; i.value = value ?? ''; i.inputMode = 'numeric';
  l.append(i);
  const go = el('button', 'primary', 'Use this');
  box.append(l, go);
  box.onsubmit = ev => { ev.preventDefault(); use(Math.round(+i.value)); };
  return box;
}
function gaugeForm(){
  const box = el('form', 'reader-form');
  const field = (id, label) => { const l = el('label', null, label), i = el('input'); i.id = id; i.type = 'number'; i.min = 1; i.max = 100; i.step = 0.5; i.required = true; l.append(i); box.append(l); return i; };
  const s = field('readerGaugeSts', 'Stitches per 10 cm'), r = field('readerGaugeRows', 'Rows per 10 cm');
  box.append(el('button', 'primary', 'Use this'));
  box.onsubmit = ev => { ev.preventDefault(); answer(a => { a.gauge = {sts: +s.value, rows: +r.value}; }); };
  return box;
}
function editForm(r, q){
  const found = findWords(r.text, q.line, quoted(q.ask));
  const box = el('form', 'reader-form'), l = el('label', null, 'Rewrite these words'), t = el('textarea');
  t.value = found.words.replace(/-\n/g, '').replace(/\n/g, ' '); t.rows = 3;
  l.append(t); box.append(l, el('button', 'primary', 'Read it again'));
  box.onsubmit = ev => {
    ev.preventDefault();
    answer(a => { (a.edits ||= []).push({line: q.line, from: found.words, to: t.value}); });
  };
  return box;
}

function questionCard(r, q){
  const open = reader.open === questionKey(q), gauge = q.line == null;
  const card = el('section', 'reader-card' + (open ? ' open' : ''));
  const where = gauge ? 'Gauge' : `${sleeves(q.piece)} · line ${q.line}`;
  const count = !gauge && q.kind === 'number' && q.suggest != null;
  const title = gauge ? 'What gauge does the pattern give?' : count ? 'The stitch count doesn’t add up' : q.id.endsWith('-shape') ? 'This line doesn’t fit the piece' : 'I couldn’t follow this';
  if(!open){
    const b = btn('', () => openQuestion(r, q), 'reader-open');
    const t = el('span', 'reader-mini'); t.append(el('b', null, `${gauge ? 'Gauge' : sleeves(q.piece)}: ${title}`));
    if(!gauge) t.append(el('code', null, cardWords(r, q)));
    b.append(el('i', null, '?'), t); card.append(b);
    return card;
  }
  card.append(el('p', 'reader-where', where), el('h3', null, title));
  if(!gauge) card.append(el('code', 'reader-quote', cardWords(r, q)));
  const [name, rows] = bandFor(r, q);
  let note = '';
  if(gauge) note = 'Until you say, the pieces are drawn at 20 stitches and 28 rows to 10 cm.';
  else if(count) note = q.ask;
  else {
    if(q.id.endsWith('-shape')) note = q.ask.split(' The line reads')[0] + ' ';
    if(rows){
      const R = r.pieces.find(p => p.name === name).shape.rows;
      note += `Left out for now. It could change the dashed band on the ${sleeves(name)}: rows ${R - rows[1]}–${R - rows[0]}.`;
    }
  }
  if(note) card.append(el('p', 'reader-note', note));
  const acts = el('div', 'reader-acts'), filled = reader.form ? '' : 'primary';
  const keep = () => answer(a => { (a.kept ||= {})[questionKey(q)] = true; });
  const form = name => () => { reader.form = reader.form === name ? null : name; renderReader(); $('readerBody').querySelector('.reader-form input, .reader-form textarea')?.focus(); };
  acts.append(btn(gauge ? 'Use 20 and 28' : count ? `Use ${q.suggest} stitches` : 'Keep as drawn', keep, filled));
  if(gauge) acts.append(btn('Type the numbers', form('gauge')));
  else {
    if(!count && !q.id.endsWith('-shape')) acts.append(btn('Type a number', form('rows')));
    acts.append(btn('Edit this line', form('edit')));
  }
  card.append(acts);
  if(reader.form === 'gauge') card.append(gaugeForm());
  if(reader.form === 'rows') card.append(numberForm('Rows to work straight here', null, n => answer(a => { (a.rows ||= {})[rowsKey(q)] = n; })));
  if(reader.form === 'edit') card.append(editForm(r, q));
  return card;
}

function assumption(r, a){
  const item = el('div', 'reader-assume'), open = reader.open === a.id;
  const piece = r.pieces.find(p => p.name === a.pieces[0]);
  const rows = () => a.len ? stepRows(piece, a.at.step, r.read.gauge) : piece?.shape.rowsByLine[a.line];
  const b = btn('', () => { reader.open = open ? null : a.id; reader.form = null; renderReader(); showBand(...(open ? [null, null] : [piece?.name, rows()])); });
  b.setAttribute('aria-expanded', open);
  b.append(el('span', null, a.text), el('small', null, a.pieces.map(sleeves).join(' and ')));
  item.append(b);
  if(open && a.len) item.append(numberForm('Rows instead', a.rows, n => answer(x => { (x.len ||= {})[a.len] = n; })));
  return item;
}

function plainView(r, body){
  for(const l of r.read.lines){
    if(!l.text.trim()) continue;
    const row = el('div', 'reader-line');
    row.append(el('code', null, l.text.trim()));
    if(l.plain && l.plain !== l.text.trim()) row.append(el('p', null, l.plain));
    body.append(row);
  }
}

function renderReader(){
  if($('readerPanel').hidden) return;
  const r = readImported(cur.importSource), body = $('readerBody'), n = r.questions.length;
  reader.shown = JSON.stringify(cur.importSource);
  body.textContent = '';
  $('readerTitle').textContent = reader.plain ? 'In plain English' : 'Questions from the reader';
  $('readerPlain').textContent = reader.plain ? 'Back to the questions' : 'Show the pattern in plain English';
  $('readerSub').textContent = reader.plain ? 'Each line of the pattern, with what it means underneath.'
    : n ? `${many(n, 'thing')} I wasn't sure of. Tap one to see where it goes.` : 'Nothing left to ask.';
  if(reader.plain) return plainView(r, body);
  r.questions.forEach(q => body.append(questionCard(r, q)));
  const assumed = readerAssumptions(r);
  if(assumed.length) body.append(el('h3', 'reader-h', 'What I assumed'), ...assumed.map(a => assumption(r, a)));
}

function syncReaderButton(){
  const has = !!(cur && !cur.board && cur.importSource);
  $('readerSec').hidden = !has;
  if(!has) return;
  const n = readImported(cur.importSource).questions.length;
  $('readerOpen').textContent = n ? `Questions from the reader (${n})` : 'What the reader read';
}

function openReader(){
  if(!cur || cur.board || !cur.importSource) return;
  $('readerPanel').hidden = false; document.querySelector('.app').classList.add('reading');
  $('side').classList.remove('open'); $('library').classList.remove('open');
  reader.plain = false;
  const r = readImported(cur.importSource);
  openQuestion(r, r.questions[0]);
}
function closeReader(){
  if($('readerPanel').hidden) return;
  $('readerPanel').hidden = true; document.querySelector('.app').classList.remove('reading');
  readerBand = null; reader.open = reader.form = null;
  if(cur) draw();
}
$('readerOpen').onclick = openReader;
$('readerClose').onclick = closeReader;
$('readerPlain').onclick = () => { reader.plain = !reader.plain; renderReader(); $('readerBody').scrollTop = 0; };

patternHooks.push(() => { closeReader(); syncReaderButton(); });
// Undo and redo change the answers under the panel; painting doesn't, so it doesn't redraw then.
touchHooks.push(() => {
  if(!cur || cur.board || !cur.importSource) return;
  syncReaderButton();
  if($('readerPanel').hidden || reader.shown === JSON.stringify(cur.importSource)) return;
  renderReader();
  const r = readImported(cur.importSource), q = r.questions.find(x => questionKey(x) === reader.open);
  readerBand = null;
  if(q) showBand(...bandFor(r, q)); else draw();
});
