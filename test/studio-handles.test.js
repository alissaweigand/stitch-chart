// Seam roundness handles: labels, taps, keys, drag, saving, facing, size.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// Mounts the handles on a fake assembly (three keys) inside the real #studioHandleLayer.
async function setup(opts = {}) {
  const pg = await openApp({ skipHome: false });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.evaluate(async (o) => {
    const THREE = await loadThree();
    const st = document.getElementById('studio'); st.hidden = false; st.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1d1510';
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 1000); camera.position.set(0, 0, 100); camera.lookAt(0, 0, 0);
    const mids = { 'A': [-20, 20, 0], 'E-body': [0, 0, 0], 'E-sleeve': [30, -20, 0] };
    window.__calls = []; window.__touches = [];
    window.touch = () => { __touches.push(performance.now()); };
    window.__normal = [0, 0, 1];
    window.__asm = {
      seamKeys: Object.keys(mids),
      seamMid: k => new THREE.Vector3(...mids[k]),
      seamNormal: k => new THREE.Vector3(...__normal),
      setRound: (k, r) => __calls.push([k, r]),
    };
    window.__board = o.seamRound ? { seamRound: { 'E-sleeve': 0.7 } } : {};
    window.__h = mountSeamHandles(document.getElementById('studioHandleLayer'), __asm, camera, __board, (k, r) => __calls.push(['change', k, r]));
    __h.update();
  }, opts);
  return pg;
}
const sel = k => `.seam-handle[data-key="${k}"]`;

test('one handle per seam key', async () => {
  const pg = await setup();
  const labels = await pg.$$eval('.seam-handle .seam-label', els => els.map(e => e.textContent.trim()));
  assert.deepEqual(labels, ['A', 'E body', 'E sleeve']);
  assert.equal(await pg.getAttribute(sel('E-sleeve'), 'aria-label'), 'Seam E, sleeve: rounder or more pointed');
  assert.equal(await pg.getAttribute(sel('E-sleeve'), 'role'), 'slider');
  await pg.ctx.close();
});

test('up makes it pointier', async () => {
  const pg = await setup();
  await pg.click(sel('E-sleeve') + ' .seam-up');
  assert.deepEqual(await pg.evaluate(() => __calls[0]), ['E-sleeve', 0.6]);
  assert.equal(await pg.evaluate(() => __board.seamRound['E-sleeve']), 0.6);
  await pg.click(sel('E-sleeve') + ' .seam-down'); await pg.click(sel('E-sleeve') + ' .seam-down');
  assert.equal(await pg.evaluate(() => __board.seamRound['E-sleeve']), 0.8);
  assert.equal(await pg.getAttribute(sel('E-sleeve'), 'aria-valuenow'), '80');
  await pg.ctx.close();
});

test('keys work', async () => {
  const pg = await setup();
  await pg.focus(sel('E-sleeve'));
  for (let i = 0; i < 5; i++) await pg.keyboard.press('ArrowDown');
  assert.equal(await pg.evaluate(() => __board.seamRound['E-sleeve']), 1);
  assert.equal(await pg.getAttribute(sel('E-sleeve'), 'aria-valuenow'), '100');
  for (let i = 0; i < 12; i++) await pg.keyboard.press('ArrowUp');
  assert.equal(await pg.evaluate(() => __board.seamRound['E-sleeve']), 0);
  await pg.ctx.close();
});

test('drag is smooth and saves once at the end', async () => {
  const pg = await setup();
  const b = await pg.locator(sel('E-sleeve') + ' .seam-label').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await pg.mouse.move(x, y); await pg.mouse.down();
  for (let i = 1; i <= 10; i++) { await pg.mouse.move(x, y - i * 10); await pg.waitForTimeout(40); }
  const during = await pg.evaluate(() => __touches.length);
  assert.ok(during <= 3, `touch calls during drag: ${during}`);
  assert.ok(Math.abs(await pg.evaluate(() => __board.seamRound['E-sleeve']) - 0.2) < 1e-6);
  await pg.mouse.up();
  assert.equal(await pg.evaluate(() => __touches.length), during + 1);
  assert.ok((await pg.evaluate(() => __calls.length)) >= 5, 'setRound ran live');
  await pg.ctx.close();
});

test('old boards start at 0.7', async () => {
  const pg = await setup();
  assert.equal(await pg.getAttribute(sel('E-sleeve'), 'aria-valuenow'), '70');
  assert.equal(await pg.evaluate(() => 'seamRound' in __board), false);
  await pg.click(sel('E-sleeve') + ' .seam-up');
  assert.deepEqual(await pg.evaluate(() => Object.keys(__board.seamRound)), ['E-sleeve']);
  await pg.ctx.close();
});

