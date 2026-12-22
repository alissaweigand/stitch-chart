// The yarn shelf: yarns linked to palette colours, shown on the chart, kept when deleted, synced between devices.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, fakeGitHub, text, openFiles, openSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const NAVY = '#2B3A6B';
// a black-and-white pattern: a black block in the top-left corner, everything else white
async function bwPattern(pg) {
  await openFiles(pg); await pg.click('#newPatBtn');
  await pg.evaluate(() => {
    cur.palette = ['#000000', '#FFFFFF', '#C8102E', '#F2C14E', '#2E8B57', '#4F7CAC'];
    cur.cells = cur.cells.map((_, i) => (i % cur.cols < 5 && Math.floor(i / cur.cols) < 5) ? '#000000' : '#FFFFFF');
    renderPalette(); $('stage').scrollTo(0, 0); draw();
  });
}
const pixel = (pg, q, r) => pg.evaluate(([q, r]) => {
  const m = M(), b = $('cvWrap').getBoundingClientRect(), c = cv.getBoundingClientRect();   // the canvas covers the whole mat
  const x = (b.x - c.x + m.l + (q + 0.5) * cellW(cur)) * devicePixelRatio, y = (b.y - c.y + m.t + (r + 0.5) * cellH(cur)) * devicePixelRatio;
  const d = document.getElementById('cv').getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data;
  return '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}, [q, r]);

test('link-swatch-recolours-cells', async () => {
  const pg = await openApp(); await bwPattern(pg);
  const res = await pg.evaluate(navy => {
    const y = addYarn({ name: 'Navy', brand: 'Test', colours: [{ hex: navy, share: 1 }] });
    linkSwatch(cur, 0, y.id); draw();
    const tok = yarnToken(y.id);
    return { allTok: cur.cells.filter((c, i) => i % cur.cols < 5 && Math.floor(i / cur.cols) < 5).every(c => c === tok), noBlack: !cur.cells.includes('#000000'), shown: displayColour(cur, tok), slot: cur.palette[0] === tok };
  }, NAVY);
  assert.deepEqual(res, { allTok: true, noBlack: true, shown: NAVY, slot: true });
  assert.equal(await pixel(pg, 1, 1), NAVY);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('unlink-restores-design', async () => {
  const pg = await openApp(); await bwPattern(pg);
  const res = await pg.evaluate(navy => {
    const y = addYarn({ name: 'Navy', brand: 'Test', colours: [{ hex: navy, share: 1 }] });
    linkSwatch(cur, 0, y.id); unlinkSwatch(cur, 0); draw();
    return { slot: cur.palette[0], blackCells: cur.cells.filter(c => c === '#000000').length, tokens: cur.cells.filter(isYarn).length };
  }, NAVY);
  assert.deepEqual(res, { slot: '#000000', blackCells: 25, tokens: 0 });
  await pg.ctx.close();
});

test('yarn-deleted-still-renders', async () => {
  const pg = await openApp(); await bwPattern(pg);
  await pg.evaluate(navy => { const y = addYarn({ name: 'Navy', brand: 'Test', colours: [{ hex: navy, share: 1 }] }); linkSwatch(cur, 0, y.id); deleteYarn(y.id); draw(); renderTree(); renderPalette(); }, NAVY);
  assert.equal(await pixel(pg, 2, 2), NAVY);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the shelf lists yarns and adds a plain colour', async () => {
  const pg = await openApp(); await bwPattern(pg);
  await openSettings(pg, 'yarns'); await pg.click('#yarnAddColour'); await pg.fill('#ycName', 'Cream'); await pg.fill('#ycHex', '#F3EBDD'); await pg.click('#ycSave');
  assert.match(await text(pg, '#yarnList'), /Cream/);
  assert.equal(await pg.evaluate(() => store.yarns.length), 1);
  // tap the yarn, then the colour it should replace
  await pg.click('#yarnList .ychip'); await pg.click('#ldlg .sw >> nth=1');
  assert.equal(await pixel(pg, 10, 10), '#F3EBDD');
  await pg.ctx.close();
});

test('yarns-merge-across-devices', async () => {
  const gh = fakeGitHub();
  const connect = async pg => { await openFiles(pg); await pg.click('#syncBtn'); await pg.fill('#sOwner', 'alissa'); await pg.fill('#sRepo', 'stitch-chart-data'); await pg.fill('#sToken', 'good'); await pg.click('#sConnect'); await pg.waitForTimeout(1500); };
  const sync = async pg => { await pg.evaluate(() => syncNow()); await pg.waitForTimeout(1500); };
  const A = await openApp({ github: gh }), B = await openApp({ github: gh });
  await connect(A); await connect(B);
  await A.evaluate(() => addYarn({ id: 'yx', name: 'X', brand: 'A', colours: [{ hex: '#112233', share: 1 }] }));
  await B.evaluate(() => addYarn({ id: 'yy', name: 'Y', brand: 'B', colours: [{ hex: '#445566', share: 1 }] }));
  await sync(A); await sync(B); await sync(A);
  for (const pg of [A, B]) assert.deepEqual(await pg.evaluate(() => store.yarns.map(y => y.id).sort()), ['yx', 'yy']);
  await B.evaluate(() => updateYarn('yx', { name: 'X renamed' }));
  await sync(B); await sync(A);
  assert.equal(await A.evaluate(() => store.yarns.find(y => y.id === 'yx').name), 'X renamed');
  assert.deepEqual([...A.errors, ...B.errors], []);
  await A.ctx.close(); await B.ctx.close();
});

test('old-data-loads', async () => {
  const pg = await openApp();
  await openFiles(pg); await pg.click('#restoreBtn'); await pg.waitForSelector('#rdlg[open]');
  await pg.setInputFiles('#restoreFile', path.join(__dirname, 'fixtures', 'backup-v1.json')); await pg.waitForTimeout(500);
  assert.deepEqual(await pg.evaluate(() => [cur.kind, Array.isArray(cur.seams), Array.isArray(store.yarns)]), ['other', true, true]);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('undo after linking a yarn puts the swatch back too', async () => {
  const pg = await openApp(); await bwPattern(pg);
  const res = await pg.evaluate(navy => {
    const y = addYarn({ name: 'Navy', brand: 'Test', colours: [{ hex: navy, share: 1 }] });
    pushUndo(); linkSwatch(cur, 0, y.id); doUndo();
    return { slot: cur.palette[0], tokens: cur.cells.filter(isYarn).length };
  }, NAVY);
  assert.deepEqual(res, { slot: '#000000', tokens: 0 });
  await pg.ctx.close();
});

test('undo after unlinking a removed yarn keeps its colour', async () => {
  const pg = await openApp(); await bwPattern(pg);
  await pg.evaluate(navy => {
    const y = addYarn({ name: 'Navy', brand: 'Test', colours: [{ hex: navy, share: 1 }] });
    linkSwatch(cur, 0, y.id); deleteYarn(y.id);
    pushUndo(); unlinkSwatch(cur, 0); doUndo(); renderPalette(); draw();
  }, NAVY);
  assert.equal(await pixel(pg, 1, 1), NAVY);
  await pg.ctx.close();
});
