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
  const FAB = `(?:${RIB}|garter(?: stitch| st)?|stockinette(?: stitch| st)?|stocking[- ]stitch|st st|straight|even)`;
  const BO = '(?:bind off|cast off|bo)';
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
    const at = rx('shape (?:the )?armholes?').test(c) || rx('shape (?:the )?(?:sleeve )?(?:cap|top)(?: of (?:the )?sleeve)?').test(c) ? 'armhole'
      : rx('(?:shape (?:the )?(?:front |back )?(?:v[- ]?)?neck(?:line)?(?: shaping)?|divide for (?:the )?neck)').test(c) ? 'neck' : null;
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

  function edgeBindOff(c) {
    const m = c.match(rx(`${BO} ${COUNT} sts?(?: at)? (?:the )?(?:beg|beginning|start) of (?:the )?(?:next|following) (?:(\\d+|–|two|four|six) )?rows?`));
    if (!m) return null;
    const sts = num(m[1]), rows = m[2] === undefined ? 1 : num(m[2]);
    if (!sts || !rows) return skip;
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
    const m = c.match(rx(`(?:(?:work|continue|cont|knit) )?(?:(?:in )?(?:${FAB}|patt|pattern) )*until (?:the )?(?:piece|work|front|it|armhole) (?:measures (?:the )?same (?:length |height )?as|matches) (?:the )?back(?: (?:to (?:the )?(?:start of )?(?:the )?shoulders?(?: shaping)?|length))?`));
    const len = st.back && [...st.back].reverse().find(s => s.op === 'length');
    if (!m || !len) return null;
    const { line, ...step } = len;
    return { steps: [step], plain: 'Keep knitting until it is as long as the Back.' };
  }

  function measures(c) {
    const m = c.match(rx(`(?:(?:work|continue|cont|knit) )?(?:(?:in )?(?:${FAB}|patt|pattern) )*until (?:the )?(piece|work|back|front|sleeve|it|armhole|neck)(?: opening| shaping)? measures ${NUM} ${UNIT}`));
    if (!m) return null;
    const n = num(m[2]), from = m[1] === 'armhole' || m[1] === 'neck' ? m[1] : 'cast-on';
    if (!n) return skip;
    const since = from === 'cast-on' ? 'the piece' : `the ${from}`;
    return { unit: m[3], steps: [withNote({ op: 'length', cm: toCm(n, m[3]), from }, c)], plain: `Keep knitting until ${since} is ${m[2]} ${m[3]} long.` };
  }

  // "rib for 5 cm": measured from here, so only the very first one is "from cast on".
  function forLength(c, st) {
    const fab = `(?: (?:in )?${FAB})`;
    const m = c.match(rx(`(?:(?:work|continue|cont|knit) )?(?:(?:in )?${FAB} )*(?:for )?${NUM} ${UNIT}(?: of)?${fab}*`));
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
    const m = c.match(rx(`(?:(?:work|continue|cont|knit) )?(?:(?:in )?${FAB} )*(?:for )?${COUNT} (?:more )?rows?(?: (?:in )?${FAB})*`));
    if (!m || !/^(work|continue|cont|knit|rib|k\d|garter)/.test(c)) return null;
    return num(m[1]) ? { steps: [withNote({ op: 'rows', rows: num(m[1]) }, c)], plain: `Knit ${m[1]} rows without adding or losing stitches.` } : skip;
  }

  // Sentences that don't change the shape.
  function neutral(c, st) {
    // The shaper mirrors neck shaping, so "now do the other side" adds nothing.
    const otherSide = '(?:join (?:in )?(?:the )?(?:new )?yarn(?: .*?)? and )?(?:work )?(?:(?:the )?(?:other|second) (?:side )?)?to match(?: (?:the )?(?:first )?side)?(?:, reversing (?:all )?(?:the )?shapings?)?';
    if (st.steps.some(s => s.op === 'neck') && rx(otherSide).test(c)) return { steps: [], plain: 'Do the other side of the neck the same way, mirrored.' };
    const needles = '(?:larger|smaller|main) needles';
    const thing = `(?:${needles}|${FAB})`;
    const ok = [
      `(?:change|switch) to ${thing}(?: and ${thing})?`,
      `(?:(?:work|continue|cont|knit) )?(?:(?:in )?(?:${FAB}|patt|pattern) ?)+`,
      '(?:pm|place (?:a )?markers?)(?: .*)?',
      '(?:work )?(?:each|both) sides? separately',
      'join (?:in )?(?:a )?(?:new |second )?(?:ball of )?yarn(?: .*)?',
      'turn', 'shape (?:the )?shoulders?', 'keeping (?:the )?patt(?:ern)? correct',
    ].some(p => rx(p).test(c));
    return ok ? { steps: [], plain: null } : null;
  }

  const RULES = [castOn, mark, neck, edgeCuts, edgeBindOff, bindOffAll, shaping, followOn, matchBack, measures, forLength, forRows, neutral];

  // "Work as for Back until …" copies the Back's steps up to that point.
  function asForBack(c, st) {
    const m = c.match(rx(`(?:work )?(?:as (?:given )?for|(?:the )?same as(?: for)?) (?:the )?back(?: (?:until (?:the )?(armhole|piece|work) measures ${NUM} ${UNIT}|(to (?:the )?(?:start of )?(?:the )?armholes?(?: shaping)?)|(until (?:the )?armhole shaping is complete)))?`));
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
    return { unit, copy: steps, steps: extra ? [extra] : [], plain: 'Knit this the same way as the Back up to that point.' };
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
    c = resolveSizes(c, st);
    let stated = null;
    c = c.replace(/\s*(?:\(\s*|[–,] ?)(\d+) sts?(?: (?:rem|remain|remaining|left))?\.?(?:\s*\)|(?=\.?$))/, (a, n) => { stated = Number(n); return ''; });
    const only = c.match(/^(?:you (?:now |should )?have |there (?:are|should be) )?(\d+) sts?(?: (?:rem|remain|remaining|left))?\.?$/);
    if (only) { stated = Number(only[1]); c = ''; }
    c = c.replace(/\((?:rs|ws)\)/g, '')
      .replace(/,? ?\bending (?:with|on|after) (?:a |an )?(?:ws|rs|wrong side|right side)(?: row)?/g, '')
      .replace(/,? ?\bfrom (?:the )?(?:beg|beginning|cast[- ]on(?: edge)?|start|hem|lower edge)\b/g, '')
      .replace(/,? ?\b(?:with|using) (?:the )?(?:smaller|larger|main) needles,?/g, '')
      .replace(/ \b(?:loosely|neatly)\b/g, '')
      .replace(/^(?:(?:next row|next|now|and|then)\b[,:]? ?)+/, '')
      .replace(/(?<!\.)[.!,]$/, '')
      .replace(/\s+/g, ' ').trim();
    return { c, stated };
  }

  // A clause cut out of a longer sentence, made to read on its own.
  const sentence = raw => plainLine(raw).replace(/^\w/, a => a.toUpperCase()).replace(/[,;:]$/, '').replace(/([^.!?])$/, '$1.');

  // ---------- the document: sections, then clauses with their line numbers ----------
  const NAMES = 'back and front|left front|right front|back|front|sleeves?|body|yoke|neck ?band|neck edging|collar|button ?band|buttonhole band|finishing|making up|to make up|assembly|materials|abbreviations';
  const HEADING = new RegExp(`^(?:the )?(${NAMES})(?: piece)?(?: ?\\([^)]*\\))?(?: ?:?$| ?: ?(.+)$)`, 'i');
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
    const texts = source.map(s => s.trim().replace(/\s+/g, ' '));
    const drop = footers(texts);
    const list = [{ head: '', parts: [] }];
    let blank = false;
    texts.forEach((t, i) => {
      if (drop.has(i)) return;
      if (!t) { blank = true; return; }
      const h = /^[A-Z]/.test(t) && t.match(HEADING);
      if (h) {
        list.push({ head: h[1].toLowerCase(), parts: [], at: i + 1 });
        if (h[2]) list[list.length - 1].parts.push({ n: i + 1, t: h[2], hard: true });
      } else {
        const alone = /^shape [a-z -]+:?$/i.test(t);
        list[list.length - 1].parts.push({ n: i + 1, t, hard: alone || (blank && /^[A-Z]/.test(t)), alone });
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

  const SPLIT = new RegExp([
    '\\u0001',
    '(?<=[.!?…])\\s+(?=[^a-z\\s])', // a sentence ends; "beg. of" doesn't
    '\\s*[;:]\\s*',
    ',?\\s*\\b[Tt]hen\\b,?\\s+',
    ',\\s*(?:and\\s+)?(?=(?:bind|cast|dec|decrease|inc|increase|work|continue|cont|change|place|shape)\\b)',
    '\\s+and\\s+(?=(?:bind off|cast off|dec|inc|work even|work straight|join)\\b)',
    // "3 sts once, 2 sts twice": the verb isn't repeated.
    '(?:,\\s*(?:and\\s+)?|\\s+and\\s+)(?=\\d+(?:\\s*\\([^)]*\\))?\\s*sts? (?:once|twice|\\d+ times?|every|on |at ))',
  ].join('|'), 'g');

  function clauses(parts) {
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
    const labels = m ? m[1].split(/[(),]/).map(s => s.trim()).filter(Boolean) : [];
    if (labels.length > 1 && labels.every(l => l.length <= 10)) return labels;
    const c = all.match(/cast on\s+(\d+)\s*\(([\d\s,–-]+)\)/i);
    return c ? [c[1], ...c[2].split(',')].map(n => `${n.trim()} sts`) : [];
  }

  function readGauge(all) {
    const at = all.search(/\b(gauge|tension)\b/i);
    const chunk = at < 0 ? all : all.slice(at, at + 160);
    const sts = chunk.match(/(\d+(?:\.\d+)?)\s*(?:sts?\b|stitches)/i);
    const rows = chunk.match(/(\d+(?:\.\d+)?)\s*rows\b/i);
    // Only the two standard squares; any other measure is asked about.
    const square = /\b10\s*(?:x\s*10\s*)?cm\b|\b4\s*(?:x\s*4\s*)?(?:in\b|inch|")/i.test(chunk);
    return sts && rows && square ? { sts: Number(sts[1]), rows: Number(rows[1]) } : null;
  }

  // ---------- one piece ----------
  function readPiece(name, parts, st) {
    const questions = [];
    Object.assign(st, { steps: [], count: null, edge: null });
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

    for (const { raw, line } of clauses(parts)) {
      const { c, stated } = tidy(raw, st);
      if (!c) {
        if (stated !== null) { check(stated, line); st.say(line, `You should now have ${stated} stitches.`); }
        continue;
      }
      let found = null;
      for (const rule of [asForBack, ...RULES]) if ((found = rule(c, st))) break;
      if (!found) {
        const questionId = ask(line, 'line', `I couldn't follow “${raw.replace(/\u0001/g, ' ')}”. What should happen here?`);
        push({ op: 'gap', questionId }, line);
        st.say(line, plainLine(raw));
        continue;
      }
      if (!found.keepEdge) st.edge = null;
      if (found.copy) for (const s of found.copy) { st.steps.push(s); track(s); }
      for (const s of found.steps) {
        if (s.op === 'bindOffAll') check(found.stated ?? null, line);
        push(s, line);
      }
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
    const body = secs.filter(s => !s.head || /^(back|front|body|yoke)/.test(s.head)).map(s => join(s.parts).text).join(' ');
    if (secs.some(s => /^(left front|right front|button|buttonhole)/.test(s.head)) || /cardigan/i.test(title) || /button ?(?:hole )?band/i.test(all)) return 'cardigan';
    if (/\braglan\b/i.test(all)) return 'raglan';
    if (/\bin the round\b/i.test(body) || (secs.some(s => s.head === 'body') && /\bcircular\b/i.test(body))) return 'round';
    if (/\bdrop(?:ped)?[- ]shoulder/i.test(all)) return 'drop-shoulder';
    if (/\btop[- ]down\b/i.test(all)) return 'unknown';
    return null;
  }

  // No shaped armhole and no sleeve cap, with nothing left unread that could be either.
  const unshaped = steps => !steps.some(s => s.op === 'gap' || s.op === 'edgeBindOff');

  return function readPattern(text, opts = {}) {
    const source = String(text).split(/\r?\n/);
    const secs = sections(source);
    const all = source.join('\n');
    const header = secs[0].parts.map(p => p.t).join('\n');
    const labels = readSizes(header, all);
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
