// Graphics round 3: the design screen is all table, with one bottom bar and a Settings drawer.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, closeName } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const SIZES = [DESK, PHONE];

// a project made from the home screen, as she would make it
async function preset(viewport, tile, card) {
  const pg = await openApp({ viewport, skipHome: false });
  await pg.locator('.tile', { hasText: tile }).first().click();
  await pg.locator('.card', { hasText: card }).first().click();
  await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
const SCARF = [/^Scarf/, 'Stripes'], HAT = [/^Hat/, 'Simple beanie'], SWEATER = [/^Sweater/, 'Whole sweater'];
// #stage less its borders: the mat on screen
const mat = pg => pg.evaluate(() => { const s = document.getElementById('stage'), r = s.getBoundingClientRect(); return { x: r.x + s.clientLeft, y: r.y + s.clientTop, w: s.clientWidth, h: s.clientHeight }; });
// the pieces' box on screen
const piecesRect = pg => pg.evaluate(() => {
  const w = document.getElementById('cvWrap').getBoundingClientRect(), m = M(), I = cacheFor(cur).islands;
  const x0 = Math.min(...I.map(i => i.q0)), x1 = Math.max(...I.map(i => i.q1)) + 1, y0 = Math.min(...I.map(i => i.r0)), y1 = Math.max(...I.map(i => i.r1)) + 1;
  return { x0: w.x + m.l + x0 * cellW(cur), x1: w.x + m.l + x1 * cellW(cur), y0: w.y + m.t + y0 * cellH(cur), y1: w.y + m.t + y1 * cellH(cur) };
});

test('no cream anywhere on the design screen, and oak behind the mat', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...SWEATER);
    const r = await pg.evaluate(() => {
      const rgb = v => { const i = document.createElement('i'); i.style.color = `var(${v})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
      const cream = ['--bg', '--panel', '--panel2'].map(rgb);
      const bad = [...document.querySelectorAll('body *')].filter(e => {
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        const b = e.getBoundingClientRect(), w = Math.min(b.right, innerWidth) - Math.max(b.left, 0), h = Math.min(b.bottom, innerHeight) - Math.max(b.top, 0);
        return w > 40 && h > 40 && cream.includes(getComputedStyle(e).backgroundColor);
      }).map(e => e.id || e.className);
      const app = getComputedStyle(document.querySelector('.app'));
      return { bad, app: app.backgroundColor, oak: rgb('--oak'), top: getComputedStyle(document.querySelector('.top')).backgroundColor };
    });
    assert.deepEqual(r.bad, [], `cream at ${viewport.width}`);
    assert.equal(r.app, r.oak);
    assert.equal(r.top, 'rgba(0, 0, 0, 0)', 'the top bar is the table itself');
    await pg.ctx.close();
  }
});

test('the mat is the same size for every project and takes most of the window', async () => {
  for (const viewport of SIZES) {
    const boxes = [];
    for (const p of [SCARF, HAT, SWEATER]) { const pg = await preset(viewport, ...p); boxes.push(await mat(pg)); await pg.ctx.close(); }
    for (const b of boxes) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(b[k] - boxes[0][k]) <= 1, `${k} ${JSON.stringify(boxes)}`);
    assert.ok(boxes[0].w >= .8 * viewport.width, `mat ${boxes[0].w} of ${viewport.width}`);
  }
});

test('a scarf sits in the middle of the mat', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...SCARF);
    const s = await mat(pg), p = await piecesRect(pg);
    assert.ok(Math.abs((p.x0 + p.x1) / 2 - (s.x + s.w / 2)) <= 2, `scarf ${(p.x0 + p.x1) / 2}, mat ${s.x + s.w / 2}`);
    await pg.ctx.close();
  }
});

test('the mat lines run across the whole mat, in step with the board', async () => {
  const pg = await preset(DESK, ...HAT);
  const r = await pg.evaluate(() => {
    const s = document.getElementById('stage'), sr = s.getBoundingClientRect(), c = document.getElementById('cv'), cr = c.getBoundingClientRect(), w = document.getElementById('cvWrap').getBoundingClientRect();
    const m = M(), sx = cur.gsts / 10 * cellW(cur), x = c.getContext('2d'), base = 143 + 168 + 138;
    // a row of pixels near the top of the mat, well above the pieces, between two horizontal lines
    const read = y => { const d = x.getImageData(0, y, c.width, 1).data, out = []; for (let i = 0; i < c.width; i++) if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > base + 12) out.push(i); return out; };
    const bright = [30, 31, 32, 33, 34, 35, 36].map(read).sort((a, b) => a.length - b.length)[0];
    const origin = w.x + m.l - cr.x;   // the board's own lines are at origin + round(k cm), as its grid is drawn
    return { covers: [cr.x - (sr.x + s.clientLeft), cr.width - s.clientWidth, cr.y - (sr.y + s.clientTop), cr.height - s.clientHeight], n: bright.length,
      off: bright.map(px => { const k = Math.round((px - origin) / sx); return Math.abs(px + .5 - (origin + Math.round(k * sx) + .5)); }), first: bright[0], last: c.width - bright.at(-1), sx };
  });
  for (const d of r.covers) assert.ok(Math.abs(d) <= 1, `canvas covers the mat ${r.covers}`);
  assert.ok(r.n > 10 && Math.max(...r.off) <= 1.5, `${r.n} lines, offsets up to ${Math.max(...r.off)}`);
  assert.ok(r.first <= r.sx + 2 && r.last <= r.sx + 2, `lines reach both edges ${r.first} ${r.last}`);
  await pg.ctx.close();
});

test('a new project opens with every piece on the mat and above the bar; reopening keeps its zoom', async () => {
  for (const viewport of SIZES) for (const p of [SCARF, SWEATER]) {
    const pg = await preset(viewport, ...p);
    const s = await mat(pg), r = await piecesRect(pg);
    const bar = await pg.evaluate(() => document.getElementById('bottomBar').getBoundingClientRect().y);
    assert.ok(r.x0 >= s.x && r.x1 <= s.x + s.w && r.y0 >= s.y && r.y1 <= bar, `${p[1]} at ${viewport.width}: ${JSON.stringify(r)} mat ${JSON.stringify(s)} bar ${bar}`);
    await pg.ctx.close();
  }
  const pg = await preset(DESK, ...SWEATER);
  await pg.evaluate(() => { zoomChartAt(1.5, 700, 400); });
  const zoom = await pg.evaluate(() => cur.zoom);
  await pg.waitForTimeout(900); await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700); await pg.click('#contEdit'); await pg.waitForTimeout(200);
  assert.equal(await pg.evaluate(() => cur.zoom), zoom);
  await pg.ctx.close();
});

test('the design screen shows no project name, folder or app name', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...HAT);
    for (const sel of ['#crumb', '#patName', '.top h1']) assert.equal(await pg.isVisible(sel), false, sel);
    await pg.ctx.close();
  }
});

test('renaming and choosing a folder happen on the open project in Files', async () => {
  const pg = await preset(DESK, ...HAT);
  await pg.evaluate(() => { store.folders.push({ id: 'f1', name: 'Gifts', updated: 1 }); renderTree(); fillMoveTo(); });
  await openFiles(pg);
  assert.ok(await pg.isVisible('#library .openproj #patName'));
  assert.ok(await pg.isVisible('#library .openproj #moveTo'));
  await pg.fill('#patName', 'Winter hat'); await pg.press('#patName', 'Tab');
  assert.equal(await pg.evaluate(() => cur.name), 'Winter hat');
  assert.equal(await pg.textContent('.pat.active .nm'), 'Winter hat');
  await pg.selectOption('#moveTo', 'f1');
  assert.equal(await pg.evaluate(() => cur.folderId), 'f1');
  assert.ok(await pg.isVisible('#patName'), 'still there after the list redraws');
  await pg.waitForTimeout(900); await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700);
  assert.deepEqual(await pg.evaluate(() => [store.patterns[0].name, store.patterns[0].folderId]), ['Winter hat', 'f1']);
  await pg.click('#contEdit'); await openFiles(pg);
  // any other project can be renamed from its row
  await pg.click('#newPatBtn'); await openFiles(pg);
  await pg.click('.pat:not(.active) button[title="Rename pattern"]');
  await pg.fill('#dlgInput', 'Summer hat'); await pg.click('#dlgOk'); await pg.waitForTimeout(100);
  assert.ok(await pg.evaluate(() => store.patterns.some(p => p.name === 'Summer hat')));
  await pg.ctx.close();
});

test('the name card says where to rename', async () => {
  const pg = await openApp({ viewport: DESK });
  assert.equal(await pg.textContent('#nameHelp'), 'You can rename it any time in Files.');
  await pg.ctx.close();
});
