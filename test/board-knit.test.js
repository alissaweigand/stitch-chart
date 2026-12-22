// Knit mode, print and Home's Continue card work on one piece at a time, through a piece view.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, text, openFiles, openSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const MSG = 'Tap a piece first, then Knit this piece.';
// An old-style 20 x 10 pattern. An NS column at 12 splits it into piece 1 (12 wide, 10 rows) and piece 2
// (7 wide); piece 2 is cut to its top 6 rows so the two pieces have different heights.
function twoPieces(over) {
  const cols = 20, rows = 10, cells = new Array(cols * rows).fill('');
  for (let r = 0; r < rows; r++) cells[r * cols + 12] = '-';
  for (let r = 6; r < rows; r++) for (let q = 13; q < cols; q++) cells[r * cols + q] = '-';
  return Object.assign({ id: 'bk1', folderId: null, name: 'Two pieces', cols, rows, zoom: 14, preset: '20x28', gsts: 20, grows: 28, major: 10, numbers: true,
    palette: ['#2B2D42', '#C8102E', '#F2C14E', '#2E8B57', '#F6F1EB', '#4F7CAC'], updated: 1, images: [], active: 0, cells }, over);
}
function other() {
  return { id: 'bk2', folderId: null, name: 'Other', cols: 10, rows: 8, zoom: 14, preset: '20x28', gsts: 20, grows: 28, major: 10, numbers: true,
    palette: ['#2B2D42', '#C8102E', '#F2C14E', '#2E8B57', '#F6F1EB', '#4F7CAC'], updated: 2, images: [], active: 0, cells: new Array(80).fill('') };
}
async function appWith(patterns, opts = {}) {
  const lib = { folders: [], patterns, open: {}, yarns: [] };
  const pg = await openApp(Object.assign({ skipHome: true, init: { fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('stitchchart:v1', JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, arg: lib } }, opts));
  await openFiles(pg); await pg.click('.pat >> text=' + patterns[0].name); await pg.waitForTimeout(300);
  return pg;
}
const pick = (pg, i) => pg.evaluate(i => selectPiece(cur.pieces[i].id), i);
async function knitIt(pg) { await pg.click('#knitBtn'); await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(200); }
const recs = pg => pg.evaluate(() => JSON.parse(JSON.stringify(cur.board ? cur.board.pieces : cur.pieces)));

test('knit one piece', async () => {
  const pg = await appWith([twoPieces()]);
  await pick(pg, 1); await knitIt(pg);
  const s = await pg.evaluate(() => ({ board: cur.board && cur.board.id, rows: cur.rows, h: cur.piece.box.h, cols: cur.cols }));
  assert.equal(s.board, 'bk1'); assert.equal(s.rows, 6); assert.equal(s.h, 6); assert.equal(s.cols, 7);
  assert.match(await text(pg, '#knitRowLabel'), /^Row 1 of 6 /);
  for (let i = 0; i < 3; i++) await pg.click('#knitNext');
  assert.match(await text(pg, '#knitRowLabel'), /^Row 4 of 6 \(3 done\)/);
  await pg.click('#knitBack');
  const e = await pg.evaluate(() => ({ isBoard: !cur.board && cur.cols > 20, p: JSON.parse(JSON.stringify(cur.pieces)) }));
  assert.equal(e.isBoard, true, 'cur is the board again');
  assert.equal(e.p[1].knit.row, 4); assert.equal(e.p[0].knit, undefined, 'piece 1 has no progress');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('progress saves and syncs', async () => {
  const pg = await appWith([twoPieces()]);
  const before = await pg.evaluate(() => cur.updated);
  await pick(pg, 1); await knitIt(pg);
  await pg.waitForTimeout(20); await pg.click('#knitNext'); await pg.waitForTimeout(700);
  const after = await pg.evaluate(() => cur.board.updated);
  assert.ok(after > before, 'the board counts as changed, so sync uploads it');
  const saved = await pg.evaluate(async () => { const lib = JSON.parse(await idb.get('library')); return lib.patterns[0].pieces[1].knit.row; });
  assert.equal(saved, 2);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('round choice belongs to the piece', async () => {
  const pg = await appWith([twoPieces()]);
  await pick(pg, 1); await pg.click('#knitBtn');
  await pg.check('#kdlg [name=kHow][value=round]'); await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(200);
  assert.match(await text(pg, '#knitDir'), /In the round/);
  await pg.click('#knitBack');
  const r = await recs(pg);
  assert.equal(r[1].round, true); assert.equal(r[0].round, false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('no piece chosen', async () => {
  const pg = await appWith([twoPieces()]);
  await pg.evaluate(() => selectPiece(null));
  await pg.click('#knitBtn'); await pg.waitForTimeout(150);
  assert.equal(await pg.isVisible('#kdlg'), false);
  assert.equal(await pg.evaluate(() => knit), false);
  assert.match(await text(pg, '#toast'), new RegExp(MSG.replace('.', '\\.')));
  // an empty board says the same
  await pg.evaluate(() => { cur.cells = cur.cells.map(() => NS); refreshPieces(cur); selectPiece(null); draw(); });
  await pg.evaluate(() => { $('toast').textContent = ''; });
  await pg.click('#knitBtn'); await pg.waitForTimeout(150);
  assert.match(await text(pg, '#toast'), new RegExp(MSG.replace('.', '\\.')));
  await openSettings(pg, 'pattern'); await pg.click('#printBtn'); await pg.waitForTimeout(150);
  assert.equal(await pg.isVisible('#pdlg'), false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('print a piece', async () => {
  const pg = await appWith([twoPieces()]);
  await pick(pg, 1);
  let alts = await pg.evaluate(() => printPages({ view: 'design' }).map(i => i.alt));
  assert.ok(alts.length >= 1 && alts.every(a => a.startsWith('Piece 2,')), alts.join('|'));
  assert.match(alts[alts.length - 1], /rows \d+ to 6$/, 'its own 6 rows');
  assert.equal(await pg.evaluate(() => !cur.board), true, 'cur stays the board');
  await pg.evaluate(() => selectPiece(null));
  alts = await pg.evaluate(() => printPages({ view: 'design' }).map(i => i.alt));
  assert.ok(alts.some(a => a.startsWith('Two pieces,')) && alts.some(a => a.startsWith('Piece 2,')), alts.join('|'));
  assert.equal(await pg.evaluate(() => !cur.board), true);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('continue resumes the last knitted piece', async () => {
  const pg = await appWith([twoPieces()]);
  await pick(pg, 1); await knitIt(pg);
  for (let i = 0; i < 3; i++) await pg.click('#knitNext');
  await pg.click('#knitBack'); await pg.waitForTimeout(500);
  await pg.click('#homeBtn'); await pg.waitForTimeout(300);
  assert.match(await text(pg, '#contRow'), /Row 4 of 6 .* 3 done/);
  assert.equal(await text(pg, '#contKnit'), 'Keep knitting');
  await pg.click('#contKnit'); await pg.waitForTimeout(300);
  const s = await pg.evaluate(() => ({ knit, rows: cur.rows, name: cur.piece && cur.piece.name }));
  assert.equal(s.knit, true); assert.equal(s.rows, 6); assert.equal(s.name, 'Piece 2');
  assert.match(await text(pg, '#knitRowLabel'), /^Row 4 of 6/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('closing while knitting', async () => {
  const pg = await appWith([twoPieces(), other()]);
  await pick(pg, 1); await knitIt(pg);
  assert.equal(await pg.evaluate(() => !!cur.board), true);
  await openFiles(pg); await pg.click('.pat >> text=Other'); await pg.waitForTimeout(300);
  const s = await pg.evaluate(() => ({ id: cur.id, board: !!cur.board, knit }));
  assert.equal(s.id, 'bk2'); assert.equal(s.board, false); assert.equal(s.knit, false);
  // the first board is intact and its piece kept the progress
  const r = await pg.evaluate(() => store.patterns.find(p => p.id === 'bk1').pieces.map(x => !!x.knit));
  assert.deepEqual(r, [false, true]);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('renaming the pattern while knitting is kept', async () => {
  const pg = await appWith([twoPieces()]);
  await pick(pg, 1); await knitIt(pg);
  await pg.evaluate(() => { $('patName').value = 'New name'; $('patName').onchange(); });
  await pg.click('#knitBack');
  const s = await pg.evaluate(() => ({ board: !cur.board, name: cur.name, stored: store.patterns.find(p => p.id === 'bk1').name }));
  assert.equal(s.board, true); assert.equal(s.name, 'New name'); assert.equal(s.stored, 'New name');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
