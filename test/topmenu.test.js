// The phone top bar: 3D, Print, Export and Settings sit in a ⋯ menu so the pattern name has room.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, THREE_LOCAL, closeName } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const PHONE = { width: 390, height: 844 };
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function scarf(viewport = PHONE) {
  const pg = await openApp({ skipHome: false, viewport });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: /^Scarf/ }).first().click();
  await pg.locator('.card', { hasText: 'Double-knit hearts' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
const items = pg => pg.evaluate(() => [...document.querySelectorAll('#moreMenu [role=menuitem]')].filter(b => !b.hidden).map(b => b.textContent.trim()));
const menuOpen = pg => pg.evaluate(() => !document.getElementById('moreMenu').hidden);

test('phone name has room', async () => {
  const pg = await scarf();
  const w = await pg.evaluate(() => document.getElementById('patName').getBoundingClientRect().width);
  assert.ok(w >= 120, `name is ${w | 0} px wide`);
  assert.ok(await pg.isVisible('#moreBtn'));
  for (const id of ['#view3dBtn', '#printBtn', '#sideToggle']) assert.equal(await pg.isVisible(id), false, id);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('menu lists what is available', async () => {
  const pg = await scarf();
  await pg.click('#moreBtn');
  assert.deepEqual(await items(pg), ['3D view', 'Print / PDF', 'Export PNG', 'Settings']);
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => startKnit());
  await pg.click('#moreBtn');
  assert.deepEqual(await items(pg), ['3D view', 'Print / PDF', 'Settings']);
  await pg.ctx.close();
  const empty = await openApp({ viewport: PHONE });
  await empty.click('#moreBtn');
  assert.deepEqual(await items(empty), ['Settings']);
  await empty.ctx.close();
});

test('menu items do their job', async () => {
  const pg = await scarf();
  await pg.click('#moreBtn'); await pg.click('#moreMenu >> text=Settings');
  assert.ok(await pg.evaluate(() => document.getElementById('side').classList.contains('open')));
  assert.equal(await menuOpen(pg), false);
  await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
  await pg.evaluate(() => { window.studioOpens = 0; window.openStudio = () => { window.studioOpens++; }; });   // 3D view opens the studio
  await pg.click('#moreBtn'); await pg.click('#moreMenu >> text=3D view');
  assert.equal(await pg.evaluate(() => window.studioOpens), 1);
  assert.equal(await menuOpen(pg), false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('menu closes on Escape, outside tap, and a second tap', async () => {
  const pg = await scarf();
  const exp = () => pg.getAttribute('#moreBtn', 'aria-expanded');
  await pg.click('#moreBtn'); assert.equal(await menuOpen(pg), true); assert.equal(await exp(), 'true');
  await pg.keyboard.press('Escape');
  assert.equal(await menuOpen(pg), false); assert.equal(await exp(), 'false');
  assert.equal(await pg.evaluate(() => document.activeElement.id), 'moreBtn');
  await pg.click('#moreBtn'); await pg.mouse.click(200, 600);
  assert.equal(await menuOpen(pg), false);
  await pg.click('#moreBtn'); await pg.click('#moreBtn');
  assert.equal(await menuOpen(pg), false);
  await pg.ctx.close();
});

test('arrow keys move through the menu', async () => {
  const pg = await scarf();
  await pg.focus('#moreBtn'); await pg.keyboard.press('Enter');
  const focused = () => pg.evaluate(() => document.activeElement.textContent.trim());
  assert.equal(await focused(), '3D view');
  await pg.keyboard.press('ArrowDown'); assert.equal(await focused(), 'Print / PDF');
  await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('ArrowUp'); assert.equal(await focused(), 'Settings');
  await pg.ctx.close();
});

test('menu rows are touch size', async () => {
  const pg = await scarf();
  await pg.click('#moreBtn'); await pg.waitForTimeout(300);   // let the rise animation finish
  const hs = await pg.evaluate(() => [...document.querySelectorAll('#moreMenu [role=menuitem]')].filter(b => !b.hidden).map(b => b.getBoundingClientRect().height));
  assert.ok(Math.min(...hs) >= 44, `rows ${hs}`);
  const bh = await pg.evaluate(() => document.getElementById('moreBtn').getBoundingClientRect().height);
  assert.ok(bh >= 44, `⋯ is ${bh} px`);
  await pg.ctx.close();
});

test('wider screens keep their buttons', async () => {
  const pg = await scarf({ width: 1280, height: 800 });
  assert.equal(await pg.isVisible('#moreBtn'), false);
  assert.ok(await pg.isVisible('#view3dBtn'));
  assert.ok(await pg.isVisible('#printBtn'));
  await pg.ctx.close();
});
