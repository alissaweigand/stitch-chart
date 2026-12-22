// Shared by the studio tests and screenshots: open a preset, paint it, open the 3D room to the end of the move.
const fs = require('fs');
const path = require('path');
const { openApp, THREE_LOCAL, ROOT, closeName } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const DESK = { width: 1200, height: 800 }, PHONE = { width: 390, height: 844 };

async function studioPage({ viewport = DESK, reducedMotion, preset = ['Sweater', 'Whole sweater'] } = {}) {
  const pg = await openApp({ skipHome: false, viewport, reducedMotion });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: new RegExp('^' + preset[0]) }).first().click();
  await pg.locator('.card', { hasText: preset[1] }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
// stripes in the 6th to 8th row of every eight, two colours in turn, so screenshots show how the chart sits
const stripes = pg => pg.evaluate(() => {
  const b = cur.board || cur;
  b.cells.forEach((c, i) => {
    const r = Math.floor(i / b.cols);
    if (c !== NS && r % 8 >= 5) b.cells[i] = Math.floor(r / 8) % 2 ? '#2F5D62' : '#B5533C';
  });
  touch();
});
async function openEnd(pg) {
  // on a phone the button lives in the top bar's menu, so call what it calls
  if (await pg.isVisible('#view3dBtn')) await pg.click('#view3dBtn'); else await pg.evaluate(() => openStudio());
  await pg.waitForFunction(() => studioDebug.ready && studioDebug.t >= 0.999, null, { timeout: 30000 });
  await pg.waitForTimeout(400);
}
async function shot(pg, name) {
  const dir = path.join(ROOT, 'docs', 'explore', 'studio-v2', 'build');
  fs.mkdirSync(dir, { recursive: true });
  await pg.screenshot({ path: path.join(dir, name + '.png') });
}

module.exports = { studioPage, stripes, openEnd, shot, DESK, PHONE };
