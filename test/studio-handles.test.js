// Seam arrows: one brass arrow per seam. Out = more rounded, in = more cornered; keys, names, size, no chains.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');
const { studioPage, openEnd } = require('./studio-helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// Mounts the arrows on a fake assembly (three seams on the viewer's left) inside the real #studioHandleLayer.
async function setup(opts = {}) {
  const pg = await openApp({ skipHome: false, viewport: { width: 1200, height: 800 } });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.evaluate(async (o) => {
    const THREE = await loadThree();
    const st = document.getElementById('studio'); st.hidden = false; st.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1d1510';
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 1000); camera.position.set(0, 0, 100); camera.lookAt(0, 0, 0);
    const mids = { 'A': [-12, 16, 0], 'E-body': [-12, 0, 0], 'E-sleeve': [-30, -12, 0] };
    window.__calls = []; window.__touches = [];
    window.touch = () => { __touches.push(performance.now()); };
    window.__normal = [0, 0, 1];
    window.__asm = {
      seamKeys: o.noSeams ? [] : Object.keys(mids),
      seamMid: k => new THREE.Vector3(...mids[k]),
      seamNormal: k => new THREE.Vector3(...__normal),
      setRound: (k, r) => __calls.push([k, r]),
    };
    window.__board = o.seamRound ? { seamRound: o.seamRound } : {};
    window.__h = mountSeamHandles(document.getElementById('studioHandleLayer'), __asm, camera, __board);
    __h.update();
  }, opts);
  return pg;
}
const sel = k => `.seam-handle[data-key="${k}"]`;
const input = k => sel(k) + ' input[type=range]';
const value = (pg, k) => pg.evaluate(k => (__board.seamRound || {})[k], k);
// where the arrow is drawn and which way it points, from the seam dot to the middle of its touch area
const arrow = (pg, k) => pg.evaluate(k => {
  __h.update();
  const h = __h.layout().find(x => x.key === k);
  return { dot: h.dot, x: h.x, y: h.y, far: Math.hypot(h.x - h.dot[0], h.y - h.dot[1]) };
}, k);
async function drag(pg, k, out) {
  const a = await arrow(pg, k), ux = (a.x - a.dot[0]) / a.far, uy = (a.y - a.dot[1]) / a.far;
  const b = await pg.locator(sel(k)).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await pg.mouse.move(x, y); await pg.mouse.down();
  for (let i = 1; i <= 10; i++) { await pg.mouse.move(x + ux * out * i / 10, y + uy * out * i / 10); await pg.waitForTimeout(40); }
}

test('one arrow per seam, each a named slider, no up or down buttons', async () => {
  const pg = await setup();
  assert.equal(await pg.locator('.seam-handle').count(), 3);
  assert.equal(await pg.locator('#studioHandleLayer button').count(), 0);
  assert.deepEqual(await pg.$$eval('.seam-handle input[type=range]', els => els.map(e => [e.getAttribute('aria-label'), e.getAttribute('aria-valuetext'), e.min, e.max, e.step])), [
    ['Right shoulder seam', '70 percent rounded', '0', '100', '10'],
    ['Right side seam', '70 percent rounded', '0', '100', '10'],
    ['Right underarm seam', '70 percent rounded', '0', '100', '10']]);
  assert.equal(await pg.evaluate(() => 'seamRound' in __board), false, 'only a touched seam is written');
  await pg.ctx.close();
});

test('dragging outward rounds, inward corners, clamped, others untouched', async () => {
  const pg = await setup();
  await drag(pg, 'E-body', 24); await pg.mouse.up();   // 120 px is the whole range
  assert.ok(Math.abs(await value(pg, 'E-body') - 0.9) < 0.02, `${await value(pg, 'E-body')}`);
  await drag(pg, 'E-body', -48); await pg.mouse.up();
  assert.ok(Math.abs(await value(pg, 'E-body') - 0.5) < 0.02, `${await value(pg, 'E-body')}`);
  await drag(pg, 'E-body', 300); await pg.mouse.up();
  assert.equal(await value(pg, 'E-body'), 1);
  await drag(pg, 'E-body', -300); await pg.mouse.up();
  assert.equal(await value(pg, 'E-body'), 0);
  assert.deepEqual(await pg.evaluate(() => Object.keys(__board.seamRound)), ['E-body']);
  await pg.ctx.close();
});

