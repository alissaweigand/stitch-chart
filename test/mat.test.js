// The board's look: sage mat with a cm grid, mat showing through no-stitch cells, grid lines on pieces only.
// Below that: the ruler round the mat, the mahogany, and one table that keeps its size from the design screen into
// 3D (docs/2026-12-22-graphics-round-4-design.md, 8 to 10).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, closeName } = require('./helpers');
const { studioPage, openEnd, DESK, PHONE } = require('./studio-helpers');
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
  cur.zoom = z; selPiece = null; centreBoard();   // a one-piece board opens with its piece selected; these tests look at the unselected board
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

test('numbers: cm on the mat’s ruler, not on the margins; the selected piece counts its own rows', async () => {
  const pg = await newPattern(); await setup(pg, 8);
  const r = await pg.evaluate(() => {
    const calls = [], orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { calls.push([String(t), x, y, this.canvas.id]); return orig.apply(this, arguments); };
    const m = M(), ch = cellH(cur), cw = cellW(cur), b = cur.pieces[0].box;
    matEdgeKey = ''; draw(); const plain = calls.splice(0);
    selPiece = cur.pieces[0].id; draw(); const sel = calls.splice(0);
    CanvasRenderingContext2D.prototype.fillText = orig; selPiece = null;
    return { plain, sel, rowY: m.t + (b.r + b.h - 1 + .5) * ch, colX: m.l + (b.q + b.w - 1 + .5) * cw, belowY: m.t + (b.r + b.h) * ch };
  });
  // the mat's cm are printed on its ruler (the separate #matFrame canvas), so the chart draws none of its own
  assert.ok(r.plain.some(c => c[0] === '10'), 'a cm number is drawn on the ruler');
  assert.ok(!r.plain.some(c => c[0] === '10' && c[3] === 'cv'), 'and none on the chart itself');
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

const SCARF = ['Scarf', 'Striped scarf'], HAT = ['Hat', 'Simple beanie'], SWEATER = ['Sweater', 'Whole sweater'];
const project = async (preset, viewport, opts) => { const pg = await studioPage({ viewport, preset, ...opts }); await pg.waitForTimeout(500); return pg; };
const shut = pg => pg.waitForFunction(() => !studio.open && document.getElementById('studio').hidden, null, { timeout: 30000 });
// the table's and the mat's boxes in cm, at point t of the move
const sizes = (pg, t) => pg.evaluate(t => {
  if (t != null) studioDebug.seek(t);
  studio.scene.updateMatrixWorld(true);
  const box = o => { const b = new studio.THREE.Box3().setFromObject(o, true); return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, w: b.max.x - b.min.x, d: b.max.z - b.min.z }; };
  return { table: box(studio.room.group.getObjectByName('table')), mat: box(studio.scene.getObjectByName('mat')) };
}, t);
const flat = o => Object.values(o.table).concat(Object.values(o.mat)).map(v => +v.toFixed(2));

test('the table and the mat keep one size and place through the whole move', async () => {
  for (const viewport of [DESK, PHONE]) {
    const pg = await project(SWEATER, viewport);
    await openEnd(pg);
    const first = flat(await sizes(pg, 0));
    for (const t of [0.1, 0.2, 0.35, 1]) assert.deepEqual(flat(await sizes(pg, t)), first, `t ${t} at ${viewport.width}`);
    await pg.ctx.close();
  }
});

test('every preset: table from 160 x 90 to 320 x 320, mat at most 260 cm wide, chairs clear of the table', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, PHONE]) {
    const pg = await openApp({ viewport, skipHome: false });
    await require('./studio-helpers').route(pg);
    const list = await pg.evaluate(() => PROJECTS.flatMap(p => p.presets.map((d, i) => [p.id, i])));
    assert.ok(list.length > 20);
    const bad = [];
    for (const [id, i] of list) {
      const name = await pg.evaluate(([id, i]) => { const p = PROJECTS.find(p => p.id === id); startPreset(p, p.presets[i]); return `${id}/${p.presets[i].name}`; }, [id, i]);
      await closeName(pg); await pg.waitForTimeout(150);
      const f = await pg.evaluate(() => { const f = matFit(); return { p: f.p, mat: f.mat.w / f.p, table: f.table, el: document.getElementById('stage').clientWidth }; });
      if (f.table.w > 320.5 || f.table.d > 320.5 || f.table.w < 159.5 || f.table.d < 89.5 || f.mat > 260.5 || Math.abs(f.el / f.p - f.mat) > 1) bad.push([name, f]);
    }
    assert.deepEqual(bad, [], `at ${viewport.width}`);
    await pg.ctx.close();
  }
});

