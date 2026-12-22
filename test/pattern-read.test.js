// The pattern reader: written words to steps. No browser needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { readPattern, plainLine, GLOSSARY } = require('../js/pattern/read.js');
const { shapePiece } = require('../js/pattern/shape.js');

const load = name => fs.readFileSync(path.join(__dirname, 'fixtures', 'patterns', name), 'utf8');
const piece = (p, name) => p.pieces.find(x => x.name === name);
const bare = steps => steps.map(({ line, ...s }) => s);
const ops = steps => steps.map(s => s.op);
// A one-size body around the lines under test, so each rule can be tried alone.
const mini = (back, extra = '') => `${extra || 'Gauge: 22 sts and 30 rows = 10 cm.'}
BACK
${back}
FRONT
Work as for Back.
SLEEVES (make 2)
Cast on 40 sts. Shape cap: bind off 4 sts at beg of next 2 rows. Bind off.`;
const backOf = (text, opts) => piece(readPattern(text, opts), 'Back').steps;

test('sizes and brackets', () => {
  const p = readPattern(load('crew.txt'), { size: 1 });
  assert.deepEqual(p.sizes.map(s => s.label), ['S', 'M', 'L']);
  assert.equal(p.size, 1);
  assert.deepEqual(bare(piece(p, 'Back').steps)[0], { op: 'castOn', sts: 106 });
  assert.equal(backOf(load('crew.txt'))[0].sts, 98);
});

test('sizes without names are labelled by the first count', () => {
  const p = readPattern(mini('Cast on 98 (106) sts. Bind off.'), { size: 1 });
  assert.deepEqual(p.sizes.map(s => s.label), ['98 sts', '106 sts']);
  assert.equal(piece(p, 'Back').steps[0].sts, 106);
});

test('gauge', () => {
  const crew = readPattern(load('crew.txt'));
  assert.deepEqual(crew.gauge, { sts: 22, rows: 30 });
  assert.equal(crew.units, 'cm');
  const uk = readPattern(load('vneck-uk-inches.txt'));
  assert.deepEqual(uk.gauge, { sts: 20, rows: 28 });
  assert.equal(uk.units, 'in');
  const rib = piece(uk, 'Back').steps[1];
  assert.equal(rib.cm, 2 * 2.54);
  assert.equal(piece(uk, 'Back').steps[2].cm, 15.5 * 2.54);
});

test('back steps', () => {
  const p = readPattern(load('crew.txt'), { size: 1 });
  assert.equal(p.construction, 'set-in');
  assert.equal(p.refusal, null);
  assert.deepEqual(bare(piece(p, 'Back').steps), [
    { op: 'castOn', sts: 106 },
    { op: 'length', cm: 5, from: 'cast-on', note: 'k2 p2 rib' },
    { op: 'length', cm: 39, from: 'cast-on' },
    { op: 'mark', at: 'armhole' },
    { op: 'edgeBindOff', sts: 4, rows: 2 },
    { op: 'shape', delta: -1, every: 2, times: 4, where: 'ends' },
    { op: 'length', cm: 20, from: 'armhole' },
    { op: 'bindOffAll' },
  ]);
  assert.deepEqual(p.questions, []);
  assert.equal(piece(p, 'Back').steps[0].line, 6);
  assert.equal(piece(p, 'Back').steps[4].line, 7);
});

test('work as for back', () => {
  const p = readPattern(load('crew.txt'), { size: 1 });
  const back = piece(p, 'Back').steps, front = piece(p, 'Front').steps;
  assert.deepEqual(front.slice(0, 6), back.slice(0, 6));
  assert.deepEqual(bare(front.slice(6)), [
    { op: 'length', cm: 14, from: 'armhole' },
    { op: 'mark', at: 'neck' },
    { op: 'neck', centre: 22 },
    { op: 'shape', delta: -1, every: 2, times: 5, where: 'neck' },
    { op: 'length', cm: 20, from: 'armhole' },
    { op: 'bindOffAll' },
  ]);
});

