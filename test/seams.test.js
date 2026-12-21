// Seams: lettered A-F with numbered ticks between sweater pieces, worked out from piece kinds, drawn on the board only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// An empty board, then Add piece for each kind in order.
async function board(kinds, viewport) {
  const pg = await openApp({ skipHome: false, viewport });
  await pg.evaluate(kinds => {
    const p = newPattern(); p.name = 'Seams'; p.cols = 1; p.rows = 1; p.cells = ['-']; openPattern(p);
    kinds.forEach(k => addPieceOfKind(k)); touch();
  }, kinds);
  return pg;
}
const ALL = ['back', 'front', 'sleeve', 'sleeve'];
const rec = (pg, kind, i = 0) => pg.evaluate(([kind, i]) => cur.pieces.filter(r => r.kind === kind)[i].id, [kind, i]);

test('six letters', async () => {
  const pg = await board(ALL);
  assert.deepEqual(await pg.evaluate(() => boardSeams(cur).map(s => s.letter)), ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('shoulders pair the wearer\'s right', async () => {
  const pg = await board(ALL);
  const r = await pg.evaluate(() => {
    const A = boardSeams(cur).find(s => s.letter === 'A'), [fe, be] = A.pairs[0];
    const f = pieceIsland(cur, cur.pieces.find(r => r.kind === 'front')), b = pieceIsland(cur, cur.pieces.find(r => r.kind === 'back'));
    return { fq: fe[0].q, fmid: (f.q0 + f.q1) / 2, bq: be[0].q, bmid: (b.q0 + b.q1) / 2 };
  });
  assert.ok(r.fq < r.fmid, 'front edge in the front\'s left half');
  assert.ok(r.bq > r.bmid, 'back edge in the back\'s right half');
  await pg.ctx.close();
});

test('edges follow the shape', async () => {
  const pg = await board(['front']);
  const edges = () => pg.evaluate(() => { const rec = cur.pieces[0], v = pieceView(cur, rec), e = pieceEdges(v, 'front'); return { rows: v.rows, armStart: e.arm[0][0].r, side: e.side[0].length }; });
  let e = await edges();
  assert.equal(e.rows - e.armStart, 101);   // row 101 counted from the bottom
  assert.equal(e.side, 100);
  await pg.evaluate(() => {   // Shape: remove the bottom 20 rows
    const rec = cur.pieces[0], I = pieceIsland(cur, rec);
    for (let r = I.r1 - 19; r <= I.r1; r++) for (let q = I.q0; q <= I.q1; q++) cur.cells[r * cur.cols + q] = NS;
    touch();
  });
  e = await edges();
  assert.equal(e.rows - e.armStart, 81);
  assert.equal(e.side, 80);
  await pg.ctx.close();
});

test('ticks match', async () => {
  const pg = await board(ALL);
  const r = await pg.evaluate(() => {
    const out = { mismatch: 0, sideTicks: 0 };
    boardSeams(cur).forEach(s => {
      s.pairs.forEach((pr, i) => { if (s.ticks[2 * i].length !== s.ticks[2 * i + 1].length || !s.ticks[2 * i].length) out.mismatch++; });
      if (s.letter === 'E') out.sideTicks = s.ticks[0].length;
    });
    return out;
  });
  assert.equal(r.mismatch, 0);
  assert.equal(r.sideTicks, 10);
  await pg.ctx.close();
});

test('the right sleeve\'s front half goes to the front', async () => {
  const pg = await board(ALL);
  const r = await pg.evaluate(() => {
    const right = cur.pieces.find(r => r.kind === 'sleeve' && r.arm === 'right'), I = pieceIsland(cur, right), mid = (I.q0 + I.q1) / 2;
    const C = boardSeams(cur).find(s => s.letter === 'C'), f = pieceIsland(cur, cur.pieces.find(r => r.kind === 'front'));
    // the pair whose other edge lies in the front
    const pr = C.pairs.find(([a, b]) => b[0].q >= f.q0 && b[0].q <= f.q1);
    return { n: C.pairs.length, allRight: pr[0].every(pt => pt.q > mid), underarmFirst: pr[0][0].r > pr[0][pr[0].length - 1].r };
  });
  assert.equal(r.n, 2);
  assert.ok(r.allRight);
  assert.ok(r.underarmFirst, 'starts at the underarm, the lowest point');
  await pg.ctx.close();
});

test('seams need both sides', async () => {
  let pg = await board(['front']);
  assert.deepEqual(await pg.evaluate(() => boardSeams(cur)), []);
  await pg.ctx.close();
  pg = await board(['front', 'back']);
  const r = await pg.evaluate(() => boardSeams(cur).map(s => [s.letter, s.pairs.length]));
  assert.deepEqual(r, [['A', 1], ['B', 1], ['E', 1], ['F', 1]]);
  await pg.ctx.close();
});

// pixels close to terracotta over the mat (alpha .85 over #8FA88A)
test('drawn on the board only', async () => {
  const pg = await board(ALL);
  const r = await pg.evaluate(async () => {
    const near = (d, i) => Math.abs(d[i] - 174) < 8 && Math.abs(d[i + 1] - 101) < 8 && Math.abs(d[i + 2] - 61) < 10;
    const count = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (near(d, i)) n++; return n; };
    const A = boardSeams(cur).find(s => s.letter === 'A'), pt = A.pairs[0][0][0];
    const st = $('stage'), m = M(), cw = cellW(cur), ch = cellH(cur);
    st.scrollLeft = m.l + pt.q * cw - st.clientWidth / 2; st.scrollTop = m.t + pt.r * ch - st.clientHeight / 2; draw();
    const screen = count(cv), exported = count(draw(true));
    let calls = 0; const real = drawSeams; drawSeams = (...a) => { calls++; return real(...a); };   // accent-coloured knit ticks look like terracotta, so count calls
    const rec = cur.pieces.find(r => r.kind === 'front'); knitPiece(rec); startKnit({}); draw();
    const knitting = calls; stopKnit(); drawSeams = real;
    return { screen, exported, knitting };
  });
  assert.ok(r.screen > 20, 'terracotta on screen: ' + r.screen);
  assert.equal(r.exported, 0, "export");
  assert.equal(r.knitting, 0);
  await pg.ctx.close();
});

test('badges never overlap, even at zoom 2', async () => {
  const pg = await board(ALL, { width: 1900, height: 900 });   // wide enough to see the whole board
  const r = await pg.evaluate(() => {
    cur.zoom = 2; draw();
    const b = seamBadges.slice(); let hit = 0;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) < b[i].r + b[j].r) hit++;
    return { n: b.length, hit, all: b.map(p => [p.letter, p.x, p.y]), edges: boardSeams(cur).reduce((n, s) => n + s.pairs.length * 2, 0), vw: cv.width };
  });
  assert.equal(r.n, r.edges, 'one badge per edge: ' + JSON.stringify(r));
  assert.equal(r.hit, 0, JSON.stringify(r));
  await pg.ctx.close();
});
