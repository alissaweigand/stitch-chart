// The Import a written pattern dialog: from pasted text to a board of pieces that seam and open in 3D.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, THREE_LOCAL, ROOT } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const fixture = n => fs.readFileSync(path.join(ROOT, 'test/fixtures/patterns', n), 'utf8');
const CREW = fixture('crew.txt');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function openImport(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.click('#importPatternBtn');
  return pg;
}
async function importText(pg, txt, size) {
  await pg.fill('#importText', txt);
  if (size) await pg.locator('#importSizes button', { hasText: new RegExp(`^${size}$`) }).click();
  await pg.click('#importMake');
  await pg.waitForTimeout(300);
}
const names = pg => pg.evaluate(() => cur.pieces.map(r => r.name));
const message = async pg => (await pg.textContent('#importMsg')).trim();

test('home has import', async () => {
  const pg = await openApp({ skipHome: false });
  assert.ok(await pg.isVisible('#importPatternBtn'));
  await pg.click('#importPatternBtn');
  assert.ok(await pg.isVisible('#importDlg[open]'));
  assert.deepEqual(await pg.locator('#importDlg button.primary').allTextContents(), ['Make the pieces']);
  const small = await pg.evaluate(() => [...document.querySelectorAll('#importDlg button, #importPatternBtn')]
    .filter(b => b.offsetParent).filter(b => b.offsetHeight < 44).map(b => b.textContent.trim()));
  assert.deepEqual(small, []);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('sizes are offered as the pattern names them', async () => {
  const pg = await openImport();
  assert.equal(await pg.isVisible('#importSizes'), false);
  await pg.fill('#importText', CREW);
  assert.deepEqual(await pg.locator('#importSizes button').allTextContents(), ['S', 'M', 'L']);
  await pg.ctx.close();
});

test('paste crew makes four pieces', async () => {
  const pg = await openImport();
  await importText(pg, CREW, 'M');
  assert.equal(await pg.isVisible('#importDlg'), false);
  assert.equal(await pg.isVisible('#home'), false);
  assert.deepEqual(await names(pg), ['Back', 'Front', 'Left sleeve', 'Right sleeve']);
  const r = await pg.evaluate(() => {
    const rec = cur.pieces[0], v = pieceView(cur, rec);
    const bottom = v.cells.slice((v.rows - 1) * v.cols).filter(c => c !== NS).length;
    const [, , left, right] = cur.pieces.map(x => pieceView(cur, x));
    const flip = [];
    for (let row = 0; row < left.rows; row++) for (let q = 0; q < left.cols; q++) flip.push(left.cells[row * left.cols + left.cols - 1 - q]);
    return { bottom, rows: v.rows, gsts: cur.gsts, grows: cur.grows, preset: cur.preset, name: cur.name,
      arms: cur.pieces.map(x => x.arm || null), note: rec.note, mirrored: flip.join() === right.cells.join(), source: cur.importSource };
  });
  assert.equal(r.bottom, 106);
  assert.equal(r.rows, 177);
  assert.equal(r.gsts, 22);
  assert.equal(r.grows, 30);
  assert.equal(r.preset, 'custom');
  assert.equal(r.name, 'Harbour Pullover');
  assert.deepEqual(r.arms, [null, null, 'left', 'right']);
  assert.match(r.note, /Rows 1–15 are k2 p2 rib/);
  assert.ok(r.mirrored, 'right sleeve mirrors the left');
  assert.deepEqual(r.source, { text: CREW, size: 1, answers: {}, version: 1 });
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the pattern text is kept after reloading', async () => {
  const pg = await openImport();
  await importText(pg, CREW, 'M');
  await pg.waitForTimeout(800);
  await pg.reload(); await pg.waitForTimeout(800);
  assert.equal(await pg.evaluate(() => store.patterns.find(p => p.importSource).importSource.text), CREW);
  await pg.ctx.close();
});

test('seams appear', async () => {
  const pg = await openImport();
  await importText(pg, CREW, 'M');
  const got = await pg.evaluate(() => boardSeams(cur).map(s => s.letter + ':' + s.pairs.length));
  assert.deepEqual(got, ['A:1', 'B:1', 'C:2', 'D:2', 'E:2', 'F:2']);
  await pg.ctx.close();
});

test('studio opens', async () => {
  const pg = await openImport();
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await importText(pg, CREW, 'M');
  await pg.click('#view3dBtn');
  await pg.waitForFunction(() => studioDebug.ready, null, { timeout: 15000 });
  assert.equal(await pg.evaluate(() => studioDebug.pieces.length), 4);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

for (const [file, kind] of [['cardigan.txt', /cardigan/], [null, /couldn't find/i]]) {
  test(`${file || 'other text'} refused: says so and makes nothing`, async () => {
    const pg = await openImport();
    const n = await pg.evaluate(() => store.patterns.length);
    await importText(pg, file ? fixture(file) : 'A nice recipe for soup.');
    assert.ok(await pg.isVisible('#importDlg[open]'));
    assert.match(await message(pg), kind);
    assert.equal(await pg.evaluate(() => store.patterns.length), n);
    await pg.ctx.close();
  });
}

test('an empty box asks for the pattern', async () => {
  const pg = await openImport();
  await pg.click('#importMake');
  assert.match(await message(pg), /paste/i);
  await pg.ctx.close();
});

test('questions are counted in a toast, shaper problems included', async () => {
  const pg = await openImport();
  const messy = fixture('messy.txt');
  const want = await pg.evaluate(t => {
    const r = readPattern(t);
    return r.questions.length + r.pieces.reduce((n, pc) => n + shapePiece(pc.steps, r.gauge).problems.length, 0);
  }, messy);
  assert.ok(want > 0);
  await importText(pg, messy);
  assert.equal((await pg.textContent('#toast')).trim(), `The reader has ${want} question${want === 1 ? '' : 's'}.`);
  await pg.ctx.close();
});

test('undo after import leaves the whole board', async () => {
  const pg = await openImport();
  await importText(pg, CREW, 'M');
  const before = await pg.evaluate(() => cur.cells.join());
  await pg.keyboard.press('Control+z'); await pg.keyboard.press('Meta+z');
  assert.equal(await pg.evaluate(() => cur.cells.join()), before);
  assert.equal((await names(pg)).length, 4);
  await pg.ctx.close();
});

test('a PDF fills the text box', async () => {
  const pg = await openImport();
  await pg.click('#importTabPdf');
  await pg.setInputFiles('#importPdf', path.join(ROOT, 'test/fixtures/patterns/crew.pdf'));
  await pg.waitForFunction(() => document.getElementById('importText').value.includes('Plain Crew Pullover'), null, { timeout: 15000 });
  assert.equal(await pg.locator('#importSizes button').count(), 3);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a photo fills the box and warns it can be misread', async () => {
  const pg = await openImport();
  await pg.evaluate(t => { window.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: t } }), terminate: async () => {} }) }; }, CREW);
  await pg.click('#importTabPhoto');
  await pg.setInputFiles('#importPhoto', path.join(ROOT, 'icons/icon-192.png'));
  await pg.waitForFunction(() => document.getElementById('importText').value.includes('Harbour'), null, { timeout: 5000 });
  assert.match(await message(pg), /misread/);
  await pg.ctx.close();
});

test('sw lists pattern files', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(path.join(ROOT, 'js/pattern'))) assert.ok(sw.includes(`./js/pattern/${f}`), f);
  assert.ok(sw.includes('./css/pattern-import.css'));
});

test('phone: the dialog fits with no sideways scroll', async () => {
  const pg = await openImport({ viewport: { width: 390, height: 844 } });
  await pg.fill('#importText', CREW);
  const r = await pg.evaluate(() => {
    const d = document.getElementById('importDlg'), b = d.getBoundingClientRect(), m = document.getElementById('importMake').getBoundingClientRect();
    return { l: b.left, r: b.right, top: b.top, bottom: b.bottom, inner: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth, make: m.bottom };
  });
  assert.ok(r.l >= 0 && r.r <= 390 && r.top >= 0 && r.bottom <= 844, JSON.stringify(r));
  assert.ok(r.inner <= 0 && r.page <= 390, JSON.stringify(r));
  assert.ok(r.make <= 844, 'Make the pieces is on screen');
  await pg.ctx.close();
});
