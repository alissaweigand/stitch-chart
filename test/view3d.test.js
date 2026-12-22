// The 3D view: opens, draws, flips, copes with huge and shaped pieces, and follows edits live.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, THREE_LOCAL, openFiles, closeName } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function app(opts = {}) {
  const pg = await openApp(opts);
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  return pg;
}
async function preset(pg, tile, card) {
  if(await pg.isHidden('#home')) await pg.click('#homeBtn');
  await pg.locator('.tile', { hasText: new RegExp('^' + tile) }).first().click(); await pg.locator('.card', { hasText: card }).click(); await closeName(pg); await pg.waitForTimeout(300);
}
const ready = pg => pg.waitForFunction(() => window.v3dDebug && v3dDebug.ready, null, { timeout: 8000 });
// share of the 3D canvas that isn't plain background
const coverage = pg => pg.evaluate(() => {
  const src = v3dDebug.canvas, c = document.createElement('canvas'); c.width = 160; c.height = 120; const x = c.getContext('2d'); x.drawImage(src, 0, 0, 160, 120);
  const d = x.getImageData(0, 0, 160, 120).data; let n = 0; for(let i = 0; i < d.length; i += 4) if(Math.abs(d[i] - 228) + Math.abs(d[i + 1] - 216) + Math.abs(d[i + 2] - 198) > 24) n++; return n / (160 * 120);
});
const hash = pg => pg.evaluate(() => { const s = v3dDebug.canvas.toDataURL(); let h = 0; for(let i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return h; });

test('3d-opens-and-draws', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  assert.ok(await coverage(pg) > 0.05);
  assert.equal(await pg.evaluate(() => cur.knitType || defaultKnitType(cur)), 'double');
  assert.ok(await pg.isVisible('#v3dAlong'), 'a long scarf gets the slider');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('3d-flip-changes-view', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  const a = await hash(pg); await pg.click('#v3dFlip'); await pg.waitForTimeout(700);
  assert.notEqual(await hash(pg), a);
  assert.ok(Math.abs(await pg.evaluate(() => v3dDebug.facing)) === 1);
  await pg.ctx.close();
});

test('three-big-and-shaped', async () => {
  const pg = await app();
  await openFiles(pg); await pg.click('#newPatBtn');
  const ms = await pg.evaluate(async () => { const rec = addPiece(cur, {name: 'Big', kind: 'rectangle', round: false, cols: 1000, rows: 5000, cells: new Array(1000 * 5000).fill('')}); const t = performance.now(); await open3D(pieceView(cur, rec)); return performance.now() - t; });
  assert.ok(ms < 3000, `opened in ${ms|0} ms`);
  assert.ok(await pg.evaluate(() => v3dDebug.tiles >= 2));
  await pg.click('#v3dClose');
  await preset(pg, 'Triangle scarf', 'Bordered shawl');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  // the chart's bottom corners are outside the triangle: no fabric there, the platform shows through
  const px = await pg.evaluate(() => {
    const c = document.createElement('canvas'); c.width = v3dDebug.canvas.width; c.height = v3dDebug.canvas.height; const x = c.getContext('2d'); x.drawImage(v3dDebug.canvas, 0, 0);
    const at = (wx, wy) => { const p = v3dDebug.project(wx, wy); return [...x.getImageData(Math.round(p.x), Math.round(p.y), 1, 1).data].slice(0, 3); };
    return { corner: at(-v3dDebug.W * 0.45, -v3dDebug.L * 0.45), beside: at(-v3dDebug.W * 0.6, -v3dDebug.L * 0.45), inside: at(0, v3dDebug.L * 0.3) };
  });
  const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  assert.ok(diff(px.corner, px.inside) > 40, `corner ${px.corner} looks like the fabric ${px.inside}`);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('3d-live-refresh', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Simple beanie');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  const a = await hash(pg);
  await pg.evaluate(() => { for(let r = 20; r < 50; r++) for(let q = 0; q < 96; q++) cur.cells[r * cur.cols + q] = '#C8102E'; touch(); });
  await pg.waitForTimeout(1000);
  assert.notEqual(await hash(pg), a);
  await pg.ctx.close();
});

test('the knit type switch is saved on the pattern', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Simple scarf');
  await pg.evaluate(() => show3D()); await ready(pg);
  assert.equal(await pg.evaluate(() => cur.knitType || defaultKnitType(cur)), 'single');
  await pg.click('#v3dDouble');
  assert.equal(await pg.evaluate(() => cur.knitType), 'double');
  assert.equal(await pg.getAttribute('#v3dDouble', 'aria-pressed'), 'true');
  await pg.ctx.close();
});

test('a device without 3D gets a clear message, not an endless wait', async () => {
  const pg = await app({ skipHome: false, init: { fn: () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(t, o){ return /webgl/.test(t) ? null : g.call(this, t, o); }; } } });
  await preset(pg, 'Scarf', 'Simple scarf');
  await pg.evaluate(() => show3D());
  await pg.waitForFunction(() => /can't show 3D/.test(document.getElementById('v3dWait').textContent), null, { timeout: 8000 });
  await pg.click('#v3dClose');
  assert.equal(await pg.evaluate(() => document.getElementById('pane3d').hidden), true);
  await pg.ctx.close();
});

test('a mid-size chart opens quickly and stays inside the pixel budget for both sides', async () => {
  const pg = await app();
  await openFiles(pg); await pg.click('#newPatBtn');
  const r = await pg.evaluate(async () => {
    addPiece(cur, {name: 'Big', kind: 'rectangle', round: false, cols: 500, rows: 3000, cells: Array.from({length: 500 * 3000}, (_, i) => i % 3 ? '' : '#2E4A8C')});
    const v = pieceView(cur, cur.pieces[cur.pieces.length - 1]);
    const t = performance.now(); await open3D(v);
    const ppr = v3dPpr(v), rowPx = Math.max(2, Math.round(ppr * aspect(v)));
    return { ms: performance.now() - t, px: 2 * v.cols * ppr * v.rows * rowPx };
  });
  assert.ok(r.ms < 3000, `opened in ${r.ms | 0} ms`);
  assert.ok(r.px <= 24e6, `both sides use ${r.px} pixels`);
  await pg.ctx.close();
});

test('piece-stands-on-platform', async () => {
  for (const [tile, card] of [['Scarf', 'Double-knit hearts'], ['Triangle scarf', 'Bordered shawl']]) {
    const pg = await app({ skipHome: false }); await preset(pg, tile, card);
    await pg.evaluate(() => show3D()); await ready(pg);
    const d = await pg.evaluate(() => ({ top: v3dDebug.platform && v3dDebug.platform.top, r: v3dDebug.platform && v3dDebug.platform.r, low: -v3dDebug.L / 2, W: v3dDebug.W, span: v3dDebug.span }));
    assert.ok(d.top !== undefined, `${tile}: no platform`);
    assert.ok(d.top <= d.low && d.low - d.top <= 1, `${tile}: platform top ${d.top} vs piece bottom ${d.low}`);
    assert.ok(d.r >= 0.6 * d.span && d.r >= 0.6 * d.W, `${tile}: platform radius ${d.r}`);
    await pg.ctx.close();
  }
});

async function flick(pg) {
  const b = await pg.evaluate(() => { const r = document.getElementById('v3dStage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
  await pg.mouse.move(b.x, b.y); await pg.mouse.down();
  for (let i = 1; i <= 4; i++) { await pg.mouse.move(b.x + i * 40, b.y); await pg.waitForTimeout(8); }
  await pg.mouse.up();
  return pg.evaluate(() => v3dDebug.yaw);
}

test('glide-after-release', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await pg.evaluate(() => show3D()); await ready(pg);
  const y0 = await flick(pg);
  await pg.waitForTimeout(150);
  assert.notEqual(await pg.evaluate(() => v3dDebug.yaw), y0, 'keeps turning after release');
  await pg.waitForTimeout(1500);
  const a = await pg.evaluate(() => v3dDebug.yaw); await pg.waitForTimeout(120);
  assert.equal(await pg.evaluate(() => v3dDebug.yaw), a, 'and comes to rest');
  await pg.ctx.close();
});

test('no-glide-reduced-motion', async () => {
  const pg = await app({ skipHome: false, reducedMotion: 'reduce' }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await pg.evaluate(() => show3D()); await ready(pg);
  const y0 = await flick(pg);
  await pg.waitForTimeout(150);
  assert.equal(await pg.evaluate(() => v3dDebug.yaw), y0);
  await pg.ctx.close();
});

// three.js arrives late, as on a slow connection
async function slowThree(pg, ms) {
  await pg.ctx.route(THREE_URL, async r => { await new Promise(res => setTimeout(res, ms)); r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await pg.evaluate(() => { window.builds = 0; const b = buildPiece; window.buildPiece = () => { window.builds++; b(); }; });
}

test('closing 3D while it loads builds nothing', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await slowThree(pg, 800);
  await pg.evaluate(() => show3D()); await pg.waitForTimeout(100); await pg.click('#v3dClose');
  await pg.waitForTimeout(1500);
  assert.equal(await pg.evaluate(() => window.builds), 0, 'no piece built after closing');
  assert.equal(await pg.evaluate(() => v3dDebug.ready), false);
  assert.ok(await pg.isHidden('#pane3d'));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('closing and reopening while 3D loads builds the piece once', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Double-knit hearts');
  await slowThree(pg, 800);
  await pg.evaluate(() => show3D()); await pg.waitForTimeout(100); await pg.click('#v3dClose');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => window.builds), 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the biggest charts with tall stitches stay inside the pixel budget', async () => {
  const pg = await app();
  await openFiles(pg); await pg.click('#newPatBtn');
  const r = await pg.evaluate(async () => {
    cur.gsts = 30; cur.grows = 10; const rec = addPiece(cur, {name: 'Big', kind: 'rectangle', round: false, cols: 1000, rows: 5000, cells: new Array(1000 * 5000).fill('')});   // stitches three times taller than wide
    let px = 0; const b = buildTextures;
    window.buildTextures = (p, o) => { const t = b(p, o); t.forEach(x => { px += x.canvas.width * x.canvas.height + (x.bump ? x.bump.width * x.bump.height : 0); }); return t; };
    await open3D(pieceView(cur, rec));
    return { px, ready: v3dDebug.ready };
  });
  assert.ok(r.ready, '3D opens');
  assert.ok(r.px <= 24e6, `both sides use ${r.px} pixels`);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a lost 3D context says so and comes back when restored', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Simple scarf');
  await pg.evaluate(() => show3D()); await ready(pg);
  await pg.evaluate(() => { window.loseExt = v3dDebug.canvas.getContext('webgl2').getExtension('WEBGL_lose_context'); loseExt.loseContext(); });
  await pg.waitForFunction(() => !document.getElementById('v3dWait').hidden, null, { timeout: 3000 });
  assert.match(await pg.textContent('#v3dWait'), /3D view stopped/);
  assert.equal(await pg.evaluate(() => v3dDebug.ready), false);
  await pg.evaluate(() => loseExt.restoreContext());
  await ready(pg); await pg.waitForTimeout(300);
  assert.ok(await pg.isHidden('#v3dWait'));
  assert.ok(await coverage(pg) > 0.02, 'the piece is drawn again');
  await pg.ctx.close();
});

test('a hat in 3D closes into a tube', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Simple beanie');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  const r = await pg.evaluate(() => {
    const v = pieceView(cur, cur.pieces[0]);   // the 3D view shows the piece's own rows, without the mat margin
    const live = r => { let n = 0; for (let q = 0; q < v.cols; q++) if (v.cells[r * v.cols + q] !== NS) n++; return n; };
    const want = r => live(r) * (10 / v.gsts) / (2 * Math.PI);
    let worst = 0; for (let r = 0; r < v.rows; r++) worst = Math.max(worst, Math.abs(v3dDebug.ringR[r] - want(r)));
    return { round: v3dDebug.round, castOn: v3dDebug.ringR[v.rows - 1], top: v3dDebug.ringR[0], worst };
  });
  assert.equal(r.round, true);
  assert.ok(Math.abs(r.castOn - 96 * 0.5 / (2 * Math.PI)) < 0.05, `cast-on radius ${r.castOn}`);
  assert.ok(r.worst < 0.01, 'each round is as wide as its stitches, so the gaps take no room');
  assert.ok(r.top < 0.3 * r.castOn, 'the crown closes in');
  const fits = await pg.evaluate(() => { const c = v3dDebug.canvas, a = v3dDebug.project(0, v3dDebug.L / 2), b = v3dDebug.project(0, -v3dDebug.L / 2); return a.y > 0 && b.y < c.height; });
  assert.ok(fits, 'the whole hat is in view, crown to brim');
  assert.ok(await coverage(pg) > 0.02);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('flat pieces stay flat in 3D', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Simple scarf');
  await pg.evaluate(() => show3D()); await ready(pg);
  assert.equal(await pg.evaluate(() => v3dDebug.round), false);
  assert.equal((await pg.textContent('#v3dFlip')).trim(), 'Flip over');
  await pg.ctx.close();
});

test('flip turns a round piece inside out', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Striped beanie');
  await pg.evaluate(() => show3D()); await ready(pg); await pg.waitForTimeout(300);
  assert.equal((await pg.textContent('#v3dFlip')).trim(), 'Turn inside out');
  const a = await hash(pg);
  await pg.click('#v3dFlip'); await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => v3dDebug.insideOut), true);
  assert.notEqual(await hash(pg), a);
  await pg.click('#v3dFlip'); await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => v3dDebug.insideOut), false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a tall round piece shows whole, without the along-the-length slider', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Mittens', 'Striped cuff mittens');
  await pg.evaluate(() => show3D()); await ready(pg);
  assert.equal(await pg.isVisible('#v3dAlong'), false);
  await pg.ctx.close();
});

