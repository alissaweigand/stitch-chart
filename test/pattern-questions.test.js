// Questions from the reader: the panel beside the board, answering, editing a line, and what is still shown
// while something is unanswered. Also how an imported board is laid out and zoomed.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, cellPoint, text, ROOT, openSettings } = require('./helpers');

const fixture = n => fs.readFileSync(path.join(ROOT, 'test/fixtures/patterns', n), 'utf8');
const MESSY = fixture('messy.txt'), CREW = fixture('crew.txt');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function imported(txt, opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.click('#importPatternBtn');
  await pg.fill('#importText', txt);
  if (await pg.isVisible('#importSizes')) await pg.locator('#importSizes button', { hasText: /^M/ }).click();
  await pg.click('#importMake');
  await pg.waitForTimeout(300);
  return pg;
}
const done = async pg => { assert.deepEqual(pg.errors, []); await pg.ctx.close(); };
const cards = pg => pg.locator('#readerPanel .reader-card');
const card = (pg, words) => cards(pg).filter({ hasText: words });
const size = (pg, name) => pg.evaluate(name => { const v = pieceView(cur, cur.pieces.find(r => r.name === name)); return { cols: v.cols, rows: v.rows }; }, name);
const assume = (pg, words) => pg.locator('#readerPanel .reader-assume').filter({ hasText: words });
async function giveRows(pg, words, n) {
  await assume(pg, words).locator('button').first().click();
  await pg.fill('#readerPanel input[type=number]', String(n));
  await pg.locator('#readerPanel button', { hasText: 'Use this' }).click();
  await pg.waitForTimeout(150);
}

test('questions list', async () => {
  const pg = await imported(MESSY);
  assert.ok(await pg.isVisible('#readerPanel'));
  assert.equal(await pg.isVisible('#side'), false);
  assert.equal(await cards(pg).count(), 2);
  assert.match(await text(pg, '#readerPanel'), /Questions from the reader.*2 things/);
  assert.equal(await card(pg, 'Work cdd5 across next row.').count(), 1);
  assert.equal(await card(pg, 'Shape neck: ...').count(), 1);
  assert.match(await text(pg, '#readerPanel'), /What I assumed.*39 cm → 117 rows/);
  // one filled button on the screen: the open card's suggested answer
  const filled = await pg.evaluate(() => [...document.querySelectorAll('button.primary')]
    .filter(b => b.offsetParent && getComputedStyle(b).backgroundColor === 'rgb(169, 83, 47)').map(b => b.textContent));
  assert.deepEqual(filled, ['Keep as drawn']);
  const small = await pg.evaluate(() => [...document.querySelectorAll('#readerPanel button')]
    .filter(b => b.offsetParent && b.offsetHeight < 44).map(b => b.textContent));
  assert.deepEqual(small, []);
  await done(pg);
});

test('tap highlights', async () => {
  const pg = await imported(MESSY);
  const want = (name, line) => pg.evaluate(([name, line]) => {
    const r = readPattern(cur.importSource.text, { size: 1 }), piece = r.pieces.find(p => p.name === name);
    const [r0, r1] = shapePiece(piece.steps, r.gauge).rowsByLine[line];
    return { pieceId: cur.pieces.find(x => x.name === name).id, r0, r1 };
  }, [name, line]);
  assert.deepEqual(await pg.evaluate(() => readerBand), await want('Back', 8));
  await card(pg, 'Shape neck').locator('.reader-open').click();
  assert.deepEqual(await pg.evaluate(() => readerBand), await want('Front', 16));
  assert.equal(await pg.evaluate(() => selPiece), await pg.evaluate(() => cur.pieces[1].id));
  // the amber band is on the canvas
  const p = await pg.evaluate(() => { const I = pieceIsland(cur, cur.pieces[1]); return { q: I.q0 + 20, r: I.r0 + readerBand.r0 + 3 }; });
  const pt = await cellPoint(pg, p.q, p.r);
  const rgb = await pg.evaluate(({ x, y }) => {
    const c = $('cv'), r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    return [...c.getContext('2d').getImageData(Math.round((x - r.left) * d) + 1, Math.round((y - r.top) * d) + 1, 1, 1).data];
  }, pt);
  assert.ok(rgb[0] - rgb[2] > 25, `amber expected, got ${rgb}`);
  await pg.click('#readerClose');
  assert.equal(await pg.evaluate(() => readerBand), null);
  assert.equal(await pg.isVisible('#readerPanel'), false);
  await openSettings(pg, 'pattern'); await pg.click('#readerOpen');
  assert.ok(await pg.isVisible('#readerPanel'));
  await done(pg);
});

