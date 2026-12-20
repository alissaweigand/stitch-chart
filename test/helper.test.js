// The free search helper (a Cloudflare Worker): only answers Stitch Chart, maps Tavily results,
// reports a used-up quota plainly, and hands over a shop page's product photo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const ORIGIN = 'https://alissaweigand.github.io';
const env = { TAVILY_KEY: 'tvly-test' };
const load = () => import(path.join(__dirname, '..', 'helper', 'yarn-helper.js')).then(m => m.default);
const req = (p, origin = ORIGIN) => new Request('https://helper.example.workers.dev' + p, { headers: origin ? { Origin: origin } : {} });
function stubFetch(handler) { const calls = []; globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return handler(String(url), init); }; return calls; }

test('rejects-other-origin', async () => {
  const w = await load(); stubFetch(() => { throw new Error('should not fetch'); });
  const r = await w.fetch(req('/search?q=navy', 'https://evil.example.com'), env);
  assert.equal(r.status, 403);
});

test('search-maps-results', async () => {
  const w = await load();
  const calls = stubFetch(() => Response.json({ results: [{ title: 'Pound of Love Navy', url: 'https://shop.example.com/p/navy', content: '...' }, { title: 'Navy', url: 'https://www.other.example.org/x' }] }));
  const r = await w.fetch(req('/search?q=' + encodeURIComponent('Lion Brand Pound of Love Navy')), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.deepEqual(await r.json(), { results: [{ title: 'Pound of Love Navy', url: 'https://shop.example.com/p/navy', site: 'shop.example.com' }, { title: 'Navy', url: 'https://www.other.example.org/x', site: 'other.example.org' }] });
  assert.equal(calls[0].url, 'https://api.tavily.com/search');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tvly-test');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual([body.query, body.search_depth, body.max_results], ['Lion Brand Pound of Love Navy yarn', 'basic', 8]);
});

test('search-quota', async () => {
  const w = await load(); stubFetch(() => new Response('{"detail":"limit"}', { status: 432 }));
  const r = await w.fetch(req('/search?q=navy'), env);
  assert.equal(r.status, 429); assert.deepEqual(await r.json(), { error: 'quota' });
});

test('search-upstream-failure', async () => {
  const w = await load(); stubFetch(() => new Response('oops', { status: 500 }));
  const r = await w.fetch(req('/search?q=navy'), env);
  assert.equal(r.status, 502); assert.deepEqual(await r.json(), { error: 'upstream' });
});

test('photo-picks-og-image', async () => {
  const w = await load(); const bytes = new Uint8Array([255, 216, 255, 1, 2, 3]);
  const calls = stubFetch(url => url === 'https://shop.example.com/p/navy'
    ? new Response('<html><head><meta property="og:image" content="/img/navy.jpg"></head></html>', { headers: { 'Content-Type': 'text/html' } })
    : new Response(bytes, { headers: { 'Content-Type': 'image/jpeg' } }));
  const r = await w.fetch(req('/photo?page=' + encodeURIComponent('https://shop.example.com/p/navy')), env);
  assert.equal(r.status, 200); assert.equal(r.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), bytes);
  assert.equal(calls[1].url, 'https://shop.example.com/img/navy.jpg');
});

test('photo-rejects-non-http', async () => {
  const w = await load(); stubFetch(() => { throw new Error('should not fetch'); });
  const r = await w.fetch(req('/photo?page=' + encodeURIComponent('file:///etc/passwd')), env);
  assert.equal(r.status, 404); assert.deepEqual(await r.json(), { error: 'no-photo' });
});

test('image-proxies-a-direct-image', async () => {
  const w = await load(); stubFetch(() => new Response(new Uint8Array([1, 2]), { headers: { 'Content-Type': 'image/png' } }));
  const r = await w.fetch(req('/image?u=' + encodeURIComponent('https://cdn.example.com/a.png')), env);
  assert.equal(r.status, 200); assert.equal(r.headers.get('Content-Type'), 'image/png');
});

test('the refusal is readable by the app, so it can explain it', async () => {
  const w = await load(); stubFetch(() => { throw new Error('should not fetch'); });
  const r = await w.fetch(req('/search?q=navy', 'https://evil.example.com'), env);
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
});
