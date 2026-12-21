// Knitting shorthand in plain words. `delta` is what one use does to the stitch count.
const GLOSSARY = (() => {
  const g = (plain, delta = 0) => ({ plain, delta });
  return {
    k: g('knit'), p: g('purl'),
    k2tog: g('knit 2 together', -1), p2tog: g('purl 2 together', -1),
    ssk: g('slip 2 and knit them together', -1), psso: g('pass the slipped stitch over', -1),
    m1: g('make 1 new stitch', 1), m1l: g('make 1 new stitch leaning left', 1),
    m1r: g('make 1 new stitch leaning right', 1), kfb: g('knit into the front and back of one stitch', 1),
    yo: g('wrap the yarn over the needle', 1), sl: g('slip without knitting'),
    tbl: g('through the back loop'), pm: g('place a marker'), sm: g('slip the marker'),
    bo: g('bind off'), co: g('cast on'), 'cast off': g('bind off'),
    rs: g('right side'), ws: g('wrong side'), beg: g('the beginning'), rem: g('remaining'),
    rep: g('repeat'), alt: g('alternate'), foll: g('following'), cont: g('continue'),
    patt: g('pattern'), approx: g('about'), tog: g('together'),
    st: g('stitch'), sts: g('stitches'), inc: g('increase', 1), dec: g('decrease', -1),
    'st st': g('stockinette (knit one row, purl one row)'),
    'stocking stitch': g('stockinette (knit one row, purl one row)'),
    rib: g('rib (a stretchy mix of knit and purl)'), tension: g('gauge'),
  };
})();

// One pass over the line, so an expansion is never expanded again.
function plainLine(text) {
  const keys = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
  const re = new RegExp(`\\b(?:([kp])(\\d+)(?!\\w)|(${keys.join('|')})\\b)`, 'gi');
  return String(text).replace(re, (all, kp, n, key) => {
    if (kp) return `${GLOSSARY[kp.toLowerCase()].plain} ${n}`;
    const e = GLOSSARY[key.toLowerCase()];
    // "inc" and "dec" already say which way the count goes.
    if (!e.delta || /^(inc|dec)$/i.test(key)) return e.plain;
    return `${e.plain} (so you ${e.delta < 0 ? 'lose' : 'gain'} 1 stitch)`;
  });
}

if (typeof module !== 'undefined') module.exports = { GLOSSARY, plainLine };
