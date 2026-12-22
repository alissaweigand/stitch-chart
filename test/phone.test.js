// Phone manners: seam handles start put away, a whole sweater opens bigger, and the piece bubble stays in reach.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, ROOT } = require('./helpers');
const { studioPage, openEnd, PHONE, DESK } = require('./studio-helpers');

const SIDEWAYS = { width: 844, height: 390 };
const MESSY = fs.readFileSync(path.join(ROOT, 'test/fixtures/patterns/messy.txt'), 'utf8');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });
const done = async pg => { assert.deepEqual(pg.errors, []); await pg.ctx.close(); };

/* ---------- seam handles ---------- */
const handles = pg => pg.evaluate(() => ({ pressed: $('studioHandles').getAttribute('aria-pressed'),
  shown: [...document.querySelectorAll('.seam-handle')].filter(e => e.checkVisibility({ visibilityProperty: true })).length }));
const back = async pg => { await pg.click('#studioBack'); await pg.waitForFunction(() => !studio.open); };

test('upright phone: seam handles start hidden, and her choice holds until reload', async () => {
  const pg = await studioPage({ viewport: PHONE });
  await openEnd(pg);
  assert.deepEqual(await handles(pg), { pressed: 'false', shown: 0 });
  await pg.click('#studioHandles'); await pg.waitForTimeout(200);
  let h = await handles(pg);
  assert.equal(h.pressed, 'true'); assert.ok(h.shown >= 4, `handles ${h.shown}`);
  await back(pg); await openEnd(pg);
  h = await handles(pg);
  assert.equal(h.pressed, 'true'); assert.ok(h.shown >= 4, `after Back, handles ${h.shown}`);
  await done(pg);
});

for (const viewport of [SIDEWAYS, DESK]) {
  test(`seam handles start shown at ${viewport.width}x${viewport.height}`, async () => {
    const pg = await studioPage({ viewport });
    await openEnd(pg);
    const h = await handles(pg);
    assert.equal(h.pressed, 'true'); assert.ok(h.shown >= 4, `handles ${h.shown}`);
    await done(pg);
  });
}

/* ---------- the whole sweater's layout ---------- */
// today's board: the four parts in one row
const oneRow = pg => pg.evaluate(() => {
  const p = boardFrom('row', [
    { name: 'Back', kind: 'back', g: bodyPiece(true) }, { name: 'Front', kind: 'front', g: bodyPiece(false) },
    { name: 'Left sleeve', kind: 'sleeve', arm: 'left', g: sleeve() }, { name: 'Right sleeve', kind: 'sleeve', arm: 'right', g: sleeve(), mirror: true }], null);
  store.patterns.pop();
  return { cols: p.cols, rows: p.rows, cells: p.cells.join(), zoom: Math.floor(fitZoom(p) * 10) / 10 };
});
const layout = pg => pg.evaluate(() => {
  const at = rec => pieceIsland(cur, rec), all = cur.pieces.map(at);
  const st = $('stage').getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect(), m = M(), bar = $('bottomBar').getBoundingClientRect();
  return { zoom: cur.zoom, cols: cur.cols, rows: cur.rows, cells: cur.cells.join(),
    pieces: cur.pieces.map(r => ({ name: r.name, kind: r.kind, arm: r.arm, ...at(r) })),
    margin: [Math.min(...all.map(i => i.q0)), Math.min(...all.map(i => i.r0)), cur.cols - 1 - Math.max(...all.map(i => i.q1)), cur.rows - 1 - Math.max(...all.map(i => i.r1))],
    seen: all.every(I => w.left + m.l + I.q0 * cellW(cur) >= st.left && w.left + m.l + (I.q1 + 1) * cellW(cur) <= st.right &&
      w.top + m.t + I.r0 * cellH(cur) >= st.top && w.top + m.t + (I.r1 + 1) * cellH(cur) <= bar.top) };
});
// each seam's letter and which stitches of which pieces it pairs, counted from the piece's own corner
const letters = pg => pg.evaluate(() => {
  const own = pt => {
    const rec = cur.pieces.find(r => { const I = pieceIsland(cur, r); return pt.q >= I.q0 - 1 && pt.q <= I.q1 + 2 && pt.r >= I.r0 - 1 && pt.r <= I.r1 + 2; });
    const I = pieceIsland(cur, rec); return `${rec.name} ${pt.q - I.q0},${pt.r - I.r0}`;
  };
  return boardSeams(cur).map(s => s.letter + ': ' + s.pairs.map(pair => pair.map(edge => edge.map(own).join(' ')).join(' = ')).join(' & '));
});