test('sleeves make two', () => {
  const p = readPattern(load('crew.txt'), { size: 1 });
  const s = piece(p, 'Sleeve');
  assert.equal(s.count, 2);
  assert.equal(s.kind, 'sleeve');
  assert.equal(piece(p, 'Back').count, 1);
  assert.deepEqual(ops(s.steps), ['castOn', 'length', 'shape', 'length', 'mark', 'edgeBindOff', 'shape', 'edgeBindOff', 'bindOffAll']);
  assert.ok(p.assumptions.some(a => /knit two/i.test(a.text)));
});

test('UK terms', () => {
  const p = readPattern(load('vneck-uk-inches.txt'));
  assert.equal(p.refusal, null);
  assert.deepEqual(p.questions, []);
  assert.deepEqual(ops(piece(p, 'Back').steps), ['castOn', 'length', 'length', 'mark', 'edgeBindOff', 'shape', 'length', 'bindOffAll']);
  assert.deepEqual(bare(piece(p, 'Front').steps).filter(s => s.op === 'neck'), [{ op: 'neck', centre: 0 }]);
  assert.deepEqual(ops(piece(p, 'Sleeve').steps), ['castOn', 'length', 'shape', 'length', 'mark', 'edgeBindOff', 'shape', 'bindOffAll']);
});

test('plain english', () => {
  assert.match(plainLine('k2tog'), /knit 2 together/i);
  assert.match(plainLine('k2tog'), /lose 1 stitch/);
  assert.match(plainLine('Cast off 5 sts.'), /5 stitches/);
  assert.equal(GLOSSARY.kfb.delta, 1);
  assert.equal(GLOSSARY.ssk.delta, -1);
  const p = readPattern(load('crew.txt'), { size: 1 });
  assert.equal(p.lines.length, load('crew.txt').split('\n').length);
  assert.equal(p.lines[0].n, 1);
  for (const l of p.lines) if (l.text.trim()) assert.ok(l.plain, `no plain English for line ${l.n}`);
  assert.match(p.lines[5].plain, /Start with 106 stitches/);
  assert.equal(p.lines[5].piece, 'Back');
  assert.equal(p.lines[0].piece, null);
});

test('refuses other kinds', () => {
  const p = readPattern(load('cardigan.txt'));
  assert.equal(p.construction, 'cardigan');
  assert.match(p.refusal, /cardigan/);
  assert.match(p.refusal, /pullovers with set-in sleeves/);
  assert.deepEqual(p.pieces, []);
  const raglan = readPattern(load('crew.txt').replace('Harbour Pullover', 'Harbour Raglan'));
  assert.equal(raglan.construction, 'raglan');
  const round = readPattern(mini('Cast on 100 sts and join to work in the round. Bind off.'));
  assert.equal(round.construction, 'round');
  const drop = readPattern(`BACK\nCast on 90 sts. Work even until piece measures 60 cm. Bind off.\nFRONT\nWork as for Back.\nSLEEVES\nCast on 40 sts. Inc 1 st each end every 4th row 10 times. Bind off.`);
  assert.equal(drop.construction, 'drop-shoulder');
  assert.equal(readPattern('A lovely scarf.').construction, 'unknown');
  assert.ok(readPattern('A lovely scarf.').refusal);
});

test('a neckband knit in the round is still a set-in pullover', () => {
  const p = readPattern(load('crew.txt') + '\nNECKBAND\nWith a circular needle pick up 90 sts and work k2, p2 rib in the round for 3 cm.\n');
  assert.equal(p.construction, 'set-in');
});

