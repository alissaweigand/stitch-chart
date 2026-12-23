// Dragging empty mat moves the view: any tool, mouse or one finger, and space + drag over anything.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, closeName, cellPoint } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// A sweater front on the board: pieces with plenty of mat round them.
async function front(viewport) {
  const pg = await openApp({ skipHome: false, viewport });
  await pg.locator('.tile', { hasText: /^Scarf/ }).first().click();
  await pg.locator('.card', { hasText: 'Simple scarf' }).click(); await closeName(pg);
  // a small square piece: the board is smaller than the screen at most zooms
  await pg.evaluate(() => { const p = newPattern(null); openPattern(p); cur.zoom = 8; syncControls(); draw(); centreBoard(); });
  await pg.waitForTimeout(300);
  return pg;
}
// where the board's top-left corner is on screen
const at = pg => pg.evaluate(() => { const r = $('cvWrap').getBoundingClientRect(); return { x: r.left, y: r.top }; });
const work = pg => pg.evaluate(() => ({ cells: cur.cells.join('|'), undo: undo.length, piece: selPiece, pieces: cur.pieces.length }));
// a screen point of bare mat beside the board, inside the stage
const bare = pg => pg.evaluate(() => {
  const s = $('stage').getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect();
  return { x: w.left - 40, y: s.top + s.height / 2, ok: w.left - 60 > s.left };
});
async function drag(pg, a, dx, dy, steps = 6) {
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(a.x + dx, a.y + dy, { steps }); await pg.mouse.up(); await pg.waitForTimeout(80);
}
const moved = (a, b, dx, dy) => assert.ok(Math.abs(b.x - a.x - dx) <= 2 && Math.abs(b.y - a.y - dy) <= 2, `moved ${b.x - a.x},${b.y - a.y}, wanted ${dx},${dy}`);
// share of the board and of the pieces' box that shows on the mat above the bottom bar, per direction
const shown = pg => pg.evaluate(() => {
  const s = $('stage'), sr = s.getBoundingClientRect(), room = matRoom(), w = $('cvWrap').getBoundingClientRect(), m = M(), b = piecesBox(cur);
  const L = sr.left + s.clientLeft, T = sr.top + s.clientTop;
  const part = (a0, a1, v0, v1) => Math.max(0, Math.min(a1, v1) - Math.max(a0, v0)) / Math.min(a1 - a0, v1 - v0);
  return {
    bx: part(w.left + m.l, w.left + m.l + cur.cols * cellW(cur), L, L + room.w), by: part(w.top + m.t, w.top + m.t + cur.rows * cellH(cur), T, T + room.h),
    px: part(w.left + m.l + b.q0 * cellW(cur), w.left + m.l + (b.q1 + 1) * cellW(cur), L, L + room.w), py: part(w.top + m.t + b.r0 * cellH(cur), w.top + m.t + (b.r1 + 1) * cellH(cur), T, T + room.h),
  };
});

