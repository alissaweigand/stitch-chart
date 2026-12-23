// The Pieces tool: tap to select, drag to move, rename, remove, and the size fields resizing the selected piece.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, cellPoint, openFiles, openSettings, closeSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// An old-style 20 x 10 pattern; an NS column at 12 splits it into two pieces (12 wide and 7 wide).
// On the board: piece 1 is q 12..23, piece 2 is q 25..31, rows 12..21, board 44 x 34.
function twoPieces(over) {
  const cols = 20, rows = 10, cells = new Array(cols * rows).fill('');
  for (let r = 0; r < rows; r++) cells[r * cols + 12] = '-';
  return Object.assign({ id: 'pc1', folderId: null, name: 'Two pieces', cols, rows, zoom: 14, preset: '20x28', gsts: 20, grows: 28, major: 10, numbers: true,
    palette: ['#2B2D42', '#C8102E', '#F2C14E', '#2E8B57', '#F6F1EB', '#4F7CAC'], updated: 1, images: [], active: 0, cells }, over);
}
async function appWith(pattern) {
  const lib = { folders: [], patterns: [pattern], open: {}, yarns: [] };
  const pg = await openApp({ skipHome: true, init: { fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('stitchchart:v1', JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, arg: lib } });
  await openFiles(pg); await pg.click('.pat >> text=' + pattern.name); await pg.waitForTimeout(300);
  return pg;
}
const state = pg => pg.evaluate(() => ({ sel: selPiece, cols: cur.cols, rows: cur.rows, recs: JSON.parse(JSON.stringify(cur.pieces)),
  undo: undo.length }));
const cellAtBoard = (pg, q, r) => pg.evaluate(([q, r]) => cur.cells[r * cur.cols + q], [q, r]);
async function dragCell(pg, from, to) {
  const a = await cellPoint(pg, from[0], from[1]); await pg.mouse.move(a.x, a.y); await pg.mouse.down();
  const b = await cellPoint(pg, to[0], to[1]); await pg.mouse.move(b.x, b.y, { steps: 4 }); await pg.mouse.up();
  await pg.waitForTimeout(100);
}
// the size fields are in the drawer: open it, look, and put it away again
async function sizeShown(pg) {
  await openSettings(pg, 'size'); const seen = await pg.isVisible('#cols'); await closeSettings(pg); return seen;
}
async function clickCell(pg, q, r) { const a = await cellPoint(pg, q, r); await pg.mouse.click(a.x, a.y); await pg.waitForTimeout(100); }

test('tap selects, mat clears', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('[data-tool=pieces]');
  await clickCell(pg, 28, 16);
  let s = await state(pg);
  assert.equal(s.sel, s.recs[1].id);
  assert.equal(await pg.isVisible('#pieceBox'), true);
  assert.equal(await pg.inputValue('#pieceName'), 'Piece 2');
  assert.equal(await sizeShown(pg), true);
  assert.equal(await pg.inputValue('#cols'), '7'); assert.equal(await pg.inputValue('#rows'), '10');
  await clickCell(pg, 3, 3);   // mat
  s = await state(pg);
  assert.equal(s.sel, null);
  assert.equal(await pg.isVisible('#pieceBox'), false);
  assert.equal(await sizeShown(pg), false, 'no piece, no size fields');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a pattern with one piece opens with it selected', async () => {
  const pg = await appWith(twoPieces({ cells: new Array(200).fill('') }));
  const s = await state(pg);
  assert.equal(s.sel, s.recs[0].id);
  assert.equal(await sizeShown(pg), true);
  assert.equal(await pg.inputValue('#cols'), '20');
  await pg.ctx.close();
});

test('painting with another tool selects the piece it lands on', async () => {
  const pg = await appWith(twoPieces());
  await clickCell(pg, 28, 16);
  const s = await state(pg);
  assert.equal(s.sel, s.recs[1].id);
  await pg.ctx.close();
});