for (const preset of [SCARF, HAT, SWEATER]) {
  test(`the chairs stand clear of the table (${preset[0]})`, async () => {
    const pg = await project(preset, { width: 1440, height: 900 });
    await openEnd(pg);
    const hit = await pg.evaluate(() => {
      const box = o => new studio.THREE.Box3().setFromObject(o, true);
      const table = box(studio.room.group.getObjectByName('table'));
      return ['armchair-left', 'armchair-right'].map(n => studio.scene.getObjectByName(n)).filter(o => o && box(o).intersectsBox(table)).map(o => o.name);
    });
    assert.deepEqual(hit, []);
    await pg.ctx.close();
  });
}

test('a scarf on a wide screen: the mat stops at 260 cm, with wood at its sides', async () => {
  const pg = await project(SCARF, { width: 1440, height: 900 });
  const r = await pg.evaluate(() => { const f = matFit(), s = document.getElementById('stage'); return { cm: s.clientWidth / f.p, px: s.clientWidth, side: parseFloat(getComputedStyle(s).borderLeftWidth) }; });
  assert.ok(Math.abs(r.cm - 260) <= 1, JSON.stringify(r));
  assert.ok(r.side > 100, JSON.stringify(r));
  // and a sweater opened after it gets the whole width back, at the zoom that fits it
  await pg.evaluate(() => { const p = PROJECTS.find(p => p.id === 'sweater'); startPreset(p, p.presets.find(d => d.set)); });
  await closeName(pg); await pg.waitForTimeout(400);
  const s = await pg.evaluate(() => ({ zoom: cur.zoom, fit: Math.floor(fitZoom(cur) * 10) / 10, w: document.getElementById('stage').clientWidth }));
  assert.ok(Math.abs(s.zoom - s.fit) < 0.05 && s.w > 1300, JSON.stringify(s));
  await pg.ctx.close();
});

// white tick pixels of the frame canvas, in mat px along the top band, and where the board's cm lines are
const ruler = pg => pg.evaluate(() => {
  const c = document.getElementById('matFrame'), x = c.getContext('2d'), r = c.getBoundingClientRect(), s = document.getElementById('stage'), sr = s.getBoundingClientRect();
  const mx = sr.left + s.clientLeft, my = sr.top + s.clientTop, k = c.width / r.width;
  const w = document.getElementById('cvWrap').getBoundingClientRect(), m = M(), band = matBand(), sx = cur.gsts / 10 * cellW(cur);
  const origin = w.left + m.l - mx;
  // just inside the printed line, where only ticks are
  const row = x.getImageData(Math.round((mx - r.left) * k), Math.round((my - r.top + band - 2.5) * k), Math.round(s.clientWidth * k), 1).data;
  const light = i => row[i * 4] + row[i * 4 + 1] + row[i * 4 + 2] > 500;
  const tens = [];
  for (let n = Math.ceil((band + 8 - origin) / (10 * sx)); origin + n * 10 * sx < s.clientWidth - band - 8; n++) {
    const at = Math.round((origin + n * 10 * sx) * k);
    tens.push([-2, -1, 0, 1, 2].some(d => light(at + d)));
  }
  return { box: [r.left, r.top, r.width, r.height].map(Math.round), tens, origin };
});

test('the ruler stays at the mat’s edge and reads the chart’s centimetres while the board scrolls and zooms', async () => {
  const pg = await project(SWEATER, { width: 1440, height: 900 });
  const a = await ruler(pg);
  assert.ok(a.tens.length > 10 && a.tens.every(Boolean), JSON.stringify(a));
  await pg.evaluate(() => { zoomChartAt(1.8, 700, 400); document.getElementById('stage').scrollLeft += 137; draw(); });
  await pg.waitForTimeout(100);
  const b = await ruler(pg);
  assert.deepEqual(b.box, a.box);
  assert.notEqual(Math.round(b.origin), Math.round(a.origin));
  assert.ok(b.tens.length > 5 && b.tens.every(Boolean), JSON.stringify(b));
  assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById('matFrame')).pointerEvents), 'none');
  await pg.ctx.close();
});