test('upright phone: a new Whole sweater stacks the sleeves and opens much bigger', async () => {
  const pg = await studioPage({ viewport: PHONE });
  const was = await oneRow(pg), now = await layout(pg);
  assert.ok(now.zoom >= 1.5 * was.zoom, `zoom ${was.zoom} -> ${now.zoom}`);
  assert.ok(now.seen, 'all four pieces in sight, above the bar');
  assert.deepEqual(now.margin, [12, 12, 12, 12]);
  const [bk, fr, l, r] = now.pieces;
  assert.deepEqual(now.pieces.map(p => [p.name, p.kind, p.arm]), [['Back', 'back', undefined], ['Front', 'front', undefined], ['Left sleeve', 'sleeve', 'left'], ['Right sleeve', 'sleeve', 'right']]);
  assert.equal(fr.q0 - bk.q1 - 1, 6);
  assert.equal(l.r0 - bk.r1 - 1, 6); assert.equal(r.r0 - fr.r1 - 1, 6);
  assert.ok(r.q0 - l.q1 - 1 >= 6);
  assert.equal((await letters(pg)).length, 6);
  await pg.evaluate(() => doUndo());
  assert.equal((await layout(pg)).cells, now.cells, 'undo straight away changes nothing');
  await openEnd(pg);
  const gaps = await pg.evaluate(() => studio.assembly.seamKeys.map(k => studio.assembly.seamGap(k)));
  assert.equal(gaps.length, 8); assert.ok(Math.max(...gaps) <= 0.3, `open seams ${gaps}`);
  await done(pg);
});

test('stacked sleeves keep the same seam pairs', async () => {
  const pg = await studioPage({ viewport: DESK });
  const row = await letters(pg);
  await done(pg);
  const phone = await studioPage({ viewport: PHONE });
  assert.deepEqual(await letters(phone), row);
  await done(phone);
});

for (const viewport of [{ width: 1440, height: 900 }, SIDEWAYS]) {
  test(`one row, as before, at ${viewport.width}x${viewport.height}`, async () => {
    const pg = await studioPage({ viewport });
    const was = await oneRow(pg), now = await layout(pg);
    assert.equal(now.cells, was.cells); assert.equal(now.cols, was.cols); assert.equal(now.rows, was.rows);
    // and a board that already exists is left alone when the phone is turned upright
    await pg.setViewportSize(PHONE); await pg.evaluate(() => openPattern(cur));
    assert.equal((await layout(pg)).cells, was.cells);
    await done(pg);
  });
}

/* ---------- the piece bubble ---------- */
// every control of the bubble is what a finger at its centre would touch (scrolling inside the bubble if it must)
const blocked = pg => pg.evaluate(() => {
  const box = $('pieceBox');
  if (box.hidden || !box.checkVisibility({ visibilityProperty: true })) return ['no bubble'];
  return ['pieceName', 'pieceDup', 'pieceKnit', 'piece3d', 'pieceRemove'].filter(id => {
    const el = $(id), b = () => el.getBoundingClientRect(), bb = box.getBoundingClientRect();
    if (b().top < bb.top || b().bottom > bb.bottom) box.scrollTop += b().top - bb.top - 4;
    const r = b(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !(hit === el || el.contains(hit)) || r.left < 0 || r.right > innerWidth;
  });
});
// scroll the mat so the piece's top or bottom row sits at the given height of the chart area (0 top, 1 bottom)
const park = (pg, edge, frac, side) => pg.evaluate(([edge, frac, side]) => {
  const st = $('stage'), w = () => $('cvWrap').getBoundingClientRect(), m = M(), I = pieceIsland(cur, cur.pieces.find(r => r.id === selPiece));
  const s = st.getBoundingClientRect();
  st.scrollTop += w().top + m.t + (edge === 'top' ? I.r0 : I.r1 + 1) * cellH(cur) - (s.top + frac * st.clientHeight);
  const x = w().left + m.l + (I.q0 + I.q1 + 1) / 2 * cellW(cur);
  st.scrollLeft += x - (side === 'left' ? s.left : side === 'right' ? s.right : s.left + s.width / 2);
  draw();
}, [edge, frac, side]);
async function places(pg, what) {
  for (const zoom of [5, 16]) {   // at 16 a body piece is larger than the mat
    await pg.evaluate(z => { cur.zoom = z; syncControls(); draw(); }, zoom);
    for (const [edge, frac] of [['top', .08], ['top', .55], ['bottom', .97], ['bottom', .4], ['top', -.6]]) {
      for (const side of ['centre', 'left', 'right']) {
        await park(pg, edge, frac, side);
        assert.deepEqual(await blocked(pg), [], `${what}: zoom ${zoom}, ${edge} at ${frac}, ${side}`);
      }
    }
  }
}

for (const viewport of [PHONE, SIDEWAYS]) {
  test(`the piece bubble is never covered at ${viewport.width}x${viewport.height}`, async () => {
    const pg = await studioPage({ viewport });
    await pg.evaluate(() => selectPiece(cur.pieces[0].id));
    await places(pg, 'plain');
    await done(pg);
  });

}

// the last two are too short for the whole bubble with the questions up: it scrolls, and lies over the bar if it must
for (const viewport of [PHONE, SIDEWAYS, { width: 375, height: 667 }, { width: 320, height: 568 }]) {
  test(`the piece bubble is never covered with the questions open at ${viewport.width}x${viewport.height}`, async () => {
    const pg = await openApp({ skipHome: false, viewport });
    await pg.click('#importPatternBtn');
    await pg.fill('#importText', MESSY);
    if (await pg.isVisible('#importSizes')) await pg.locator('#importSizes button', { hasText: /^M/ }).click();
    await pg.click('#importMake'); await pg.waitForTimeout(500);
    assert.ok(await pg.isVisible('#readerPanel'));
    await pg.evaluate(() => selectPiece(cur.pieces[0].id));
    assert.deepEqual(await blocked(pg), [], 'as it opens');
    await places(pg, 'questions');
    await done(pg);
  });
}
