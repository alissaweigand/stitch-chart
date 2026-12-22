// The written pattern behind an imported board: read it again with her answers, and reshape the pieces
// that changed without losing what she painted. Nothing here is stored but p.importSource:
// {text, size, version, answers: {gauge, rows, len, kept, edits}}.
const DEFAULT_GAUGE = {sts: 20, rows: 28};   // the board's default, used until the gauge question is answered
const quoted = s => (s.match(/“([^”]*)”/) || [])[1] || '';
const questionKey = q => `${q.piece}|${q.line}|${q.ask}`;
const rowsKey = q => `${q.line}|${quoted(q.ask)}`;
const lenKey = st => `${st.line}|${Math.round(st.cm * 1e4) / 1e4}|${st.from}`;

// Where an edit's words are: in the source text, at or after line n. Words may run over a line break
// (with or without a hyphen), and the reader turned square brackets and curly quotes into plain ones.
function findWords(text, line, words){
  const from = text.split('\n').slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
  const one = c => c === '(' ? '[(\\[]' : c === ')' ? '[)\\]]' : c === '"' ? '["”“]' : c.replace(/[.*+?^${}|\\]/g, '\\$&');
  const re = new RegExp(words.trim().split(/\s+/).map(w => [...w].map(one).join('(?:-\\s*\\n\\s*)?')).join('\\s+'), 'i');
  const m = /[a-z0-9]/i.test(words) ? text.slice(from).match(re) : null;
  if(m) return {at: from + m.index, words: m[0]};
  return {at: from, words: text.split('\n')[line - 1] || ''};
}
// Replace the words, keeping as many lines as before so later line numbers still mean the same thing.
function applyEdit(text, e){
  const at = text.indexOf(e.from, text.split('\n').slice(0, e.line - 1).reduce((n, l) => n + l.length + 1, 0));
  if(at < 0) return text;
  return text.slice(0, at) + e.to.replace(/\n/g, ' ') + '\n'.repeat(e.from.split('\n').length - 1) + text.slice(at + e.from.length);
}

// The reader has no way to be told a gauge, so an answered one goes in as a first line and is counted back out.
function readWithGauge(text, size, g){
  if(!g) return readPattern(text, {size});
  const r = readPattern(`Gauge: ${g.sts} sts and ${g.rows} rows = 10 cm.\n${text}`, {size});
  const up = o => o.line == null ? o : {...o, line: o.line - 1};
  return {...r, lines: r.lines.slice(1).map(l => ({...l, n: l.n - 1})), questions: r.questions.map(up), assumptions: r.assumptions.map(up),
    pieces: r.pieces.map(p => ({...p, steps: p.steps.map(up)}))};
}

let readCache = null;
function readImported(src){
  const key = JSON.stringify(src);
  if(readCache && readCache.key === key) return readCache.value;
  const a = src.answers || {}, rows = a.rows || {}, len = a.len || {}, kept = a.kept || {};
  const text = (a.edits || []).reduce(applyEdit, src.text);
  const read = readWithGauge(text, src.size, a.gauge);
  const gauge = read.gauge || DEFAULT_GAUGE;
  const byId = new Map(read.questions.map(q => [q.id, q])), answered = new Set();
  let back = [];
  const pieces = read.pieces.map(piece => {
    const lastGap = piece.steps.map(s => s.op).lastIndexOf('gap');
    const steps = piece.steps.map((st, i) => {
      if(st.op === 'gap'){
        const q = byId.get(st.questionId), n = q && rows[rowsKey(q)];
        if(n == null) return st;
        answered.add(q.id);
        return {op: 'rows', rows: n, line: st.line};
      }
      if(st.op !== 'length') return st;
      let k = lenKey(st);
      // A Front that ends in something unread borrows the Back's last length, under its own line number.
      if(len[k] == null && piece.name === 'Front' && lastGap >= 0 && i > lastGap){
        const b = back.find(x => x.op === 'length' && x.cm === st.cm && x.from === st.from);
        if(b) k = lenKey(b);
      }
      return len[k] == null ? st : {...st, cm: len[k] * 10 / gauge.rows, said: st.cm, key: k};
    });
    if(piece.name === 'Back') back = piece.steps;
    const shape = shapePiece(steps, read.gauge);
    return {...piece, steps, shape};
  });
  const questions = read.questions.filter(q => !q.id.endsWith('-shape') && !answered.has(q.id));
  for(const p of pieces) for(const {line, text: why} of p.shape.problems){
    if(questions.some(q => q.piece === p.name && q.line === line)) continue;
    questions.push({id: `${p.name}-${line}-shape`, piece: p.name, line, suggest: null, kind: 'line',
      ask: `${why} The line reads “${(text.split('\n')[line - 1] || '').trim()}”. What should happen here?`});
  }
  const value = {read, text, gauge, pieces, questions: questions.filter(q => !kept[questionKey(q)])};
  readCache = {key, value};
  return value;
}

