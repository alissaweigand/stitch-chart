// The studio's library room and mirror, built in the page's own small three.js scene (no studio shell needed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function app(opts = {}) {
  const pg = await openApp(opts);
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  return pg;
}
// Page helper: a renderer, a scene and a room. Kept on window.T so each test can reach it.
const setup = (pg, quality = 'full', tableW = 300) => pg.evaluate(async ([quality, tableW]) => {
  const THREE = await loadThree();
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setSize(400, 300);
  const scene = new THREE.Scene();
  const room = buildRoom(THREE, renderer, {tableW, tableD: 200}, quality);
  scene.add(room.group);
  window.T = {THREE, renderer, scene, room};
  return true;
}, [quality, tableW]);

test('room has the brief\'s parts', async () => {
  const pg = await app(); await setup(pg);
  const names = await pg.evaluate(() => { const s = new Set(); T.room.group.traverse(o => o.name && s.add(o.name)); return [...s]; });
  for (const n of ['backShelvesLeft', 'backShelvesRight', 'desk', 'mirror', 'mirrorFrame', 'window', 'rightShelves', 'floor', 'table']) assert.ok(names.includes(n), 'missing ' + n);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('table holds the mat', async () => {
  const pg = await app(); await setup(pg, 'full', 300);
  const r = await pg.evaluate(() => ({w: T.room.table.w, topY: T.room.table.topY, width: T.room.bounds.xMax - T.room.bounds.xMin}));
  assert.equal(r.w, 300); assert.equal(r.topY, 0); assert.ok(r.width >= r.w + 100, `room ${r.width} wide for a ${r.w} table`);   // room to walk round the table
  await pg.ctx.close();
});

test('mirror sits behind the table and faces us', async () => {
  const pg = await app(); await setup(pg);
  const r = await pg.evaluate(() => {
    T.room.group.updateMatrixWorld(true);
    const m = T.room.group.getObjectByName('mirror'), n = new T.THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
    return {z: T.room.mirror.centre[2], nz: n.z};
  });
  assert.ok(r.z < -140); assert.ok(r.nz > 0.9);
  await pg.ctx.close();
});

test('window is on the left wall', async () => {
  const pg = await app(); await setup(pg);
  assert.ok(await pg.evaluate(() => T.room.window.centre[0] < -200));
  await pg.ctx.close();
});

test('window shows at eye level', async () => {
  const pg = await app(); await setup(pg);
  const [x, y] = await pg.evaluate(() => {
    const cam = new T.THREE.PerspectiveCamera(40, 1100 / 700, 1, 2000); cam.position.set(0, 68, 290); cam.lookAt(0, 68, 0); cam.updateMatrixWorld(true);   // eye level, stepped back far enough for the nearer back wall
    const v = new T.THREE.Vector3(...T.room.window.centre).project(cam);
    return [(v.x + 1) / 2 * 1100, (1 - v.y) / 2 * 700];
  });
  assert.ok(x >= 0 && x <= 1100 && y >= 0 && y <= 700, `window at ${x|0},${y|0}`);
  await pg.ctx.close();
});

test('mirror refresh is throttled', async () => {
  const pg = await app(); await setup(pg, 'full');
  const n = await pg.evaluate(async () => {
    studioDebug.mirrorRefreshes = 0;
    const t0 = performance.now();
    for (let i = 0; i < 30; i++) { T.room.mirror.refresh(T.scene, [0, 40, 0]); while (performance.now() - t0 < (i + 1) * 33) await new Promise(r => setTimeout(r, 2)); }
    return studioDebug.mirrorRefreshes;
  });
  assert.ok(n >= 1 && n <= 11, 'refreshes ' + n);
  await pg.ctx.close();
});

test('mirror shows the piece', async () => {
  const pg = await app(); await setup(pg);
  const [r, g] = await pg.evaluate(() => {
    const {THREE, renderer, scene, room} = T;
    const box = new THREE.Mesh(new THREE.BoxGeometry(110, 110, 110), new THREE.MeshStandardMaterial({color: 0xcc2222}));
    box.position.set(0, 40, 0); scene.add(box);
    scene.add(new THREE.AmbientLight(0xffffff, 2));
    room.mirror.refresh(scene, [0, 40, 0]);
    const rt = room.mirror.target, w = rt.width, h = rt.height, buf = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let R = 0, G = 0, n = 0;
    // whole pixels: a fractional x reads the wrong colour channel
    for (let y = h >> 2; y < (h * 3) >> 2; y++) for (let x = w >> 2; x < (w * 3) >> 2; x++) { const i = (y * w + x) * 4; R += buf[i]; G += buf[i + 1]; n++; }
    return [R / n, G / n];
  });
  assert.ok(r > g + 20, `red ${r} green ${g}`);
  await pg.ctx.close();
});

test('dispose frees everything', async () => {
  const pg = await app(); await setup(pg);
  const [before, after] = await pg.evaluate(() => {
    const {renderer, scene, room} = T;
    // the count before the room existed: dispose it, render, and compare with a fresh build
    scene.remove(room.group); const base = renderer.info.memory.geometries;
    const r2 = buildRoom(T.THREE, renderer, {tableW: 300, tableD: 200}, 'full'); scene.add(r2.group);
    r2.mirror.refresh(scene, [0, 40, 0]); renderer.render(scene, new T.THREE.PerspectiveCamera());
    const mid = renderer.info.memory.geometries;
    scene.remove(r2.group); r2.dispose();
    return [base, renderer.info.memory.geometries, mid];
  });
  assert.equal(after, before);
  await pg.ctx.close();
});

// Look check: framing B, lit by a plain warm light made here (lighting is another lane's job).
for (const [name, vp] of [['lane2-room', {width: 1100, height: 700}], ['lane2-room-phone', {width: 390, height: 760}]]) {
  test('screenshot ' + name, async () => {
    const pg = await app({viewport: vp}); await setup(pg, vp.width < 600 ? 'phone' : 'full');
    await pg.evaluate(() => {
      const {THREE, renderer, scene, room} = T;
      renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
      Object.assign(renderer.domElement.style, {position: 'fixed', inset: 0, zIndex: 99999});
      document.body.appendChild(renderer.domElement);
      scene.background = new THREE.Color(0x120c08);
      scene.add(new THREE.AmbientLight(0xffc58a, 1.6));
      const p = new THREE.PointLight(0xffc58a, 160000, 0, 2); p.position.set(0, 120, 60); scene.add(p);
      const w = new THREE.PointLight(0xffd9a0, 90000, 0, 2); w.position.set(-200, 120, -80); scene.add(w);
      const tm = new THREE.Mesh(new THREE.BoxGeometry(18, 14, 8), new THREE.MeshStandardMaterial({color: 0xaa4433})); tm.position.set(0, 12, 20); scene.add(tm);
      room.mirror.refresh(scene, [0, 12, 20]);
      const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 1, 1500); cam.position.set(0, 40, 160); cam.lookAt(0, 40, 0);
      renderer.render(scene, cam);
    });
    await pg.screenshot({path: path.join(__dirname, '..', 'docs', 'explore', 'studio', name + '.png')});
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}