test('the arrow sits farther out the rounder the seam is', async () => {
  const pg = await setup({ seamRound: { A: 0, 'E-body': 0.5, 'E-sleeve': 1 } });
  const [a, e, s] = [(await arrow(pg, 'A')).far, (await arrow(pg, 'E-body')).far, (await arrow(pg, 'E-sleeve')).far];
  assert.ok(a + 10 < e && e + 10 < s, `${a} ${e} ${s}`);
  await pg.ctx.close();
});

test('drag saves at most every 300 ms and once on release, with the name of the setting while held', async () => {
  const pg = await setup();
  await drag(pg, 'E-sleeve', -60);
  const during = await pg.evaluate(() => __touches.length);
  assert.ok(during >= 1 && during <= 3, `touch calls during drag: ${during}`);
  assert.equal(await pg.textContent('.seam-chip'), 'Rounded 20%');
  assert.ok(await pg.isVisible('.seam-chip'));
  await pg.mouse.up();
  assert.equal(await pg.evaluate(() => __touches.length), during + 1);
  assert.ok((await pg.evaluate(() => __calls.length)) >= 5, 'setRound ran live');
  assert.ok(await pg.isHidden('.seam-chip'));
  await pg.ctx.close();
});

test('a cancelled drag is saved and let go', async () => {
  const pg = await setup();
  await drag(pg, 'E-sleeve', -60);
  const n = await pg.evaluate(() => __touches.length);
  await pg.evaluate(() => document.querySelector('.seam-handle[data-key="E-sleeve"]').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
  assert.equal(await pg.evaluate(() => __touches.length), n + 1);
  await pg.mouse.move(5, 5);
  assert.ok(Math.abs(await value(pg, 'E-sleeve') - 0.2) < 0.02);
  await pg.ctx.close();
});

test('keys: up and right round, down and left corner, Home and End go to the ends', async () => {
  const pg = await setup();
  await pg.focus(input('E-sleeve'));
  assert.equal(await pg.textContent('.seam-chip'), 'Rounded 70%');
  for (const [key, want] of [['ArrowUp', 0.8], ['ArrowRight', 0.9], ['ArrowDown', 0.8], ['ArrowLeft', 0.7], ['Home', 0], ['End', 1]]) {
    await pg.keyboard.press(key);
    assert.equal(await value(pg, 'E-sleeve'), want, key);
  }
  assert.equal(await pg.getAttribute(input('E-sleeve'), 'aria-valuetext'), '100 percent rounded');
  assert.equal(await pg.textContent('.seam-chip'), 'Very rounded');
  await pg.keyboard.press('Home');
  assert.equal(await pg.textContent('.seam-chip'), 'Cornered');
  // VoiceOver swipes set the input itself
  await pg.fill(input('E-sleeve'), '40');
  assert.equal(await value(pg, 'E-sleeve'), 0.4);
  await pg.ctx.close();
});

test('seams facing away are hidden and out of the tab order; edge-on seams still show', async () => {
  const pg = await setup();
  await pg.evaluate(() => { __normal = [0, 0, -1]; __h.update(); });
  assert.ok(await pg.isHidden(sel('A')));
  assert.ok(await pg.isHidden(input('A')));
  await pg.evaluate(() => { __normal = [1, 0, 0]; __h.update(); });
  assert.ok(await pg.isVisible(sel('A')));
  await pg.ctx.close();
});

test('setVisible(false) hides them all', async () => {
  const pg = await setup();
  await pg.evaluate(() => __h.setVisible(false));
  assert.equal(await pg.locator('.seam-handle:visible').count(), 0);
  assert.equal(await pg.locator('.seam-art g:visible').count(), 0);
  await pg.evaluate(() => __h.setVisible(true));
  assert.equal(await pg.locator('.seam-handle:visible').count(), 3);
  await pg.ctx.close();
});

test('the Seam handles button is hidden for a piece without seams', async () => {
  const pg = await setup({ noSeams: true });
  assert.equal(await pg.evaluate(() => document.getElementById('studioHandles').hidden), true);
  await pg.ctx.close();
  const two = await setup();
  assert.equal(await two.evaluate(() => document.getElementById('studioHandles').hidden), false);
  await two.ctx.close();
  const scarf = await studioPage({ preset: ['Scarf', 'Simple scarf'] });
  await openEnd(scarf);
  assert.equal(await scarf.isVisible('#studioHandles'), false);
  assert.equal(await scarf.locator('.seam-handle').count(), 0);
  await scarf.ctx.close();
});

/* ---------- on the real sweater ---------- */
// every way the arrows can be in each other's way, or in the buttons' way
const faults = pg => pg.evaluate(() => {
  const view = document.getElementById('studioHandleLayer').getBoundingClientRect();
  const rect = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
  const shown = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility({ visibilityProperty: true }));
  const handles = shown('.seam-handle'), buttons = [...shown('#studioBar button'), ...shown('#studioBack')];
  const out = [];
  handles.forEach((a, i) => {
    const r = rect(a), k = a.dataset.key;
    if (r[2] - r[0] < 44 || r[3] - r[1] < 44) out.push('small ' + k);
    if (r[0] < 0 || r[1] < 0 || r[2] > innerWidth || r[3] > innerHeight) out.push('off screen ' + k);
    handles.slice(i + 1).forEach(b => { if (over(r, rect(b))) out.push(`overlap ${k} ${b.dataset.key}`); });
    [...buttons, document.getElementById('studioBar')].forEach(b => { if (over(r, rect(b))) out.push(`over button ${k} ${b.id}`); });
  });
  // chained: one arrow's stem or head coming within 14 px of another's
  const toSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const vis = studioDebug.handles.filter(h => h.visible);
  vis.forEach((a, i) => vis.slice(i + 1).forEach(b => {
    let d = 1e9;
    for (let t = 0; t <= 1; t += 0.05) {
      const at = h => [h.dot[0] + (h.tip[0] - h.dot[0]) * t, h.dot[1] + (h.tip[1] - h.dot[1]) * t];
      d = Math.min(d, toSeg(at(a), b.dot, b.tip), toSeg(at(b), a.dot, a.tip));
    }
    if (d < 14) out.push(`chain ${a.key} ${b.key} ${d.toFixed(1)}`);
  }));
  return { n: handles.length, keys: handles.map(e => e.dataset.key), out, view: [view.width, view.height] };
});