test('drag moves a piece', async () => {
  const pg = await appWith(twoPieces());
  await pg.evaluate(() => { cur.cells[17 * cur.cols + 28] = '#C8102E'; });
  const before = await state(pg), id2 = before.recs[1].id;
  await pg.click('[data-tool=pieces]');
  await dragCell(pg, [28, 17], [33, 17]);
  const s = await state(pg), rec = s.recs.find(r => r.id === id2);
  assert.ok(rec, 'the record keeps its id');
  assert.deepEqual(rec.box, { q: 30, r: 12, w: 7, h: 10 });
  assert.equal(await cellAtBoard(pg, 33, 17), '#C8102E');
  assert.equal(await cellAtBoard(pg, 28, 17), '-');
  assert.equal(s.cols, 49, 'board re-padded');
  assert.equal(s.cols - (rec.box.q + rec.box.w), 12, 'right margin is 12');
  assert.equal(s.sel, id2);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a move that touches is refused', async () => {
  const pg = await appWith(twoPieces());
  const before = await pg.evaluate(() => cur.cells.slice());
  await pg.click('[data-tool=pieces]');
  await dragCell(pg, [28, 17], [26, 17]);   // left by 2: piece 2 would start at q 23, on piece 1's last column
  assert.deepEqual(await pg.evaluate(() => cur.cells), before);
  assert.match(await pg.textContent('#toast'), /Pieces need a gap of mat between them/);
  assert.equal((await state(pg)).undo, 0, 'a refused move leaves no undo step');
  await pg.ctx.close();
});

test('moving a piece left past the board edge grows the board', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('[data-tool=pieces]');
  await dragCell(pg, [14, 17], [3, 17]);   // piece 1 left by 11: still inside the 12-cell margin
  let s = await state(pg);
  assert.equal(s.recs[0].box.q, 12, 'padded again, so it sits 12 from the left');
  assert.equal(s.cols, 55, 'the gap between the pieces grew, so the board did');
  assert.equal(await cellAtBoard(pg, 12, 12) !== '-', true);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('rename and remove', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('[data-tool=pieces]');
  await clickCell(pg, 28, 16);
  await pg.fill('#pieceName', 'Left sleeve');
  let s = await state(pg);
  assert.equal(s.recs[1].name, 'Left sleeve');
  await pg.click('#pieceRemove');
  assert.equal(await pg.textContent('#cdlgMsg'), 'Remove “Left sleeve” from the board? Undo brings it back.');
  await pg.click('#cdlgOk'); await pg.waitForTimeout(150);
  s = await state(pg);
  assert.equal(s.recs.length, 1);
  assert.equal(s.sel, null);
  assert.equal(s.cols, 12 + 12 + 12, 'board re-padded around the piece left');
  assert.equal(await pg.evaluate(() => cur.cells.filter(c => c !== '-').length), 120);
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(150);
  s = await state(pg);
  assert.equal(s.recs.length, 2);
  assert.equal(s.recs[1].name, 'Left sleeve');
  assert.equal(s.cols, 44); assert.equal(s.rows, 34);
  assert.equal(await cellAtBoard(pg, 28, 16), '');
  await pg.ctx.close();
});

test('size fields change the selected piece', async () => {
  const cells = new Array(2000).fill('');   // 40 x 50
  const pg = await appWith(twoPieces({ cols: 40, rows: 50, cells }));
  assert.equal(await pg.inputValue('#cols'), '40'); assert.equal(await pg.inputValue('#rows'), '50');
  await pg.evaluate(() => { const b = cur.pieces[0].box; cur.cells[(b.r + b.h - 1) * cur.cols + b.q] = '#C8102E'; });   // a mark on the bottom row
  await openSettings(pg, 'size'); await pg.fill('#rows', '60'); await pg.press('#rows', 'Tab'); await pg.waitForTimeout(150);
  let s = await state(pg), rec = s.recs[0];
  assert.equal(rec.box.h, 60); assert.equal(rec.box.w, 40);
  assert.equal(s.rows, 60 + 24);
  assert.equal(await cellAtBoard(pg, rec.box.q, rec.box.r + 59), '#C8102E', 'the bottom row is unchanged');
  assert.equal(await cellAtBoard(pg, rec.box.q, rec.box.r), '', 'new rows are blank stitches');
  assert.equal(await cellAtBoard(pg, rec.box.q, rec.box.r - 1), '-');
  await pg.fill('#cols', '30'); await pg.press('#cols', 'Tab'); await pg.waitForTimeout(150);
  s = await state(pg); rec = s.recs[0];
  assert.equal(rec.box.w, 30); assert.equal(s.cols, 30 + 24);
  assert.equal(await pg.inputValue('#cols'), '30'); assert.equal(await pg.inputValue('#rows'), '60');
  await pg.keyboard.press('Escape'); await pg.click('#undoBtn'); await pg.waitForTimeout(150);
  s = await state(pg);
  assert.equal(s.recs[0].box.w, 40); assert.equal(s.recs[0].box.h, 60);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a size change that would touch another piece is refused', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('[data-tool=pieces]');
  await clickCell(pg, 28, 16);
  const before = await pg.evaluate(() => cur.cells.slice());
  await openSettings(pg, 'size'); await pg.fill('#cols', '9'); await pg.press('#cols', 'Tab'); await pg.waitForTimeout(150);   // two more columns on the left: onto piece 1
  assert.deepEqual(await pg.evaluate(() => cur.cells), before);
  assert.match(await pg.textContent('#toast'), /Pieces need a gap of mat between them/);
  assert.equal(await pg.inputValue('#cols'), '7', 'the field goes back');
  await pg.ctx.close();
});

