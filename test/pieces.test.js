// The Pieces tool: tap to select, drag to move, rename, remove, and the size fields resizing the selected piece.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, cellPoint } = require('./helpers');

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
  await pg.click('.pat >> text=' + pattern.name); await pg.waitForTimeout(300);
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
async function clickCell(pg, q, r) { const a = await cellPoint(pg, q, r); await pg.mouse.click(a.x, a.y); await pg.waitForTimeout(100); }

test('tap selects, mat clears', async () => {
  const pg = await appWith(twoPieces());
  await pg.click('[data-tool=pieces]');
  await clickCell(pg, 28, 16);
  let s = await state(pg);
  assert.equal(s.sel, s.recs[1].id);
  assert.equal(await pg.isVisible('#pieceBox'), true);
  assert.equal(await pg.inputValue('#pieceName'), 'Piece 2');
  assert.equal(await pg.isVisible('#cols'), true);
  assert.equal(await pg.inputValue('#cols'), '7'); assert.equal(await pg.inputValue('#rows'), '10');
  await clickCell(pg, 3, 3);   // mat
  s = await state(pg);
  assert.equal(s.sel, null);
  assert.equal(await pg.isVisible('#pieceBox'), false);
  assert.equal(await pg.isVisible('#cols'), false, 'no piece, no size fields');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a pattern with one piece opens with it selected', async () => {
  const pg = await appWith(twoPieces({ cells: new Array(200).fill('') }));
  const s = await state(pg);
  assert.equal(s.sel, s.recs[0].id);
  assert.equal(await pg.isVisible('#cols'), true);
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
  await pg.fill('#rows', '60'); await pg.press('#rows', 'Tab'); await pg.waitForTimeout(150);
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
  await pg.fill('#cols', '9'); await pg.press('#cols', 'Tab'); await pg.waitForTimeout(150);   // two more columns on the left: onto piece 1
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
