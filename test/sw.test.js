// The offline cache (sw.js), run here against stand-in caches and a stand-in network.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const ORIGIN = 'https://x.test', BASE = ORIGIN + '/app/';
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const WOOD = BASE + 'wood/mahogany-color.jpg';

// `down` says which addresses the network can't deliver
function worker(store = new Map(), src = SRC) {
  const net = { down: () => false, log: [] }, on = {};
  const abs = r => new URL(typeof r === 'string' ? r : r.url, BASE).href;
  const fetch = async r => {
    const url = abs(r);
    if (net.down(url)) throw new TypeError('offline');
    net.log.push(url);
    const res = { ok: true, url, clone: () => res };
    return res;
  };
  const open = async name => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      put: async (r, res) => m.set(abs(r), res),
      match: async r => m.get(abs(r)),
      add: async r => m.set(abs(r), await fetch(r)),
      addAll: async list => { const got = await Promise.all(list.map(fetch)); got.forEach((res, i) => m.set(abs(list[i]), res)); },
    };
  };
  const caches = {
    open, keys: async () => [...store.keys()], delete: async k => store.delete(k),
    match: async r => { for (const m of store.values()) if (m.has(abs(r))) return m.get(abs(r)); },
  };
  const self = { addEventListener: (k, f) => on[k] = f, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(src, { self, caches, fetch, URL, location: { origin: ORIGIN } });
  const run = async k => { let p; on[k]({ waitUntil: x => p = x }); await p; };
  const get = url => { let p; on.fetch({ request: { method: 'GET', url }, respondWith: x => p = x }); return p; };
  return { store, net, run, get };
}
const holding = (w, url) => [...w.store].filter(([, m]) => m.has(url)).map(([k]) => k);

test('sw: installing keeps three.js and the wood for offline, apart from the page files', async () => {
  const w = worker();
  await w.run('install'); await w.run('activate');
  w.net.down = () => true;
  for (const url of [THREE_URL, WOOD, BASE + 'wood/mahogany-normal.jpg']) assert.ok(await w.get(url), url);
  assert.notDeepEqual(holding(w, THREE_URL), holding(w, BASE + 'index.html'));
  assert.deepEqual(holding(w, THREE_URL), holding(w, WOOD));
});

test('sw: a new version keeps them and does not fetch them again', async () => {
  const old = worker();
  await old.run('install'); await old.run('activate');
  const bumped = SRC.replace(/const CACHE = '[^']+'/, "const CACHE = 'stitch-chart-next'");
  const w = worker(old.store, bumped);
  await w.run('install'); await w.run('activate');
  assert.deepEqual(w.net.log.filter(u => u === THREE_URL || u.includes('/wood/')), []);
  assert.ok(holding(w, THREE_URL).length && holding(w, WOOD).length);
  assert.ok(!w.store.has(SRC.match(/const CACHE = '([^']+)'/)[1]), 'the old page files are thrown away');
});

test('sw: a wood picture or three.js that fails does not fail the install, a page file does', async () => {
  const w = worker();
  w.net.down = u => u === THREE_URL || u.includes('/wood/');
  await w.run('install');
  assert.ok(holding(w, BASE + 'index.html').length);
  w.net.down = () => false;
  assert.ok(await w.get(THREE_URL));
  await new Promise(r => setImmediate(r));
  w.net.down = () => true;
  assert.ok(await w.get(THREE_URL), 'cached the first time it was reached');
  const broken = worker();
  broken.net.down = u => u.endsWith('/js/core.js');
  await assert.rejects(broken.run('install'));
});

test('sw: every script and style on the page is in the offline list', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const files = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(files.length > 40);
  for (const f of files) { assert.ok(SRC.includes(`'./${f}'`), f); assert.ok(fs.existsSync(path.join(ROOT, f)), f); }
});
