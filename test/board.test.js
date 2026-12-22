// The board model: islands of stitches become piece records; old patterns open as boards with a mat margin.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, text, cellPoint, openFiles, closeName } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// A pattern as an older version of the app saved it: no pieces, no margin.
function oldPattern(over) {
  const cols = 20, rows = 10;
  return Object.assign({ id: 'old1', folderId: null, name: 'Old scarf', cols, rows, zoom: 14, preset: '20x28', gsts: 20, grows: 28, major: 10, numbers: true,
    palette: ['#2B2D42', '#C8102E', '#F2C14E', '#2E8B57', '#F6F1EB', '#4F7CAC'], updated: 1, images: [], active: 0, cells: new Array(cols * rows).fill('') }, over);
}
async function appWith(pattern) {
  const lib = { folders: [], patterns: [pattern], open: {}, yarns: [] };
  const pg = await openApp({ skipHome: true, init: { fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('stitchchart:v1', JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, arg: lib } });
  await openFiles(pg); await pg.click('.pat >> text=' + pattern.name); await pg.waitForTimeout(300);
  return pg;
}
const piecesOf = pg => pg.evaluate(() => JSON.parse(JSON.stringify(cur.pieces)));
const cellAtBoard = (pg, q, r) => pg.evaluate(([q, r]) => cur.cells[r * cur.cols + q], [q, r]);

test('an old pattern opens as a one-piece board', async () => {
  const cells = new Array(200).fill(''); cells[0] = '#C8102E';
  const pg = await appWith(oldPattern({ round: true, note: 'cast on loose', kind: 'sweater-front', cells, knit: { row: 3, done: { 1: 1, 2: 1 }, opts: { rowsFrom: 'bottom' } } }));
  const s = await pg.evaluate(() => ({ n: cur.pieces.length, rec: cur.pieces[0], cols: cur.cols, rows: cur.rows, at: cur.cells[12 * cur.cols + 12], mat: cur.cells[0] }));
  assert.equal(s.n, 1);
  assert.equal(s.rec.name, 'Old scarf'); assert.equal(s.rec.round, true); assert.equal(s.rec.kind, 'front'); assert.equal(s.rec.note, 'cast on loose');
  assert.equal(s.rec.knit.row, 3); assert.deepEqual(s.rec.knit.done, { 1: 1, 2: 1 });
  assert.deepEqual(s.rec.box, { q: 12, r: 12, w: 20, h: 10 });
  assert.equal(s.cols, 44); assert.equal(s.rows, 34);
  assert.equal(s.at, '#C8102E'); assert.equal(s.mat, '-');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('two islands become two pieces', async () => {
  const cells = new Array(200).fill(''); for (let r = 0; r < 10; r++) cells[r * 20 + 12] = '-';   // an NS column splits 12 | 7
  const pg = await appWith(oldPattern({ cells }));
  const recs = await piecesOf(pg);
  assert.equal(recs.length, 2);
  assert.equal(recs[0].name, 'Old scarf'); assert.equal(recs[0].box.w, 12);
  assert.equal(recs[1].name, 'Piece 2'); assert.equal(recs[1].box.w, 7);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('painting keeps names; carving splits; bridging merges; undo brings it back', async () => {
  const pg = await appWith(oldPattern({ name: 'Wide scarf' }));
  const first = (await piecesOf(pg))[0];
  await pg.evaluate(() => { cur.pieces[0].knit = { row: 4, done: { 1: 1 } }; });
  await pg.click('[data-tool=paint]');
  const a = await cellPoint(pg, 15, 15); await pg.mouse.click(a.x, a.y);
  let recs = await piecesOf(pg);
  assert.equal(recs.length, 1); assert.equal(recs[0].id, first.id);
  assert.equal(await cellAtBoard(pg, 15, 15) !== '', true, 'the stroke painted a stitch');
  // carve a whole mat column through the piece with Shape
  await pg.click('[data-tool=shape]');
  const top = await cellPoint(pg, 20, 12), bot = await cellPoint(pg, 20, 21);
  await pg.mouse.move(top.x, top.y); await pg.mouse.down(); await pg.mouse.move(bot.x, bot.y, { steps: 12 }); await pg.mouse.up();
  recs = await piecesOf(pg);
  assert.equal(recs.length, 2);
  const big = recs.find(r => r.id === first.id);
  assert.ok(big, 'the bigger part keeps the record'); assert.equal(big.name, 'Wide scarf'); assert.equal(big.knit.row, 4);
  assert.equal(recs.find(r => r.id !== first.id).kind, 'other');
  // bridge it again with Shape (turns mat back into a stitch)
  await pg.mouse.move(top.x, top.y); await pg.mouse.down(); await pg.mouse.move(bot.x, bot.y, { steps: 12 }); await pg.mouse.up();
  recs = await piecesOf(pg);
  assert.equal(recs.length, 1); assert.equal(recs[0].id, first.id);
  // undo the bridge, then the carve
  await pg.click('#undoBtn'); assert.equal((await piecesOf(pg)).length, 2);
  await pg.click('#undoBtn'); recs = await piecesOf(pg);
  assert.equal(recs.length, 1); assert.equal(recs[0].id, first.id); assert.equal(recs[0].name, 'Wide scarf'); assert.equal(recs[0].knit.row, 4);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('padding moves pictures with the stitches', async () => {
  const pic = { id: 'pic1', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', name: 'Ref', visible: true, opacity: .5, x: 3, y: 4, w: 5, h: 5 };
  const pg = await appWith(oldPattern({ images: [pic] }));
  const s = await pg.evaluate(() => ({ x: cur.images[0].x, y: cur.images[0].y, a: aspect(cur) }));
  assert.equal(s.x, 15); assert.ok(Math.abs(s.y - (4 + 12 * s.a)) < 1e-9);
  await pg.ctx.close();
});

test('undo after a padding shift puts pictures back too', async () => {
  const pic = { id: 'pic1', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', name: 'Ref', visible: true, opacity: .5, x: 3, y: 4, w: 5, h: 5 };
  const pg = await appWith(oldPattern({ images: [pic] }));
  const r = await pg.evaluate(() => {
    const before = { x: cur.images[0].x, y: cur.images[0].y, cols: cur.cols, rows: cur.rows, n: cur.pieces.length };
    pushUndo(); for (let q = 12; q < 32; q++) cur.cells[12 * cur.cols + q] = NS;   // take the top row away, then pad: the board shrinks and shifts
    const s = padBoard(cur); const moved = { x: cur.images[0].x, y: cur.images[0].y, rows: cur.rows, dr: s.dr };
    doUndo();
    return { before, moved, after: { x: cur.images[0].x, y: cur.images[0].y, cols: cur.cols, rows: cur.rows, n: cur.pieces.length } };
  });
  assert.equal(r.moved.dr, -1);   // the top row went, so everything moved up one
  assert.notEqual(r.moved.y, r.before.y);
  assert.deepEqual(r.after, r.before);
  await pg.ctx.close();
});

test('select never turns mat into fabric', async () => {
  const pg = await appWith(oldPattern());
  // piece occupies q 12..31, r 12..21. Select q 8..15 (4 mat columns + 4 stitch columns), rows 14..17, and move 2 right.
  await pg.click('[data-tool=select]');
  const a = await cellPoint(pg, 8, 14), b = await cellPoint(pg, 15, 17);
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(b.x, b.y, { steps: 8 }); await pg.mouse.up();
  const m1 = await cellPoint(pg, 13, 15), m2 = await cellPoint(pg, 15, 15);
  await pg.mouse.move(m1.x, m1.y); await pg.mouse.down(); await pg.mouse.move(m2.x, m2.y, { steps: 6 }); await pg.mouse.up();
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  const s = await pg.evaluate(() => {
    const at = (q, r) => cur.cells[r * cur.cols + q];
    return { matLeft: [8, 9, 10, 11].map(q => at(q, 15)), landed: [10, 11, 12, 13].map(q => at(q, 15)), vac: [12, 13, 14, 15].map(q => at(q, 15)), pieces: cur.pieces.length, islands: findIslands(cur).islands.length };
  });
  assert.deepEqual(s.matLeft, ['-', '-', '-', '-'], 'mat that was lifted stays mat where it was');
  assert.equal(s.landed[0], '-'); assert.equal(s.landed[1], '-');                // no stitch landed on the mat beyond the piece
  assert.equal(s.vac[0], '', 'cells beside the remaining stitches stay fabric');
  assert.equal(s.pieces, 1); assert.equal(s.islands, 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('delete in Select leaves mat as mat and blanks stitches without cutting holes', async () => {
  const pg = await appWith(oldPattern());
  await pg.click('[data-tool=select]');
  const a = await cellPoint(pg, 10, 12), b = await cellPoint(pg, 13, 14);
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(b.x, b.y, { steps: 6 }); await pg.mouse.up();
  await pg.keyboard.press('Delete'); await pg.waitForTimeout(100);
  const s = await pg.evaluate(() => { const at = (q, r) => cur.cells[r * cur.cols + q]; return { mat: at(10, 13), edge: at(13, 13), inner: at(12, 13), n: cur.pieces.length }; });
  assert.equal(s.mat, '-'); assert.equal(s.edge, ''); assert.equal(s.inner, '', 'a deleted stitch stays fabric'); assert.equal(s.n, 1);
  await pg.click('#undoBtn');
  assert.equal(await cellAtBoard(pg, 12, 13), '');
  await pg.ctx.close();
});

test('a board with no stitches opens and shows the mat', async () => {
  const pg = await appWith(oldPattern({ cells: new Array(200).fill('-') }));
  const s = await pg.evaluate(() => ({ n: cur.pieces.length, cols: cur.cols }));
  assert.equal(s.n, 0); assert.equal(s.cols, 20);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('old backup restores as boards, with knit progress on its piece', async () => {
  const old = fs.readFileSync(path.join(__dirname, 'fixtures', 'backup-v1.json'), 'utf8');
  const pg = await openApp({ skipHome: true, init: { fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('stitchchart:v1', v); sessionStorage.setItem('seeded', '1'); } }, arg: old } });
  const fixture = JSON.parse(old);
  const names = fixture.patterns.map(p => p.name);
  for (const name of names) {
    await openFiles(pg); await pg.click('.pat >> text=' + name); await pg.waitForTimeout(300);
    const s = await pg.evaluate(() => ({ n: cur.pieces.length, knit: cur.pieces[0] && cur.pieces[0].knit && cur.pieces[0].knit.row, cols: cur.cols }));
    assert.ok(s.n >= 1, name + ' has a piece');
    const src = fixture.patterns.find(p => p.name === name);
    if (src.knit) assert.equal(s.knit, src.knit.row, name + ' keeps its knit row on the piece');
    assert.equal(s.cols, src.cols + 24);
  }
  assert.match(await text(pg, '#tree'), /Bunny scarf/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// ---- Home and library make boards (Task 8) ----
async function startFrom(tile, card) {
  const pg = await openApp({ skipHome: false });
  await pg.locator('.tile', { hasText: tile }).click(); await pg.locator('.card', { hasText: card }).click(); await closeName(pg); await pg.waitForTimeout(400);
  return pg;
}

test('whole sweater is one board', async () => {
  const pg = await startFrom('Sweater', 'Whole sweater');
  assert.equal(await pg.locator('#tree .pat').count(), 1);
  assert.match(await text(pg, '#tree'), /Sweater.*4 pieces/);
  assert.doesNotMatch(await text(pg, '#tree'), /Sweater \(/);
  const s = await pg.evaluate(() => ({ recs: cur.pieces.map(r => [r.name, r.kind, r.arm || null]), seams: boardSeams(cur).map(x => x.letter), folders: store.folders.length }));
  assert.deepEqual(s.recs, [['Back', 'back', null], ['Front', 'front', null], ['Left sleeve', 'sleeve', 'left'], ['Right sleeve', 'sleeve', 'right']]);
  assert.deepEqual(s.seams, ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.equal(s.folders, 0);
  assert.match(await text(pg, '.toast, #toast'), /Back, front and both sleeves are on your Sweater board\./);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a single preset is a one-piece board', async () => {
  const pg = await startFrom('Hat', 'Simple beanie');
  const s = await pg.evaluate(() => ({ n: cur.pieces.length, round: cur.pieces[0].round, kind: cur.pieces[0].kind, name: cur.pieces[0].name }));
  assert.deepEqual(s, { n: 1, round: true, kind: 'hat', name: 'Simple beanie' });
  assert.match(await text(pg, '#tree'), /96×76/);
  await pg.ctx.close();
});

test('sweater presets keep front, back and sleeve kinds', async () => {
  const pg = await startFrom('Sweater', 'Plain front');
  assert.equal(await pg.evaluate(() => cur.pieces[0].kind), 'front');
  await pg.click('#homeBtn'); await pg.locator('.tile', { hasText: 'Sweater' }).click(); await pg.locator('.card', { hasText: /^Back/ }).click(); await closeName(pg); await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => cur.pieces[0].kind), 'back');
  await pg.ctx.close();
});

test('new pattern is one 40 x 50 rect piece', async () => {
  const pg = await openApp({ skipHome: false });
  await pg.locator('.tile', { hasText: 'Something else' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  const s = await pg.evaluate(() => ({ recs: cur.pieces.map(r => [r.name, r.kind, r.box.w, r.box.h]), cols: cur.cols, rows: cur.rows }));
  assert.deepEqual(s.recs, [['Untitled pattern', 'rect', 40, 50]]);
  assert.deepEqual([s.cols, s.rows], [64, 74]);
  assert.match(await text(pg, '#tree'), /40×50/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('speed: a 30-cell stroke on the sweater board is under 50 ms of script', async () => {
  const pg = await startFrom('Sweater', 'Whole sweater');
  const ms = await pg.evaluate(() => {
    const b = cur.pieces[1].box, out = [];
    for (let k = 0; k < 5; k++) {   // the first run warms up; judge the median
      const t0 = performance.now();
      for (let i = 0; i < 30; i++) cur.cells[(b.r + b.h - 3 - k) * cur.cols + b.q + 30 + i] = '#C8102E';
      draw(); touch();
      out.push(performance.now() - t0);
    }
    return out;
  });
  const med = ms.slice().sort((a, b) => a - b)[2];
  console.log('stroke ms', ms.map(x => x.toFixed(1)).join(' '));
  assert.ok(med < 50, 'median ' + med.toFixed(1) + ' ms');
  await pg.ctx.close();
});

// ---- fix wave after the whole-branch review ----
function twoIslands() {
  const cols = 20, rows = 10, cells = new Array(cols * rows).fill('');
  for (let r = 0; r < rows; r++) cells[r * cols + 12] = '-';
  return oldPattern({ id: 'fw1', name: 'Fix wave', cols, rows, cells });
}

test('undo takes back the stroke but keeps names and knitting progress', async () => {
  const pg = await appWith(twoIslands());
  await pg.click('[data-tool=paint]');
  const a = await cellPoint(pg, 15, 15); await pg.mouse.click(a.x, a.y);
  assert.notEqual(await cellAtBoard(pg, 15, 15), '');
  await pg.evaluate(() => { cur.pieces[0].name = 'Renamed'; cur.pieces[0].knit = { row: 6, done: { 1: 1, 2: 1 } }; cur.pieces[0].round = true; cur.pieces[0].note = 'n'; });
  await pg.click('#undoBtn');
  assert.equal(await cellAtBoard(pg, 15, 15), '', 'the stroke is gone');
  const r = (await piecesOf(pg))[0];
  assert.equal(r.name, 'Renamed'); assert.equal(r.knit.row, 6); assert.equal(r.round, true); assert.equal(r.note, 'n');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('undoing a Remove brings the piece back with its name', async () => {
  const pg = await appWith(twoIslands());
  await pg.evaluate(() => { cur.pieces[1].name = 'Sleeve'; cur.pieces[1].knit = { row: 3, done: {} }; pieceEdit(() => { removePiece(cur, cur.pieces[1]); return true; }); });
  assert.equal((await piecesOf(pg)).length, 1);
  await pg.click('#undoBtn');
  const recs = await piecesOf(pg);
  assert.equal(recs.length, 2);
  assert.equal(recs[1].name, 'Sleeve'); assert.equal(recs[1].knit.row, 3);
  await pg.ctx.close();
});

test('zooming never re-floods the board; a stroke still updates the pieces', async () => {
  const pg = await appWith(twoIslands());
  await pg.evaluate(() => { window.__floods = 0; const f = findIslands; findIslands = p => { window.__floods++; return f(p); }; });
  const zooms = await pg.evaluate(() => { const seen = new Set(); for (let i = 0; i < 20; i++) { zoomChartAt(i % 2 ? 1 / 1.3 : 1.3, 300, 300); seen.add(cur.zoom); } return seen.size; });
  assert.ok(zooms > 1, 'the zoom really changed');
  assert.equal(await pg.evaluate(() => window.__floods), 0, 'no flood on zoom');
  await pg.click('[data-tool=shape]');
  const a = await cellPoint(pg, 3, 3); await pg.mouse.click(a.x, a.y);
  assert.equal((await piecesOf(pg)).length, 3, 'the carve made a third piece');
  assert.ok(await pg.evaluate(() => window.__floods) > 0, 'a stroke re-floods');
  await pg.ctx.close();
});

test('a Shape stroke that grows a piece into the margin gets its mat border back', async () => {
  const pg = await appWith(oldPattern({ id: 'fw2', name: 'Grow', cols: 20, rows: 10 }));
  const before = await pg.evaluate(() => ({ cols: cur.cols, left: cur.pieces[0].box.q }));
  assert.equal(before.left, 12);
  await pg.click('[data-tool=shape]');
  const a = await cellPoint(pg, 11, 16), b = await cellPoint(pg, 8, 16);
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(b.x, b.y, { steps: 6 }); await pg.mouse.up();
  const s = await pg.evaluate(() => { let min = cur.cols; cur.cells.forEach((c, i) => { if (c !== NS && i % cur.cols < min) min = i % cur.cols; }); return { min, cols: cur.cols, n: cur.pieces.length }; });
  assert.equal(s.n, 1);
  assert.equal(s.min, 12, 'twelve cells of mat on the left again');
  assert.equal(s.cols, before.cols + 4);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
