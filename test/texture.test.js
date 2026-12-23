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

// ---------- upright columns: the dark runs down between stitches, never across, and the V is only a hint ----------
const stitchProbe = (aspectGsts, aspectGrows, colour = '#F3EBDD') => pg.evaluate(({ gs, gr, colour }) => {
  const p = { cols: 3, rows: 3, gsts: gs, grows: gr, palette: [], yarns: {}, cells: new Array(9).fill(colour) };
  const [t] = buildTextures(p, { side: 'front', knitType: 'single', ppr: 32 });
  const w = 32, h = t.canvas.height / 3, x0 = w, y0 = h;     // the middle stitch
  const cx = t.canvas.getContext('2d'), L = (px, py) => { const d = cx.getImageData(Math.round(px), Math.round(py), 1, 1).data; return srgbToLab(d[0], d[1], d[2])[0]; };
  const bx = t.bump && t.bump.getContext('2d'), B = (px, py) => bx ? bx.getImageData(Math.round(px), Math.round(py), 1, 1).data[0] : null;
  const rows = []; for(let j = 0; j < h; j++) rows.push({ edge: (L(x0, y0 + j) + L(x0 + w - 1, y0 + j)) / 2, legs: (L(x0 + w * 0.27, y0 + j) + L(x0 + w * 0.73, y0 + j)) / 2 });
  return { rows, colourL: (() => { const c = colour.match(/\w\w/g).map(v => parseInt(v, 16)); return srgbToLab(c[0], c[1], c[2])[0]; })(),
    bumpSize: t.bump ? [t.bump.width, t.bump.height] : null, size: [t.canvas.width, t.canvas.height],
    bumpLeg: B(x0 + w * 0.27, y0 + h * 0.5), bumpEdge: B(x0, y0 + h * 0.5) };
}, { gs: aspectGsts, gr: aspectGrows, colour });

test('stitches join into upright columns', async () => {
  for(const [gs, gr] of [[20, 28], [10, 20], [30, 20]]){
    const s = await stitchProbe(gs, gr);
    s.rows.forEach((r, j) => assert.ok(r.edge < r.legs - 10, `${gs}x${gr} pixel row ${j}: the edge ${r.edge} is darker than the legs ${r.legs}`));
    const legs = s.rows.map(r => r.legs);
    assert.ok(Math.max(...legs) - Math.min(...legs) < 8, `the columns do not break between rows (${Math.min(...legs)}..${Math.max(...legs)})`);
    assert.ok(legs.reduce((a, v) => a + v, 0) / legs.length > s.colourL - 6, 'the legs keep the yarn colour');
  }
});

// the chart must look the colour it was drawn in: a plain tile averages what it did before the columns (measured on the V sprite)
test('a plain tile keeps its average colour', async () => {
  const before = { '#2B2D42': [43.2, 42.27, 57.61], '#F6F1EB': [213.19, 206.35, 198.99], '#C8102E': [174.77, 18.14, 40.83], '#F2C14E': [209.89, 166.14, 67.72], '#2E8B57': [45.74, 120.94, 75.21] };
  for(const [colour, want] of Object.entries(before)){
    const got = await pg.evaluate(col => {
      const p = { cols: 8, rows: 8, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(64).fill(col) };
      const [t] = buildTextures(p, { side: 'front', knitType: 'single', ppr: 16 });
      const d = t.canvas.getContext('2d').getImageData(0, 0, t.canvas.width, t.canvas.height).data, s = [0, 0, 0];
      for(let i = 0; i < d.length; i += 4) for(let c = 0; c < 3; c++) s[c] += d[i + c];
      return s.map(v => v / (d.length / 4));
    }, colour);
    got.forEach((v, c) => assert.ok(Math.abs(v - want[c]) <= 0.03 * want[c], `${colour} channel ${c}: ${v.toFixed(2)} vs ${want[c]}`));
  }
});

test('bump-map-matches', async () => {
  const s = await stitchProbe(20, 20);
  assert.deepEqual(s.bumpSize, s.size);
  assert.ok(s.bumpLeg > s.bumpEdge + 30, `legs stand up from the gap between columns in the bump map (${s.bumpLeg} vs ${s.bumpEdge})`);
});

// ---------- ribbing: shading only, only on pieces that say so ----------
test('rib shades only the marked bottom rows, and only for pieces marked with rib', async () => {
  const r = await pg.evaluate(() => {
    const p = { cols: 12, rows: 40, gsts: 20, grows: 28, palette: [], yarns: {}, cells: new Array(480).fill('#2E8B57') };
    const data = piece => { const v = Object.create(p); v.piece = piece; const [t] = buildTextures(v, { side: 'front', knitType: 'single', ppr: 16 }); return { d: t.canvas.getContext('2d').getImageData(0, 0, t.canvas.width, t.canvas.height).data, h: t.canvas.height, w: t.canvas.width }; };
    const plain = data({}), rib = data({ rib: 15 }), rowPx = plain.h / p.rows;
    let above = 0, below = 0;
    for(let i = 0; i < plain.d.length; i += 4){ if(plain.d[i] === rib.d[i] && plain.d[i + 1] === rib.d[i + 1]) continue; Math.floor(i / 4 / plain.w) < (p.rows - 15) * rowPx ? above++ : below++; }
    return { above, below };
  });
  assert.equal(r.above, 0, 'nothing changes above the rib');
  assert.ok(r.below > 1000, 'the rib rows are shaded ' + r.below);
});
