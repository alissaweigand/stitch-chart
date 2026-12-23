// The move between the design screen and the 3D room: it starts exactly where the mat is, with no loading screen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL, closeName, cellPoint } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 }, SIDEWAYS = { width: 844, height: 390 };
const serveThree = r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } });
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// opts.warm turns building ahead back on (openApp turns it off); opts.three replaces the three.js route
async function project(type = 'Sweater', preset = 'Whole sweater', opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, opts.three || serveThree);
  if (opts.warm) await pg.evaluate(() => localStorage.setItem('stitchchart:warm', 'on'));
  await choose(pg, type, preset);
  return pg;
}
async function choose(pg, type, preset) {
  await pg.locator('.tile', { hasText: new RegExp('^' + type) }).first().click();
  await pg.locator('.card', { hasText: preset }).first().click(); await closeName(pg); await pg.waitForTimeout(300);
}
const atEnd = pg => pg.waitForFunction(() => window.studioDebug.t >= 0.999, null, { timeout: 30000 });
async function open3d(pg) { await pg.evaluate(() => { openStudio(); }); await atEnd(pg); }
const seek = (pg, p) => pg.evaluate(p => studioDebug.seek(p), p);

// how far (px) the 3D mat's corners are from #stage's inner box, and a piece's own corner from the same spot on the chart
const offBy = pg => pg.evaluate(() => {
  const c = studio.camera, view = document.getElementById('studioStage').getBoundingClientRect();
  c.updateMatrixWorld(true); studio.scene.updateMatrixWorld(true);
  const screen = v => { v.project(c); return [view.left + (v.x + 1) / 2 * view.width, view.top + (1 - v.y) / 2 * view.height]; };
  const V = studio.THREE.Vector3;
  const mat = studio.scene.getObjectByName('mat'), pos = mat.geometry.attributes.position;
  const corners = [0, 1, 2, 3].map(i => screen(new V().fromBufferAttribute(pos, i).applyMatrix4(mat.matrixWorld)));
  const st = document.getElementById('stage'), r = st.getBoundingClientRect(), x = r.left + st.clientLeft, y = r.top + st.clientTop;
  const box = [[x, y], [x + st.clientWidth, y], [x, y + st.clientHeight], [x + st.clientWidth, y + st.clientHeight]];
  const matOff = Math.max(...corners.map((p, i) => Math.max(Math.abs(p[0] - box[i][0]), Math.abs(p[1] - box[i][1]))));
  // the first vertex of the first piece's cloth: which stitch corner it is, and where the chart draws that corner
  const b = cur.board || cur, mesh = studio.assembly.pieces[0].mesh.children[0], a = mesh.geometry.attributes.position;
  let best = 0; for (let i = 1; i < a.count; i++) if (a.getX(i) + a.getZ(i) < a.getX(best) + a.getZ(best)) best = i;
  const w = new V().fromBufferAttribute(a, best).applyMatrix4(mesh.matrixWorld);
  const q = w.x / (10 / b.gsts) + b.cols / 2, rr = w.z / (10 / b.grows) + b.rows / 2;
  const wr = document.getElementById('cvWrap').getBoundingClientRect(), m = M(), got = screen(w);
  const pieceOff = Math.max(Math.abs(got[0] - (wr.left + m.l + q * cellW(cur))), Math.abs(got[1] - (wr.top + m.t + rr * cellH(cur))));
  return { matOff, pieceOff, onStitch: Math.abs(q - Math.round(q)) + Math.abs(rr - Math.round(rr)) };
});

for (const [name, viewport] of [['desktop', DESK], ['phone', PHONE], ['sideways', SIDEWAYS]]) {
  for (const [type, preset] of [['Sweater', 'Whole sweater'], ['Scarf', '']]) {
    test(`at the start the mat and pieces are where the chart was (${name}, ${type})`, async () => {
      const pg = await project(type, preset, { viewport });
      await open3d(pg); await seek(pg, 0);
      const r = await offBy(pg);
      assert.ok(r.onStitch < 0.02, 'not a stitch corner: ' + r.onStitch);
      assert.ok(r.matOff <= 2, 'mat corners off by ' + r.matOff);
      assert.ok(r.pieceOff <= 2, 'piece off by ' + r.pieceOff);
      assert.deepEqual(pg.errors, []);
      await pg.ctx.close();
    });
  }
}

