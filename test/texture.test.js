// The pictures wrapped onto the 3D piece: front and back, split into tiles a phone can handle.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles } = require('./helpers');

let server, pg;
before(async () => { server = await startServer(); pg = await openApp(); await openFiles(pg); await pg.click('#newPatBtn'); });
after(async () => { await pg.ctx.close(); await closeBrowser(); await server.close(); });

// colours are checked in the middle of a stitch's left leg, where the yarn shows its true colour
const near = (a, b, tol = 40) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;

test('back-double-mirrors-and-swaps', async () => {
  const res = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[3 * 10 + 2] = '#2B3A6B';
    const [t] = buildTextures(p, { side: 'back', knitType: 'double', ppr: 16 });
    const x = t.canvas.getContext('2d'), rowH = t.canvas.height / t.rows, out = [];
    for(let r = 0; r < 10; r++) for(let q = 0; q < 10; q++){ const d = x.getImageData(Math.floor((q + 0.27) * 16), Math.floor((r + 0.5) * rowH), 1, 1).data; out.push([q, r, [d[0], d[1], d[2]]]); }
    return { tiles: buildTextures(p, { side: 'back', knitType: 'double', ppr: 16 }).length, out };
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
    const [t] = buildTextures(p, { side: 'front', knitType: 'double', ppr: 16 }), rowH = t.canvas.height / t.rows;
    const d = t.canvas.getContext('2d').getImageData(Math.floor(2.27 * 16), Math.floor(3.5 * rowH), 1, 1).data; return [d[0], d[1], d[2]];
  });
  assert.ok(near(c, [43, 58, 107]), String(c));
});

test('back-single-mirrors-without-swapping', async () => {
  const c = await pg.evaluate(() => {
    const p = { cols: 10, rows: 10, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(100).fill('#F3EBDD') };
    p.cells[3 * 10 + 2] = '#2B3A6B';
    const [t] = buildTextures(p, { side: 'back', knitType: 'single', ppr: 16 }), rowH = t.canvas.height / t.rows, x = t.canvas.getContext('2d');
    const at = (q, r) => { const d = x.getImageData(Math.floor((q + 0.27) * 16), Math.floor((r + 0.5) * rowH), 1, 1).data; return [d[0], d[1], d[2]]; };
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

// ---------- the knit V: two plump legs meeting at the bottom, a thin soft shadow between ----------
const stitchProbe = (aspectGsts, aspectGrows, colour = '#F3EBDD') => pg.evaluate(({ gs, gr, colour }) => {
  const p = { cols: 3, rows: 3, gsts: gs, grows: gr, palette: [], yarns: {}, cells: new Array(9).fill(colour) };
  const [t] = buildTextures(p, { side: 'front', knitType: 'single', ppr: 32 });
  const w = 32, h = t.canvas.height / 3, x0 = w, y0 = h;     // the middle stitch
  const cx = t.canvas.getContext('2d'), L = (px, py) => { const d = cx.getImageData(Math.round(px), Math.round(py), 1, 1).data; return srgbToLab(d[0], d[1], d[2])[0]; };
  const row = fy => { const out = []; for(let i = 0; i < w; i++) out.push(L(x0 + i, y0 + fy * h)); return out; };
  const bx = t.bump && t.bump.getContext('2d'), B = (px, py) => bx ? bx.getImageData(Math.round(px), Math.round(py), 1, 1).data[0] : null;
  return { w, h, colourL: (() => { const c = colour.match(/\w\w/g).map(v => parseInt(v, 16)); return srgbToLab(c[0], c[1], c[2])[0]; })(),
    legL: (L(x0 + w * 0.265, y0 + h * 0.5) + L(x0 + w * 0.735, y0 + h * 0.5)) / 2,
    bottom: L(x0 + w / 2, y0 + h * 0.85), top: L(x0 + w / 2, y0 + h * 0.1),
    mid: row(0.5), r25: row(0.25), r75: row(0.75),
    bumpSize: t.bump ? [t.bump.width, t.bump.height] : null, size: [t.canvas.width, t.canvas.height],
    bumpLeg: B(x0 + w * 0.265, y0 + h * 0.5), bumpGroove: B(x0 + w / 2, y0 + h * 0.5) };
}, { gs: aspectGsts, gr: aspectGrows, colour });

test('v-meets-at-bottom', async () => {
  const s = await stitchProbe(20, 20);
  assert.ok(Math.abs(s.legL - s.colourL) < 8, `leg centres keep the yarn colour (${s.legL} vs ${s.colourL})`);
  assert.ok(Math.abs(s.bottom - s.legL) < 10, `legs meet at the bottom (${s.bottom} vs ${s.legL})`);
  assert.ok(s.top < s.legL - 10, `the V opens at the top (${s.top} vs ${s.legL})`);
});

test('centre-shadow-thin', async () => {
  const s = await stitchProbe(20, 20);
  const middle = s.mid.slice(Math.round(s.w * 0.3), Math.round(s.w * 0.7)), dark = middle.filter(l => l < s.legL - 15).length;
  assert.ok(Math.min(...middle) <= s.legL - 15, `a shadow line runs down the middle (darkest ${Math.min(...middle)} vs legs ${s.legL})`);
  assert.ok(dark <= s.w * 0.15, `and it is thin: ${dark} of ${s.w} px`);
});

test('v-follows-gauge', async () => {
  // lean = how far the left leg's middle moves toward the centre between 25% and 75% of the stitch height, as a share of the stitch width.
  // The V is drawn inside each stitch's own box, so a wide or a tall stitch stretches it: same share of the width, different angle.
  const lean = s => { const c = r => { let a = 0, n = 0; r.slice(0, s.w / 2).forEach((l, i) => { const k = Math.max(0, l - (s.legL - 12)); a += i * k; n += k; }); return a / n; }; return (c(s.r75) - c(s.r25)) / s.w; };
  const wide = await stitchProbe(10, 20), tall = await stitchProbe(30, 20);
  assert.ok(lean(wide) >= 0.08 && lean(tall) >= 0.08, `the left leg leans in toward the bottom (${lean(wide)}, ${lean(tall)})`);
  assert.ok(Math.abs(lean(wide) - lean(tall)) < 0.04, `the V stretches with the stitch box (${lean(wide)} vs ${lean(tall)})`);
  assert.notEqual(wide.h, tall.h);
});

test('bump-map-matches', async () => {
  const s = await stitchProbe(20, 20);
  assert.deepEqual(s.bumpSize, s.size);
  assert.ok(s.bumpLeg > s.bumpGroove + 30, `legs stand up from the groove in the bump map (${s.bumpLeg} vs ${s.bumpGroove})`);
});