const view = pg => pg.evaluate(() => { const v = viewPos(); return [cur.zoom, Math.round(v.x), Math.round(v.y)]; });
for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`zoomed in, 3D shows the fitted table and gives the zoom and scroll back (${reducedMotion})`, async () => {
    const pg = await project(SWEATER, { width: 1440, height: 900 }, { reducedMotion });
    await openEnd(pg);
    const fitted = flat(await sizes(pg, 0)), fit = await view(pg);
    await pg.evaluate(() => closeStudio()); await shut(pg); await pg.waitForTimeout(500);
    await pg.evaluate(() => { cur.zoom = 17; draw(); const s = document.getElementById('stage'); s.scrollLeft = 230; s.scrollTop = 110; draw(); });
    await pg.waitForTimeout(100);
    const hers = await view(pg);
    const steps = await pg.evaluate(() => new Promise(res => {
      const zooms = new Set(); (function tick() { zooms.add(cur.zoom); if (studio.open) return res(zooms.size); requestAnimationFrame(tick); })(); openStudio();
    }));
    assert.ok(reducedMotion === 'reduce' ? steps <= 2 : steps > 4, 'zoom steps on the way: ' + steps);
    await pg.waitForFunction(() => studioDebug.t >= 0.999, null, { timeout: 30000 });
    (await view(pg)).forEach((v, i) => assert.ok(Math.abs(v - fit[i]) <= 1, `fitted ${i}: ${v} ${fit[i]}`));   // scroll rounds to a px
    flat(await sizes(pg, 0)).forEach((v, i) => assert.ok(Math.abs(v - fitted[i]) <= 0.3, `cm ${i}: ${v} ${fitted[i]}`));   // within the px the scroll rounds to
    await pg.evaluate(() => closeStudio()); await shut(pg); await pg.waitForTimeout(500);
    assert.deepEqual(await view(pg), hers);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

// average colour difference (out of 255) of patches between two screenshots
const diff = (pg, a, b, spots) => pg.evaluate(async ([a, b, spots]) => {
  const read = async b64 => { const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const g = new OffscreenCanvas(img.width, img.height).getContext('2d'); g.drawImage(img, 0, 0); return g; };
  const A = await read(a), B = await read(b), out = {};
  for (const [k, [x, y, w, h]] of Object.entries(spots)) {
    const p = A.getImageData(x, y, w, h).data, q = B.getImageData(x, y, w, h).data; let n = 0;
    for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) n += Math.abs(p[i + c] - q[i + c]);
    out[k] = +(n / (p.length / 4 * 3)).toFixed(1);
  }
  return out;
}, [a.toString('base64'), b.toString('base64'), spots]);
// the mat's four edges, and the wood above it
const edges = pg => pg.evaluate(() => {
  const s = document.getElementById('stage'), r = s.getBoundingClientRect(), x = Math.round(r.left + s.clientLeft), y = Math.round(r.top + s.clientTop), w = s.clientWidth, h = s.clientHeight;
  const bar = Math.round(document.getElementById('bottomBar').getBoundingClientRect().top);
  return { top: [x + 40, y + 2, 120, 16], left: [x + 2, y + 60, 16, 120], right: [x + w - 18, y + 8, 16, 100], bottom: [x + 1, y + h - 18, 10, 16], wood: innerWidth < 600 ? [150, 2, 40, 6] : [220, 4, 120, 40] };
});

test('the first 3D picture is the design screen at the mat’s edges and in the wood', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, PHONE, { width: 844, height: 390 }]) {
    const pg = await project(SWEATER, viewport);
    await pg.waitForTimeout(2600);
    const spots = await edges(pg);
    const shot = await pg.screenshot();
    await openEnd(pg); await pg.evaluate(() => studioDebug.seek(0));
    const d = await diff(pg, shot, await pg.screenshot(), spots);
    console.log('diff', viewport.width, JSON.stringify(d));
    assert.ok(Object.values(d).every(v => v <= 12), JSON.stringify(d));
    await pg.ctx.close();
  }
});