test('zoomed in and scrolled, the piece still starts where it was', async () => {
  const pg = await project('Sweater', 'Whole sweater', { viewport: DESK });
  await pg.evaluate(() => { cur.zoom = 17; draw(); const s = document.getElementById('stage'); s.scrollLeft = 230; s.scrollTop = 110; draw(); });
  await pg.waitForTimeout(100);
  await open3d(pg); await seek(pg, 0);
  const r = await offBy(pg);
  assert.ok(r.pieceOff <= 2, 'piece off by ' + r.pieceOff);
  await pg.ctx.close();
});

test('nothing but table and mat shows round the edges at the start', async () => {
  for (const viewport of [DESK, PHONE]) {
    const pg = await project('Sweater', 'Whole sweater', { viewport });
    await open3d(pg);
    const bare = await pg.evaluate(() => {
      studioDebug.seek(0);
      // paint the background and everything in the room magenta, then look along the screen's edges
      const M = new studio.THREE.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false, side: studio.THREE.DoubleSide }), was = [];
      studio.scene.background = new studio.THREE.Color(0xff00ff);
      const table = studio.room.group.getObjectByName('table');
      studio.room.group.traverse(o => { let p = o; while (p && p !== table) p = p.parent; if (o.isMesh && !p) { was.push([o, o.material]); o.material = M; } });
      studioDebug.seek(0);
      const src = studioDebug.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const g = c.getContext('2d'); g.drawImage(src, 0, 0);
      let bare = 0;
      for (let i = 0; i <= 20; i++) for (const [x, y] of [[i / 20, 0], [i / 20, 1], [0, i / 20], [1, i / 20]]) {
        const p = g.getImageData(Math.min(c.width - 1, Math.round(x * c.width)), Math.min(c.height - 1, Math.round(y * c.height)), 1, 1).data;
        if (p[0] > 60 && p[2] > p[1] * 1.6 && p[0] > p[1] * 1.6) bare++;
      }
      return bare;
    });
    assert.equal(bare, 0);
    await pg.ctx.close();
  }
});

/* ---------- built ahead, kept, no loading screen ---------- */
const warm = pg => pg.waitForFunction(() => studioDebug.warm, null, { timeout: 40000 });
const shut = pg => pg.waitForFunction(() => document.getElementById('studio').hidden && !studio.open, null, { timeout: 30000 });
const slowThree = async r => { await new Promise(ok => setTimeout(ok, 1500)); await serveThree(r); };
// from now on, note any visible text that says Loading
const watchLoading = pg => pg.evaluate(() => {
  window.__loading = [];
  const look = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) if (/loading/i.test(n.data) && !n.parentElement.closest('script') && n.parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true })) __loading.push(n.data);
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  (function tick() { look(); requestAnimationFrame(tick); })();
});

for (const [name, opts] of [['built ahead', { warm: true }], ['pressed early', { three: slowThree }]]) {
  test(`no loading screen on the way in or out (${name})`, async () => {
    const pg = await project('Sweater', 'Whole sweater', opts);
    if (opts.warm) await warm(pg);
    await watchLoading(pg);
    await pg.click('#view3dBtn'); await atEnd(pg);
    await pg.click('#studioBack'); await shut(pg);
    assert.deepEqual(await pg.evaluate(() => __loading), []);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

test('pressed early, the chart stays and the button is busy', async () => {
  const pg = await project('Sweater', 'Whole sweater', { three: slowThree });
  await pg.click('#view3dBtn');
  await pg.waitForTimeout(300);
  assert.equal(await pg.isVisible('#cv'), true);
  assert.equal(await pg.isVisible('#studio'), false);
  assert.equal(await pg.getAttribute('#view3dBtn', 'aria-busy'), 'true');
  await atEnd(pg);
  assert.equal(await pg.getAttribute('#view3dBtn', 'aria-busy'), null);
  assert.equal(await pg.evaluate(() => document.body.classList.contains('to-studio')), true);
  await pg.click('#studioBack'); await shut(pg);
  assert.equal(await pg.evaluate(() => document.body.classList.contains('to-studio')), false);
  await pg.ctx.close();
});

test('built ahead: nothing is drawn while hidden, and every open reuses the room', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true });
  await warm(pg);
  assert.equal(await pg.isVisible('#studio'), false);
  const draws = await pg.evaluate(async () => {
    let n = 0; const was = studioDraw; window.studioDraw = () => { n++; was(); };
    await new Promise(r => setTimeout(r, 1000)); window.studioDraw = was; return n;
  });
  assert.equal(draws, 0);
  const first = await pg.evaluate(() => new Promise(res => {
    const was = studioDraw, t0 = performance.now();
    window.studioDraw = () => { was(); window.studioDraw = was; res(performance.now() - t0); };
    window.__kept = [studio.renderer, studio.room];
    document.getElementById('view3dBtn').click();
  }));
  assert.ok(first < 500, 'first frame after ' + first + ' ms');
  await atEnd(pg);
  await pg.click('#studioBack'); await shut(pg);
  await open3d(pg);
  assert.deepEqual(await pg.evaluate(() => [studio.renderer === __kept[0], studio.room === __kept[1]]), [true, true]);
  assert.equal(await pg.evaluate(() => document.querySelectorAll('#studioStage canvas').length), 1);
  await pg.ctx.close();
});