// Grid rows (0 at the top) that step i of a piece produced; null if it adds none.
function stepRows(piece, i, gauge){
  const from = shapePiece(piece.steps.slice(0, i), gauge).rows, to = shapePiece(piece.steps.slice(0, i + 1), gauge).rows;
  return to > from ? [piece.shape.rows - to, piece.shape.rows - from - 1] : null;
}

// What the reader worked out for itself. Lengths can be changed to a number of rows.
function readerAssumptions(r){
  const out = [], seen = new Map();
  for(const p of r.pieces) p.steps.forEach((st, i) => {
    if(st.op !== 'length') return;
    const key = st.key || lenKey(st);
    if(seen.has(key)) return seen.get(key).pieces.push(p.name);
    const cm = Math.round((st.said ?? st.cm) * 10) / 10, rows = Math.round(st.cm * r.gauge.rows / 10);
    const where = st.from === 'cast-on' ? '' : ` from the ${st.from}`;
    const item = {id: key, len: key, rows, pieces: [p.name], at: {piece: p.name, step: i},
      text: `${cm} cm${where} → ${rows} rows ${st.said != null ? '(your number)' : 'at your gauge'}`};
    seen.set(key, item); out.push(item);
  });
  for(const a of r.read.assumptions) out.push({id: a.id, len: null, pieces: [a.piece], line: a.line, text: a.text});
  return out;
}

/* ---------- open questions on one piece ---------- */
const pieceName = kind => ({back: 'Back', front: 'Front', sleeve: 'Sleeve'})[kind] || null;
// The sentence knit mode and printed pages carry while something about this piece is unanswered, else ''.
function readerWarning(p, rec){
  if(!p || !p.importSource || !rec) return '';
  const r = readImported(p.importSource), piece = r.pieces.find(x => x.name === pieceName(rec.kind));
  if(!piece) return '';
  if(r.questions.some(q => q.line == null)) return "The reader wasn't sure about the gauge, so the size of this piece is a guess.";
  const open = new Set(r.questions.map(q => q.id));
  const lines = piece.steps.filter(s => s.op === 'gap' && open.has(s.questionId)).map(s => s.line)
    .concat(r.questions.filter(q => q.piece === piece.name).map(q => q.line));
  const R = piece.shape.rows, spans = [];
  // Rows are counted from the bottom, as they are knitted.
  [...new Set(lines)].map(l => piece.shape.rowsByLine[l]).filter(Boolean).map(([r0, r1]) => [R - r1, R - r0]).sort((a, b) => a[0] - b[0])
    .forEach(s => { const last = spans[spans.length - 1]; if(last && s[0] <= last[1] + 1) last[1] = Math.max(last[1], s[1]); else spans.push(s); });
  if(!spans.length) return '';
  const said = spans.map(([a, b]) => a === b ? `${a}` : `${a}–${b}`).join(' and ');
  return `The reader wasn't sure about ${spans.length === 1 && spans[0][0] === spans[0][1] ? 'row' : 'rows'} ${said} of this piece.`;
}

/* ---------- rebuilding ---------- */
// Colours stay on every stitch that still exists, matched by row from the bottom and column from the centre.
function carryPaint(oldGrid, newGrid){
  const cells = newGrid.cells.slice(), dq = Math.floor((newGrid.cols - oldGrid.cols) / 2);
  for(let r = 0; r < newGrid.rows; r++){
    const or = oldGrid.rows - (newGrid.rows - r); if(or < 0) continue;
    for(let q = 0; q < newGrid.cols; q++){
      const oq = q - dq, i = r * newGrid.cols + q;
      if(cells[i] !== '' || oq < 0 || oq >= oldGrid.cols) continue;
      const c = oldGrid.cells[or * oldGrid.cols + oq];
      if(c && c !== '-') cells[i] = c;
    }
  }
  return cells;
}
const mirrored = g => ({cols: g.cols, rows: g.rows, cells: g.cells.map((_, i) => g.cells[i - 2 * (i % g.cols) + g.cols - 1])});