test('handles hide when facing away', async () => {
  const pg = await setup();
  assert.ok(await pg.isVisible(sel('A')));
  await pg.evaluate(() => { __normal = [0, 0, -1]; __h.update(); });
  assert.ok(await pg.isHidden(sel('A')));
  await pg.evaluate(() => { __normal = [0, 0, 1]; __h.update(); });
  assert.ok(await pg.isVisible(sel('A')));
  await pg.ctx.close();
});

test('setVisible(false) hides them all', async () => {
  const pg = await setup();
  await pg.evaluate(() => __h.setVisible(false));
  assert.equal(await pg.locator('.seam-handle:visible').count(), 0);
  await pg.evaluate(() => { __h.setVisible(true); __h.update(); });
  assert.equal(await pg.locator('.seam-handle:visible').count(), 3);
  await pg.ctx.close();
});

test('touch size', async () => {
  const pg = await setup();
  for (const el of await pg.locator('.seam-handle button').all()) {
    const b = await el.boundingBox();
    assert.ok(b.width >= 44 && b.height >= 44, `arrow ${b.width}x${b.height}`);
  }
  await pg.ctx.close();
});

/* ---------- where the controls sit round the sweater ---------- */
for (const [w, h] of [[390, 844], [844, 390], [1200, 800]]) {
  test(`controls stay off the sweater and each other (${w}x${h})`, async () => {
    const pg = await openApp({ skipHome: false, viewport: { width: w, height: h } });
    await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
    await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
    await pg.locator('.card', { hasText: 'Whole sweater' }).click();
    if (await pg.isVisible('#nameDlg')) await pg.click('#nameCancel');
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { openStudio(); });
    await pg.waitForFunction(() => window.studioDebug.t >= 0.999, null, { timeout: 30000 });
    if (w < h) await pg.click('#studioHandles');   // an upright phone starts with them put away (phone.test.js)
    await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => {
      // the sweater's box on screen, from every corner of its cloth
      const V = studio.THREE.Vector3, v = new V(), view = document.getElementById('studioStage').getBoundingClientRect();
      const sweater = [1e9, 1e9, -1e9, -1e9];
      studio.assembly.group.updateMatrixWorld(true); studio.camera.updateMatrixWorld(true);
      studio.assembly.group.traverse(m => {
        if (!m.isMesh || !m.geometry.index) return;
        const p = m.geometry.attributes.position;
        for (const i of m.geometry.index.array) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(studio.camera);
          const x = view.left + (v.x + 1) / 2 * view.width, y = view.top + (1 - v.y) / 2 * view.height;
          sweater[0] = Math.min(sweater[0], x); sweater[1] = Math.min(sweater[1], y); sweater[2] = Math.max(sweater[2], x); sweater[3] = Math.max(sweater[3], y);
        }
      });
      const rect = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const area = a => (a[2] - a[0]) * (a[3] - a[1]);
      const shown = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility({ visibilityProperty: true }));
      const handles = shown('.seam-handle'), bar = document.getElementById('studioBar');
      const controls = [...handles, ...shown('#studioBar button'), ...shown('#studioBack')];
      const buttons = shown('#studio button');
      const onSweater = [...handles, bar].filter(e => over(rect(e), sweater) > 0.05 * area(rect(e))).map(e => e.dataset.key || e.id);
      const off = handles.filter(e => { const [a, b, c, d] = rect(e); return a < 0 || b < 0 || c > innerWidth || d > innerHeight; }).map(e => e.dataset.key);
      const clash = [];
      controls.forEach((a, i) => controls.slice(i + 1).forEach(b => { if (!a.contains(b) && over(rect(a), rect(b)) > 1) clash.push((a.dataset.key || a.id) + '+' + (b.dataset.key || b.id)); }));
      return {
        n: handles.length, onSweater, off, clash,
        cut: buttons.filter(b => b.scrollWidth > b.clientWidth).map(b => b.id || b.className),
        small: buttons.filter(b => { const x = b.getBoundingClientRect(); return x.width < 43.5 || x.height < 43.5; }).map(b => b.id || b.className),
        glass: [bar, ...shown('#studioBar button'), document.getElementById('studioBack')].filter(e => !/blur/.test(getComputedStyle(e).backdropFilter)).map(e => e.id),
      };
    });
    assert.ok(r.n >= 4, 'handles showing: ' + r.n);
    assert.deepEqual([r.onSweater, r.off, r.clash, r.cut, r.small, r.glass], [[], [], [], [], [], []]);
    await pg.ctx.close();
  });
}