test('an edit just before pressing 3D shows in 3D', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true });
  await warm(pg);
  await pg.evaluate(() => {
    const b = cur.board || cur;
    b.cells.forEach((c, i) => { if (c !== NS) b.cells[i] = '#00ff00'; }); touch(); draw(); openStudio();
  });
  await atEnd(pg);
  const green = await pg.evaluate(() => {
    const t = studio.assembly.pieces[0].mesh.children[0].material.map.image;
    const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 150 && d[i] < 90 && d[i + 2] < 90 && d[i + 3]) n++;
    return n / (d.length / 4);
  });
  assert.ok(green > 0.2, 'green share ' + green);
  await pg.ctx.close();
});

test('with three.js blocked, nothing is said until 3D is pressed', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true, three: r => r.abort() });
  await pg.waitForTimeout(3000);
  assert.equal(await pg.evaluate(() => document.getElementById('toast').classList.contains('show')), false);
  assert.equal(await pg.isVisible('#studio'), false);
  await pg.click('#view3dBtn');
  await pg.waitForFunction(() => document.getElementById('toast').textContent === "Couldn't load the 3D view. Check your connection and try again.", null, { timeout: 5000 });
  assert.equal(await pg.isVisible('#studio'), false);
  assert.equal(await pg.getAttribute('#view3dBtn', 'aria-busy'), null);
  await pg.evaluate(() => { cur.zoom = 8; draw(); setTool('paint'); });
  const before = await pg.evaluate(() => cur.cells.join());
  const at = await cellPoint(pg, 30, 30);
  await pg.mouse.click(at.x, at.y);
  assert.notEqual(await pg.evaluate(() => cur.cells.join()), before);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('going Home or changing project while the room is being built leaves nothing behind', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true, three: slowThree });
  await pg.click('#view3dBtn');           // waiting for three.js
  await pg.evaluate(() => showHome());
  await pg.waitForTimeout(2500);
  assert.equal(await pg.isVisible('#studio'), false);
  assert.equal(await pg.evaluate(() => studioDebug.warm), false);
  await choose(pg, 'Hat', '');
  await pg.waitForFunction(() => !!studio.assembly, null, { timeout: 30000 });   // mid-build again
  await pg.evaluate(() => showHome());
  await choose(pg, 'Scarf', '');
  await open3d(pg);
  assert.deepEqual(await pg.evaluate(() => [studio.assembly.pieces.map(p => p.id), (cur.board || cur).pieces.map(p => p.id)]).then(([a, b]) => [a, a.length]), await pg.evaluate(() => { const ids = (cur.board || cur).pieces.map(p => p.id); return [ids, ids.length]; }));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('turned and pinched, going back still lands on the chart', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true, viewport: DESK });
  await warm(pg);
  await pg.click('#view3dBtn'); await atEnd(pg);
  await pg.mouse.move(600, 300); await pg.mouse.down(); await pg.mouse.move(850, 340, { steps: 6 }); await pg.mouse.up();
  await pg.mouse.wheel(0, 300);
  await pg.click('#studioFlip');
  await pg.click('#studioBack'); await shut(pg);
  const r = await offBy(pg);
  assert.ok(r.matOff <= 2 && r.pieceOff <= 2, JSON.stringify(r));
  assert.deepEqual(await pg.evaluate(() => [studio.assembly.group.rotation.x, studio.assembly.group.rotation.y]), [0, 0]);
  assert.equal(await pg.isVisible('#studio'), false);
  await pg.evaluate(() => setTool('paint'));
  const before = await pg.evaluate(() => cur.cells.join());
  const at = await cellPoint(pg, 30, 30);
  await pg.mouse.click(at.x, at.y);
  assert.notEqual(await pg.evaluate(() => cur.cells.join()), before);
  await pg.ctx.close();
});