test('answer rebuilds, and one undo puts it back', async () => {
  const pg = await imported(MESSY);
  const before = await pg.evaluate(() => ({ cells: cur.cells.join(), src: JSON.stringify(cur.importSource) }));
  const back = await size(pg, 'Back'), front = await size(pg, 'Front');
  await giveRows(pg, '39 cm', 127);
  assert.equal((await size(pg, 'Back')).rows, back.rows + 10);
  assert.equal((await size(pg, 'Front')).rows, front.rows + 10, 'the Front copies the Back, so it follows');
  assert.match(await text(pg, '#readerPanel'), /39 cm → 127 rows \(your number\)/);
  assert.equal(await pg.evaluate(() => undo.length), 1);
  await pg.click('#undoBtn');
  assert.deepEqual(await pg.evaluate(() => ({ cells: cur.cells.join(), src: JSON.stringify(cur.importSource) })), before);
  assert.match(await text(pg, '#readerPanel'), /39 cm → 117 rows at your gauge/);
  await done(pg);
});

test('type a number for a line the reader could not follow', async () => {
  const pg = await imported(MESSY);
  const back = await size(pg, 'Back');
  await card(pg, 'cdd5').locator('button', { hasText: 'Type a number' }).click();
  await pg.fill('#readerPanel input[type=number]', '6');
  await pg.locator('#readerPanel button', { hasText: 'Use this' }).click();
  assert.equal(await card(pg, 'cdd5').count(), 0);
  assert.equal((await size(pg, 'Back')).rows, back.rows + 6);
  await done(pg);
});

test('keep as drawn settles a question without reshaping', async () => {
  const pg = await imported(MESSY);
  const cells = await pg.evaluate(() => cur.cells.join());
  await pg.locator('#readerPanel button', { hasText: 'Keep as drawn' }).click();
  assert.equal(await cards(pg).count(), 1);
  assert.equal(await pg.evaluate(() => cur.cells.join()), cells);
  await done(pg);
});

test('paint survives a rebuild', async () => {
  const pg = await imported(MESSY);
  // third row from the bottom, 10 stitches right of the Back's centre; also one near the top
  const paint = () => pg.evaluate(() => {
    const I = pieceIsland(cur, cur.pieces[0]), mid = I.q0 + Math.floor((I.q1 - I.q0 + 1) / 2);
    return [cur.cells[(I.r1 - 2) * cur.cols + mid + 10], cur.cells[(I.r1 - 170) * cur.cols + mid - 5]];
  });
  await pg.evaluate(() => {
    const I = pieceIsland(cur, cur.pieces[0]), mid = I.q0 + Math.floor((I.q1 - I.q0 + 1) / 2);
    cur.cells[(I.r1 - 2) * cur.cols + mid + 10] = '#112233'; cur.cells[(I.r1 - 170) * cur.cols + mid - 5] = '#445566'; touch(); draw();
  });
  await giveRows(pg, '39 cm', 127);
  assert.deepEqual(await paint(), ['#112233', '#445566']);
  await done(pg);
});