for (const tool of ['paint', 'bucket', 'erase', 'pick', 'select', 'pieces']) {
  test(`dragging empty mat with ${tool} moves the view and touches nothing`, async () => {
    const pg = await front();
    await pg.evaluate(t => setTool(t), tool);
    const was = await work(pg);
    // on the board's own mat margin, two cells in from its corner
    const a = await cellPoint(pg, 2, 2), p0 = await at(pg);
    await drag(pg, a, 90, 60);
    moved(p0, await at(pg), 90, 60);
    // and on the bare mat beside the board
    const b = await bare(pg); assert.ok(b.ok);
    const p1 = await at(pg); await drag(pg, b, -70, -40);
    moved(p1, await at(pg), -70, -40);
    assert.deepEqual(await work(pg), was);
    assert.equal(await pg.evaluate(() => sel), null);
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}

test('a drag on the mat leaves a selection alone; a tap there drops it', async () => {
  const pg = await front();
  await pg.evaluate(() => setTool('select'));
  const a = await cellPoint(pg, 20, 20), b = await cellPoint(pg, 24, 24);
  await drag(pg, a, b.x - a.x, b.y - a.y);
  const had = await pg.evaluate(() => JSON.stringify([sel.x, sel.y, sel.w, sel.h]));
  const off = await bare(pg);
  await drag(pg, off, -50, 0);
  await drag(pg, await cellPoint(pg, 2, 2), 40, 30);
  assert.equal(await pg.evaluate(() => sel && JSON.stringify([sel.x, sel.y, sel.w, sel.h])), had);
  const tap = await bare(pg); await pg.mouse.click(tap.x, tap.y); await pg.waitForTimeout(60);
  assert.equal(await pg.evaluate(() => sel), null);
  await pg.ctx.close();
});

test('with the Pieces tool a tap on the mat still deselects', async () => {
  const pg = await front();
  await pg.evaluate(() => setTool('pieces'));
  assert.ok(await pg.evaluate(() => selPiece));
  const a = await cellPoint(pg, 2, 2); await pg.mouse.click(a.x, a.y); await pg.waitForTimeout(60);
  assert.equal(await pg.evaluate(() => selPiece), null);
  await pg.ctx.close();
});

test('painting on stitches and carving with Shape on the mat still work', async () => {
  const pg = await front();
  const was = await work(pg), p0 = await at(pg);
  const a = await cellPoint(pg, 20, 20), b = await cellPoint(pg, 26, 20);
  await drag(pg, a, b.x - a.x, 0);
  assert.notEqual((await work(pg)).cells, was.cells);
  moved(p0, await at(pg), 0, 0);
  await pg.evaluate(() => setTool('shape'));
  const c = await cellPoint(pg, 3, 3), cw = await pg.evaluate(() => cellW(cur));
  await drag(pg, c, 3 * cw, 0);
  assert.equal((await work(pg)).pieces, 2, 'a new piece was carved');
  await pg.ctx.close();
});

test('space + drag moves the view from anywhere and paints nothing', async () => {
  const pg = await front();
  const was = await work(pg), a = await cellPoint(pg, 25, 30), p0 = await at(pg);
  await pg.keyboard.down('Space');
  await drag(pg, a, 80, 50);
  await pg.keyboard.up('Space');
  moved(p0, await at(pg), 80, 50);
  assert.deepEqual(await work(pg), was);
  await drag(pg, { x: a.x + 80, y: a.y + 50 }, 30, 0);   // space let go: the brush is back
  assert.notEqual((await work(pg)).cells, was.cells);
  await pg.ctx.close();
});

test('one finger on empty mat moves the view', async () => {
  const pg = await front({ width: 390, height: 844 });
  const was = await work(pg), pt = await cellPoint(pg, 2, 2), p0 = await at(pg);
  await pg.evaluate(({ x, y }) => {
    const ev = (type, dx, dy) => $('cv').dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y + dy, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
    ev('pointerdown', 0, 0); ev('pointermove', -20, -15); ev('pointermove', -60, -45); ev('pointerup', -60, -45);
  }, pt);
  await pg.waitForTimeout(80);
  moved(p0, await at(pg), -60, -45);
  assert.deepEqual(await work(pg), was);
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

for (const [name, viewport] of [['computer', undefined], ['phone', { width: 390, height: 844 }], ['sideways phone', { width: 844, height: 390 }]]) {
  test(`at least half stays in view each way, ${name}`, async () => {
    const pg = await front(viewport);
    for (const zoom of [3, 8, 40]) {
      await pg.evaluate(z => { cur.zoom = z; syncControls(); draw(); centreBoard(); }, zoom);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        await pg.keyboard.down('Space');
        for (let i = 0; i < 6; i++) {
          const s = await pg.evaluate(() => { const r = $('stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2.5, w: r.width, h: r.height }; });
          await drag(pg, s, dx * s.w * .45, dy * s.h * .35, 2);
        }
        await pg.keyboard.up('Space');
        const v = await shown(pg);
        for (const k in v) assert.ok(v[k] >= .49, `zoom ${zoom} dragged ${dx},${dy}: ${k} ${v[k]}`);
        await pg.evaluate(() => centreBoard());
      }
    }
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}

test('turning the window keeps the board in the middle', async () => {
  const pg = await front();
  const off = () => pg.evaluate(() => { const s = $('stage').getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect(); return (w.left + w.right) / 2 - (s.left + s.right) / 2; });
  const before = await off();
  await pg.setViewportSize({ width: 800, height: 800 }); await pg.waitForTimeout(300);
  assert.ok(Math.abs(await off() - before) <= 2, `${before} -> ${await off()}`);
  await pg.ctx.close();
});

test('a piece dragged past the board edge stays where it was dropped', async () => {
  const pg = await front();
  await pg.evaluate(() => setTool('pieces'));
  const a = await cellPoint(pg, 20, 20), cw = await pg.evaluate(() => cellW(cur));
  const where = () => pg.evaluate(() => { const r = $('cvWrap').getBoundingClientRect(), m = M(), I = pieceIsland(cur, cur.pieces[0]); return { x: r.left + m.l + I.q0 * cellW(cur), y: r.top + m.t + I.r0 * cellH(cur) }; });
  const p0 = await where();
  await drag(pg, a, -20 * cw, 0);   // the board is re-padded round the piece's new place
  assert.equal(await pg.evaluate(() => pieceIsland(cur, cur.pieces[0]).q0), 12);
  moved(p0, await where(), -20 * cw, 0);
  await pg.ctx.close();
});

test('knit mode and back: the board view is where she left it', async () => {
  const pg = await front();
  await pg.evaluate(() => setTool('paint'));
  await drag(pg, await cellPoint(pg, 2, 2), 120, 70);
  const p0 = await at(pg);
  await pg.evaluate(() => knitPiece(cur.pieces[0]));
  await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(300);
  await pg.evaluate(() => stopKnit()); await pg.waitForTimeout(300);
  moved(p0, await at(pg), 0, 0);
  await pg.ctx.close();
});

test('after clicking a button with the mouse, space + drag still only moves the view and presses nothing', async () => {
  const pg = await front();
  await pg.click('[data-tool="shape"]');
  await pg.evaluate(() => { window.clicks = 0; document.querySelector('[data-tool="shape"]').addEventListener('click', () => window.clicks++); });
  const was = await work(pg), p0 = await at(pg);
  const a = await cellPoint(pg, 20, 20);
  await pg.mouse.move(a.x, a.y);
  await pg.keyboard.down('Space');
  await drag(pg, a, 60, 40);
  await pg.keyboard.up('Space'); await pg.waitForTimeout(80);
  assert.deepEqual(await work(pg), was);
  moved(p0, await at(pg), 60, 40);
  assert.equal(await pg.evaluate(() => window.clicks), 0);
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

test('a button reached with Tab is still pressed with space', async () => {
  const pg = await front();
  await pg.click('[data-tool="bucket"]');
  await pg.keyboard.press('Tab');
  const reached = await pg.evaluate(() => document.activeElement.dataset.tool);
  assert.equal(reached, 'erase');
  await pg.keyboard.press('Space'); await pg.waitForTimeout(80);
  assert.equal(await pg.evaluate(() => tool), 'erase');
  await pg.ctx.close();
});