test('unknown becomes a question', () => {
  const p = readPattern(load('messy.txt'), { size: 1 });
  assert.equal(p.refusal, null);
  const gap = piece(p, 'Back').steps.find(s => s.op === 'gap');
  const q = p.questions.find(x => x.id === gap.questionId);
  assert.equal(q.kind, 'line');
  assert.equal(q.piece, 'Back');
  assert.equal(q.line, gap.line);
  assert.match(q.ask, /cdd5/);
  const neck = p.questions.find(x => x.piece === 'Front' && x.ask.includes('...'));
  assert.ok(neck);
  assert.equal(new Set(p.questions.map(x => x.id)).size, p.questions.length);
});

test('never guesses a half-read sentence', () => {
  for (const s of ['Dec 1 st each end every RS row 4 times and at the same time shape neck.',
    'Dec 2 sts each end every row until it looks right.', 'Work even until piece measures 38.', 'Continue shaping as established.',
    'Cast on … sts.']) {
    assert.ok(ops(backOf(mini(`Cast on 100 sts. ${s} Bind off.`))).includes('gap'), s);
  }
  const wrong = readPattern(mini('Cast on 98 (106) sts. Bind off.', 'Sizes: S (M, L)\nGauge: 22 sts and 30 rows = 10 cm.'));
  assert.ok(wrong.questions.some(q => q.kind === 'line'));
});

test('no gauge asks', () => {
  const p = readPattern(mini('Cast on 100 sts. Bind off.', 'A nice sweater.'));
  assert.equal(p.gauge, null);
  const q = p.questions.find(x => x.id === 'gauge');
  assert.equal(q.ask, 'What gauge does the pattern give?');
  assert.equal(q.kind, 'number');
});

test('joins broken lines', () => {
  const p = readPattern(load('messy.txt'), { size: 1 });
  assert.deepEqual(ops(piece(p, 'Back').steps), ['castOn', 'length', 'length', 'gap', 'mark', 'edgeBindOff', 'shape', 'length', 'bindOffAll']);
  assert.equal(piece(p, 'Back').steps[2].cm, 39);
  assert.equal(p.questions.filter(q => q.piece === 'Back').length, 1);
});

test('dash skips', () => {
  const text = mini('Cast on 98 (106, 114) sts. Inc 1 st each end every 8th row 12 (14, –) times. Bind off.', 'Sizes: S (M, L)\nGauge: 22 sts and 30 rows = 10 cm.');
  assert.equal(backOf(text, { size: 1 }).find(s => s.op === 'shape').times, 14);
  assert.deepEqual(ops(backOf(text, { size: 2 })), ['castOn', 'bindOffAll']);
  assert.ok(!readPattern(text, { size: 2 }).questions.some(q => q.piece === 'Back'));
});

test('stated count disagrees', () => {
  const p = readPattern(mini('Cast on 100 sts. Bind off 4 sts at beg of next 2 rows (90 sts rem). Bind off.'));
  const q = p.questions.find(x => x.piece === 'Back');
  assert.equal(q.kind, 'number');
  assert.equal(q.suggest, 92);
  assert.match(q.ask, /90/);
  assert.match(q.ask, /92/);
});

test('follow-on shaping and "until N sts rem"', () => {
  const steps = backOf(mini('Cast on 60 sts. Inc 1 st each end every 6th row 4 times, then every 8th row 3 times. Dec 1 st each end of every RS row until 64 sts rem. Bind off.'));
  assert.deepEqual(bare(steps).slice(1, 4), [
    { op: 'shape', delta: 1, every: 6, times: 4, where: 'ends' },
    { op: 'shape', delta: 1, every: 8, times: 3, where: 'ends' },
    { op: 'shape', delta: -1, every: 2, times: 5, where: 'ends' },
  ]);
});

