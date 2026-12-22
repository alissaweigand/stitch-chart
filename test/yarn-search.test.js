// "Add a yarn I bought": search, pick the right shop, read the colours, save. And every way search can fail.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, openApp, closeBrowser, text, openFiles, openSettings } = require('./helpers');

const HELPER = 'https://helper.test';
let server, NAVY_PNG, STRIPES_PNG;
before(async () => {
  server = await startServer();
  const pg = await openApp();
  const png = draw => pg.evaluate(draw).then(d => Buffer.from(d.split(',')[1], 'base64'));
  NAVY_PNG = await png(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 200); x.fillStyle = '#2B3A6B'; x.beginPath(); x.arc(100, 100, 70, 0, 7); x.fill(); return c.toDataURL('image/png'); });
  STRIPES_PNG = await png(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 200); x.beginPath(); x.arc(100, 100, 80, 0, 7); x.clip(); ['#C8102E', '#F2C14E', '#2F5FB3'].forEach((col, i) => { x.fillStyle = col; x.fillRect(20 + i * 54, 0, 54, 200); }); return c.toDataURL('image/png'); });
  await pg.ctx.close();
});
after(async () => { await closeBrowser(); await server.close(); });

// a page with the helper address saved, and a stand-in helper
async function withHelper({ search, photo }) {
  const pg = await openApp({ init: { fn: h => { try { localStorage.setItem('stitchchart:helper', h); } catch (e) {} }, arg: HELPER } });
  await pg.ctx.route(HELPER + '/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/search') return search(r, u);
    if (u.pathname === '/photo') return r.fulfill({ status: 200, contentType: 'image/png', body: photo(u), headers: { 'Access-Control-Allow-Origin': '*' } });
    return r.fulfill({ status: 404, body: '{}' });
  });
  await openFiles(pg); await pg.click('#newPatBtn');
  return pg;
}
const results = n => ({ results: Array.from({ length: n }, (_, i) => ({ title: `Pound of Love, Navy ${i + 1}`, url: `https://shop${i}.example.com/navy`, site: `shop${i}.example.com` })) });
const json = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'Access-Control-Allow-Origin': '*' } });
const near = (hex, ref) => { const a = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map(i => parseInt(ref.slice(i, i + 2), 16)); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 30; };

async function searchFor(pg, brand, colour) {
  await openSettings(pg, 'yarns');
  await pg.click('#yarnAddBought'); await pg.fill('#byBrand', brand); await pg.fill('#byColour', colour); await pg.click('#bySearch');
}

test('search-pick-saves-yarn', async () => {
  const pg = await withHelper({ search: r => json(r, 200, results(3)), photo: () => NAVY_PNG });
  await searchFor(pg, 'Lion Brand', 'Navy');
  await pg.waitForSelector('#byList .byres');
  assert.equal(await pg.locator('#byList .byres').count(), 3);
  assert.match(await text(pg, '#byList'), /shop0\.example\.com/);
  await pg.click('#byList .byres >> nth=0');
  await pg.waitForSelector('#byColours:not([hidden])');
  assert.equal(await pg.inputValue('#byName'), 'Navy');
  await pg.click('#bySave');
  const y = await pg.evaluate(() => store.yarns[0]);
  assert.equal(y.brand, 'Lion Brand'); assert.equal(y.url, 'https://shop0.example.com/navy');
  assert.equal(y.colours.length, 1); assert.ok(near(y.colours[0].hex, '#2B3A6B'), y.colours[0].hex);
  assert.match(await text(pg, '#yarnList'), /Navy/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('multicolour-yarn-saves-shares', async () => {
  const pg = await withHelper({ search: r => json(r, 200, results(1)), photo: () => STRIPES_PNG });
  await searchFor(pg, 'Hedgehog', 'Rainbow'); await pg.waitForSelector('#byList .byres'); await pg.click('#byList .byres >> nth=0');
  await pg.waitForSelector('#byColours:not([hidden])'); await pg.click('#bySave');
  const y = await pg.evaluate(() => store.yarns[0]);
  assert.equal(y.colours.length, 3);
  assert.ok(Math.abs(y.colours.reduce((s, c) => s + c.share, 0) - 1) < 1e-6);
  await pg.ctx.close();
});

test('search-failure-falls-back', async () => {
  const cases = [
    ['unset', null, "Yarn search isn't set up on this device. Use a photo, or set it up in Yarn search settings."],
    ['down', r => json(r, 502, { error: 'upstream' }), "Couldn't reach yarn search. Try again, or use a photo."],
    ['quota', r => json(r, 429, { error: 'quota' }), "This month's free searches are used up. Use a photo until next month."],
    ['none', r => json(r, 200, { results: [] }), 'No shops found for that name. Check the spelling, or use a photo.']
  ];
  for (const [name, search, msg] of cases) {
    const pg = await withHelper({ search: search || (r => json(r, 200, results(1))), photo: () => NAVY_PNG });
    if (!search) await pg.evaluate(() => localStorage.removeItem('stitchchart:helper'));
    await searchFor(pg, 'Lion Brand', 'Navy'); await pg.waitForTimeout(400);
    assert.equal((await text(pg, '#byMsg')), msg.replace(/\s+/g, ' '), name);
    assert.ok(await pg.isVisible('#byPhoto'), `${name}: photo route visible`);
    await pg.ctx.close();
  }
});

test('manual-photo-route', async () => {
  const pg = await withHelper({ search: r => json(r, 200, results(1)), photo: () => NAVY_PNG });
  const f = path.join(os.tmpdir(), 'navy-yarn.png'); fs.writeFileSync(f, NAVY_PNG);
  await openSettings(pg, 'yarns'); await pg.click('#yarnAddBought'); await pg.fill('#byBrand', 'Lion Brand'); await pg.fill('#byColour', 'Navy');
  assert.match(await pg.getAttribute('#byImageSearch', 'href'), /google\.com\/search\?tbm=isch&q=Lion%20Brand%20Navy%20yarn/);
  await pg.setInputFiles('#byFile', f);
  await pg.waitForSelector('#byColours:not([hidden])'); await pg.click('#bySave');
  const y = await pg.evaluate(() => store.yarns[0]);
  assert.ok(near(y.colours[0].hex, '#2B3A6B')); assert.equal(y.url, '');
  await pg.ctx.close();
});

test('settings test button reports working search', async () => {
  const pg = await withHelper({ search: r => json(r, 200, results(2)), photo: () => NAVY_PNG });
  await openSettings(pg, 'yarns'); await pg.click('#yarnSettings'); await pg.fill('#ysUrl', HELPER + '/'); await pg.click('#ysTest'); await pg.waitForTimeout(300);
  assert.equal(await text(pg, '#ysMsg'), 'Yarn search is working.');
  await pg.click('#ysSave');
  assert.equal(await pg.evaluate(() => localStorage.getItem('stitchchart:helper')), HELPER);
  await pg.ctx.close();
});