test('undo after move', async () => {
  const pg = await appWith(twoPieces());
  const before = await pg.evaluate(() => ({ cells: cur.cells.slice(), cols: cur.cols, rows: cur.rows, pieces: JSON.parse(JSON.stringify(cur.pieces)) }));
  await pg.click('[data-tool=pieces]');
  await dragCell(pg, [28, 17], [33, 20]);
  assert.notEqual(await pg.evaluate(() => cur.cols), before.cols);
  await pg.click('#undoBtn'); await pg.waitForTimeout(150);
  const after = await pg.evaluate(() => ({ cells: cur.cells.slice(), cols: cur.cols, rows: cur.rows, pieces: JSON.parse(JSON.stringify(cur.pieces)) }));
  assert.deepEqual(after, before);
  await pg.ctx.close();
});

test('the phone layout still has no sideways scroll with a piece selected', async () => {
  const pg = await appWith(twoPieces());
  await pg.setViewportSize({ width: 390, height: 780 });
  await pg.click('[data-tool=pieces]'); await clickCell(pg, 28, 16);
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await pg.ctx.close();
});

// ---- Add piece and Duplicate ----
const recs = pg => pg.evaluate(() => JSON.parse(JSON.stringify(cur.pieces)));
async function addKind(pg, kind) { await pg.click('#addPieceBtn'); await pg.click(`#addPieceDlg [data-kind=${kind}]`); await pg.waitForTimeout(150); }
const boardOf = pg => pg.evaluate(() => ({ cells: cur.cells.slice(), cols: cur.cols, rows: cur.rows, pieces: JSON.parse(JSON.stringify(cur.pieces)) }));