test('reduced motion: a fade and no move', async () => {
  const pg = await project('Sweater', 'Whole sweater', { reducedMotion: 'reduce', warm: true });
  await warm(pg);
  await pg.evaluate(() => { window.__mid = 0; (function tick() { const t = studioDebug.t; if (t > 0.02 && t < 0.98) __mid++; requestAnimationFrame(tick); })(); openStudio(); });
  await atEnd(pg);
  await pg.click('#studioBack'); await shut(pg);
  assert.equal(await pg.evaluate(() => __mid), 0);
  await pg.ctx.close();
});

test('no shading, beam or dust of the room lies over the oak at the start', async () => {
  const pg = await project();
  await open3d(pg);
  const seen = p => pg.evaluate(p => {
    studioDebug.seek(p);
    const out = [];
    for (const g of [studio.room.group, studio.lights.group]) g.traverse(o => { if (o.visible && o.material && o.material.transparent) out.push(o.material.opacity); });
    return out;
  }, p);
  const start = await seen(0), end = await seen(1);
  assert.ok(end.length > 0 && end.every(v => v > 0), 'at the end: ' + end);
  assert.ok(start.every(v => v === 0), 'at the start: ' + start);
  await pg.ctx.close();
});

/* ---------- the same table: colours at the start, controls out of the way ---------- */
// patches of the design screen that are only mat, only oak, only white stitches: {name: [x, y, w, h]}
const patches = pg => pg.evaluate(() => {
  const st = $('stage').getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect(), m = M(), out = {};
  const all = (x, y, w, h, ok) => { for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!ok(x + w * i / 4, y + h * j / 4)) return false; return true; };
  const cell = (x, y) => { const q = Math.floor((x - wr.left - m.l) / cellW(cur)), r = Math.floor((y - wr.top - m.t) / cellH(cur)); return q < 0 || r < 0 || q >= cur.cols || r >= cur.rows ? NS : cur.cells[r * cur.cols + q]; };
  // the mat is #stage's inner box; the oak round it is .app, seen through the stage's clear border
  const s = $('stage'), inside = (x, y) => x > st.left + s.clientLeft && x < st.left + s.clientLeft + s.clientWidth && y > st.top + s.clientTop && y < st.top + s.clientTop + s.clientHeight;
  const onMat = (x, y) => inside(x, y) && [$('cv'), s].includes(document.elementFromPoint(x, y));
  const oak = (x, y) => !inside(x, y) && [s, document.querySelector('.app')].includes(document.elementFromPoint(x, y));
  // plain mat: nothing but mat for 10 px round it (no piece, its shadow, its numbers or letters)
  const clear = (x, y) => onMat(x, y) && [-10, 0, 10].every(a => [-10, 0, 10].every(b => cell(x + a, y + b) === NS));
  for (let y = st.bottom - 30; y > st.top && !out.mat; y -= 6) for (let x = st.left + 30; x < st.right - 50; x += 6) if (all(x, y, 20, 20, clear)) { out.mat = [x, y, 20, 20]; break; }
  // a larger piece of mat, for its grid lines
  for (let y = st.bottom - 50; y > st.top && !out.grid; y -= 6) for (let x = st.left + 30; x < st.right - 70; x += 6) if (all(x, y, 40, 40, clear)) { out.grid = [x, y, 40, 40]; break; }
  // white stitches: the lowest block of stitches found, well inside its piece
  const white = (x, y) => onMat(x, y) && [-5, 0, 5].every(a => [-5, 0, 5].every(b => cell(x + a, y + b) === '#ffffff'));
  for (let y = st.bottom - 30; y > st.top && !out.white; y -= 4) for (let x = st.left + 10; x < st.right - 20; x += 4) if (all(x, y, 12, 12, white)) { out.white = [x, y, 12, 12]; break; }
  // the oak beside the mat (38 px tall: two of its 19 px stripes) and in the two bottom corners
  for (let y = innerHeight * 0.7; y > 80 && !out.oak; y -= 10) if (all(2, y, 6, 38, oak)) out.oak = [2, y, 6, 38];
  out.cornerLeft = [1, innerHeight - 9, 8, 8]; out.cornerRight = [innerWidth - 9, innerHeight - 9, 8, 8];
  return out;
});
// CIE76 distance between the average colour of each patch in two screenshots
const deltas = (pg, a, b, spots) => pg.evaluate(async ([a, b, spots]) => {
  const read = async b64 => { const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const g = new OffscreenCanvas(img.width, img.height).getContext('2d'); g.drawImage(img, 0, 0); return g; };
  const lab = (g, [x, y, w, h]) => {
    const d = g.getImageData(Math.round(x), Math.round(y), w, h).data, rgb = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) rgb[c] += d[i + c] / (d.length / 4);
    const [r, gr, bl] = rgb.map(v => v / 255 > 0.04045 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92);
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const X = f((0.4124 * r + 0.3576 * gr + 0.1805 * bl) / 0.95047), Y = f(0.2126 * r + 0.7152 * gr + 0.0722 * bl), Z = f((0.0193 * r + 0.1192 * gr + 0.9505 * bl) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  const A = await read(a), B = await read(b), out = {};
  for (const [k, box] of Object.entries(spots)) { const p = lab(A, box), q = lab(B, box); out[k] = +Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]).toFixed(1); }
  return out;
}, [a.toString('base64'), b.toString('base64'), spots]);