test('edit line', async () => {
  const pg = await imported(MESSY);
  const back = await size(pg, 'Back');
  await card(pg, 'cdd5').locator('button', { hasText: 'Edit this line' }).click();
  assert.equal(await pg.inputValue('#readerPanel textarea'), 'Work cdd5 across next row.');
  await pg.fill('#readerPanel textarea', 'Work even for 10 rows.');
  await pg.locator('#readerPanel button', { hasText: 'Read it again' }).click();
  assert.equal(await card(pg, 'cdd5').count(), 0);
  assert.equal(await cards(pg).count(), 1);
  assert.equal((await size(pg, 'Back')).rows, back.rows + 10);
  assert.equal(await pg.evaluate(() => cur.importSource.text), MESSY, 'the original words are kept');
  await done(pg);
});

test('a missing gauge asks for both numbers', async () => {
  const pg = await imported(CREW.replace(/^.*(gauge|tension).*$/im, ''));
  const c = card(pg, 'gauge');
  assert.equal(await c.count(), 1);
  await c.locator('button', { hasText: 'Type the numbers' }).click();
  await pg.fill('#readerGaugeSts', '22');
  await pg.fill('#readerGaugeRows', '30');
  await pg.locator('#readerPanel button', { hasText: 'Use this' }).click();
  assert.deepEqual(await pg.evaluate(() => [cur.gsts, cur.grows]), [22, 30]);
  assert.equal(await cards(pg).count(), 0);
  assert.equal((await size(pg, 'Back')).rows, 177);
  await done(pg);
});

test('knit banner', async () => {
  const pg = await imported(MESSY);
  const rows = await pg.evaluate(() => readerBand && cur.pieces[0] && [pieceView(cur, cur.pieces[0]).rows - readerBand.r1, pieceView(cur, cur.pieces[0]).rows - readerBand.r0]);
  const knit = i => pg.evaluate(i => { knitPiece((cur.board || cur).pieces[i]); if ($('kdlg').open) $('kdlg').close('ok'); }, i);
  await knit(0);
  await pg.waitForTimeout(200);
  assert.equal(await pg.isVisible('#readerPanel'), false);
  assert.equal(await text(pg, '#readerBanner'), `The reader wasn't sure about rows ${rows[0]}–${rows[1]} of this piece.`);
  await pg.click('#knitBack');
  assert.equal(await pg.isVisible('#readerBanner'), false);
  await knit(2);
  await pg.waitForTimeout(200);
  assert.equal(await pg.isVisible('#readerBanner'), false, 'the sleeves have no open question');
  await done(pg);
});