test('loads as classic scripts beside each other', () => {
  const ctx = vm.createContext({});
  for (const f of ['glossary.js', 'read.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'pattern', f), 'utf8'), ctx);
  assert.equal(vm.runInContext(`readPattern('BACK').construction`, ctx), 'unknown');
});

test('a needle size is not the list of sizes', () => {
  const p = readPattern(mini('Cast on 98 (106) sts. Bind off.', 'Needle size 4 mm.\nGauge: 22 sts and 30 rows = 10 cm.'), { size: 1 });
  assert.deepEqual(p.sizes.map(s => s.label), ['98 sts', '106 sts']);
});

test('the second side of a neck needs no question', () => {
  const p = readPattern(mini('Cast on 100 sts. Bind off centre 20 sts. Work each side separately. Join yarn and work other side to match, reversing shaping. Bind off.'));
  assert.deepEqual(p.questions, []);
});

test('plain lines read as sentences', () => {
  const p = readPattern(load('crew.txt'), { size: 1 });
  assert.match(p.lines[5].plain, /Change to stockinette\. Keep/);
  assert.match(p.lines[10].plain, /Work each side separately\./);
});

const heights = (p, size = p.gauge) => Object.fromEntries(p.pieces.map(x => [x.name, shapePiece(x.steps, size).rows]));
const neckShapes = text => bare(backOf(mini(`Cast on 100 sts. Bind off centre 20 sts. Work each side separately. ${text} Bind off.`))).filter(s => s.op === 'shape');
const cut = (delta, times, every = 2, where = 'neck') => ({ op: 'shape', delta, every, times, where });

test('neck-edge bind-offs and multi-stitch decreases are steps, not questions', () => {
  const want = [cut(-3, 1), cut(-2, 2), cut(-1, 3)];
  for (const text of [
    'At each neck edge, bind off 3 sts once, then 2 sts twice, then dec 1 st every RS row 3 times.',
    'Bind off 3 sts at neck edge once, then 2 sts twice, then dec 1 st at neck edge every RS row 3 times.',
    'At each neck edge cast off 3 sts once, 2 sts twice, then dec 1 st on every RS row 3 times.',
    'At neck edge, bind off 3 sts on next RS row, then 2 sts every other row twice, then 1 st every RS row 3 times.',
  ]) {
    assert.deepEqual(neckShapes(text), want, text);
    assert.deepEqual(readPattern(mini(`Cast on 100 sts. Bind off centre 20 sts. ${text} Bind off.`)).questions, [], text);
  }
  assert.deepEqual(neckShapes('Dec 2 sts each end every row 3 times.'), [cut(-2, 3, 1, 'ends')]);
});

test('shoulder bind-offs', () => {
  const unsplit = bare(backOf(mini('Cast on 60 sts. Shape shoulders: cast off 8 sts at beg of next 6 rows. Bind off.')));
  assert.deepEqual(unsplit.find(s => s.op === 'edgeBindOff'), { op: 'edgeBindOff', sts: 8, rows: 6 });
  // Each side of a split neck is worked alone, so "3 times" is 6 rows across the piece.
  for (const text of ['At each armhole edge, bind off 8 sts every RS row 3 times.', 'Bind off 8 sts at beg of next 3 RS rows.',
    'Cast off 8 sts at armhole edge 3 times.']) {
    const steps = bare(backOf(mini(`Cast on 100 sts. Bind off centre 20 sts. ${text} Bind off.`)));
    assert.deepEqual(steps.find(s => s.op === 'edgeBindOff'), { op: 'edgeBindOff', sts: 8, rows: 6 }, text);
  }
});

test('front and back come out the same height', () => {
  for (const name of ['crew.txt', 'messy.txt', 'vneck-uk-inches.txt']) {
    for (const size of [0, 1]) {
      const p = readPattern(load(name), { size });
      const h = heights(p);
      assert.equal(h.Front, h.Back, `${name} size ${size}`);
      for (const x of p.pieces) assert.deepEqual(shapePiece(x.steps, p.gauge).problems, [], `${name} ${x.name}`);
    }
  }
});

test('a gap with no later length carries on to the Back height, and says so', () => {
  const p = readPattern(load('messy.txt'), { size: 1 });
  const front = piece(p, 'Front').steps;
  assert.deepEqual(bare(front.slice(-3)).map(s => s.op), ['gap', 'length', 'bindOffAll']);
  assert.ok(p.assumptions.some(a => a.piece === 'Front' && /straight.*Back/i.test(a.text)));
  // The sleeve cap as written is only the two bind-offs, so it ends 8 narrower than its widest row.
  const s = shapePiece(piece(p, 'Sleeve').steps, p.gauge);
  assert.equal(s.cells.slice(0, s.cols).filter(c => c === '').length, 64);
});

test('"until it matches the back" is read', () => {
  for (const s of ['Work even until piece measures same as Back to shoulder.', 'Continue straight until Front matches Back.']) {
    const p = readPattern(mini('Cast on 100 sts. Work even until piece measures 40 cm. Bind off.').replace('Work as for Back.', `Cast on 100 sts. ${s} Bind off.`));
    assert.deepEqual(p.questions, [], s);
    assert.equal(piece(p, 'Front').steps.find(x => x.op === 'length').cm, 40, s);
  }
});

test('shaping that cannot work becomes a question', () => {
  const p = readPattern(mini('Cast on 10 sts. Dec 1 st each end every RS row 8 times. Bind off.'));
  const q = p.questions.find(x => x.piece === 'Back');
  assert.equal(q.kind, 'line');
  assert.equal(q.line, 3);
  assert.match(q.ask, /below 1 stitch/);
});

// Ways real patterns write things. The wording here is our own.
const quiet = (p, name) => assert.deepEqual(p.questions.filter(q => !name || q.piece === name).map(q => q.ask), []);
const sized = (back, size = 1) => readPattern(mini(back, 'SIZE\nAdult XS[S, M]\nGauge: 22 sts and 30 rows = 10 cm.'), { size });

test('square brackets and a size label with a word before it', () => {
  const p = sized('Cast on 90[96, 102] sts. Bind off.');
  assert.deepEqual(p.sizes.map(s => s.label), ['XS', 'S', 'M']);
  assert.equal(piece(p, 'Back').steps[0].sts, 96);
  const ages = readPattern(mini('Cast on 60 (64, 70) sts. Bind off.', 'Size:\n2 (4, 6) years\nGauge: 6 sts and 7.5 rows = 1 inch'));
  assert.deepEqual(ages.sizes.map(s => s.label), ['2', '4', '6']);
  assert.deepEqual(ages.gauge, { sts: 24, rows: 30 });
});

test('the gauge is found after an earlier mention of the word', () => {
  const p = readPattern(mini('Cast on 90 sts. Bind off.', 'Use the needles that give the gauge below.\nYarn and needles and buttons and many other notions are listed here at some length, so that the two mentions are well apart from each other on the page, as they often are.\nGAUGE\n20 sts/26 rows = 4 inches/10 cm in stockinette.'));
  assert.deepEqual(p.gauge, { sts: 20, rows: 26 });
});

test('both units, "preferred length", needles and yarn tails', () => {
  const p = sized('With two strands held together and smaller needles, cast on 90[96, 102] sts, leaving a long tail for sewing, about 1 m.\nWork even in St st until piece measures 13[14, 15] inches/ 33[35, 38] cm, or preferred length, from the cast on edge ending with a WS row.\nBind off.');
  quiet(p, 'Back');
  assert.equal(piece(p, 'Back').steps.find(s => s.op === 'length').cm, 35);
  const q = readPattern(mini('CO 80 sts on smaller needles. Work in K1, P1 ribbing for 2". Work even until piece measures 6", excluding ribbing. BO 4 sts beg next two rows. BO rem sts.'));
  quiet(q, 'Back');
  assert.equal(piece(q, 'Back').steps.filter(s => s.op === 'length')[1].cm, 8 * 2.54);
});

test('rows written out one at a time', () => {
  const p = readPattern(mini(`Cast on 60 sts.
Row 1 [RS]: P2, *k1, p2; rep from * to end.
Row 2 [WS]: K2, *p1, k2; rep from * to end.
Rep last 2 rows 3 more times.
Next row [RS]: K10, k2tog, knit to last 12 sts, ssk, k10. 2 sts dec'd.
Next row (WS): Purl.
Repeat last 2 rows: 4 more time(s).
50 sts remain.
Next row: K2, M1L, knit to last 2 sts, M1R, k2.
Bind off.`));
  quiet(p, 'Back');
  const s = shapePiece(piece(p, 'Back').steps, p.gauge);
  assert.equal(s.rows, 8 + 10 + 1);
  assert.equal(s.cells.slice(-s.cols).filter(c => c === '').length, 60);
  assert.equal(s.cells.slice(0, s.cols).filter(c => c === '').length, 52);
});

test('blocks for other sizes, short sleeves and optional extras are left out', () => {
  const p = sized(`Cast on 90[96, 102] sts.
Sizes XS[-, M] only:
Next row [RS]: K2, k2tog, knit to last 4 sts, ssk, k2. 2 sts dec'd.
All sizes:
Optional darts:
Turn and wrap in a way nobody can draw.
No darts:
Work 4 rows even. Bind off.`);
  quiet(p, 'Back');
  assert.deepEqual(ops(piece(p, 'Back').steps), ['castOn', 'rows', 'bindOffAll']);
  const s = readPattern(mini('Cast on 90 sts. Bind off.').replace('Cast on 40 sts.', 'Short Sleeves\nCast on 70 sts.\nLong Sleeves\nCast on 40 sts.\nSleeve Caps'));
  assert.deepEqual(piece(s, 'Sleeve').steps.filter(x => x.op === 'castOn').map(x => x.sts), [40]);
});

test('headings, neck stitches on a holder, and the other side mirrored', () => {
  const p = readPattern(mini(`Cast on 80 sts. Work even until piece measures 30 cm.
Armhole:
BO 4 sts at beg of next 2 rows, 2 sts at beg of next 2 rows, 1 st(s) at beg of next 2 rows.
Work even until armhole measures 8 cm.
Shape Neck:
Work both sides at the same time. Work 26 sts. Slip the next 14 sts to a holder. With a second ball of yarn, work remaining 26 sts.
Dec 1 st at neck edge every row 4 times. Work even until armhole measures 14 cm. Bind off.`));
  quiet(p, 'Back');
  assert.deepEqual(bare(piece(p, 'Back').steps).filter(s => s.op === 'edgeBindOff').map(s => s.sts), [4, 2, 1]);
  assert.deepEqual(bare(piece(p, 'Back').steps).find(s => s.op === 'neck'), { op: 'neck', centre: 14 });
  const two = readPattern(mini('Cast on 80 sts. Bind off centre 20 sts.\nShape right neck edge:\nDec 1 st at neck edge every row 3 times.\nShape left neck edge:\nSomething quite unreadable.\nDec 1 st at neck edge every row 3 times.'));
  quiet(two, 'Back');
  assert.equal(piece(two, 'Back').steps.filter(s => s.op === 'shape').length, 1);
  assert.ok(two.assumptions.some(a => /other side/i.test(a.text)));
});

test('as for Back, however far', () => {
  const base = mini('Cast on 80 sts. Work even until piece measures 30 cm. Shape armholes: bind off 4 sts at beg of next 2 rows. Work even until armhole measures 20 cm. Bind off.');
  for (const s of ['Work same as Back through underarm shaping.', 'Work as for Back to ***.', 'Work same as Back.']) {
    const p = readPattern(base.replace('Work as for Back.', `${s} Work even until armhole measures 20 cm. Bind off.`));
    quiet(p, 'Front');
    assert.equal(heights(p).Front, heights(p).Back, s);
  }
});

test('a neck split written as a row, unread short rows asked about once', () => {
  const p = readPattern(mini(`Cast on 60 sts. Bind off 2 sts at beg of next 2 rows. Continue to work even until armhole from beg of underarm shaping measures: 4 cm.
Separate front neckline and shoulders:
Next row [RS]: K 20, leave them on a holder, bind off next 16 sts for front neck, knit to end.
Beg with a WS row.
Next row [RS]: Bind off 2 sts at beg of row, knit to end. 18 sts remain.
Short row 1: Bind off 3 sts, k 9, turn.
Short row 2: Work DS, purl to end.
Short row 3: Bind off 3 sts, k 3, turn.
Bind off.`));
  assert.deepEqual(bare(piece(p, 'Back').steps).find(s => s.op === 'neck'), { op: 'neck', centre: 16 });
  assert.equal(p.questions.filter(q => q.piece === 'Back').length, 1);
});

test('a size block inside the other sleeve length stays unused', () => {
  const s = readPattern(mini('Cast on 90 (96, 102) sts. Bind off.', 'Sizes: XS (S, M)\nGauge: 22 sts and 30 rows = 10 cm.').replace('Cast on 40 sts.',
    'Short Sleeves\nCast on 70 sts.\nSizes XS (S, -) only:\nWork 4 rows even.\nAll sizes:\nWork 4 rows even.\nLong Sleeves\nCast on 40 sts.'), { size: 1 });
  assert.deepEqual(ops(piece(s, 'Sleeve').steps).slice(0, 2), ['castOn', 'mark']);
});

test('a "Body" sub-heading stays in its piece', () => {
  const p = readPattern(mini('Cast on 60 sts.\nBody\nWork 10 rows even. Bind off.'));
  assert.deepEqual(ops(piece(p, 'Back').steps), ['castOn', 'rows', 'bindOffAll']);
});

test('three-part neck row, rows short of the Back, and small asides', () => {
  const p = readPattern(mini(`Cast on 60 sts. Work even until piece measures 30 cm. Bind off 3 sts at beg of next 2 rows.
Work even until armhole measures 18 cm. Bind off.`).replace('Work as for Back.', `Work as for Back to ***.
Knit until work measures 8 cm or 14 rows shorter than the Back.
Shape right front neck:
Row 1 [RS]: Patt 20 sts and place these sts on holder, patt 14 sts and place these sts on holder, patt 20 sts to end.
Work even until armhole measures 18 cm. Bind off.`));
  quiet(p, 'Front');
  assert.deepEqual(bare(piece(p, 'Front').steps).find(s => s.op === 'neck'), { op: 'neck', centre: 14 });
  assert.equal(heights(p).Front, heights(p).Back);
  quiet(readPattern(mini('Cast on 60 sts. The last 2 rows establish the fabric. Work M1L as knit or purl. Work 4 rows even in patt, working new sts into pattern. Work even in patt (if necessary) until piece measures 30 cm. Bind off.')), 'Back');
});

test('a length counted from the underarm is an armhole length', () => {
  const steps = backOf(mini('Cast on 60 sts. Bind off 3 sts at beg of next 2 rows. Work even until work measures 17 cm from start of underarm, measured over cable. Bind off.'));
  assert.deepEqual(bare(steps).find(s => s.op === 'length'), { op: 'length', cm: 17, from: 'armhole' });
});

test('"approx." does not end a sentence', () => {
  const steps = backOf(mini('Cast on 60 sts. Work measures approx. 40 cm from cast-on. Bind off.'));
  assert.deepEqual(ops(steps), ['castOn', 'length', 'bindOffAll']);
});

test('an introduction that talks about other constructions does not refuse the pattern', () => {
  const p = readPattern('Unlike many sweaters knit in the round from the top down, this one is sewn.\n' + mini('Cast on 60 sts. Bind off.'));
  assert.equal(p.construction, 'set-in');
});