// share of the chart's light (grid line) pixels in a patch that are light in the other picture too, within a pixel
const linesKept = (pg, a, b, box) => pg.evaluate(async ([a, b, [x, y, w, h]]) => {
  const read = async b64 => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const g = new OffscreenCanvas(img.width, img.height).getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(Math.round(x), Math.round(y), w, h).data, green = [], seen = {};
    for (let i = 1; i < d.length; i += 4) { green.push(d[i]); seen[d[i]] = (seen[d[i]] || 0) + 1; }
    const base = +Object.keys(seen).sort((p, q) => seen[q] - seen[p])[0];
    return green.map(v => v - base > 10);
  };
  const A = await read(a), B = await read(b);
  let lines = 0, kept = 0;
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (A[j * w + i]) {
    lines++;
    if ([-1, 0, 1].some(p => [-1, 0, 1].some(q => i + p >= 0 && i + p < w && j + q >= 0 && j + q < h && B[(j + q) * w + i + p]))) kept++;
  }
  return {lines, kept: lines ? +(kept / lines).toFixed(2) : 0};
}, [a.toString('base64'), b.toString('base64'), box]);

for (const [name, viewport] of [['desktop', DESK], ['phone', PHONE], ['sideways', SIDEWAYS]]) {
  test(`at the start the colours are the design screen's (${name})`, async () => {
    const pg = await project('Sweater', 'Whole sweater', { viewport });
    await pg.evaluate(() => { cur.cells.forEach((c, i) => { if (c !== NS) cur.cells[i] = '#ffffff'; }); touch(); draw(); });
    await pg.waitForTimeout(2600);   // the "on your board" message has gone
    const spots = await patches(pg);
    assert.deepEqual(Object.keys(spots).sort(), ['cornerLeft', 'cornerRight', 'grid', 'mat', 'oak', 'white']);
    const flat = await pg.screenshot();
    await open3d(pg); await seek(pg, 0);
    const room = await pg.screenshot();
    const d = await deltas(pg, flat, room, spots);
    console.log('delta E', name, JSON.stringify(d));
    assert.ok(Object.values(d).every(v => v <= 8), JSON.stringify(d));
    // the mat's grid is there at t = 0 where the chart has it
    const grid = await linesKept(pg, flat, room, spots.grid);
    console.log('grid', name, JSON.stringify(grid));
    assert.ok(grid.lines > 40 && grid.kept >= 0.8, JSON.stringify(grid));
    // the room's light comes up as the piece rises, and is all there by t = 0.6
    const amount = p => pg.evaluate(p => { studioDebug.seek(p); return studioFlat.value; }, p);
    assert.equal(await amount(0), 1);
    const mid = await amount(0.45);
    assert.ok(mid > 0 && mid < 1, 'half way: ' + mid);
    assert.equal(await amount(1), 0);
    await pg.ctx.close();
  });
}