test('the mat does not break into stripes part way through the move on a phone', async () => {
  const pg = await project(SWEATER, PHONE);
  await openEnd(pg);
  const r = await pg.evaluate(() => {
    const at = t => {
      studioDebug.seek(t);
      const src = studioDebug.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
      // a patch of bare mat below the board
      const mat = studio.scene.getObjectByName('mat'), pos = mat.geometry.attributes.position, T = studio.THREE;
      const v = new T.Vector3(0, pos.getY(0), pos.getZ(3) - 14).project(studio.camera);
      const d = g.getImageData(Math.round((v.x + 1) / 2 * c.width) - 12, Math.round((1 - v.y) / 2 * c.height) - 6, 24, 12).data, green = [];
      for (let i = 0; i < d.length; i += 4) green.push(d[i + 1] - d[i]);
      return green.filter(x => x > 8).length / green.length;
    };
    return [at(0), at(0.1)];
  });
  assert.ok(r[0] > 0.9 && r[1] > 0.9, 'share of the patch that is mat green: ' + r);
  await pg.ctx.close();
});

test('without the wood picture the table is a drawn wood, with no error', async () => {
  const pg = await openApp({ viewport: { width: 1440, height: 900 }, skipHome: false, init: { fn: () => {}, arg: null } });
  await pg.ctx.route('**/wood/**', r => r.abort());
  await require('./studio-helpers').route(pg);
  await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700);
  await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
  await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await closeName(pg); await pg.waitForTimeout(600);
  const colour = () => pg.evaluate(() => { const c = document.getElementById('tableWood'), d = c.getContext('2d').getImageData(0, 0, c.width, 40).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return [r / d.length * 4, b / d.length * 4]; });
  const [red, blue] = await colour();
  assert.ok(red > 25 && red > blue * 1.4, `drawn wood: ${red} ${blue}`);
  await openEnd(pg);
  assert.equal(await pg.evaluate(() => { let n = 0; studio.room.group.getObjectByName('table').traverse(o => { if (o.material && o.material.map && o.material.name === 'tableTop') n++; }); return n; }), 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the wood and the mat are on the design screen only, not in the exported picture', async () => {
  const pg = await project(SWEATER, { width: 1440, height: 900 });
  const r = await pg.evaluate(() => ({ px: [...draw(true).getContext('2d').getImageData(0, 0, 1, 1).data].slice(0, 3), wood: !!document.getElementById('tableWood') }));
  assert.deepEqual(r, { px: [255, 255, 255], wood: true });
  await pg.evaluate(() => showHome());
  await pg.ctx.close();
});