test('3D shows the selected piece', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Simple beanie');
  await pg.evaluate(() => { addPiece(cur, {name: 'Rect', kind: 'rectangle', round: false, cols: 10, rows: 10, cells: new Array(100).fill('')}); touch(); selectPiece(null); });
  // two pieces, none selected: asks for a piece
  await pg.evaluate(() => show3D()); await pg.waitForTimeout(200);
  assert.match(await pg.textContent('#toast'), /Tap a piece first/);
  assert.ok(await pg.isHidden('#pane3d') || !(await pg.evaluate(() => v3dDebug.ready)));
  const ids = await pg.evaluate(() => cur.pieces.map(r => [r.id, !!r.round]));
  const rect = ids.find(i => !i[1])[0], hat = ids.find(i => i[1])[0];
  await pg.evaluate(id => selectPiece(id), rect);
  await pg.evaluate(() => show3D()); await ready(pg);
  assert.equal(await pg.evaluate(() => v3dDebug.round), false);
  await pg.evaluate(id => selectPiece(id), hat);
  await pg.click('#piece3d'); await pg.waitForFunction(() => v3dDebug.round === true, null, { timeout: 8000 }); await ready(pg);
  assert.equal(await pg.evaluate(() => v3.pieceId), hat);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('3D with one piece shows it, and a knit-mode piece is the one shown', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Simple beanie');
  await pg.evaluate(() => show3D()); await ready(pg);
  assert.equal(await pg.evaluate(() => v3dDebug.round), true);
  await pg.ctx.close();
});