test('the controls are gone during the move and back after it, and the drawer and Files panel close', async () => {
  const pg = await project('Sweater', 'Whole sweater', { viewport: DESK });
  const shows = () => pg.evaluate(() => ['.top', '#toolbar', '.drawertab', '.filestab'].map(s => +getComputedStyle(document.querySelector(s)).opacity));
  const open = () => pg.evaluate(() => ['side', 'library'].filter(id => document.getElementById(id).classList.contains('open')));
  for (const panel of ['drawer', 'files']) {
    await pg.evaluate(p => { p === 'drawer' ? openDrawer('yarns') : document.getElementById('library').classList.add('open'); }, panel);
    await pg.evaluate(() => { openStudio(); });
    assert.deepEqual(await open(), [], panel + ' still open after pressing 3D');
    await atEnd(pg);
    assert.deepEqual(await shows(), [0, 0, 0, 0]);
    await pg.click('#studioBack'); await shut(pg); await pg.waitForTimeout(300);
    assert.deepEqual(await shows(), [1, 1, 1, 1]);
    assert.deepEqual(await open(), []);
  }
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

/* ---------- things that happen while 3D is open or on its way ---------- */
for (const how of ['button', 'Escape']) {
  test(`the project is deleted elsewhere while 3D is open: ${how} still closes it`, async () => {
    const pg = await project();
    await open3d(pg);
    await pg.evaluate(() => closePattern());   // what sync does when another device deleted it
    if (how === 'button') await pg.click('#studioBack'); else await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => !studio.open, null, { timeout: 8000 });
    assert.equal(await pg.isVisible('#studio'), false);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

test('Knit pressed while 3D is still on its way: 3D does not open over knitting', async () => {
  const pg = await project('Sweater', 'Whole sweater', { three: slowThree });
  await pg.evaluate(() => selectPiece(cur.pieces[0].id));
  await pg.click('#view3dBtn');
  await pg.click('#knitBtn');
  await pg.waitForTimeout(6000);
  assert.equal(await pg.evaluate(() => studio.open), false);
  assert.equal(await pg.getAttribute('#view3dBtn', 'aria-busy'), null);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a seam handle dragged after sync replaced the project does not pass the old room off as current', async () => {
  const pg = await project();
  await open3d(pg);
  await pg.evaluate(() => {
    const old = cur, rp = JSON.parse(JSON.stringify(old));
    rp.cells = old.cells.map(c => c === NS ? c : '#00ff00');
    store.patterns[store.patterns.indexOf(old)] = rp; openPattern(rp);
  });
  await pg.locator('.seam-handle:visible input').first().press('ArrowDown');
  assert.equal(await pg.evaluate(() => studioDebug.warm), false);
  await pg.ctx.close();
});

test('the hidden rebuild waits for a held stroke to end', async () => {
  const pg = await project('Sweater', 'Whole sweater', { warm: true });
  await warm(pg);
  const at = await pg.evaluate(() => { const I = pieceIsland(cur, cur.pieces[0]); return [Math.floor((I.q0 + I.q1) / 2), Math.floor((I.r0 + I.r1) / 2)]; });
  const pt = await cellPoint(pg, at[0], at[1]);
  await pg.mouse.move(pt.x, pt.y); await pg.mouse.down();
  await pg.waitForTimeout(5000);
  assert.equal(await pg.evaluate(() => painting), true);
  assert.equal(await pg.evaluate(() => studioDebug.warm), false, 'rebuilt under a held stroke');
  await pg.mouse.up();
  await warm(pg);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('while the chart glides back to her zoom, pressing on it paints nothing', async () => {
  const pg = await project('Sweater', 'Whole sweater', { viewport: DESK });
  await pg.evaluate(() => { cur.zoom = 17; draw(); setTool('paint'); });
  await open3d(pg);
  const cells = () => pg.evaluate(() => cur.cells.join('|'));
  const was = await cells();
  await pg.mouse.move(700, 450);
  await pg.evaluate(() => { closeStudio(); });
  await pg.waitForFunction(() => document.getElementById('studio').hidden && cur.zoom > 0 && Math.abs(cur.zoom - 17) > 1, null, { polling: 'raf', timeout: 10000 });
  await pg.mouse.down(); await pg.mouse.move(820, 500, { steps: 3 }); await pg.mouse.up();
  await pg.waitForFunction(() => Math.abs(cur.zoom - 17) < 0.05);
  await pg.waitForTimeout(400);   // the zoom is all but there a frame or two before the glide ends
  assert.equal(await cells(), was);
  // and once it has arrived, painting works again
  const a = await pg.evaluate(() => {
    for (let y = 250; y < 650; y += 20) for (let x = 300; x < 1100; x += 20) {
      if (document.elementFromPoint(x, y) !== $('cv')) continue;
      const c = cellAt({ clientX: x, clientY: y }); if (c && cur.cells[c.r * cur.cols + c.q] === '') return { x, y };
    }
  });
  await pg.mouse.click(a.x, a.y); await pg.waitForTimeout(100);
  assert.notEqual(await cells(), was);
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});
