// The oat and wool look: palette, contrast, spacing, touch sizes, gentle motion.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

test('palette-applied', async () => {
  const pg = await openApp({ skipHome: false });
  const r = await pg.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, head: getComputedStyle(document.querySelector('.home-h')).fontFamily }));
  assert.equal(r.bg, 'rgb(246, 240, 230)');
  assert.match(r.head, /Fraunces/);
  await pg.ctx.close();
});

test('text-contrast', async () => {
  const pg = await openApp();
  const r = await pg.evaluate(() => {
    const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    return { ink2bg: cr(v('--ink2'), v('--bg')), ink2panel: cr(v('--ink2'), v('--panel')), acc: cr(v('--accent-ink'), v('--accent')) };
  });
  for (const [k, x] of Object.entries(r)) assert.ok(x >= 4.5, `${k} contrast ${x.toFixed(2)}`);
  await pg.ctx.close();
});

test('buttons-spaced-and-sized', async () => {
  const pg = await openApp();
  await openFiles(pg); await pg.click('#newPatBtn');
  const g = await pg.evaluate(() => [...document.querySelectorAll('.top, .tools, .acts')].flatMap(bar => { const rs = [...bar.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()).sort((a, b) => a.left - b.left); return rs.slice(1).map((r, i) => Math.abs(r.top - rs[i].top) < 4 && r.left > rs[i].left ? r.left - rs[i].right : 99); }));
  assert.ok(Math.min(...g) >= 8, `smallest gap ${Math.min(...g)}`);
  await pg.ctx.close();
  const ph = await openApp({ viewport: { width: 390, height: 844 } });
  const hs = await ph.evaluate(() => [...document.querySelectorAll('.top button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height));
  assert.ok(hs.length && Math.min(...hs) >= 44, `top bar buttons ${hs}`);
  await ph.ctx.close();
});

test('dialogs-animate-unless-reduced', async () => {
  for (const [rm, want] of [['no-preference', true], ['reduce', false]]) {
    const pg = await openApp({ reducedMotion: rm });
    await pg.evaluate(() => document.getElementById('ycdlg').showModal());
    const a = await pg.evaluate(() => getComputedStyle(document.getElementById('ycdlg')).animationName);
    assert.equal(a !== 'none', want, `${rm}: animation ${a}`);
    await pg.ctx.close();
  }
});

const PHONE = { width: 390, height: 844 };
const noSideways = pg => pg.evaluate(() => document.documentElement.scrollWidth);
const primaries = pg => pg.evaluate(() => {
  const open = [...document.querySelectorAll('dialog[open]')];
  const scope = open.length ? open[open.length - 1] : document;
  return [...scope.querySelectorAll('button.primary')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').length;
});

test('no-sideways-scroll', async () => {
  const pg = await openApp({ viewport: PHONE, skipHome: false });
  assert.ok(await noSideways(pg) <= 390, 'home');
  await pg.click('#homeMine'); await openFiles(pg); await pg.click('#newPatBtn'); await pg.waitForTimeout(200);
  assert.ok(await noSideways(pg) <= 390, 'editor');
  await pg.click('#knitBtn'); await pg.waitForTimeout(300);
  if (await pg.isVisible('#kdlg[open] button.primary, dialog[open] button.primary')) await pg.click('dialog[open] button.primary');
  await pg.waitForTimeout(300);
  assert.ok(await noSideways(pg) <= 390, 'knit mode');
  await pg.ctx.close();
});

test('one-primary-per-screen', async () => {
  const pg = await openApp({ skipHome: false });
  assert.ok(await primaries(pg) <= 1, `home has ${await primaries(pg)}`);
  await pg.click('#homeMine'); await openFiles(pg); await pg.click('#newPatBtn'); await pg.waitForTimeout(200);
  assert.ok(await primaries(pg) <= 1, `editor has ${await primaries(pg)}`);
  for (const id of ['ycdlg', 'bydlg', 'ysdlg', 'dlg']) {
    await pg.evaluate(i => document.getElementById(i).showModal(), id);
    assert.ok(await primaries(pg) <= 1, `${id} has ${await primaries(pg)}`);
    await pg.evaluate(i => document.getElementById(i).close(), id);
  }
  await pg.ctx.close();
});

test('splash-uses-palette', async () => {
  const pg = await openApp({ skipHome: false });
  assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById('splash')).backgroundColor), 'rgb(246, 240, 230)');
  await pg.ctx.close();
});

test('the High contrast button reads clearly when on', async () => {
  const pg = await openApp();
  const r = await pg.evaluate(() => {
    const b = document.getElementById('contrastBtn'); b.classList.add('on');
    const rgb = s => s.match(/\d+/g).slice(0, 3).map(Number);
    const lum = c => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const [x, y] = [lum(rgb(getComputedStyle(b).color)), lum(rgb(getComputedStyle(b).backgroundColor))].sort((m, n) => n - m);
    return (x + .05) / (y + .05);
  });
  assert.ok(r >= 4.5, `contrast ${r.toFixed(2)}:1`);
  await pg.ctx.close();
});

test('the dialog backdrop does not fade in under reduced motion', async () => {
  const pg = await openApp({ reducedMotion: 'reduce' });
  await pg.evaluate(() => document.getElementById('ycdlg').showModal());
  const a = await pg.evaluate(() => getComputedStyle(document.getElementById('ycdlg'), '::backdrop').animationName);
  assert.equal(a, 'none');
  await pg.ctx.close();
});
