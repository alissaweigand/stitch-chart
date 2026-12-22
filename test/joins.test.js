// Joins on pieces knit in the round: where the chart's edges and no-stitch gaps close up.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, closeName } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function preset(tile, card) {
  const pg = await openApp({ skipHome: false });
  await pg.locator('.tile', { hasText: new RegExp('^' + tile) }).first().click();
  await pg.locator('.card', { hasText: card }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
// teal pixels along the piece's left edge, rows 22-30 of the piece (the hat's body, just under the crown)
const tealOnLeftEdge = pg => pg.evaluate(() => {
  $('stage').scrollTo(0, 0); draw();
  const c = cv, m = M(), cw = cellW(cur), ch = cellH(cur), b = cur.pieces[0].box, dpr = c.width / parseFloat(c.style.width || c.width);
  const x = c.getContext('2d'); let n = 0;
  const at = $('cvWrap').getBoundingClientRect(), cr = c.getBoundingClientRect(), ox = at.x - cr.x, oy = at.y - cr.y;   // the canvas covers the whole mat
  for (let y = m.t + (b.r + 22) * ch; y < m.t + (b.r + 31) * ch; y++) for (let dx = -1; dx <= 2; dx++) {
    const d = x.getImageData(Math.round((ox + m.l + b.q * cw + dx) * dpr), Math.round((oy + y) * dpr), 1, 1).data;
    if (d[1] - d[0] > 40) n++;
  }
  return n;
});

test('round pieces list their closing edges', async () => {
  const pg = await preset('Hat', 'Simple beanie');
  const r = await pg.evaluate(() => {
    // joinEdges works on a piece view exactly as it did on an old single chart: the view is the hat's own box
    const v = pieceView(cur, cur.pieces[0]), e = joinEdges(v), live = (q, r) => v.cells[r * v.cols + q] !== NS;
    return {
      allLive: e.every(j => live(j.q, j.r)),
      leftEveryRow: Array.from({ length: v.rows }, (_, r) => e.some(j => j.q === 0 && j.r === r && j.side === 'left')).every(Boolean),
      crownInner: e.some(j => j.r < 22 && (j.side === 'top' || (j.side === 'right' && j.q < v.cols - 1))),
      outsideKinds: e.every(j => ['left', 'right', 'top', 'bottom'].includes(j.side)),
    };
  });
  assert.deepEqual(r, { allLive: true, leftEveryRow: true, crownInner: true, outsideKinds: true });
  await pg.ctx.close();
  const flat = await preset('Scarf', 'Simple scarf');
  assert.deepEqual(await flat.evaluate(() => joinEdges(pieceView(cur, cur.pieces[0]))), []);
  await flat.ctx.close();
});

test('joins are drawn dashed on a round chart only', async () => {
  const pg = await preset('Hat', 'Simple beanie');
  assert.ok(await tealOnLeftEdge(pg) > 3, 'teal dashes along the hat chart edge');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
  const flat = await preset('Scarf', 'Simple scarf');
  assert.equal(await tealOnLeftEdge(flat), 0);
  await flat.ctx.close();
});

test('joins stay out of print and export', async () => {
  const pg = await preset('Hat', 'Simple beanie');
  const n = await pg.evaluate(() => {
    const c = draw(true), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] - d[i] > 40 && d[i + 2] < d[i + 1]) n++;
    return n;
  });
  assert.equal(n, 0);
  await pg.ctx.close();
});

test('joins follow each round piece on a board with a flat piece beside it', async () => {
  const pg = await preset('Hat', 'Simple beanie');
  const r = await pg.evaluate(() => {
    const hat = cur.pieces[0], I = pieceIsland(cur, hat), before = pieceView(cur, hat);
    // a flat rectangle to the right of the hat, with its own round flag off
    const rec = addPiece(cur, {name: 'Rect', kind: 'rectangle', round: false, cols: 10, rows: 10, cells: new Array(100).fill('')}); touch();
    const hv = pieceView(cur, hat), flat = pieceView(cur, rec);
    return { flatEdges: joinEdges(flat).length, hatEdges: joinEdges(hv).length, same: joinEdges(before).length === joinEdges(hv).length,
      flatRound: !!flat.round, I: !!I };
  });
  assert.equal(r.flatEdges, 0);
  assert.ok(r.hatEdges > 0 && r.same);
  assert.ok(await tealOnLeftEdge(pg) > 3, 'the hat still shows teal dashes');
  await pg.ctx.close();
});
