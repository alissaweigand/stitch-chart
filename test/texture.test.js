// The pictures wrapped onto the 3D piece: front and back, split into tiles a phone can handle.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');

let server, pg;
before(async () => { server = await startServer(); pg = await openApp(); await pg.click('#newPatBtn'); });
after(async () => { await pg.ctx.close(); await closeBrowser(); await server.close(); });

const near = (a, b, tol = 40) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;

test('back-double-mirrors-and-swaps', async () => {
  const res = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[3 * 10 + 2] = '#2B3A6B';
    const [t] = buildTextures(p, { side: 'back', knitType: 'double', ppr: 8 });
    const x = t.canvas.getContext('2d'), rowH = t.canvas.height / t.rows, out = [];
    for(let r = 0; r < 10; r++) for(let q = 0; q < 10; q++){ const d = x.getImageData(Math.floor((q + 0.5) * 8), Math.floor((r + 0.5) * rowH), 1, 1).data; out.push([q, r, [d[0], d[1], d[2]]]); }
    return { tiles: buildTextures(p, { side: 'back', knitType: 'double', ppr: 8 }).length, out };
  });
  assert.equal(res.tiles, 1);
  for(const [q, r, c] of res.out){
    const want = (q === 7 && r === 3) ? [243, 235, 221] : [43, 58, 107];
    assert.ok(near(c, want), `stitch ${q},${r} is ${c}, want ${want}`);
  }
});

test('front keeps the chart as drawn', async () => {
  const c = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[3 * 10 + 2] = '#2B3A6B';
    const [t] = buildTextures(p, { side: 'front', knitType: 'double', ppr: 8 }), rowH = t.canvas.height / t.rows;
    const d = t.canvas.getContext('2d').getImageData(Math.floor(2.5 * 8), Math.floor(3.5 * rowH), 1, 1).data; return [d[0], d[1], d[2]];
  });
  assert.ok(near(c, [43, 58, 107]), String(c));
});

test('back-single-mirrors-without-swapping', async () => {
  const c = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[3 * 10 + 2] = '#2B3A6B';
    const [t] = buildTextures(p, { side: 'back', knitType: 'single', ppr: 8 }), rowH = t.canvas.height / t.rows, x = t.canvas.getContext('2d');
    const at = (q, r) => { const d = x.getImageData(Math.floor((q + 0.5) * 8), Math.floor((r + 0.5) * rowH), 1, 1).data; return [d[0], d[1], d[2]]; };
    return { mirrored: at(7, 3), other: at(2, 3) };
  });
  assert.ok(near(c.mirrored, [43, 58, 107]), String(c.mirrored));
  assert.ok(near(c.other, [243, 235, 221]), String(c.other));
});

test('tiles-under-4096', async () => {
  const r = await pg.evaluate(() => {
    const p = { cols: 80, rows: 3000, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(240000).fill('#F3EBDD') };
    const ts = buildTextures(p, { side: 'front', knitType: 'single', ppr: 8 });
    return { maxH: Math.max(...ts.map(t => t.canvas.height)), maxW: Math.max(...ts.map(t => t.canvas.width)), rows: ts.reduce((s, t) => s + t.rows, 0), starts: ts.map(t => t.row0) };
  });
  assert.ok(r.maxH <= 4096 && r.maxW <= 4096, JSON.stringify(r));
  assert.equal(r.rows, 3000);
  assert.equal(r.starts[0], 0);
});

test('wide charts shrink stitches to fit', async () => {
  const r = await pg.evaluate(() => {
    const p = { cols: 1000, rows: 40, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(40000).fill('#F3EBDD') };
    const ts = buildTextures(p, { side: 'front', knitType: 'single', ppr: 8 }); return { w: ts[0].canvas.width };
  });
  assert.ok(r.w <= 4096 && r.w >= 3000, String(r.w));
});

test('nostitch-transparent', async () => {
  const a = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[0] = NS;
    const [t] = buildTextures(p, { side: 'front', knitType: 'single', ppr: 8 }), rowH = t.canvas.height / t.rows;
    return t.canvas.getContext('2d').getImageData(4, Math.floor(rowH / 2), 1, 1).data[3];
  });
  assert.equal(a, 0);
});
