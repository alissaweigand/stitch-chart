const test = require('node:test');
const assert = require('node:assert/strict');
const {shapePiece} = require('../js/pattern/shape.js');

const G = {sts: 22, rows: 30};

// The stitch runs of a grid row, as [start, end) pairs.
function runs(s, r) {
  const out = [];
  for (let c = 0; c < s.cols; c++) {
    if (s.cells[r * s.cols + c] !== '') continue;
    const last = out[out.length - 1];
    if (last && last[1] === c) last[1]++;
    else out.push([c, c + 1]);
  }
  return out;
}
const width = (s, r) => runs(s, r).reduce((n, [a, b]) => n + b - a, 0);
// Row counted from the cast-on edge, 1 = first row knitted.
const up = (s, n) => width(s, s.rows - n);

const back = [
  {op: 'castOn', sts: 106, line: 1},
  {op: 'length', cm: 5, from: 'cast-on', note: 'rib', line: 2},
  {op: 'length', cm: 39, from: 'cast-on', line: 3},
  {op: 'mark', at: 'armhole', line: 3},
  {op: 'edgeBindOff', sts: 4, rows: 2, line: 4},
  {op: 'shape', delta: -1, every: 2, times: 4, where: 'ends', line: 5},
  {op: 'length', cm: 20, from: 'armhole', line: 6},
  {op: 'bindOffAll', line: 7},
];

test('crew back M', () => {
  const s = shapePiece(back, G);
  assert.equal(s.rows, 177);
  assert.equal(s.cols, 106);
  assert.equal(s.cells.length, 106 * 177);
  for (let n = 1; n <= 117; n++) assert.equal(up(s, n), 106, `row ${n}`);
  for (let n = 118; n <= 177; n++) assert.ok(up(s, n) <= 102, `row ${n}`);
  assert.equal(up(s, 177), 90);
  assert.ok(s.assumptions.some(a => a.line === 3 && a.text.includes('39 cm → 117 rows')));
  assert.deepEqual(s.problems, []);
});

test('bind-offs take one edge per row, right edge first', () => {
  const s = shapePiece(back, G);
  assert.deepEqual(runs(s, s.rows - 118), [[0, 102]]);
  assert.deepEqual(runs(s, s.rows - 119), [[4, 102]]);
});

test('centred decreases', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 31, line: 1},
    {op: 'shape', delta: -1, every: 2, times: 5, where: 'ends', line: 2},
    {op: 'bindOffAll', line: 3},
  ], G);
  assert.equal(s.rows, 10);
  for (let r = 0; r < s.rows; r++) {
    const all = runs(s, r);
    assert.equal(all.length, 1);
    assert.ok(Math.abs(all[0][0] - (s.cols - all[0][1])) <= 1);
  }
  // every RS row: the first decrease is on the first of each pair of rows
  assert.deepEqual([1, 2, 3, 4, 9, 10].map(n => up(s, n)), [29, 29, 27, 27, 21, 21]);
});

test('increases every Nth row widen the chart, on the Nth row', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 40, line: 1},
    {op: 'shape', delta: 1, every: 8, times: 3, where: 'ends', line: 2},
  ], G);
  assert.equal(s.rows, 24);
  assert.equal(s.cols, 46);
  assert.deepEqual([7, 8, 16, 24].map(n => up(s, n)), [40, 42, 44, 46]);
  assert.deepEqual(runs(s, s.rows - 1), [[3, 43]]);
});

test('neck splits', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 100, line: 1},
    {op: 'rows', rows: 10, line: 2},
    {op: 'neck', centre: 20, line: 3},
    {op: 'shape', delta: -1, every: 2, times: 3, where: 'neck', line: 4},
    {op: 'bindOffAll', line: 5},
  ], G);
  assert.equal(s.rows, 17);
  assert.equal(runs(s, s.rows - 10).length, 1);
  assert.deepEqual(runs(s, s.rows - 11), [[0, 40], [60, 100]]);
  assert.deepEqual(runs(s, 0), [[0, 37], [63, 100]]);
});

test('rowsByLine', () => {
  const s = shapePiece(back, G);
  const [a, b] = s.rowsByLine[4];
  assert.equal(b - a + 1, 2);
  assert.deepEqual([a, b], [177 - 119, 177 - 118]);
  assert.deepEqual(s.rowsByLine[2], [177 - 15, 176]);
  assert.equal(s.rowsByLine[1], undefined);
});

