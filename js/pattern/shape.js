// Turns the reader's steps for one piece into a grid of stitches.
// Steps are worked bottom-up, as knitted; the grid is flipped at the end so row 0 is the top.
(() => {
  // NS is a global from js/core.js in the browser; under node the fallback applies.
  const NONE = typeof NS !== 'undefined' ? NS : '-';

  function shapePiece(steps, gauge) {
    const g = gauge || {sts: 20, rows: 28};   // the board's default until the question is answered
    const rows = [];                          // bottom-up; each row is one or two [from, to) runs
    const spans = {};                         // line -> [first, last] row, counted from the bottom
    const assumptions = [], problems = [], marks = {};
    let left = 0, right = 0;                  // outer edges, right one exclusive
    let gap = null;                           // [from, to) of the neck opening once split
    let unread = [];                          // gap lines still waiting for the next known length
    const log = [];                           // every outer-edge change, with the row it happened on
    let pending = [];                         // changes put off until a later row (see rewind)

    const problem = (line, text) => {
      if (!problems.some(p => p.line === line && p.text === text)) problems.push({line, text});
    };
    const span = (line, a, b) => {
      const s = spans[line];
      spans[line] = s ? [Math.min(s[0], a), Math.max(s[1], b)] : [a, b];
    };
    const knit = line => {
      for (const c of pending) if (c.row === rows.length) { left += c.dl; right += c.dr; }
      const runs = (gap ? [[left, gap[0]], [gap[1], right]] : [[left, right]]).filter(([a, b]) => b > a);
      if (!runs.length) return;
      rows.push(runs);
      span(line, rows.length - 1, rows.length - 1);
    };
    const straight = (n, line) => { for (let i = 0; i < n; i++) knit(line); };

    // Take sts off one outer edge. Finishing off every stitch is fine (it is the last row);
    // taking more than there are, or emptying an unsplit edge early, is not.
    const bindOff = (sts, onRight, line) => {
      const side = !gap ? right - left : onRight ? right - gap[1] : gap[0] - left;
      const total = !gap ? side : right - gap[1] + gap[0] - left;
      if (sts > side && total > 0) return problem(line, `Can't bind off ${sts} sts: only ${side} are left.`);
      edges(onRight ? 0 : sts, onRight ? -sts : 0);
    };
    const edges = (dl, dr) => {
      log.push({row: rows.length, dl, dr});
      left += dl;
      right += dr;
    };
    // A neck can start while the armholes are still being shaped ("work as Back until armhole
    // measures 3 cm"). Go back to that row and let the rest of the armhole shaping happen as
    // the neck rows are knitted.
    const rewind = to => {
      pending = log.filter(c => c.row >= to);
      for (const c of pending) { left -= c.dl; right -= c.dr; }
      rows.length = to;
    };
    const neckNext = i => steps.slice(i + 1).find(s => s.op !== 'mark' && s.op !== 'gap')?.op === 'neck';

    // One decrease (delta -1) or increase (+1) on both sides, at the outer edges or the neck.
    const change = (delta, where, line) => {
      if (where === 'neck') {
        if (!gap) return problem(line, 'This shapes the neck, but no neck opening was read before it.');
        const next = [gap[0] + delta, gap[1] - delta];
        if (next[0] - left < 1 || right - next[1] < 1 || next[1] < next[0])
          return problem(line, 'This neck shaping would leave no stitches.');
        gap = next;
      } else {
        const narrowest = gap ? Math.min(gap[0] - left, right - gap[1]) : (right - left) / 2;
        if (narrowest + delta <= 0) return problem(line, 'These decreases would take the piece below 1 stitch.');
        edges(-delta, delta);
      }
    };

    for (const [index, st] of steps.entries()) {
      const {op, line} = st;
      if (op === 'castOn') { left = 0; right = st.sts; continue; }
      if (right <= left) { problem(line, 'No cast on was read for this piece.'); break; }

      if (op === 'rows') straight(st.rows, line);
      else if (op === 'length') {
        const n = Math.round(st.cm * g.rows / 10);
        const start = st.from === 'cast-on' ? 0 : marks[st.from];
        if (start === undefined) { problem(line, `Couldn't find where the ${st.from} starts.`); continue; }
        let todo = start + n - rows.length;
        if (todo < 0 && st.from !== 'cast-on' && neckNext(index)) { rewind(start + n); todo = 0; }
        if (todo < 0) problem(line, `The piece is already longer than ${st.cm} cm from the ${st.from}.`);
        assumptions.push({line, text: `${Math.round(st.cm * 10) / 10} cm → ${n} rows at your gauge`});
        const from = rows.length;
        straight(todo, line);
        // An unread instruction shares these rows: we can't tell which of them it shapes.
        if (rows.length > from) {
          unread.forEach(u => span(u, from, rows.length - 1));
          unread = [];
        }
      }
      else if (op === 'mark') marks[st.at] = rows.length;
      else if (op === 'edgeBindOff') {
        // Beginning of a row alternates edges; a RS row starts at the right of the chart.
        for (let i = 0; i < st.rows; i++) { bindOff(st.sts, i % 2 === 0, line); knit(line); }
      }
      else if (op === 'shape') {
        // "Every RS row" starts straight away; "every 8th row" is worked on the 8th.
        const on = st.every > 2 ? st.every - 1 : 0;
        for (let t = 0; t < st.times; t++)
          for (let i = 0; i < st.every; i++) {
            if (i === on) change(st.delta, st.where, line);
            knit(line);
          }
      }
      else if (op === 'neck') {
        marks.neck = rows.length;
        if (st.centre > right - left - 2) problem(line, `A neck of ${st.centre} sts doesn't fit in ${right - left} sts.`);
        else {
          const from = left + Math.floor((right - left - st.centre) / 2);
          gap = [from, from + st.centre];
        }
        knit(line);
      }
      else if (op === 'gap') unread.push(line);
    }
    // Shaping that was put off and not yet reached still has to be knitted.
    while (pending.some(c => c.row >= rows.length) && right > left) knit(steps[steps.length - 1].line);
    // Nothing known follows: point at the last row so the question can still be shown.
    if (rows.length) unread.forEach(u => span(u, rows.length - 1, rows.length - 1));

    let min = Infinity, max = -Infinity;
    for (const runs of rows) {
      min = Math.min(min, runs[0][0]);
      max = Math.max(max, runs[runs.length - 1][1]);
    }
    const cols = rows.length ? max - min : 0;
    const cells = new Array(cols * rows.length).fill(NONE);
    rows.forEach((runs, i) => {
      const at = (rows.length - 1 - i) * cols - min;
      for (const [a, b] of runs) cells.fill('', at + a, at + b);
    });
    const rowsByLine = {};
    for (const [line, [a, b]] of Object.entries(spans)) rowsByLine[line] = [rows.length - 1 - b, rows.length - 1 - a];
    return {cols, rows: rows.length, cells, rowsByLine, assumptions, problems};
  }

  if (typeof module !== 'undefined') module.exports = {shapePiece};
  else window.shapePiece = shapePiece;
})();
