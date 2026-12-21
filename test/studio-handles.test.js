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
