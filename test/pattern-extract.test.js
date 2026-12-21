// Text out of a PDF or a photo (js/pattern/extract.js). The libraries come from jsDelivr in the app;
// helpers.js serves the installed copies instead.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, ROOT } = require('./helpers');

const PDF = fs.readFileSync(path.join(__dirname, 'fixtures', 'patterns', 'crew.pdf')).toString('base64');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXqwAAAABJRU5ErkJggg==';
const WARNING = 'Photos can be misread. Check the text before reading it.';

let srv;
test.before(async () => { srv = await startServer(); });
test.after(async () => { await closeBrowser(); await srv.close(); });

// index.html doesn't load the script yet (the import dialog's task does), so the test adds it.
async function open() {
  const pg = await openApp();
  pg.libRequests = [];
  pg.requests = [];
  pg.ctx.on('request', r => {
    pg.requests.push(r);
    if (/pdfjs|tesseract/.test(r.url())) pg.libRequests.push(r.url());
  });
  await pg.addScriptTag({ url: '/js/pattern/extract.js' });
  return pg;
}
// runs readPatternText on a File in the page; errors come back as data so messages can be compared
const read = (pg, b64, name, type) => pg.evaluate(async ([b64, name, type]) => {
  const file = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type });
  try { return await readPatternText(file); } catch (e) { return { error: e.message }; }
}, [b64, name, type]);

// stands in for the Tesseract library, so the photo path is checked without downloading its language data
const stubTesseract = (pg, text) => pg.evaluate(text => {
  window.ocr = { made: 0, ended: 0 };
  window.Tesseract = { createWorker: async () => {
    ocr.made++;
    return { recognize: async () => ({ data: { text } }), terminate: async () => { ocr.ended++; } };
  } };
}, text);

test('pdf gives text, a line per printed line, across pages', async () => {
  const pg = await open();
  assert.deepStrictEqual(pg.libRequests, [], 'nothing is loaded before a file is chosen');
  const got = await read(pg, PDF, 'crew.pdf', 'application/pdf');
  assert.strictEqual(got.error, undefined);
  const lines = got.text.split('\n').map(l => l.trim()).filter(Boolean);
  assert.ok(lines.includes('Cast on 98 (106, 114) sts.'), got.text);
  assert.ok(lines.includes('BACK') && lines.includes('FRONT'), got.text);
  assert.ok(lines.includes('Work as for Back until armhole measures 14 cm.'), 'page 2 is read');
  assert.deepStrictEqual(got.warnings, []);
  assert.deepStrictEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a PDF is recognised by its name when the phone gives no type', async () => {
  const pg = await open();
  assert.match((await read(pg, PDF, 'CREW.PDF', '')).text, /Cast on 98/);
  await pg.ctx.close();
});

test('nothing leaves: only plain GETs for the libraries, none carrying the pattern', async () => {
  const pg = await open();
  await read(pg, PDF, 'crew.pdf', 'application/pdf');
  assert.ok(pg.libRequests.length, 'the reader was loaded');
  for (const r of pg.requests) {
    if (r.url().startsWith('blob:')) continue;
    assert.strictEqual(r.method(), 'GET', r.url());
    assert.strictEqual(r.postData(), null, r.url());
    assert.doesNotMatch(decodeURIComponent(r.url()), /cast on|stockinette|106/i);
  }
  await pg.ctx.close();
});

test('pdf with only pictures in it says so', async () => {
  const pg = await open();
  const blank = await (async () => {
    const p = await pg.ctx.newPage();
    await p.setContent('<div style="width:100px;height:100px;background:#888"></div>');
    const b = await p.pdf();
    await p.close();
    return b.toString('base64');
  })();
  const got = await read(pg, blank, 'scan.pdf', 'application/pdf');
  assert.strictEqual(got.text, '');
  assert.deepStrictEqual(got.warnings, ['This PDF has pictures of pages and no text. Take a photo of the page instead.']);
  await pg.ctx.close();
});

test('a broken PDF gives a plain message', async () => {
  const pg = await open();
  const got = await read(pg, Buffer.from('not a pdf').toString('base64'), 'x.pdf', 'application/pdf');
  assert.strictEqual(got.error, "Couldn't read that PDF. Try a photo of the pages, or paste the text.");
  await pg.ctx.close();
});

test('photo path: the text read, plus a warning, and the reader is closed afterwards', async () => {
  const pg = await open();
  await stubTesseract(pg, 'Cast on 98 (106, 114) sts.\n');
  const got = await read(pg, PNG, 'page.png', 'image/png');
  assert.deepStrictEqual(got, { text: 'Cast on 98 (106, 114) sts.', warnings: [WARNING] });
  assert.deepStrictEqual(await pg.evaluate(() => ocr), { made: 1, ended: 1 });
  await pg.ctx.close();
});

test('offline message for the PDF reader, and trying again works', async () => {
  const pg = await open();
  await pg.evaluate(() => { window.realUrl = PDFJS_URL; PDFJS_URL = 'http://localhost:1/pdf.mjs'; });
  const got = await read(pg, PDF, 'crew.pdf', 'application/pdf');
  assert.strictEqual(got.error, "Couldn't open the PDF reader. Check you're online and try again.");
  await pg.evaluate(() => { PDFJS_URL = window.realUrl; });
  assert.match((await read(pg, PDF, 'crew.pdf', 'application/pdf')).text, /Cast on 98/);
  await pg.ctx.close();
});

test('offline message for the photo reader, and trying again works', async () => {
  const pg = await open();
  await pg.evaluate(() => { window.realUrl = TESS_URL; TESS_URL = 'http://localhost:1/tesseract.min.js'; });
  const got = await read(pg, PNG, 'page.png', 'image/png');
  assert.strictEqual(got.error, "Couldn't open the photo reader. Check you're online and try again.");
  // the real library this time, with its helper file unreachable: still the same plain message
  await pg.evaluate(() => { TESS_URL = window.realUrl; TESS_OPTIONS.workerPath = 'http://localhost:1/worker.min.js'; });
  const again = await read(pg, PNG, 'page.png', 'image/png');
  assert.strictEqual(again.error, "Couldn't open the photo reader. Check you're online and try again.");
  assert.strictEqual(await pg.evaluate(() => typeof Tesseract.createWorker), 'function');
  await pg.ctx.close();
});

test('library addresses are jsDelivr, pinned to the versions the tests run', async () => {
  const pg = await open();
  const urls = await pg.evaluate(() => [PDFJS_URL, PDFJS_WORKER_URL, TESS_URL, ...Object.values(TESS_OPTIONS)]);
  const deps = require(path.join(ROOT, 'package.json')).devDependencies;
  const core = require(path.join(ROOT, 'node_modules', 'tesseract.js-core', 'package.json')).version;
  const pins = { ...deps, 'tesseract.js-core': core, '@tesseract.js-data/eng': '1.0.0' };
  for (const u of urls) {
    const m = u.match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^@/]+)@(\d+\.\d+\.\d+)(\/|$)/);
    assert.ok(m, u);
    assert.strictEqual(m[2], pins[m[1]], u);
  }
  await pg.ctx.close();
});