test('gap works straight', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 50, line: 1},
    {op: 'length', cm: 10, from: 'cast-on', line: 2},
    {op: 'gap', line: 3, questionId: 'q1'},
    {op: 'length', cm: 20, from: 'cast-on', line: 4},
    {op: 'bindOffAll', line: 5},
  ], G);
  assert.equal(s.rows, 60);
  for (let r = 0; r < s.rows; r++) assert.equal(width(s, r), 50);
  assert.deepEqual(s.rowsByLine[3], [0, 29]);
});

test('a gap with no length after it still points at a row', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 50, line: 1},
    {op: 'rows', rows: 6, line: 2},
    {op: 'gap', line: 3, questionId: 'q1'},
    {op: 'bindOffAll', line: 4},
  ], G);
  assert.deepEqual(s.rowsByLine[3], [0, 0]);
});

test('never below one stitch', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 10, line: 1},
    {op: 'shape', delta: -1, every: 2, times: 8, where: 'ends', line: 2},
    {op: 'edgeBindOff', sts: 9, rows: 2, line: 3},
    {op: 'neck', centre: 30, line: 4},
    {op: 'bindOffAll', line: 5},
  ], G);
  assert.ok(s.problems.some(p => p.line === 2));
  assert.equal(s.problems.filter(p => p.line === 2).length, 1);
  assert.ok(s.problems.some(p => p.line === 3));
  assert.ok(s.problems.some(p => p.line === 4));
  for (let r = 0; r < s.rows; r++) assert.ok(width(s, r) >= 1, `row ${r}`);
});

test('binding off both shoulders finishes without an empty row', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 36, line: 1},
    {op: 'neck', centre: 20, line: 2},
    {op: 'edgeBindOff', sts: 4, rows: 4, line: 3},
    {op: 'bindOffAll', line: 4},
  ], G);
  assert.deepEqual(s.problems, []);
  assert.equal(s.rows, 4);
  assert.deepEqual([1, 2, 3, 4].map(n => up(s, n)), [16, 12, 8, 4]);
});

test('a length already passed, and a missing cast on, are reported', () => {
  const long = shapePiece([
    {op: 'castOn', sts: 20, line: 1},
    {op: 'rows', rows: 40, line: 2},
    {op: 'length', cm: 5, from: 'cast-on', line: 3},
    {op: 'length', cm: 5, from: 'armhole', line: 4},
  ], G);
  assert.deepEqual(long.problems.map(p => p.line), [3, 4]);
  const none = shapePiece([{op: 'rows', rows: 4, line: 9}], G);
  assert.equal(none.rows, 0);
  assert.equal(none.problems.length, 1);
});

test('several stitches at once, at the neck and the edges', () => {
  const s = shapePiece([
    {op: 'castOn', sts: 100, line: 1},
    {op: 'neck', centre: 20, line: 2},
    {op: 'shape', delta: -3, every: 2, times: 2, where: 'neck', line: 3},
    {op: 'shape', delta: -2, every: 2, times: 1, where: 'ends', line: 4},
  ], G);
  assert.deepEqual(runs(s, 0), [[2, 34], [66, 98]]);
  assert.deepEqual(s.problems, []);
});

test('a neck that starts while the armhole is still shaping', () => {
  const armhole = [
    {op: 'castOn', sts: 60, line: 1},
    {op: 'rows', rows: 10, line: 2},
    {op: 'mark', at: 'armhole', line: 3},
    {op: 'edgeBindOff', sts: 4, rows: 2, line: 3},
    {op: 'shape', delta: -1, every: 2, times: 5, where: 'ends', line: 4},
  ];
  const s = shapePiece([...armhole,
    {op: 'length', cm: 2, from: 'armhole', line: 5},      // 6 rows, inside the 12 rows of shaping
    {op: 'mark', at: 'neck', line: 6},
    {op: 'neck', centre: 0, line: 6},
    {op: 'shape', delta: -1, every: 4, times: 3, where: 'neck', line: 6},
    {op: 'length', cm: 10, from: 'armhole', line: 7},
  ], G);
  assert.deepEqual(s.problems, []);
  assert.equal(s.rows, 40);
  assert.equal(runs(s, s.rows - 16).length, 1);
  assert.equal(runs(s, 0).length, 2);
  assert.equal(width(s, 0), 60 - 8 - 10 - 6);   // every armhole decrease still happens
});