for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`whole sweater at ${w}x${h}: eight arrows, apart, clear of the buttons; a drag does not turn it`, async () => {
    const pg = await studioPage({ viewport: { width: w, height: h } });
    await openEnd(pg);
    if (await pg.getAttribute('#studioHandles', 'aria-pressed') !== 'true') await pg.click('#studioHandles');
    await pg.waitForTimeout(500);
    for (const round of [null, 0, 1]) {
      if (round !== null) {
        for (const i of await pg.locator('.seam-handle input').all()) await i.press(round ? 'End' : 'Home');
        await pg.evaluate(() => document.activeElement.blur());
        await pg.waitForTimeout(400);
      }
      const r = await faults(pg);
      assert.equal(r.n, 8, `${r.keys} at ${round}`);
      assert.deepEqual(r.out, [], `rounded ${round}`);
    }
    assert.equal(await pg.getAttribute('.seam-handle[data-key="A"] input', 'aria-label'), 'Right shoulder seam');
    assert.equal(await pg.getAttribute('.seam-handle[data-key="F-body"] input', 'aria-label'), 'Left side seam');
    // the side seams have arrows in the front view, and dragging one leaves the sweater facing the same way
    const turned = () => pg.evaluate(() => [studio.assembly.group.rotation.x, studio.assembly.group.rotation.y]);
    const was = await turned();
    const b = await pg.locator('.seam-handle[data-key="E-body"]').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + 60, y + 5, { steps: 6 }); await pg.mouse.up();
    assert.deepEqual(await turned(), was);
    const v = await pg.evaluate(() => cur.seamRound['E-body']);
    assert.ok(v < 0.7, `dragged in on the viewer's left: ${v}`);
    // turned part of the way round: whatever still shows stays apart
    for (const ry of [0.6, 1.4, 3.1]) {
      await pg.evaluate(ry => { studio.assembly.group.rotation.y = ry; studioKick(); }, ry);
      await pg.waitForTimeout(300);
      const r = await faults(pg);
      assert.ok(r.n >= 2, `turned ${ry}: ${r.keys}`);
      assert.deepEqual(r.out.filter(f => !f.startsWith('chain')), [], `turned ${ry}`);
    }
    await pg.ctx.close();
  });
}