test('print line', async () => {
  const pg = await imported(MESSY);
  const drawn = i => pg.evaluate(i => {
    const out = [], real = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { out.push(String(t)); return real.call(this, t, ...a); };
    selPiece = cur.pieces[i].id; printPages({ view: 'design', marks: true });
    CanvasRenderingContext2D.prototype.fillText = real; $('printArea').textContent = '';
    return out.filter(t => t.startsWith('The reader'));
  }, i);
  const back = await drawn(0);
  assert.ok(back.length >= 1);
  assert.match(back[0], /^The reader wasn't sure about rows \d+–\d+ of this piece\.$/);
  assert.deepEqual(await drawn(2), []);
  await done(pg);
});

test('plain english view', async () => {
  const pg = await imported(MESSY);
  await pg.click('#readerPlain');
  const t = await text(pg, '#readerPanel');
  assert.match(t, /Cast on 100 \(110\) sts/);
  assert.match(t, /Start with 110 stitches on the needle/);
  await pg.click('#readerPlain');
  assert.equal(await cards(pg).count(), 2);
  await done(pg);
});

// Every piece's box, in page pixels, against the chart area.
const outside = pg => pg.evaluate(() => {
  const st = $('stage').getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect(), m = M();
  return cur.pieces.filter(rec => {
    const I = pieceIsland(cur, rec), x = q => w.left + m.l + q * cellW(cur), y = r => w.top + m.t + r * cellH(cur);
    return x(I.q0) < st.left || x(I.q1 + 1) > st.right || y(I.r0) < st.top || y(I.r1 + 1) > st.bottom;
  }).map(r => r.name);
});

test('an imported board opens with all four pieces in view', async () => {
  for (const txt of [CREW, MESSY]) {
    const pg = await imported(txt);
    assert.deepEqual(await outside(pg), []);
    const z = await pg.evaluate(() => cur.zoom);
    assert.ok(z >= 2 && z < 6, `zoom ${z}`);
    await done(pg);
  }
});

test('a wide screen keeps the four pieces in one row', async () => {
  const pg = await imported(CREW, { viewport: { width: 1920, height: 1080 } });
  assert.deepEqual(await outside(pg), []);
  assert.equal(await pg.evaluate(() => new Set(cur.pieces.map(r => pieceIsland(cur, r).r1)).size), 1);
  await done(pg);
});

test('phone: the panel fits and the highlighted rows stay in sight', async () => {
  const pg = await imported(MESSY, { viewport: { width: 390, height: 844 } });
  assert.ok(await pg.isVisible('#readerPanel'));
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.equal(await pg.evaluate(() => $('readerPanel').scrollWidth > $('readerPanel').clientWidth), false);
  const seen = await pg.evaluate(() => {
    const I = pieceIsland(cur, cur.pieces[0]), w = $('cvWrap').getBoundingClientRect(), m = M();
    const mid = w.top + m.t + (I.r0 + (readerBand.r0 + readerBand.r1 + 1) / 2) * cellH(cur);
    return mid > $('stage').getBoundingClientRect().top && mid < $('readerPanel').getBoundingClientRect().top;
  });
  assert.ok(seen);
  await done(pg);
});

test('an ordinary pattern has no reader', async () => {
  const pg = await openApp();
  await pg.evaluate(() => { const p = newPattern(null); openPattern(p); });
  assert.equal(await pg.isVisible('#readerSec'), false);
  assert.equal(await pg.isVisible('#readerPanel'), false);
  await done(pg);
});

test('carried paint matches rows from the bottom and columns from the centre', () => {
  const { carryPaint } = require('../js/pattern/rebuild.js');
  const old = { cols: 3, rows: 2, cells: ['', '#a', '', '#b', '', '#c'] };
  const next = { cols: 5, rows: 3, cells: ['', '', '', '', '', '', '', '', '', '', '', '', '', '-', ''] };
  assert.deepEqual(carryPaint(old, next), ['', '', '', '', '', '', '', '#a', '', '', '', '#b', '', '-', '']);
});

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]]) {
  test(`${name}: with the questions open the bottom bar is still in reach and some mat shows`, async () => {
    const pg = await imported(MESSY, { viewport });
    assert.ok(await pg.isVisible('#readerPanel'));
    await pg.waitForFunction(() => !document.querySelector('.toast.show'), null, { timeout: 8000 });
    await pg.waitForTimeout(300);
    const dir = path.join(ROOT, 'docs/explore/round3/built');
    await pg.screenshot({ path: path.join(dir, `questions-${name}.png`) });
    const r = await pg.evaluate(() => {
      const hit = e => { const b = e.getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return b.width > 0 && e.contains(at); };
      const bar = [...document.querySelectorAll('#toolbar button')].filter(b => b.offsetParent);
      const st = $('stage').getBoundingClientRect();
      let mat = 0;
      for (let y = st.top + 5; y < st.bottom; y += 10) if (document.elementFromPoint(st.left + 40, y) === $('cv')) mat += 10;
      return { covered: bar.filter(b => !hit(b)).map(b => b.id || b.getAttribute('aria-label') || b.textContent), n: bar.length, mat, close: hit($('readerClose')) };
    });
    assert.ok(r.n >= 11, 'bar buttons: ' + r.n);
    assert.deepEqual(r.covered, []);
    assert.ok(r.mat >= 80, 'mat showing: ' + r.mat);
    assert.ok(r.close);
    await done(pg);
  });
}