test('add a front, back, sleeve, rectangle', async () => {
  const pg = await appWith(twoPieces({ cells: new Array(200).fill('') }));
  const want = [['front', 'Front'], ['back', 'Back'], ['sleeve', 'Left sleeve'], ['rect', 'Rectangle']];
  for (const [kind] of want) {
    const before = await boardOf(pg);
    const rightmost = await pg.evaluate(() => { let best = null; for (const r of cur.pieces) { const I = pieceIsland(cur, r); if (!best || I.q1 > best.q1) best = I; } return { q1: best.q1, r1: best.r1 }; });
    await addKind(pg, kind);
    const s = await state(pg), rec = s.recs[s.recs.length - 1];
    assert.equal(s.recs.length, before.pieces.length + 1);
    assert.equal(rec.kind, kind);
    assert.equal(s.sel, rec.id, 'the new piece is selected');
    const I = await pg.evaluate(id => { const r = cur.pieces.find(x => x.id === id); const i = pieceIsland(cur, r); return { q0: i.q0, q1: i.q1, r0: i.r0, r1: i.r1 }; }, rec.id);
    // padBoard may shift everything, so measure the gap and the bottoms on the new board
    const old = await pg.evaluate(id => { const out = []; for (const r of cur.pieces) { if (r.id === id) continue; const i = pieceIsland(cur, r); out.push({ q1: i.q1, r1: i.r1 }); } return out; }, rec.id);
    const far = old.reduce((a, b) => (b.q1 > a.q1 ? b : a));
    assert.equal(I.q0 - far.q1 - 1, 6, kind + ' sits PIECE_GAP right of the last piece');
    assert.equal(I.r1, far.r1, kind + ' bottoms line up');
    // the old stitches are all still there
    const after = await boardOf(pg);
    assert.equal(after.cells.filter(c => c !== '-').length >= before.cells.filter(c => c !== '-').length + 1, true);
  }
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('add piece to an empty board lands at the margin', async () => {
  const pg = await appWith(twoPieces({ cells: new Array(200).fill('-') }));
  await addKind(pg, 'rect');
  const s = await state(pg);
  assert.equal(s.recs.length, 1);
  assert.deepEqual([s.recs[0].box.q, s.recs[0].box.r, s.recs[0].box.w, s.recs[0].box.h], [12, 12, 40, 50]);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('sleeves get arms in order', async () => {
  const pg = await appWith(twoPieces());
  await addKind(pg, 'sleeve'); await addKind(pg, 'sleeve');
  const s = await state(pg), [a, b] = s.recs.slice(-2);
  assert.deepEqual([a.name, a.arm, b.name, b.arm], ['Left sleeve', 'left', 'Right sleeve', 'right']);
  await pg.ctx.close();
});

test('rectangle asks its size', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('#addPieceBtn');
  assert.equal(await pg.inputValue('#rectW'), '40'); assert.equal(await pg.inputValue('#rectH'), '50');
  await pg.fill('#rectW', '30'); await pg.fill('#rectH', '20');
  await pg.click('#addPieceDlg [data-kind=rect]'); await pg.waitForTimeout(150);
  const s = await state(pg), rec = s.recs[s.recs.length - 1];
  assert.equal(rec.box.w, 30); assert.equal(rec.box.h, 20);
  // a zero or empty size is held at 1
  await pg.click('#addPieceBtn'); await pg.fill('#rectW', '0'); await pg.fill('#rectH', '');
  await pg.click('#addPieceDlg [data-kind=rect]'); await pg.waitForTimeout(150);
  const t = await state(pg), r2 = t.recs[t.recs.length - 1];
  assert.equal(r2.box.w, 1); assert.equal(r2.box.h, 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('duplicate mirrors', async () => {
  const pg = await appWith(twoPieces());
  await pg.evaluate(() => { cur.cells[17 * cur.cols + 28] = '#C8102E'; });   // piece 2's left column (q 25..31 → a stitch at q 28 is not the edge)
  await pg.evaluate(() => { cur.cells[17 * cur.cols + 25] = '#C8102E'; });
  await clickCell(pg, 27, 16);
  const before = await state(pg), orig = before.recs[1];
  await pg.click('#pieceDup'); await pg.waitForTimeout(150);
  const s = await state(pg), copy = s.recs[s.recs.length - 1];
  assert.equal(s.recs.length, 3);
  assert.equal(copy.name, 'Piece 2 copy');
  assert.equal(s.sel, copy.id);
  const I = await pg.evaluate(id => { const i = pieceIsland(cur, cur.pieces.find(x => x.id === id)); return { q0: i.q0, q1: i.q1, r0: i.r0, r1: i.r1 }; }, copy.id);
  assert.equal(I.q1 - I.q0 + 1, 7);
  assert.equal(await cellAtBoard(pg, I.q1, 17), '#C8102E', 'red is at the copy\'s right column');
  assert.equal(await cellAtBoard(pg, I.q0, 17), '', 'and not at its left');
  assert.equal(I.q0 - 31 - 1 >= 6 || I.q0 > 31, true, 'beside the original');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('duplicating a sleeve swaps the arm', async () => {
  const pg = await appWith(twoPieces());
  await addKind(pg, 'sleeve');
  await pg.click('#pieceDup'); await pg.waitForTimeout(150);
  const s = await state(pg), [a, b] = s.recs.slice(-2);
  assert.deepEqual([a.arm, a.name, b.arm, b.name], ['left', 'Left sleeve', 'right', 'Right sleeve']);
  assert.notEqual(a.id, b.id);
  await pg.ctx.close();
});

test('a copy keeps its rib, and a piece without rib gets none', async () => {
  const pg = await appWith(twoPieces());
  const ribs = await pg.evaluate(() => { const [a, b] = cur.pieces; a.rib = 3; return [duplicatePiece(cur, a).rib, 'rib' in duplicatePiece(cur, b)]; });
  assert.deepEqual(ribs, [3, false]);
  await pg.ctx.close();
});

test('undo after add and duplicate', async () => {
  const pg = await appWith(twoPieces());
  const start = await boardOf(pg);
  await addKind(pg, 'front');
  const added = await boardOf(pg);
  await pg.click('#pieceDup'); await pg.waitForTimeout(150);
  assert.equal((await boardOf(pg)).pieces.length, 4);
  await pg.click('#undoBtn'); await pg.waitForTimeout(150);
  assert.deepEqual(await boardOf(pg), added);
  await pg.click('#undoBtn'); await pg.waitForTimeout(150);
  assert.deepEqual(await boardOf(pg), start);
  await pg.ctx.close();
});

// ---- Free carving: a Shape stroke that makes a new island makes a new, selected piece ----
const onePiece = over => twoPieces(Object.assign({ name: 'One piece', cells: new Array(200).fill('') }, over));

test('shape on the mat makes a new piece', async () => {
  const pg = await appWith(onePiece());
  await pg.click('[data-tool=shape]');
  const before = await state(pg);
  await dragCell(pg, [4, 4], [8, 4]);   // inside the top margin; the board pads itself upward
  let s = await state(pg);
  assert.equal(s.recs.length, 2);
  const fresh = s.recs[1];
  assert.equal(fresh.name, 'Piece 2'); assert.equal(fresh.kind, 'other');
  assert.equal(s.sel, fresh.id);
  assert.match(await pg.textContent('#toast'), /New piece: Piece 2/);
  assert.equal(s.rows, before.rows + 8, 'margin of 12 restored above the new piece');
  assert.equal(s.cols, before.cols + 8, 'and to the left');
  assert.deepEqual(await pg.evaluate(() => { const r = cur.rows, c = cur.cols; let top = r; for (let i = 0; i < r * c; i++) if (cur.cells[i] !== NS) { top = Math.min(top, Math.floor(i / c)); } return top; }), 12);
  for (let r = 13; r <= 16; r++) await dragCell(pg, [12, r], [16, r]);   // the block is now at q 12..16, r 12; fill the rest, no more new pieces
  s = await state(pg);
  assert.equal(s.recs.length, 2);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('cutting a piece in two', async () => {
  const knit = { row: 3, done: [1, 2] };
  const pg = await appWith(onePiece({ knit }));
  const first = (await state(pg)).recs[0];
  await pg.click('[data-tool=shape]');
  await dragCell(pg, [18, 12], [18, 21]);   // a column of mat through the rectangle (q 12..31): 6 left, 13 right
  const s = await state(pg);
  assert.equal(s.recs.length, 2);
  const big = s.recs.find(r => r.id === first.id), small = s.recs.find(r => r.id !== first.id);
  assert.equal(big.name, 'One piece'); assert.deepEqual(big.knit, first.knit);
  assert.equal(small.name, 'Piece 2');
  assert.equal(s.sel, small.id);
  assert.match(await pg.textContent('#toast'), /New piece: Piece 2/);
  await pg.ctx.close();
});

test('joining two pieces', async () => {
  const pg = await appWith(twoPieces());
  const before = await state(pg);
  await pg.click('[data-tool=shape]');
  await dragCell(pg, [24, 12], [24, 21]);   // fill the gap of mat
  const s = await state(pg);
  assert.equal(s.recs.length, 1);
  assert.equal(s.recs[0].id, before.recs[0].id, 'the bigger record wins');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// where each piece's top-left stitch is on screen
const onScreen = pg => pg.evaluate(() => {
  const w = $('cvWrap').getBoundingClientRect(), m = M();
  return Object.fromEntries(cur.pieces.map(r => { const I = pieceIsland(cur, r); return [r.name, [w.left + m.l + I.q0 * cellW(cur), w.top + m.t + I.r0 * cellH(cur)]]; }));
});
const stayed = (a, b, name, why) => assert.ok(Math.hypot(a[name][0] - b[name][0], a[name][1] - b[name][1]) <= 2, `${why}: ${name} went from ${a[name]} to ${b[name]}`);
for (const [how, tool, from, to] of [['moving a piece left past the margin', 'pieces', [14, 16], [2, 14]], ['a Shape stroke near the top left corner', 'shape', [2, 2], [5, 2]]]) {
  test(`undo and redo after ${how} leave the other pieces where they are`, async () => {
    const pg = await appWith(twoPieces());
    await pg.click(`[data-tool=${tool}]`);
    const cols = (await state(pg)).cols;
    await dragCell(pg, from, to);
    assert.ok((await state(pg)).cols > cols, 'the board grew');
    const done = await onScreen(pg);
    const still = tool === 'pieces' ? ['Piece 2'] : ['Two pieces', 'Piece 2'];
    await pg.click('#undoBtn'); await pg.waitForTimeout(100);
    const undone = await onScreen(pg);
    for (const n of still) stayed(done, undone, n, 'undo');
    await pg.click('#redoBtn'); await pg.waitForTimeout(100);
    const redone = await onScreen(pg);
    for (const n of still) stayed(done, redone, n, 'redo');
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}

test('a piece added to a sweater with rib gets the same rib; a rectangle and a plain board get none', async () => {
  const pg = await appWith(twoPieces());
  const add = async kind => {
    await pg.evaluate(k => addPieceOfKind(k), kind);
    return pg.evaluate(() => cur.pieces.find(r => r.id === selPiece).rib || 0);
  };
  assert.equal(await add('sleeve'), 0, 'no rib on the board');
  await pg.evaluate(() => { cur.pieces[0].kind = 'front'; cur.pieces[0].rib = 12; });
  for (const kind of ['sleeve', 'front', 'back']) assert.equal(await add(kind), 12, kind);
  assert.equal(await add('rect'), 0);
  await pg.ctx.close();
});
