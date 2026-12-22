// Reads a written sweater pattern into steps per piece. Nothing is guessed: a clause no rule
// matches in full becomes a `gap` step plus a question. To teach it a new sentence, add a
// matcher to RULES.
if (typeof module !== 'undefined') Object.assign(globalThis, require('./glossary.js'), require('./shape.js'));

const readPattern = (() => {
  // ---------- words ----------
  const NUM = '(\\d+(?:\\.\\d+)?|–)';
  const COUNT = '(\\d+|–)';
  const UNIT = '(cm|inches|inch|ins|in|")\\.?';
  const RIB = '(?:k\\d+,? ?p\\d+ )?rib(?:bing)?';
  const FAB = `(?:${RIB}|garter(?: stitch| st)?|stockinette(?: stitch| st)?|stocking[- ]stitch|st st|straight|even|patt(?:ern)?)`;
  const BO = '(?:bind off|cast off|bo)';
  const VERB = '(?:(?:work|continue|continuing|cont|knit)(?: to (?:work|knit))? )?';
  const WORDS = { once: 1, twice: 2, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  const WORD = Object.keys(WORDS).join('|');
  const num = s => (s === '–' ? 0 : WORDS[s] ?? Number(s));
  const rx = s => new RegExp(`^${s}$`);
  const toCm = (n, unit) => (unit === 'cm' ? n : n * 2.54);
  const fabricNote = c => {
    const m = c.match(/k(\d+),? ?p(\d+) rib/);
    return m ? `k${m[1]} p${m[2]} rib` : /rib/.test(c) ? 'rib' : /garter/.test(c) ? 'garter stitch' : null;
  };
  const withNote = (step, c) => (fabricNote(c) ? { ...step, note: fabricNote(c) } : step);
  const skip = { steps: [], plain: 'Not used in your size.' };

  // ---------- one matcher per kind of sentence: (clause, state) → {steps, plain} or null ----------
  function castOn(c) {
    const m = c.match(rx(`(?:cast on|co) ${COUNT} sts?`));
    if (!m) return null;
    return num(m[1]) ? { steps: [{ op: 'castOn', sts: num(m[1]) }], plain: `Start with ${m[1]} stitches on the needle.` } : skip;
  }

  function mark(c) {
    const at = rx('(?:shape (?:the )?armholes?|armholes?(?: shaping)?|underarm shaping)').test(c) || rx('(?:shape (?:the )?(?:sleeve )?(?:cap|top)(?: of (?:the )?sleeve)?|(?:work )?(?:sleeve )?caps?)').test(c) ? 'armhole'
      : rx('shape (?:the )?(?:left|right) (?:front |back )?neck(?:line| edge)?').test(c) || rx('separate (?:the )?(?:back |front )?neck(?:line)?(?: and shoulders)?').test(c) || rx('(?:shape (?:the )?(?:front |back )?(?:v[- ]?)?neck(?:line)?(?: shaping)?|divide for (?:the )?neck)').test(c) ? 'neck' : null;
    if (!at) return null;
    return { steps: [{ op: 'mark', at }], plain: at === 'neck' ? 'The neck shaping starts here.' : 'The curved shaping at the arm starts here.' };
  }

  function neck(c) {
    const sides = '(?: and (?:work )?(?:each|both) sides? separately)?';
    let m = c.match(rx(`(?:${BO}|slip) (?:the )?(?:centre|center|middle) ${COUNT} sts?(?: (?:on to|onto) a (?:stitch )?holder)?(?: for (?:the )?neck)?${sides}`));
    if (m) {
      return num(m[1]) ? { steps: [{ op: 'neck', centre: num(m[1]) }], plain: `Take the middle ${m[1]} stitches off for the neck. Each shoulder is then knitted on its own.` } : skip;
    }
    if (!rx(`divide (?:at (?:the )?(?:centre|center)(?: for (?:the )?(?:v[- ]?)?neck)?|for (?:the )?v[- ]?neck)${sides}`).test(c)) return null;
    return { steps: [{ op: 'neck', centre: 0 }], plain: 'Split the work down the middle. Each side is then knitted on its own.' };
  }

  // The neck can also be described as stitches set aside: "slip the next 14 sts to a holder".
  function neckHeld(c, st) {
    if (!st.steps.some(s => s.op === 'mark' && s.at === 'neck')) return null;
    const m = c.match(rx(`(?:${BO}|slip|place) (?:the )?next ${COUNT} sts?(?: (?:on|to|on to|onto) (?:a )?(?:stitch )?holder)?(?: for (?:the )?(?:back |front )?neck)?`));
    if (m) {
      return num(m[1]) ? { steps: [{ op: 'neck', centre: num(m[1]) }], plain: `Take ${m[1]} stitches off in the middle for the neck.` } : skip;
    }
    const sides = [
      'work both sides (?:at the same time|at once|together)', `work (?:the )?(?:remaining |rem |first )?${COUNT} sts?`,
      'with (?:a )?(?:second|new) ball(?: of yarn)?', 'knit to (?:the )?end',
    ].some(p => rx(p).test(c));
    return sides ? { steps: [], plain: null } : null;
  }

  function edgeBindOff(c, st) {
    const m = c.match(rx(`(?:${BO} )?${COUNT} sts?(?: at)? (?:the )?(?:beg|beginning|start)(?: of)? (?:the )?(?:next|following) (?:(\\d+|–|${WORD}) )?rows?`));
    // Without the verb it only carries on a list of bind-offs.
    if (!m || (!rx(`${BO} .*`).test(c) && st.steps[st.steps.length - 1]?.op !== 'edgeBindOff')) return null;
    const sts = num(m[1]), rows = m[2] === undefined ? 1 : num(m[2]);
    if (!sts || !rows) return { steps: [], keep: true, plain: 'Not used in your size.' };
    return { steps: [{ op: 'edgeBindOff', sts, rows }], plain: `Bind off ${sts} stitches at the start of each of the next ${rows} rows.` };
  }

  function bindOffAll(c) {
    const m = c.match(rx(`${BO}(?: all(?: the)?(?: sts?)?| (?:the )?(?:rem|remaining)(?: ${COUNT})? sts?| (?:the )?${COUNT} (?:rem|remaining) sts?)?(?: in (?:rib|pattern|patt))?`));
    if (!m) return null;
    const stated = m[1] || m[2];
    return { steps: [{ op: 'bindOffAll' }], stated: stated ? num(stated) : null, plain: 'Bind off all the stitches that are left. This piece is finished.' };
  }

  // "every RS row" and friends, as a number of rows.
  const FREQ = '(rows?|(?:rs|other|alt|alternate|2nd) rows?|\\d+(?:st|nd|rd|th) rows?|\\d+ rows)';
  const everyOf = f => (/^\d/.test(f) ? parseInt(f, 10) : /^rows?$/.test(f) ? 1 : 2);
  const often = e => (e === 1 ? 'every row' : e === 2 ? 'every other row' : `every ${e} rows`);

  function shapeStep(st, delta, where, every, times) {
    if (!times || !delta) return skip;
    const spot = where === 'neck' ? 'at the neck edge' : 'at both edges';
    const n = Math.abs(delta);
    return {
      steps: [{ op: 'shape', delta, every, times, where }],
      plain: `${delta < 0 ? 'Lose' : 'Gain'} ${n} ${n === 1 ? 'stitch' : 'stitches'} ${spot} ${often(every)}, ${times} ${times === 1 ? 'time' : 'times'}.`,
    };
  }

  // Cuts worked at one side of a split neck: "at each neck edge, bind off 3 sts once, then
  // 2 sts twice". The other side is mirrored, so neck cuts are `shape` steps and shoulder
  // cuts (at the armhole edge) are one bind-off row for each side each time.
  const EDGE = /(?:^| )(?:at|from) (?:the |each )?(neck|armhole|shoulder|side)(?: \(?(?:front|shaped)\)?)? edges?\b,?/;
  function edgeCuts(c, st) {
    if (!st.steps.some(s => s.op === 'neck')) return null;
    const said = c.match(EDGE);
    const rest = c.replace(EDGE, ' ').replace(/\s+/g, ' ').trim();
    if (said) st.edge = said[1] === 'neck' ? 'neck' : 'armhole';
    if (!rest) return said ? { steps: [], keepEdge: true, plain: `The next part is worked at the ${said[1]} edge of each side.` } : null;
    const last = st.steps[st.steps.length - 1];
    const carrying = last.op === 'neck' || (last.op === 'shape' && last.where === 'neck');
    const m = rest.match(rx(`(?:(${BO}|dec|decrease) )?(\\d+|–) sts?(?: (?:at )?(?:the )?(?:beg|beginning) of)?(?: (.+))?`));
    if (!m) return null;
    const bound = m[1] !== 'dec' && m[1] !== 'decrease';
    const when = (m[3] || '').replace(/^on (?=every|next)/, '');
    let every = 2, times = null, t;
    if ((t = when.match(rx(`(\\d+|–|${WORD})(?: times?)?`)))) times = num(t[1]);
    else if (/^(?:(?:on )?(?:the )?next (?:rs |alt |alternate )?row)?$/.test(when)) times = when || said ? 1 : null;
    else if ((t = when.match(rx(`(?:on )?(?:the )?next (\\d+|–|${WORD}) (?:rs|alt|alternate) rows`)))) times = num(t[1]);
    else if ((t = when.match(rx(`every (?:(?:following|foll) )?${FREQ} (\\d+|–|${WORD})(?: times?)?`)))) {
      every = everyOf(t[1]);
      times = num(t[2]);
    }
    if (times === null) return null;
    const sts = num(m[2]);
    let where = said ? st.edge : st.edge || (carrying && m[3] ? 'neck' : null);
    // With no edge named, "beg of next 3 RS rows" after a split is the shoulder.
    if (!said && !st.edge && bound && /next \S+ (?:rs|alt|alternate) rows/.test(when)) where = 'armhole';
    if (!where) return null;
    if (!sts || !times) return skip;
    if (where === 'neck') return { ...shapeStep(st, -sts, 'neck', every, times), keepEdge: true };
    return {
      steps: [{ op: 'edgeBindOff', sts, rows: 2 * times }], keepEdge: true,
      plain: `On each side, bind off ${sts} stitches at the shoulder edge, ${times} ${times === 1 ? 'time' : 'times'}.`,
    };
  }

  function shaping(c, st) {
    const m = c.match(rx('(dec|decrease|inc|increase) (?:(\\d+|–) sts? )?(?:at )?(?:the )?(each end|both ends|each neck edge|neck edge) (.+)'));
    if (!m) return null;
    const delta = (m[1][0] === 'd' ? -1 : 1) * (m[2] ? num(m[2]) : 1);
    const where = m[3].includes('neck') ? 'neck' : 'ends';
    let when = m[4].replace(/^(?:(?:of|on) )?(?:the )?/, '');
    const andNext = /^next and /.test(when);
    when = when.replace(/^next and /, '');
    let s;
    // "next 5 RS rows"
    if ((s = when.match(rx('next (\\d+|–) (rs rows|alt rows|alternate rows|rows)')))) {
      return shapeStep(st, delta, where, s[2] === 'rows' ? 1 : 2, num(s[1]));
    }
    if (when === 'next row') return shapeStep(st, delta, where, 1, 1);
    const head = `(?:(?:every|each) )?(?:(?:following|foll) )?${FREQ}`;
    if ((s = when.match(rx(`${head} (\\d+|–|once|twice)(?: times?)?`)))) {
      // "next and every following 4th row 5 times" is 6 in all.
      const times = num(s[2]);
      return shapeStep(st, delta, where, everyOf(s[1]), times && andNext ? times + 1 : times);
    }
    if ((s = when.match(rx(`${head} until (?:there are )?(\\d+) sts?(?: (?:rem|remain|remaining|left))?`)))) {
      const times = where === 'ends' && st.count !== null ? (Number(s[2]) - st.count) / (2 * delta) : 0;
      return times > 0 && Number.isInteger(times) ? shapeStep(st, delta, where, everyOf(s[1]), times) : null;
    }
    return null;
  }

  // "then every 8th row 3 times" carries on from the shaping just before it.
  function followOn(c, st) {
    const last = st.steps[st.steps.length - 1];
    const m = c.match(rx(`(?:and )?(?:on )?every (?:(?:following|foll) )?${FREQ} (\\d+|–|once|twice)(?: times?)?`));
    if (!m || !last || last.op !== 'shape') return null;
    return shapeStep(st, last.delta, last.where, everyOf(m[1]), num(m[2]));
  }

  // "until Front matches Back": stop where the Back's last length stops.
  function matchBack(c, st) {
    const m = c.match(rx(`${VERB}(?:(?:in )?(?:${FAB}|patt|pattern) )*until (?:the )?(?:piece|work|front|it|armhole) (?:measures (?:the )?same (?:length |height )?as|matches) (?:the )?back(?: (?:to (?:the )?(?:start of )?(?:the )?shoulders?(?: shaping)?|length))?`));
    const len = st.back && [...st.back].reverse().find(s => s.op === 'length');
    if (!m || !len) return null;
    const { line, ...step } = len;
    return { steps: [step], plain: 'Keep knitting until it is as long as the Back.' };
  }

  function measures(c) {
    const m = c.match(rx(`${VERB}(?:(?:in )?(?:${FAB}|patt|pattern) )*until (?:the )?(piece|work|back|front|sleeve|it|armhole|neck)(?: opening| shaping)? measures ${NUM} ?${UNIT}`));
    if (!m) return null;
    const n = num(m[2]), from = m[1] === 'armhole' || m[1] === 'neck' ? m[1] : 'cast-on';
    if (!n) return skip;
    const since = from === 'cast-on' ? 'the piece' : `the ${from}`;
    return { unit: m[3], steps: [withNote({ op: 'length', cm: toCm(n, m[3]), from }, c)], plain: `Keep knitting until ${since} is ${m[2]} ${m[3]} long.` };
  }

  // "rib for 5 cm": measured from here, so only the very first one is "from cast on".
  function forLength(c, st) {
    const fab = `(?: (?:in )?${FAB})`;
    const m = c.match(rx(`${VERB}(?:(?:in )?${FAB} )*(?:for )?${NUM} ?${UNIT}(?: of)?${fab}*`));
    if (!m || !/^(work|continue|cont|knit|rib|k\d|garter)/.test(c)) return null;
    const n = num(m[1]);
    if (!n) return skip;
    const cm = toCm(n, m[2]);
    const plain = `Knit ${m[1]} ${m[2]}${fabricNote(c) ? ` of ${fabricNote(c)}` : ''}.`;
    if (st.steps.every(s => s.op === 'castOn')) return { unit: m[2], plain, steps: [withNote({ op: 'length', cm, from: 'cast-on' }, c)] };
    const rows = Math.round(cm * st.gauge.rows / 10);
    return { unit: m[2], plain, assume: `${m[1]} ${m[2]} → ${rows} rows at your gauge`, steps: [withNote({ op: 'rows', rows }, c)] };
  }

  function forRows(c) {
    const m = c.match(rx(`${VERB}(?:(?:in )?${FAB} )*(?:for )?${COUNT} (?:more )?rows?(?: (?:in )?${FAB})*`));
    if (!m || !/^(work|continue|cont|knit|rib|k\d|garter)/.test(c)) return null;
    return num(m[1]) ? { steps: [withNote({ op: 'rows', rows: num(m[1]) }, c)], plain: `Knit ${m[1]} rows without adding or losing stitches.` } : skip;
  }

  // "Next row (RS): K2, k2tog, …" is one row; what it does to the count is read off the line.
  function rowLine(c, st) {
    const body = c.replace(/^(?:[^:]*?:|.*?\((?:rs|ws)\))\s*/, '')
      .replace(/(?<=\.) ?\d+ sts?(?: (?:rem|remain|remaining|left|total|now on (?:the )?needle))?\.?$/, '');
    const centre = c.match(new RegExp(`(?:${BO}) (?:the )?(?:next|centre|center|middle) ${COUNT} sts? for (?:the )?(?:back |front )?neck`));
    if (centre && !/\bturn\b/.test(c)) {
      return num(centre[1]) ? { steps: [{ op: 'neck', centre: num(centre[1]) }], logRows: true, plain: `Take the middle ${centre[1]} stitches off for the neck.` } : skip;
    }
    // Knit to the neck, set the middle aside, knit to the end.
    const held = body.match(/^(?:k|knit|patt|work) (\d+) sts?\b.*?holders?,? (?:patt|k|knit|slip|place) (?:the )?(?:next )?(\d+) sts?\b.*?holder.*?(?:k|knit|patt|work) \1 sts? .*end/);
    if (held) return { steps: [{ op: 'neck', centre: Number(held[2]) }], logRows: true, plain: `Set the middle ${held[2]} stitches aside for the neck.` };
    if (/\bturn\b|\bds\b|holder|short row/.test(c)) return null;
    const split = st.steps.some(s => s.op === 'neck');
    const one = (step, plain) => ({ steps: [step], logRows: true, plain });
    const bound = body.match(rx(`${BO} ${COUNT} sts?(?: at (?:the )?(?:beg|beginning|start) of (?:the )?row)?,? .*to (?:the )?end\\.?`));
    if (bound) {
      const sts = num(bound[1]);
      if (!sts) return skip;
      // After the neck split this is one side; the other is mirrored.
      return split ? one({ op: 'shape', delta: -sts, every: 1, times: 1, where: 'neck' }, `Bind off ${sts} stitches at the neck edge.`)
        : one({ op: 'edgeBindOff', sts, rows: 1 }, `Bind off ${sts} stitches at the start of this row.`);
    }
    if (/\bbind off\b|\bcast off\b|\bbo\b/.test(body)) return null;
    const said = c.match(/(\d+) sts? (?:(inc|dec)(?:'|’)?d|(increased|decreased))/);
    const ops = body.match(/\b(?:k2tog|p2tog|ssk|ssp|skpo?|m1[lr]?|kfb|lli|rli)\b/g) || [];
    let change = 0;
    if (said) change = Number(said[1]) * ((said[2] || said[3]).startsWith('inc') ? 1 : -1);
    else if (ops.length) {
      if (/\brep\b|\*|\btimes\b/.test(body)) return null; // how often is unclear
      change = ops.reduce((n, o) => n + (/2tog|ss[kp]|skp/.test(o) ? -1 : 1), 0);
    }
    if (!change) {
      return /^(?:p|k|knit|purl|patt|work|sl|\(|\*)/.test(body) ? one({ op: 'rows', rows: 1 }, 'One row without adding or losing stitches.') : null;
    }
    const way = change < 0 ? 'Lose' : 'Gain';
    if (split && Math.abs(change) === 1) return one({ op: 'shape', delta: change, every: 1, times: 1, where: 'neck' }, `${way} 1 stitch at the neck edge.`);
    if (change % 2) return null; // the chart only shapes both edges alike
    return one({ op: 'shape', delta: change / 2, every: 1, times: 1, where: 'ends' }, `${way} ${Math.abs(change / 2)} stitch at each edge.`);
  }

  function repeatRows(c, st) {
    const m = c.match(rx(`rep(?:eat)? (?:the )?last (\\d+|${WORD}) rows (\\d+|–|once|twice)(?: more)?(?: times?)?(?: more)?`));
    if (!m) return null;
    const n = num(m[1]), k = num(m[2]);
    if (st.rowLog.length < n) return null;
    if (!k) return skip;
    const last = st.rowLog.slice(-n);
    const steps = [];
    for (let i = 0; i < k; i++) steps.push(...last);
    return { steps, logRows: true, plain: `Knit the last ${n} rows ${k} more ${k === 1 ? 'time' : 'times'}.` };
  }

  // Sentences that don't change the shape.
  function neutral(c, st) {
    // The shaper mirrors neck shaping, so "now do the other side" adds nothing.
    const otherSide = '(?:join (?:in )?(?:the )?(?:new )?yarn(?: .*?)? and )?(?:work )?(?:(?:the )?(?:other|second) (?:side )?)?to match(?: (?:the )?(?:first )?side)?(?:, reversing (?:all )?(?:the )?shapings?)?';
    if (st.steps.some(s => s.op === 'neck') && rx(otherSide).test(c)) return { steps: [], plain: 'Do the other side of the neck the same way, mirrored.' };
    const needles = '(?:the )?(?:larger|smaller|main) needles';
    const thing = `(?:${needles}|${FAB})`;
    const ok = [
      `(?:change|switch) to ${thing}(?: and ${thing})?`,
      `${VERB}(?:(?:in )?(?:${FAB}|patt|pattern) ?)+`,
      '(?:pm|place (?:a )?markers?)(?: .*)?',
      '(?:work )?(?:each|both) sides? separately',
      'join (?:in )?(?:a )?(?:new |second )?(?:ball of )?yarn(?: .*)?',
      'turn', 'shape (?:the )?shoulders?', 'keeping (?:the )?patt(?:ern)? correct',
      '(?:sleeve|neck) shaping', 'hem', 'body', 'neck', 'beg(?:in(?:ning)?)? with a (?:ws|rs) row',
      '(?:with|using|and) .*(?:needles|method).*', '(?:cont|continue|continuing) in patt(?:ern)? as (?:est\'?d|established|set)',
      'cont(?:inuing)? to work (?:the )?selvage.*', '(?:these|the last) \\d+ rows (?:set|est|establish).*',
      'work (?:m1l?r?|rli|lli)(?:\\/(?:m1r|lli|rli))? as .*', '(?:place|put|slip) .*(?:on|onto) (?:a )?(?:stitch )?holders?.*',
      '(?:cut|break)(?: off)? (?:the )?yarn.*',
    ].some(p => rx(p).test(c));
    return ok ? { steps: [], plain: null } : null;
  }

  const RULES = [castOn, mark, neck, neckHeld, edgeCuts, edgeBindOff, bindOffAll, shaping, followOn, matchBack, measures, repeatRows, forLength, forRows, neutral];

  // "Work as for Back until …" copies the Back's steps up to that point.
  function asForBack(c, st) {
    const m = c.match(rx(`(?:work )?(?:as (?:given )?for|(?:the )?same (?:as(?: for)?)) (?:the )?back(?: (?:until (?:the )?(armhole|piece|work) measures ${NUM} ?${UNIT}|(to (?:the )?(?:start of )?(?:the )?armholes?(?: shaping)?)|(until (?:the )?armhole shaping is complete|to \\*\\*\\*|through (?:the )?(?:underarm|armhole) shaping)))?(?: for (?:the )?ribbing .*)?`));
    if (!m || !st.back) return null;
    const [, what, n, unit, toArmhole, shaped] = m;
    const back = st.back;
    const upTo = test => { const i = back.findIndex(test); return back.slice(0, i < 0 ? back.length : i); };
    const isArm = s => s.op === 'mark' && s.at === 'armhole';
    let steps = back.slice(), extra = null;
    if (what === 'armhole') {
      if (!back.some(isArm)) return null;
      steps = upTo(s => (s.op === 'length' && s.from === 'armhole') || s.op === 'bindOffAll');
      extra = { op: 'length', cm: toCm(num(n), unit), from: 'armhole' };
    } else if (what) {
      const cm = toCm(num(n), unit);
      steps = upTo(s => isArm(s) || s.op === 'bindOffAll' || (s.op === 'length' && s.from === 'cast-on' && s.cm >= cm));
      extra = { op: 'length', cm, from: 'cast-on' };
    } else if (toArmhole) steps = upTo(s => isArm(s) || s.op === 'bindOffAll');
    else if (shaped) steps = upTo(s => (s.op === 'length' && s.from === 'armhole') || s.op === 'bindOffAll');
    // The copy starts again from the cast on, replacing anything read before it.
    return { unit, restart: true, copy: steps, steps: extra ? [extra] : [], plain: 'Knit this the same way as the Back up to that point.' };
  }

  // ---------- tidying one clause ----------
  const FRACTIONS = { '¼': '.25', '½': '.5', '¾': '.75' };
  function resolveSizes(c, st) {
    const one = '(?:\\d+(?:\\.\\d+)?|–)(?:st|nd|rd|th)?';
    const re = new RegExp(`(?<![\\w.])(${one})\\s*\\(\\s*(${one}(?:\\s*,\\s*${one})*)\\s*\\)`, 'g');
    // A list with the wrong number of sizes can't be trusted, so "?" makes the clause a question.
    return c.replace(re, (all, first, rest) => {
      const values = [first, ...rest.split(',').map(s => s.trim())];
      return values.length === st.sizeCount ? values[st.size] : '?';
    });
  }

  function tidy(raw, st) {
    let c = raw.toLowerCase().replace(/…/g, '...').replace(/\s+/g, ' ').trim()
      .replace(/(\d+) ([13])\/([24])\b/g, (a, w, t, b) => String(Number(w) + t / b))
      .replace(/(\d)\s*([¼½¾])/g, (a, d, f) => d + FRACTIONS[f])
      .replace(/(^|[\s(,])[-—–](?=[\s),(]|$)/g, '$1–')
      .replace(/\b(sts?|beg|rem|inc|dec|alt|foll|cont|rep|patt|approx)\.(?!\.)/g, '$1');
    c = resolveSizes(c, st)
      // Both units given: keep the metric one.
      .replace(/(?:\d+(?:\.\d+)?|–) ?(?:inches|inch|ins|in|")\.? ?\/ ?(?=(?:\d+(?:\.\d+)?|–) ?cm)/g, '')
      .replace(/ ?\(see [^)]*\)/g, '').replace(/\*{3,}$/, m => (/ to \*+$/.test(c) ? m : ''));
    if (/\bfrom (?:the )?(?:beg(?:inning)?|start) of (?:the )?(?:underarm|armhole)/.test(c)) c = c.replace(/\b(?:work|piece) measures\b/, 'armhole measures');
    c = c.replace(/ ?\(if (?:necessary|needed|required)\)/g, '').replace(/,? ?\bworking (?:the )?(?:increased|new) (?:sts|stitches) .*$/, '');
    // Counting back from the Back's height only makes sense inside the armhole.
    if (/\brows shorter than\b/.test(c)) c = c.replace(/\b(?:work|piece) measures\b/, 'armhole measures');
    const excluding = /\bexcluding (?:the )?rib/.test(c);
    c = c.replace(/,? ?\bexcluding (?:the )?rib(?:bing)?/g, '')
      .replace(/,? ?\bor (?:(?:preferred|desired) length|same length as|\d+ (?:\(.*?\) )?rows shorter than)[^,.]*/g, '')
      .replace(/,? ?\bmeasured over .*?(?=,|\.?$)/g, '')
      .replace(/\bfrom (?:the )?(?:beg(?:inning)?|start) of (?:the )?(?:underarm|armholes?)(?: shaping)?/g, '')
      .replace(/,? ?\bleaving (?:a )?.*$/, '')
      .replace(/\b(measures|rows):/, '$1').replace(/\bmeasures approx\b\.?/, 'measures').replace(/\btime\(s\)/g, 'times').replace(/\bst\(s\)/g, 'sts');
    let stated = null;
    c = c.replace(/\s*(?:\(\s*|[–,] ?)(\d+) sts?(?: (?:rem|remain|remaining|left|total|now on (?:the )?needle))?\.?(?:\s*\)|(?=\.?$))/, (a, n) => { stated = Number(n); return ''; });
    const only = c.match(/^(?:you (?:now |should )?have |there (?:are|should be) )?(\d+) sts?(?: (?:rem|remain|remaining|left|total|now on (?:the )?needle))?\.?$/);
    if (only) { stated = Number(only[1]); c = ''; }
    c = c.replace(/\((?:rs|ws)\)/g, '')
      .replace(/,? ?\bending (?:with|on|after) (?:a |an )?(?:ws|rs|wrong side|right side)(?: row)?/g, '')
      .replace(/,? ?\bfrom (?:the )?(?:beg|beginning|cast[- ]on(?: edge)?|start|hem|lower edge)\b/g, '')
      .replace(/,? ?\b(?:with|using|on) (?:the )?(?:smaller|larger|main) needles,?/g, '')
      .replace(/ \b(?:loosely|neatly)\b/g, '')
      .replace(/^(?:(?:next row|next|now|and|then)\b[,:]? ?)+/, '')
      .replace(/(?<!\.)[.!,]$/, '')
      .replace(/\s+/g, ' ').trim();
    return { c, stated, excluding };
  }

  // A clause cut out of a longer sentence, made to read on its own.
  const sentence = raw => plainLine(raw).replace(/^\w/, a => a.toUpperCase()).replace(/[,;:]$/, '').replace(/([^.!?])$/, '$1.');

  // ---------- the document: sections, then clauses with their line numbers ----------
  const NAMES = 'back and front|left front|right front|back|front|sleeves?|body|yoke|neck ?band|neck edging|collar|button ?band|buttonhole band|finishing|making up|to make up|assembly|materials|abbreviations';
  const HEADING = new RegExp(`^(?:the )?(${NAMES})(?: piece)?(?: ?\\([^)]*\\))?(?: ?:?$| ?: ?(.+)$)`, 'i');
  const ROWLINE = /^(?:(?:next(?: short)?|dec|inc|increase|decrease|sleeve inc|set-?up) row|row \d+)\b[^:]*?(?::|[\[(](?:rs|ws)[\])])/i;
  const PAGE = /^(?:page )?\d+(?: ?(?:of|\/) ?\d+)?$/i;

  function footers(texts) {
    const drop = new Set();
    const seen = t => texts.filter(x => x === t).length;
    texts.forEach((t, i) => {
      if (!PAGE.test(t)) return;
      drop.add(i);
      // A running title sits right beside the page number on every page.
      for (const step of [-1, 1]) {
        let j = i + step;
        while (texts[j] === '') j += step;
        if (texts[j] && texts[j].length < 60 && seen(texts[j]) > 1 && !HEADING.test(texts[j])) drop.add(j);
      }
    });
    return drop;
  }

  const pieceNames = head => (/^back and front/i.test(head) ? ['Back', 'Front']
    : /^back$/i.test(head) ? ['Back'] : /^front$/i.test(head) ? ['Front'] : /^sleeve/i.test(head) ? ['Sleeve'] : []);

  function sections(source) {
    const texts = source.map(s => s.trim().replace(/\s+/g, ' ').replace(/\b(approx)\./gi, '$1'));
    const drop = footers(texts);
    const list = [{ head: '', parts: [] }];
    let blank = false;
    texts.forEach((t, i) => {
      if (drop.has(i)) return;
      if (!t) { blank = true; return; }
      let h = /^[A-Z]/.test(t) && t.match(HEADING);
      // "Body" under a piece's heading is that piece's middle part, not a new section.
      if (h && /^body$/i.test(h[1]) && pieceNames(list[list.length - 1].head).length) {
        if (h[2]) list[list.length - 1].parts.push({ n: i + 1, t: h[2], hard: true });
        return;
      }
      if (h) {
        list.push({ head: h[1].toLowerCase(), parts: [], at: i + 1 });
        if (h[2]) list[list.length - 1].parts.push({ n: i + 1, t: h[2], hard: true });
      } else {
        if (ROWLINE.test(t)) list[list.length - 1].parts.push({ n: i + 1, t, row: true });
        else {
          const alone = /^(?:shape [a-z -]+|[a-z -]+(?:shaping|sleeves|caps?)|armhole|optional .*|no .* darts|all (?:sizes|options)):?$/i.test(t);
          list[list.length - 1].parts.push({ n: i + 1, t, hard: alone || (blank && /^[A-Z]/.test(t)), alone });
        }
      }
      blank = false;
    });
    return list;
  }

  // Joins a section's lines into one string and remembers where each line starts.
  function join(parts) {
    let text = '', alone = false;
    const starts = [];
    for (const p of parts) {
      if (text) {
        if (p.hard || alone) text += '\u0001';
        else if (/[a-z]-$/.test(text) && /^[a-z]/.test(p.t)) text = text.slice(0, -1);
        else text += ' ';
      }
      starts.push([text.length, p.n]);
      text += p.t;
      alone = p.alone;
    }
    return { text, lineAt: i => starts.reduce((n, [at, line]) => (at <= i ? line : n), starts[0]?.[1]) };
  }

  // Square brackets are used for sizes too.
  const round = t => t.replace(/\[/g, '(').replace(/\]/g, ')').replace(/[”“]/g, '"');

  const SPLIT = new RegExp([
    '\\u0001',
    '(?<=[.!?…])\\s+(?=[^a-z\\s])', // a sentence ends; "beg. of" doesn't
    '\\s*;\\s*',
    '(?<!\\blast \\d rows)(?<!\\bmeasures)\\s*:\\s*',
    ',?\\s*\\b[Tt]hen\\b,?\\s+',
    ',\\s*(?:and\\s+)?(?=(?:BO|bo|bind|cast|dec|decrease|inc|increase|work|continue|cont|change|place|shape)\\b)',
    '\\s+and\\s+(?=(?:bind off|cast off|dec|inc|work even|work straight|join)\\b)',
    // "3 sts once, 2 sts twice": the verb isn't repeated.
    '(?:,\\s*(?:and\\s+)?|\\s+and\\s+)(?=\\d+(?:\\s*[\\[(][^)\\]]*[\\])])?\\s*(?:sts?|st\\(s\\)) (?:once|twice|\\d+ times?|every|on |at ))',
  ].join('|'), 'g');

  function clauses(parts) {
    const out = [];
    let run = [];
    const flush = () => { if (run.length) out.push(...sentences(run)); run = []; };
    for (const p of parts) {
      if (p.row) { flush(); out.push({ raw: p.t, line: p.n, row: true }); }
      else run.push(p);
    }
    flush();
    return out;
  }

  function sentences(parts) {
    const { text, lineAt } = join(parts);
    const out = [];
    let from = 0;
    const add = to => {
      const raw = text.slice(from, to).trim();
      if (raw) out.push({ raw, line: lineAt(from + text.slice(from, to).search(/\S/)) });
    };
    for (const m of text.matchAll(SPLIT)) { add(m.index); from = m.index + m[0].length; }
    add(text.length);
    return out;
  }

  // ---------- header ----------
  function readSizes(header, all) {
    // At the start of a line, so "needle size 4 mm" isn't taken for it.
    const m = header.match(/(?:^|\n)(?:to fit )?sizes?\b\s*:?\s*([^.\n]*)/i);
    const labels = m ? m[1].replace(/\b(?:years?|yrs?|months?)\b/gi, '').split(/[(),]/).map(s => s.trim()).filter(Boolean) : [];
    // "Women's XS(S, M)": only the last word before the bracket is a size.
    if (labels.length > 1) labels[0] = labels[0].split(' ').pop();
    if (labels.length > 1 && labels.every(l => l.length <= 10)) return labels;
    const c = all.match(/cast on\s+(\d+)\s*\(([\d\s,–-]+)\)/i);
    return c ? [c[1], ...c[2].split(',')].map(n => `${n.trim()} sts`) : [];
  }

  function readGauge(all) {
    // The word is often mentioned before the figures, so try each place it appears.
    for (const at of [...all.matchAll(/\b(?:gauge|tension)\b/gi)].map(m => m.index).concat(0)) {
      const chunk = all.slice(at, at + 160);
      const sts = chunk.match(/(\d+(?:\.\d+)?)\s*(?:sts?\b|stitches)/i);
      const rows = chunk.match(/(\d+(?:\.\d+)?)\s*rows\b/i);
      // The two standard squares, or a single inch; any other measure is asked about.
      const times = /\b10\s*(?:x\s*10\s*)?cm\b|\b4\s*(?:x\s*4\s*)?(?:in\b|inch|")/i.test(chunk) ? 1
        : /=\s*1\s*(?:in\b|inch|")/i.test(chunk) ? 4 : 0;
      if (sts && rows && times) return { sts: Number(sts[1]) * times, rows: Number(rows[1]) * times };
    }
    return null;
  }

  // Blocks that aren't for this knitter: other sizes, optional extras, the other sleeve length.
  // Returns a plain sentence when the clause is one of these headings.
  function blocks(c, st) {
    const only = c.match(/^sizes? (.*?) ?\((.*)\) only$/);
    if (only) {
      const values = [only[1].split(' ').pop(), ...only[2].split(',').map(v => v.trim())];
      if (values.length !== st.sizeCount) return null;
      st.notMySize = /^[-–—]$/.test(values[st.size]);
    } else if (/^all sizes\b/.test(c)) st.notMySize = false;
    else if (/^(?:optional\b|short sleeves?$)/.test(c)) st.otherOption = true;
    else if (/^(?:all options\b|no (?:bust )?darts\b|long sleeves?$|sleeve caps?$)/.test(c)) st.otherOption = st.notMySize = false;
    else return null;
    return st.notMySize || st.otherOption ? 'The next part is not used.' : 'The next part is for you.';
  }

  // Which side of a split neck a heading names; once the second side starts, the rest mirrors it.
  const SIDE = /^(?:work |shape )?(left|right) (?:front )?(?:neck|neckline|shoulder|side)\b/;

  // ---------- one piece ----------
  function readPiece(name, parts, st) {
    const questions = [];
    Object.assign(st, { named: {}, steps: [], count: null, edge: null, notMySize: false, otherOption: false, side: null, mirrored: false, rowLog: [] });
    const ask = (line, kind, text, suggest = null) => {
      const q = { id: `${name}-${line}-${questions.length}`, piece: name, line, ask: text, suggest, kind };
      questions.push(q);
      return q.id;
    };
    const check = (stated, line) => {
      if (stated === null || st.count === null || stated === st.count) return;
      ask(line, 'number', `The pattern says ${stated} stitches here, but its steps give ${st.count}. Which is right?`, st.count);
    };
    const track = s => {
      if (s.op === 'castOn') st.count = s.sts;
      else if (s.op === 'neck' || s.op === 'gap') st.count = null; // two sides, or unknown: stop checking
      else if (st.count !== null && s.op === 'edgeBindOff') st.count -= s.sts * s.rows;
      else if (st.count !== null && s.op === 'shape' && s.where === 'ends') st.count += 2 * s.delta * s.times;
    };
    const push = (step, line) => {
      // Armhole or cap bind-offs without a "Shape armholes" heading still start the armhole.
      if (step.op === 'edgeBindOff' && !st.steps.some(s => s.op === 'mark' && s.at === 'armhole')) {
        st.steps.push({ op: 'mark', at: 'armhole', line });
      }
      st.steps.push({ ...step, line });
      track(step);
    };

    for (const { raw, line, row } of clauses(parts)) {
      const text = round(raw);
      const { c, stated, excluding } = tidy(text, st);
      // "Note: …" and the second side of a neck change nothing.
      if (st.mirrored || /^note\b/i.test(raw)) continue;
      const lower = text.toLowerCase().replace(/\s+/g, ' ').replace(/(^|[\s(,])[-—](?=[\s),(]|$)/g, '$1–').replace(/[:.]$/, '').trim();
      const heading = blocks(lower, st);
      if (heading) { st.say(line, heading); continue; }
      if (st.notMySize || st.otherOption) { st.say(line, 'Not used.'); continue; }
      const side = lower.match(SIDE)?.[1];
      if (side && st.steps.some(s => s.op === 'neck')) {
        if (st.side && side !== st.side) {
          st.mirrored = true;
          st.assume(name, line, 'The other side of the neck is worked as a mirror image of the first.');
        }
        st.side = side;
        st.say(line, st.mirrored ? 'Do the other side of the neck the same way, mirrored.' : `This part shapes the ${side} side of the neck.`);
        continue;
      }
      if (!c) {
        if (stated !== null) { check(stated, line); st.say(line, `You should now have ${stated} stitches.`); }
        continue;
      }
      let found = null;
      // "Rep last 2 rows until work measures …" is a length like any other.
      const until = c.replace(/^rep(?:eat)? (?:the )?(?:last \d+ rows|rows \d+ ?[-–] ?\d+) until /, 'work even until ')
        .replace(/^work measures (\d.*)$/, 'work even until work measures $1');
      // A named row ("sleeve inc row") can be asked for again by name.
      const again = until.match(/^work (.+ row) once more$/);
      if (row) found = rowLine(c, st);
      else if (again && st.named[again[1]]) found = { steps: [st.named[again[1]]], logRows: true, plain: `Work the ${again[1]} once more.` };
      else for (const rule of [asForBack, ...RULES]) if ((found = rule(until, st))) break;
      if (!found) {
        const last = st.steps[st.steps.length - 1];
        if (last?.op === 'gap') {
          const q = questions.find(x => x.id === last.questionId);
          q.ask = q.ask.replace('”. What', '” and what follows it. What');
          st.say(line, plainLine(raw));
          continue;
        }
        const questionId = ask(line, 'line', `I couldn't follow “${raw.replace(/\u0001/g, ' ')}”. What should happen here?`);
        push({ op: 'gap', questionId }, line);
        st.say(line, plainLine(raw));
        continue;
      }
      if (!found.keepEdge) st.edge = null;
      if (found.restart) { st.steps = []; st.count = null; }
      if (found.copy) for (const s of found.copy) { st.steps.push(s); track(s); }
      for (let s of found.steps) {
        if (s.op === 'bindOffAll') check(found.stated ?? null, line);
        // "Excluding ribbing": the length is on top of the rib.
        const rib = excluding && s.op === 'length' && s.from === 'cast-on' && st.steps.find(x => x.op === 'length' && x.note);
        if (rib) s = { ...s, cm: s.cm + rib.cm };
        push(s, line);
        if (found.logRows) st.rowLog.push(s);
        else if (s.op === 'rows') for (let i = 0; i < s.rows; i++) st.rowLog.push({ ...s, rows: 1 });
      }
      const label = row && raw.toLowerCase().match(/^(.+ row)\b/);
      if (label && found.steps.length) st.named[label[1]] = found.steps[0];
      check(stated, line);
      if (found.unit) st.units.add(found.unit === 'cm' ? 'cm' : 'in');
      if (found.assume) st.assume(name, line, found.assume);
      st.say(line, found.plain || sentence(raw));
    }
    return { steps: st.steps, questions };
  }

  // A Front that ends in something unread has no height of its own, so it takes the Back's.
  function carryOn(front, back, st) {
    const gapAt = front.map(s => s.op).lastIndexOf('gap');
    const lenAt = back.map(s => s.op).lastIndexOf('length');
    if (gapAt < 0 || lenAt < 0 || front.slice(gapAt).some(s => s.op === 'length')) return;
    const { line } = front[gapAt];
    const end = front[front.length - 1].op === 'bindOffAll' ? front.pop() : { op: 'bindOffAll', line };
    front.push(...back.slice(lenAt).filter(s => s.op !== 'bindOffAll').map(s => ({ ...s, line })), end);
    st.assume('Front', line, "Couldn't read how this ends, so it carries straight on to the height of the Back.");
  }

  // Steps the shaper can't carry out (more decreases than stitches, say) are questions too.
  function impossible(pieces, gauge, source, questions) {
    for (const p of pieces) {
      for (const { line, text } of shapePiece(p.steps, gauge).problems) {
        if (questions.some(q => q.piece === p.name && q.line === line)) continue;
        questions.push({
          id: `${p.name}-${line}-shape`, piece: p.name, line, suggest: null, kind: 'line',
          ask: `${text} The line reads “${(source[line - 1] || '').trim()}”. What should happen here?`,
        });
      }
    }
  }

  // ---------- what kind of sweater ----------
  const KINDS = {
    cardigan: 'a cardigan', raglan: 'a raglan sweater', round: 'a sweater knit in the round',
    'drop-shoulder': 'a drop-shoulder sweater',
  };
  const SO_FAR = 'Stitch Chart can read pullovers with set-in sleeves so far.';

  function fromWords(source, secs) {
    const all = source.join('\n');
    const title = source.filter(s => s.trim()).slice(0, 2).join(' ');
    // With a Back to read, what the introduction says about other constructions doesn't count.
    const hasBack = secs.some(s => /^back/.test(s.head));
    const body = secs.filter(s => (!s.head && !hasBack) || /^(back|front|body|yoke)/.test(s.head)).map(s => join(s.parts).text).join(' ');
    if (secs.some(s => /^(left front|right front|button|buttonhole)/.test(s.head)) || /cardigan/i.test(title) || /button ?(?:hole )?band/i.test(all)) return 'cardigan';
    if (/\braglan\b/i.test(all)) return 'raglan';
    if (/\bin the round\b/i.test(body) || (secs.some(s => s.head === 'body') && /\bcircular\b/i.test(body))) return 'round';
    if (/\bdrop(?:ped)?[- ]shoulder/i.test(all)) return 'drop-shoulder';
    if (/\btop[- ]down\b/i.test(hasBack ? body : all)) return 'unknown';
    return null;
  }

  // No shaped armhole and no sleeve cap, with nothing left unread that could be either.
  const unshaped = steps => !steps.some(s => s.op === 'gap' || s.op === 'edgeBindOff');

  return function readPattern(text, opts = {}) {
    const source = String(text).split(/\r?\n/);
    const secs = sections(source);
    const all = source.join('\n');
    const header = secs[0].parts.map(p => p.t).join('\n');
    const labels = readSizes(round(header), round(all));
    const size = Math.max(0, Math.min(opts.size || 0, labels.length - 1));
    const gauge = readGauge(all);
    const said = {};
    const assumptions = [];
    const st = {
      size, sizeCount: labels.length || 1, gauge: gauge || { sts: 20, rows: 28 }, units: new Set(), back: null,
      say: (line, s) => { (said[line] ||= []).push(s); },
      assume: (piece, line, t) => assumptions.push({ id: `a-${piece}-${line}-${assumptions.length}`, piece, line, text: t }),
    };

    const pieceAt = {};
    for (const s of secs) {
      const name = pieceNames(s.head)[0];
      if (!name) continue;
      for (const n of [s.at, ...s.parts.map(p => p.n)]) pieceAt[n] = name;
    }

    let construction = fromWords(source, secs);
    const pieces = [], questions = [];
    if (!construction) {
      for (const name of ['Back', 'Front', 'Sleeve']) {
        const parts = secs.filter(s => pieceNames(s.head).includes(name)).flatMap(s => s.parts);
        if (!parts.length) continue;
        const r = readPiece(name, parts, st);
        if (name === 'Back') st.back = r.steps;
        if (name === 'Front' && st.back) carryOn(r.steps, st.back, st);
        pieces.push({ name, kind: name.toLowerCase(), count: name === 'Sleeve' ? 2 : 1, steps: r.steps });
        questions.push(...r.questions);
      }
      if (pieces.length < 3 || pieces.some(p => !p.steps.length)) construction = 'unknown';
      else if (unshaped(pieces[0].steps) && unshaped(pieces[2].steps)) construction = 'drop-shoulder';
      else construction = 'set-in';
    }

    const refusal = construction === 'set-in' ? null
      : construction === 'unknown' ? `I couldn't find a Back, a Front and Sleeves knitted from the bottom up. ${SO_FAR}`
        : `This looks like ${KINDS[construction]}. ${SO_FAR}`;
    if (refusal) { pieces.length = 0; questions.length = 0; assumptions.length = 0; }
    else {
      if (typeof shapePiece === 'function') impossible(pieces, gauge, source, questions);
      if (!gauge) questions.unshift({ id: 'gauge', piece: null, line: null, ask: 'What gauge does the pattern give?', suggest: null, kind: 'number' });
      st.assume('Sleeve', pieces[2].steps[0].line, 'Sleeves: knit two, right one mirrored');
    }

    return {
      sizes: labels.map(label => ({ label })), size, gauge,
      units: st.units.has('in') && !st.units.has('cm') ? 'in' : 'cm',
      construction, refusal,
      lines: source.map((t, i) => ({
        n: i + 1, text: t,
        plain: said[i + 1] ? said[i + 1].join(' ') : plainLine(t.trim()),
        piece: pieceAt[i + 1] || null,
      })),
      pieces, questions, assumptions,
    };
  };
})();

if (typeof module !== 'undefined') module.exports = { readPattern, plainLine, GLOSSARY };