// Put a piece's new shape where the old one stood: same bottom row and centre. If it would now run into
// a neighbour it goes to the right of everything instead, so two pieces never merge.
function rebuildPiece(p, rec, shape){
  const v = pieceView(p, rec), I = pieceIsland(p, rec); if(!v || !shape.rows) return;
  const grid = rec.arm === 'right' ? mirrored(shape) : shape;
  const cells = carryPaint(v, grid), w = grid.cols, h = grid.rows, old = pieceCells(p, rec);
  const stamp = pos => {
    const ox = Math.max(0, -pos.q), oy = Math.max(0, -pos.r), nc = Math.max(p.cols, pos.q + w) + ox, nr = Math.max(p.rows, pos.r + h) + oy;
    const out = new Array(nc * nr).fill(NS), mine = new Uint8Array(nc * nr), added = [], was = new Set(old);
    for(let i = 0; i < p.cells.length; i++) if(p.cells[i] !== NS && !was.has(i)){ const q = i % p.cols, r = (i - q) / p.cols; out[(r + oy) * nc + q + ox] = p.cells[i]; }
    for(let i = 0; i < w * h; i++) if(cells[i] !== NS){
      const q = i % w, r = (i - q) / w, k = (pos.r + r + oy) * nc + pos.q + q + ox;
      added.push(k); mine[k] = 1;
    }
    if(touchesOther(out, nc, nr, mine, added)) return null;
    added.forEach(k => { const x = k % nc - ox - pos.q, y = Math.floor(k / nc) - oy - pos.r; out[k] = cells[y * w + x]; });
    return {out, nc, nr, ox, oy, pos};
  };
  let made = stamp({q: I.q0 - Math.floor((w - v.cols) / 2), r: I.r1 - h + 1});
  if(!made){
    const far = Math.max(...p.pieces.filter(x => x !== rec).map(x => pieceIsland(p, x)?.q1 ?? 0));
    made = stamp({q: far + 1 + PIECE_GAP, r: I.r1 - h + 1});
  }
  rec.box = {q: made.pos.q, r: made.pos.r, w, h};   // commitGrid shifts every box by (ox, oy)
  commitGrid(p, made.out, made.nc, made.nr, made.ox, made.oy);
}

// The first piece of each kind (and arm) is the one the pattern made.
function importedPiece(p, name, arm){
  return (p.pieces || []).find(r => pieceName(r.kind) === name && (!arm || (r.arm || 'left') === arm));
}

// Change her answers and rebuild what that changes, as one undo step. Returns whether any piece was reshaped;
// throws a plain sentence, having changed nothing, if a piece would be left with no rows.
function answerReader(p, change){
  if(sel) commitSel();
  const before = readImported(p.importSource), next = JSON.parse(JSON.stringify(p.importSource));
  change(next.answers);
  const after = readImported(next);
  const empty = after.pieces.find(x => !x.shape.rows || !x.shape.cols);
  if(empty) throw new Error(`That would leave no rows on the ${empty.name}, so nothing was changed.`);
  pushUndo();
  p.importSource = next;
  const g = next.answers.gauge;
  if(g){ p.gsts = g.sts; p.grows = g.rows; p.preset = g.sts === 20 && g.rows === 28 ? '20x28' : 'custom'; }
  let changed = false;
  for(const piece of after.pieces){
    const was = before.pieces.find(x => x.name === piece.name);
    // An untouched shape is left alone, so hand edits on it survive.
    if(was && was.shape.cols === piece.shape.cols && was.shape.cells.join() === piece.shape.cells.join()) continue;
    for(const arm of piece.name === 'Sleeve' ? ['left', 'right'] : [null]){
      const rec = importedPiece(p, piece.name, arm); if(!rec) continue;
      if(was && rec.note === importNote(was.steps, before.read.gauge)) rec.note = importNote(piece.steps, after.read.gauge);
      rebuildPiece(p, rec, piece.shape);
      changed = true;
    }
  }
  touch(); renderTree(); syncControls(); draw();
  return changed;
}

if(typeof module !== 'undefined') module.exports = {carryPaint};
