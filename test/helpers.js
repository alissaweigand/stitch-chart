// Shared test helpers: a static server for the app folder, a browser page that skips the splash,
// and a stand-in for GitHub's contents API so sync can be tested without a real account.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
// TEST_PORT lets several workers (each in its own git worktree) run tests at the same time
const PORT = +process.env.TEST_PORT || 8766;
// three.js for the 3D tests, served in place of the CDN: THREE_PATH, else the project's own node_modules, else ../vendor
// (a plain path, not require.resolve: three's package "exports" hides build/three.module.min.js from resolve)
const THREE_LOCAL = process.env.THREE_PATH || [ROOT, path.join(ROOT, '..', 'vendor')]
  .map(d => path.join(d, 'node_modules', 'three', 'build', 'three.module.min.js'))
  .find(f => fs.existsSync(f)) || path.join(ROOT, 'node_modules', 'three', 'build', 'three.module.min.js');
// The PDF and photo readers (js/pattern/extract.js), served from node_modules in place of the CDN
const LIB_URL = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(pdfjs-dist|tesseract\.js|tesseract\.js-core)@[\d.]+\/([^?]*)/;
const libRoute = r => {
  const [, name, file] = r.request().url().match(LIB_URL);
  const f = path.join(ROOT, 'node_modules', name, file);
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'not installed' });
  r.fulfill({ status: 200, contentType: f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', body: fs.readFileSync(f), headers: { 'Access-Control-Allow-Origin': '*' } });
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

function startServer() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(PORT, () => r({ url: `http://localhost:${PORT}/index.html`, close: () => new Promise(c => srv.close(c)) })));
}

let browserP = null;
const browser = () => browserP || (browserP = chromium.launch());
async function closeBrowser() { if (browserP) { const b = await browserP; browserP = null; await b.close(); } }

function fakeGitHub() {
  const files = new Map(); let n = 0;
  async function route(r) {
    const req = r.request(), url = new URL(req.url());
    if (req.headers()['authorization'] !== 'Bearer good') return r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Bad credentials"}' });
    const m = url.pathname.match(/^\/repos\/alissa\/stitch-chart-data(?:\/contents\/(.+))?$/);
    if (!m) return r.fulfill({ status: 404, body: '{"message":"Not Found"}' });
    if (!m[1]) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"private":true}' });
    const p = decodeURIComponent(m[1]), f = files.get(p), method = req.method();
    if (method === 'GET') {
      if (!f) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"Not Found"}' });
      if ((req.headers()['accept'] || '').includes('raw')) return r.fulfill({ status: 200, body: f.text });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: f.sha, content: Buffer.from(f.text).toString('base64') }) });
    }
    const body = JSON.parse(req.postData() || '{}');
    if (method === 'PUT') {
      if (f && !body.sha) return r.fulfill({ status: 422, body: '{}' });
      if (f && body.sha !== f.sha) return r.fulfill({ status: 409, body: '{}' });
      const nf = { text: Buffer.from(body.content, 'base64').toString('utf8'), sha: 'sha' + (++n) }; files.set(p, nf);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: nf.sha } }) });
    }
    if (method === 'DELETE') { if (!f) return r.fulfill({ status: 404, body: '{}' }); files.delete(p); return r.fulfill({ status: 200, body: '{}' }); }
  }
  return { files, route };
}

// opts: viewport, skipHome (go straight to the editor), github (a fakeGitHub())
async function openApp(opts = {}) {
  const b = await browser();
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1280, height: 800 }, reducedMotion: opts.reducedMotion || 'no-preference', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await ctx.route(LIB_URL, libRoute);
  if (opts.github) await ctx.route('https://api.github.com/**', opts.github.route);
  // the 3D room isn't built ahead in tests unless a test asks (studio-handoff.test.js): it would slow every one
  await ctx.addInitScript(() => { if (localStorage.getItem('stitchchart:warm') === null) localStorage.setItem('stitchchart:warm', 'off'); });
  if (opts.init) await ctx.addInitScript(opts.init.fn, opts.init.arg);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForTimeout(300);
  await page.mouse.click(5, 5);                       // skip the splash
  await page.waitForTimeout(700);
  if (opts.skipHome !== false) {
    await page.click('#homeMine');
    // on a wide screen put the files panel away again, so tests start on the bare board
    if ((opts.viewport || { width: 1280 }).width > 900) await page.click('#filesClose');
  }
  page.ctx = ctx;
  return page;
}
// Page coordinates of the centre of board cell (q, r); scrolls the cell into view first, clear of the bottom bar
// and whatever else floats over the mat.
async function cellPoint(pg, q, r) {
  return pg.evaluate(([q, r]) => new Promise(res => {
    const m = M(), cx = m.l + (q + .5) * cellW(cur), cy = m.t + (r + .5) * cellH(cur), st = $('stage');
    const at = () => { const w = $('cvWrap').getBoundingClientRect(); return { x: w.left + cx, y: w.top + cy }; };
    const clear = () => { const p = at(); return document.elementFromPoint(p.x, p.y) === $('cv'); };
    if (!clear()) { const w = $('cvWrap'); st.scrollLeft = w.offsetLeft + cx - st.clientWidth / 2; st.scrollTop = w.offsetTop + cy - st.clientHeight / 2; }
    requestAnimationFrame(() => requestAnimationFrame(() => res(at())));
  }), [q, r]);
}
// Open the files panel (from the edge tab, or the top bar on a phone) if it is shut.
async function openFiles(pg) {
  if (await pg.evaluate(() => !document.getElementById('library').classList.contains('open'))) await pg.click((await pg.isVisible('#filesTab')) ? '#filesTab' : '#libToggle');
  await pg.waitForTimeout(250);
}
// The Settings drawer, opened at one of its folded sections: 'yarns', 'size', 'picture' or 'pattern'.
async function openSettings(pg, section) {
  await pg.evaluate(s => openDrawer(s), section);
  await pg.waitForTimeout(250);
}
async function closeSettings(pg) {
  await pg.evaluate(() => closeDrawer());
  await pg.waitForTimeout(250);
}
// A preset or blank project from home asks for a name; keep the default and carry on.
async function closeName(pg) {
  if (await pg.isVisible('#nameDlg')) await pg.click('#nameCancel');
}
const text = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();

module.exports = { THREE_LOCAL, PORT, startServer, openApp, closeBrowser, fakeGitHub, text, cellPoint, openFiles, closeName, openSettings, closeSettings, ROOT };