test('3D opened while knitting leaves the knitting view as it was', async () => {
  const pg = await project(HAT, { width: 1440, height: 900 });
  await pg.click('#knitBtn'); await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(500);
  const before = await view(pg);
  await openEnd(pg);
  await pg.evaluate(() => closeStudio()); await shut(pg); await pg.waitForTimeout(500);
  assert.deepEqual(await view(pg), before);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// the board px under a screen point: what she was looking at
const under = (pg, x, y) => pg.evaluate(([x, y]) => {
  const w = $('cvWrap').getBoundingClientRect(), m = M();
  return [(x - w.left - m.l) / cellW(cur), (y - w.top - m.t) / cellH(cur)];
}, [x, y]);

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`dragged and zoomed in, 3D and back leaves the same stitch under the same point (${reducedMotion})`, async () => {
    const pg = await studioPage({ viewport: DESK, reducedMotion });
    await pg.waitForTimeout(700);
    // zoomed in, then dragged well past the board's left and top, where only the margins let the view go
    await pg.evaluate(() => { cur.zoom = 12; syncControls(); centreBoard(); const b = piecesBox(cur); placeView(M().l + b.q0 * cellW(cur) - 300, M().t + b.r0 * cellH(cur) - 250); draw(); });
    await pg.waitForTimeout(700);
    const before = await under(pg, 640, 400), zoom = await pg.evaluate(() => cur.zoom);
    await openEnd(pg);
    await pg.evaluate(() => closeStudio()); await shut(pg); await pg.waitForTimeout(700);
    assert.equal(await pg.evaluate(() => cur.zoom), zoom);
    const after = await under(pg, 640, 400);
    before.forEach((v, i) => assert.ok(Math.abs(v - after[i]) <= 0.15, `stitch ${before} became ${after}`));
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

// a patch of the screen: mean brightness and how much it varies
const patch = (pg, png, [x, y, w, h]) => pg.evaluate(async ([b, x, y, w, h]) => {
  const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(im, x, y, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, l = []; for (let i = 0; i < d.length; i += 4) l.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]);
  const mean = l.reduce((a, b) => a + b) / l.length;
  return { mean, spread: Math.sqrt(l.reduce((a, v) => a + (v - mean) ** 2, 0) / l.length) };
}, [png.toString('base64'), x, y, w, h]);

test('past the table’s edge lies the room’s floor, quiet, with the table’s shadow on it', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    const pg = await project(SCARF, viewport);
    await pg.waitForTimeout(2600);
    const t = await pg.evaluate(() => { const r = document.getElementById('tableWood').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right) }; });
    assert.ok(t.left > 60, 'the screen is wider than the table: ' + t.left);
    const shot = await pg.screenshot();
    const h = viewport.height, far = [4, 120, Math.min(60, t.left - 40), 260], nearEdge = [t.left - 8, 120, 6, 260];
    const floor = await patch(pg, shot, far), shadow = await patch(pg, shot, nearEdge);
    assert.ok(floor.spread > 1.5, `not flat: ${JSON.stringify(floor)}`);
    assert.ok(floor.mean > 8 && floor.mean < 45 && floor.spread < 14, `quiet: ${JSON.stringify(floor)}`);
    assert.ok(shadow.mean < floor.mean * 0.8, `shadow at the edge: ${shadow.mean} by ${floor.mean}`);
    // and behind both tabs: nothing bright
    for (const x of [0, viewport.width - 46]) { const tab = await patch(pg, shot, [x, h / 2 + 70, 46, 60]); assert.ok(tab.mean < 60, `behind a tab: ${tab.mean}`); }
    await openEnd(pg); await pg.evaluate(() => studioDebug.seek(0));
    const d = await diff(pg, shot, await pg.screenshot(), { left: far, edge: nearEdge, right: [viewport.width - 64, 120, 60, 260] });
    assert.ok(Object.values(d).every(v => v <= 6), 'no jump into 3D: ' + JSON.stringify(d));
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  }
});

test('the ruler counts both ways from 0 on all four sides', async () => {
  const pg = await project(SCARF, { width: 1440, height: 900 });
  const r = await pg.evaluate(() => {
    const calls = [], proto = CanvasRenderingContext2D.prototype, orig = proto.fillText;
    proto.fillText = function (t, x, y) { const m = this.getTransform(); calls.push({ t: String(t), x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f, id: this.canvas.id }); return orig.apply(this, arguments); };
    matEdgeKey = ''; draw(); proto.fillText = orig;
    const c = calls.filter(c => c.id === 'matFrame' && /^-?\d+$/.test(c.t));
    const side = (fixed, along) => { const edge = Math.min(...c.map(k => k[fixed])), far = Math.max(...c.map(k => k[fixed])); return [edge, far].map(v => c.filter(k => Math.abs(k[fixed] - v) < 2).sort((a, b) => a[along] - b[along]).map(k => +k.t)); };
    return { signed: c.some(k => k.t.startsWith('-')), rows: side('y', 'x'), cols: side('x', 'y') };
  });
  assert.ok(!r.signed, 'no minus signs');
  for (const [name, list] of [['top', r.rows[0]], ['bottom', r.rows[1]], ['left', r.cols[0]], ['right', r.cols[1]]]) {
    const zero = list.indexOf(0);
    assert.ok(zero >= 0, `${name} has a 0: ${list}`);
    list.forEach((v, i) => assert.equal(v, Math.abs(i - zero) * (list[zero + 1] || list[zero - 1]), `${name}: ${list}`));
  }
  assert.ok(r.rows[0].indexOf(0) >= 3, 'numbers to the left of the scarf: ' + r.rows[0]);
  await pg.ctx.close();
});
