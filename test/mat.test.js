// The board's look: sage mat with a cm grid, mat showing through no-stitch cells, grid lines on pieces only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, closeName } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function newPattern() {
  const pg = await openApp({ skipHome: true });
  await openFiles(pg); await pg.click('#newPatBtn'); await pg.waitForTimeout(300);
  return pg;
}
async function beanie() {
  const pg = await openApp({ skipHome: false });
  await pg.locator('.tile', { hasText: /^Hat/ }).first().click();
  await pg.locator('.card', { hasText: 'Simple beanie' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
// Put the board's top-left in view and define pixel readers in board coordinates (px inside the chart, margins excluded).
const setup = (pg, zoom = 8) => pg.evaluate(z => {
  cur.zoom = z; $('stage').scrollTo(0, 0); selPiece = null; draw();   // a one-piece board opens with its piece selected; these tests look at the unselected board
  window.rgbAt = (bx, by) => {   // board px -> canvas pixel
    const m = M(), c = cv, dpr = c.width / parseFloat(c.style.width), cr = c.getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect();
    const d = c.getContext('2d').getImageData(Math.round((m.l + bx - (cr.left - wr.left)) * dpr), Math.round((m.t + by - (cr.top - wr.top)) * dpr), 1, 1).data;
    return [d[0], d[1], d[2]];
  };
}, zoom);
const near = (c, want, tol = 12) => want.every((v, i) => Math.abs(c[i] - v) <= tol);
const SAGE = [0x8F, 0xA8, 0x8A];
const centre = (pg, q, r) => pg.evaluate(([q, r]) => rgbAt((q + .5) * cellW(cur), (r + .5) * cellH(cur)), [q, r]);

test('the board sits on a sage mat', async () => {
  const pg = await newPattern(); await setup(pg);
  assert.ok(near(await centre(pg, 2, 2), SAGE), 'mat cell is sage');
  const st = await centre(pg, 20, 20);
  assert.ok(!near(st, SAGE, 30), 'a stitch cell is not sage: ' + st);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('no-stitch inside a piece shows the mat', async () => {
  const pg = await beanie(); await setup(pg);
  const cell = await pg.evaluate(() => { const b = cur.pieces[0].box; for (let r = b.r; r < b.r + b.h; r++) for (let q = b.q; q < b.q + b.w; q++) if (cur.cells[r * cur.cols + q] === NS) return { q, r }; return null; });
  assert.ok(cell, 'the beanie has a no-stitch cell inside its box');
  assert.ok(near(await centre(pg, cell.q, cell.r), SAGE), 'it shows sage');
  await pg.ctx.close();
});

// x positions (board px) of the bright 10 cm lines along the top mat row
const majorCols = pg => pg.evaluate(() => {
  const out = [], W = cur.cols * cellW(cur), y = cellH(cur) * .5;
  for (let x = 0; x < W; x++) if (rgbAt(x, y)[0] > 175) out.push(x);
  return out;
});
test('mat lines follow the gauge', async () => {
  const pg = await newPattern(); await setup(pg, 8);
  await pg.evaluate(() => { cur.gsts = 20; draw(); });
  let xs = await majorCols(pg);
  assert.ok(xs.length >= 3, 'found 10 cm lines: ' + xs);
  assert.ok(Math.abs(xs[1] - xs[0] - 20 * 8) <= 1 && Math.abs(xs[2] - xs[1] - 20 * 8) <= 1, '20 sts/10 cm = 160 px apart: ' + xs);
  await pg.evaluate(() => { cur.gsts = 10; draw(); });
  xs = await majorCols(pg);
  assert.ok(Math.abs(xs[1] - xs[0] - 10 * 8) <= 1, '10 sts/10 cm = 80 px apart: ' + xs);
  await pg.ctx.close();
});

test('grid lines only on pieces', async () => {
  const pg = await newPattern(); await setup(pg, 8);
  const r = await pg.evaluate(() => {
    const minor = [0xDC, 0xCF, 0xBB], close = c => minor.every((v, i) => Math.abs(c[i] - v) <= 4), cw = cellW(cur), ch = cellH(cur), n = BOARD_MARGIN;
    let onMat = 0, onPiece = 0;
    for (let y = 0; y < n * ch - 2; y++) for (let x = 0; x < cur.cols * cw; x++) if (close(rgbAt(x, y))) onMat++;
    for (let y = n * ch + 2; y < (n + 10) * ch; y++) for (let x = n * cw + 2; x < (n + 20) * cw; x++) if (close(rgbAt(x, y))) onPiece++;
    return { onMat, onPiece };
  });
  assert.equal(r.onMat, 0);
  assert.ok(r.onPiece > 20, 'the piece has its grid: ' + r.onPiece);
  await pg.ctx.close();
});

test('print and export have no mat', async () => {
  const pg = await beanie();
  const r = await pg.evaluate(() => {
    const c = draw(true), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, k = c.width / (cur.cols * cellW(cur) + M().l + M().r);
    let sage = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x8F) < 6 && Math.abs(d[i + 1] - 0xA8) < 6 && Math.abs(d[i + 2] - 0x8A) < 6) sage++;
    const b = cur.pieces[0].box; let cell = null;
    for (let r = b.r; r < b.r + b.h && !cell; r++) for (let q = b.q; q < b.q + b.w; q++) if (cur.cells[r * cur.cols + q] === NS) { cell = { q, r }; break; }
    let marks = 0; const cw = cellW(cur), ch = cellH(cur), m = M();
    for (let y = Math.round((m.t + cell.r * ch + 1) * k); y < (m.t + (cell.r + 1) * ch - 1) * k; y++) for (let x = Math.round((m.l + cell.q * cw + 1) * k); x < (m.l + (cell.q + 1) * cw - 1) * k; x++) { const o = (y * c.width + x) * 4; if (d[o] < 240 || d[o + 1] < 240 || d[o + 2] < 240) marks++; }
    return { sage, marks };
  });
  assert.equal(r.sage, 0);
  assert.ok(r.marks > 0, 'NS is still hatched in the export');
  await pg.ctx.close();
});

test('numbers: cm on the margins, the selected piece counts its own rows', async () => {
  const pg = await newPattern(); await setup(pg, 8);
  const r = await pg.evaluate(() => {
    const calls = [], orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { calls.push([String(t), x, y]); return orig.apply(this, arguments); };
    const m = M(), ch = cellH(cur), cw = cellW(cur), b = cur.pieces[0].box;
    draw(); const plain = calls.splice(0);
    selPiece = cur.pieces[0].id; draw(); const sel = calls.splice(0);
    CanvasRenderingContext2D.prototype.fillText = orig; selPiece = null;
    return { plain, sel, rowY: m.t + (b.r + b.h - 1 + .5) * ch, colX: m.l + (b.q + b.w - 1 + .5) * cw, belowY: m.t + (b.r + b.h) * ch };
  });
  assert.ok(r.plain.some(c => c[0] === '10'), 'a cm number is drawn');
  assert.ok(!r.plain.some(c => c[0] === '1' && Math.abs(c[2] - r.rowY) < 1), 'no row 1 without a selection');
  assert.ok(r.sel.some(c => c[0] === '1' && Math.abs(c[2] - r.rowY) < 1), 'row 1 beside the bottom row');
  assert.ok(r.sel.some(c => c[0] === '1' && Math.abs(c[1] - r.colX) < 1 && c[2] > r.belowY), 'stitch 1 under the rightmost column');
  await pg.ctx.close();
});

test('a Shape stroke shows live, before the pointer is released', async () => {
  const pg = await newPattern(); await setup(pg);
  await pg.click('[data-tool=shape]');
  const a = await pg.evaluate(() => { const m = M(), r = $('cvWrap').getBoundingClientRect(); return { x: r.left + m.l + 2.5 * cellW(cur), y: r.top + m.t + 2.5 * cellH(cur), dx: cellW(cur) }; });
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(a.x + 2 * a.dx, a.y, { steps: 4 });   // no pointerup
  const st = await centre(pg, 4, 2);
  assert.ok(!near(st, SAGE, 30), 'the new stitch is drawn while dragging: ' + st);
  await pg.mouse.up();
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