test('the 3D knit type reaches the board and survives a refresh', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Scarf', 'Simple scarf');
  await pg.evaluate(() => show3D()); await ready(pg);
  await pg.click('#v3dDouble');
  assert.equal(await pg.evaluate(() => cur.knitType), 'double');
  await pg.evaluate(() => touch()); await pg.waitForTimeout(900);
  assert.equal(await pg.getAttribute('#v3dDouble', 'aria-pressed'), 'true');
  await pg.ctx.close();
});

test('3D follows edits on the board and closes when its piece is removed', async () => {
  const pg = await app({ skipHome: false }); await preset(pg, 'Hat', 'Simple beanie');
  await pg.evaluate(() => { addPiece(cur, {name: 'Rect', kind: 'rectangle', round: false, cols: 10, rows: 10, cells: new Array(100).fill('')}); touch(); });
  const hat = await pg.evaluate(() => cur.pieces.find(r => r.round).id);
  await pg.evaluate(id => selectPiece(id), hat);
  await pg.click('#piece3d'); await ready(pg); await pg.waitForTimeout(300);
  const a = await hash(pg);
  await pg.evaluate(id => { const v = pieceView(cur, cur.pieces.find(r => r.id === id)); for(let r = 20; r < 50; r++) for(let q = 0; q < v.cols; q++) cur.cells[(v.r0 + r) * cur.cols + v.q0 + q] = '#C8102E'; touch(); }, hat);
  await pg.waitForTimeout(1000);
  assert.notEqual(await hash(pg), a);
  await pg.evaluate(id => { removePiece(cur, cur.pieces.find(r => r.id === id)); touch(); }, hat);
  await pg.waitForTimeout(1000);
  assert.equal(await pg.evaluate(() => pane3dOn), false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
