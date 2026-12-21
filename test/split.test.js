// The 3D pane sits above the chart; a handle between them shares the height.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const THREE_LOCAL = path.join(__dirname, '..', '..', 'vendor', 'node_modules', 'three', 'build', 'three.module.min.js');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function scarf(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: /^Scarf/ }).first().click();
  await pg.locator('.card', { hasText: 'Double-knit hearts' }).click(); await pg.waitForTimeout(300);
  return pg;
}
const box = (pg, sel) => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, sel);
const open3d = async pg => { await pg.click('#view3dBtn'); await pg.waitForFunction(() => v3dDebug.ready, null, { timeout: 8000 }); await pg.waitForTimeout(250); };
async function dragHandle(pg, dy) {
  const h = await box(pg, '#splitHandle');
  await pg.mouse.move(h.cx, h.cy); await pg.mouse.down();
  await pg.mouse.move(h.cx, h.cy + dy / 2, { steps: 4 }); await pg.mouse.move(h.cx, h.cy + dy, { steps: 4 });
  await pg.mouse.up(); await pg.waitForTimeout(250);
}

test('3d-button-opens-pane', async () => {
  const pg = await scarf();
  assert.equal(await pg.isVisible('#pane3d'), false, '3D starts hidden');
  await open3d(pg);
  const p = await box(pg, '#pane3d'), c = await box(pg, '#stage');
  assert.ok(p.h > 100, `pane height ${p.h}`);
  assert.ok(p.bottom <= c.top + 1, 'pane sits above the chart');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('handle-drag-resizes', async () => {
  const pg = await scarf(); await open3d(pg);
  const p0 = await box(pg, '#pane3d'), c0 = await box(pg, '#stage');
  await dragHandle(pg, 120);
  const p1 = await box(pg, '#pane3d'), c1 = await box(pg, '#stage');
  assert.ok(Math.abs(p1.h - p0.h - 120) <= 4, `pane grew ${p1.h - p0.h}`);
  assert.ok(c1.h < c0.h - 100, 'chart shrank');
  await pg.ctx.close();
});

test('edge-hides-and-tab-restores', async () => {
  const pg = await scarf(); await open3d(pg);
  const before = (await box(pg, '#pane3d')).h;
  await dragHandle(pg, -2000);
  assert.ok((await box(pg, '#pane3d')).h < 1, '3D hidden');
  assert.ok(await pg.isVisible('#splitTab'), 'tab shows at the edge');
  await pg.click('#splitTab'); await pg.waitForTimeout(250);
  assert.ok(Math.abs((await box(pg, '#pane3d')).h - before) <= 4, 'tab brings the 3D back');
  await dragHandle(pg, 3000);
  assert.ok((await box(pg, '#stage')).h < 1, 'chart hidden');
  assert.ok(await pg.isVisible('#splitTab'), 'tab shows at the bottom edge');
  await pg.ctx.close();
});

test('split-remembered', async () => {
  const pg = await scarf(); await open3d(pg);
  await pg.evaluate(() => setSplit(0.6)); await pg.waitForTimeout(100);
  await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700);
  await pg.click('#homeMine'); await pg.locator('.pat').first().click(); await pg.waitForTimeout(200);
  await open3d(pg);
  assert.ok(Math.abs(await pg.evaluate(() => getSplit()) - 0.6) <= 0.02);
  await pg.ctx.close();
});

test('keyboard-handle', async () => {
  const pg = await scarf(); await open3d(pg);
  const h0 = (await box(pg, '#pane3d')).h;
  await pg.focus('#splitHandle');
  for (let i = 0; i < 3; i++) await pg.keyboard.press('ArrowDown');
  await pg.waitForTimeout(150);
  assert.ok((await box(pg, '#pane3d')).h > h0 + 20, 'arrow down grows the 3D');
  assert.equal(await pg.getAttribute('#splitHandle', 'role'), 'separator');
  await pg.keyboard.press('Home'); await pg.waitForTimeout(150);
  assert.ok((await box(pg, '#pane3d')).h < 1, 'Home hides the 3D');
  await pg.ctx.close();
});

test('tap-toggles', async () => {
  const pg = await scarf(); await open3d(pg);
  const h = await box(pg, '#splitHandle');
  await pg.mouse.click(h.cx, h.cy); await pg.waitForTimeout(200);
  assert.ok((await box(pg, '#pane3d')).h < 1, 'tap hides the 3D');
  await pg.click('#splitTab'); await pg.waitForTimeout(200);
  assert.ok((await box(pg, '#pane3d')).h > 100, 'and comes back');
  await pg.ctx.close();
});

test('switch-pattern-refreshes', async () => {
  const pg = await scarf(); await open3d(pg);
  const w0 = await pg.evaluate(() => v3dDebug.W);
  await pg.click('#homeBtn'); await pg.locator('.tile', { hasText: /^Blanket/ }).first().click();
  await pg.locator('.card').first().click(); await pg.waitForTimeout(900);
  assert.notEqual(await pg.evaluate(() => v3dDebug.W), w0, '3D shows the new pattern');
  assert.equal(await pg.evaluate(() => v3dDebug.name), await pg.evaluate(() => cur.name));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('phone-split-usable', async () => {
  const pg = await scarf({ viewport: { width: 390, height: 844 } });
  await pg.click('#moreBtn'); await pg.click('#moreMenu >> text=3D view');   // on a phone 3D lives in the ⋯ menu
  await pg.waitForFunction(() => v3dDebug.ready, null, { timeout: 8000 }); await pg.waitForTimeout(250);
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 390);
  const h = await box(pg, '#splitHandle');
  assert.ok(h.h >= 24, 'handle is easy to grab');
  assert.ok((await box(pg, '#stage')).h > 150, 'chart still has room to paint');
  await pg.ctx.close();
});

test('keys on the handle or the 3D view stay there', async () => {
  const pg = await scarf(); await open3d(pg);
  await pg.click('#knitBtn'); await pg.waitForTimeout(300);
  if (await pg.isVisible('dialog[open] button.primary')) await pg.click('dialog[open] button.primary');
  await pg.waitForTimeout(300);
  const done = () => pg.evaluate(() => JSON.stringify((cur.knit && cur.knit.done) || {}));
  const before = await done();
  await pg.focus('#splitHandle'); await pg.keyboard.press(' '); await pg.waitForTimeout(150);
  assert.equal(await done(), before, 'Space on the handle does not mark a knit row done');
  await pg.click('#splitTab'); await pg.waitForTimeout(200);
  await pg.click('#knitBack').catch(() => {}); await pg.waitForTimeout(200);
  await pg.focus('#v3dStage'); await pg.keyboard.press('e'); await pg.waitForTimeout(100);
  assert.notEqual(await pg.evaluate(() => tool), 'erase', 'letter keys on the 3D view do not switch chart tools');
  await pg.ctx.close();
});

test('keyboard focus moves to the tab when the handle reaches an edge', async () => {
  const pg = await scarf(); await open3d(pg);
  await pg.focus('#splitHandle'); await pg.keyboard.press('Home'); await pg.waitForTimeout(150);
  assert.equal(await pg.evaluate(() => document.activeElement.id), 'splitTab');
  await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
  assert.ok(await pg.evaluate(() => getSplit()) > 0, 'Enter on the tab brings the 3D back');
  assert.equal(await pg.evaluate(() => document.activeElement.id), 'splitHandle');
  await pg.ctx.close();
});

test('handle and 3D labels are easy to see', async () => {
  const pg = await scarf(); await open3d(pg);
  const r = await pg.evaluate(() => {
    const rgb = s => s.match(/\d+/g).slice(0, 3).map(Number);
    const lum = c => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    const cs = s => getComputedStyle(document.querySelector(s));
    return { grip: cr(rgb(cs('#splitHandle i').backgroundColor), rgb(cs('#splitHandle').backgroundColor)),
      name: cr(rgb(cs('#v3dName').color), rgb(cs('#v3dStage').backgroundColor)) };
  });
  assert.ok(r.grip >= 3, `handle grip ${r.grip.toFixed(2)}:1`);
  assert.ok(r.name >= 4.5, `3D name ${r.name.toFixed(2)}:1`);
  await pg.ctx.close();
});

test('a pane too small for its controls snaps shut', async () => {
  const pg = await scarf(); await open3d(pg);
  const p = await box(pg, '#pane3d');
  await dragHandle(pg, -(p.h - 60));   // leave about 60 px of 3D
  const r = await pg.evaluate(() => {
    const pane = document.getElementById('pane3d');
    if (pane.hidden) return { hidden: true };
    const pr = pane.getBoundingClientRect(), cr = document.getElementById('v3dClose').getBoundingClientRect();
    return { hidden: false, h: pr.height, closeFits: cr.bottom <= pr.bottom };
  });
  assert.ok(r.hidden || (r.h >= 96 && r.closeFits), `pane ${JSON.stringify(r)}`);
  assert.ok(r.hidden, 'snaps to hidden below 96 px');
  assert.equal(await pg.textContent('#splitTab'), 'Show 3D');
  await pg.ctx.close();
});

test('the handle tells screen readers what it controls', async () => {
  const pg = await scarf(); await open3d(pg);
  const a = await pg.evaluate(() => { const h = document.getElementById('splitHandle'); return { label: h.getAttribute('aria-label'), text: h.getAttribute('aria-valuetext'), controls: h.getAttribute('aria-controls') }; });
  assert.equal(a.label, '3D view height');
  assert.equal(a.controls, 'pane3d');
  assert.match(a.text || '', /^3D view \d+% of the height$/);
  await pg.focus('#splitHandle'); await pg.keyboard.press('ArrowDown');
  const n = await pg.evaluate(() => document.getElementById('splitHandle').getAttribute('aria-valuenow'));
  assert.equal(await pg.evaluate(() => document.getElementById('splitHandle').getAttribute('aria-valuetext')), `3D view ${n}% of the height`);
  await pg.ctx.close();
});

test('the 3D view focus ring uses the accent colour', async () => {
  const pg = await scarf(); await open3d(pg);
  await pg.keyboard.press('Shift+Tab'); await pg.focus('#v3dStage');
  const s = await pg.evaluate(() => { const c = getComputedStyle(document.getElementById('v3dStage')); return { style: c.outlineStyle, color: c.outlineColor, w: c.outlineWidth }; });
  assert.equal(s.style, 'solid'); assert.equal(s.color, 'rgb(169, 83, 47)'); assert.equal(s.w, '2px');
  await pg.ctx.close();
});
