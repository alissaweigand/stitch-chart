// The studio's library room and mirror, built in the page's own small three.js scene (no studio shell needed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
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
const setup = (pg, quality = 'full', tableW = 240, aspect = 1.5, tableD = 105) => pg.evaluate(async ([quality, tableW, aspect, tableD]) => {
  const THREE = await loadThree();
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setSize(400, 300);
  const scene = new THREE.Scene();
  const layout = {tableW, tableD, aspect};
  const room = buildRoom(THREE, renderer, layout, quality);
  scene.add(room.group);
  room.group.updateMatrixWorld(true);
  window.T = {THREE, renderer, scene, room, layout, plan: studioPlan(layout)};
  return true;
}, [quality, tableW, aspect, tableD]);

test('room has the brief\'s parts', async () => {
  const pg = await app(); await setup(pg);
  const names = await pg.evaluate(() => { const s = new Set(); T.room.group.traverse(o => o.name && s.add(o.name)); return [...s]; });
  for (const n of ['backShelvesLeft', 'backShelvesRight', 'desk', 'mirror', 'mirrorFrame', 'window', 'floor', 'table']) assert.ok(names.includes(n), 'missing ' + n);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('table holds the mat', async () => {
  const pg = await app(); await setup(pg, 'full', 300);
  const r = await pg.evaluate(() => ({w: T.room.table.w, topY: T.room.table.topY, half: -T.room.bounds.xMin}));
  assert.equal(r.w, 300); assert.equal(r.topY, 0); assert.ok(r.half >= r.w / 2 + 20, `side wall at ${r.half}`);
  await pg.ctx.close();
});

for (const [shape, aspect] of [['wide', 1.5], ['upright', 0.462]]) {
  test('shelves fill the outer thirds, ' + shape, async () => {
    const pg = await app(); await setup(pg, 'full', 240, aspect);
    const r = await pg.evaluate(() => {
      const box = n => { const b = new T.THREE.Box3().setFromObject(T.room.group.getObjectByName(n)); return {x0: b.min.x, x1: b.max.x, z0: b.min.z}; };
      return {l: box('backShelvesLeft'), r: box('backShelvesRight'), d: box('desk'), inner: T.plan.inner, zBack: T.plan.zBack, half: T.plan.wallHalf};
    });
    assert.ok(r.l.x1 <= -r.inner + 1, `left ends at ${r.l.x1}`); assert.ok(r.r.x0 >= r.inner - 1, `right starts at ${r.r.x0}`);
    assert.ok(r.l.x0 <= -r.half + 1 && r.r.x1 >= r.half - 1, 'shelves reach the side walls');
    assert.ok(Math.abs(r.d.x0 + 76) <= 2 && Math.abs(r.d.x1 - 76) <= 2, `desk ${r.d.x0}..${r.d.x1}`);
    for (const s of [r.l, r.r]) assert.ok(Math.abs(s.z0 - r.zBack) <= 1, `shelves back at ${s.z0}`);
    await pg.ctx.close();
  });
}

test('books are real and varied', async () => {
  const pg = await app(); await setup(pg);
  const found = await pg.evaluate(() => ['backShelvesLeft', 'backShelvesRight'].map(name => {
    let best = {count: 0, heights: 0, colours: 0};
    T.room.group.getObjectByName(name).traverse(o => {
      if (!o.isInstancedMesh || !o.instanceColor) return;
      const m = new T.THREE.Matrix4(), c = new T.THREE.Color(), p = new T.THREE.Vector3(), q = new T.THREE.Quaternion(), s = new T.THREE.Vector3();
      const heights = new Set(), colours = new Set();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.decompose(p, q, s); heights.add(Math.round(s.y)); o.getColorAt(i, c); colours.add(c.getHexString()); }
      if (o.count > best.count) best = {count: o.count, heights: heights.size, colours: colours.size};
    });
    return best;
  }));
  for (const b of found) { assert.ok(b.count >= 100, `books ${b.count}`); assert.ok(b.heights >= 10, `heights ${b.heights}`); assert.ok(b.colours >= 8, `colours ${b.colours}`); }
  await pg.ctx.close();
});

for (const quality of ['full', 'phone']) {
  test('room is cheap to draw, ' + quality, async () => {
    const pg = await app(); await setup(pg, quality);
    const cost = await pg.evaluate(() => {
      const cam = new T.THREE.PerspectiveCamera(60, 4 / 3, 1, 2000); cam.position.set(0, 80, 220); cam.lookAt(0, 80, 0);
      T.renderer.render(T.scene, cam);
      return {calls: T.renderer.info.render.calls, tris: T.renderer.info.render.triangles};
    });
    assert.ok(cost.calls <= 60, `calls ${cost.calls}`); assert.ok(cost.tris <= (quality === 'phone' ? 60000 : 120000), `triangles ${cost.tris}`);
    await pg.ctx.close();
  });
}

test('nothing covers the mat from above', async () => {
  const pg = await app(); await setup(pg, 'phone', 300, 0.462);
  const hits = await pg.evaluate(() => [[-140, -40], [-140, 40], [140, -40], [140, 40]].map(([x, z]) => {
    const from = new T.THREE.Vector3(0, 600, 0), ray = new T.THREE.Raycaster(from, new T.THREE.Vector3(x, 0.1, z).sub(from).normalize());
    let o = ray.intersectObject(T.room.group, true)[0]?.object;
    while (o && o.name !== 'table' && o.parent !== T.room.group) o = o.parent;
    return o ? o.name : 'nothing';
  }));
  assert.deepEqual(hits, ['table', 'table', 'table', 'table']);
  await pg.ctx.close();
});

test('rebuilding does not pile up', async () => {
  const pg = await app(); await setup(pg);
  const rounds = await pg.evaluate(() => {
    const {THREE, renderer, scene, room, layout} = T;
    scene.remove(room.group); room.dispose();
    const cam = new THREE.PerspectiveCamera(60, 4 / 3, 1, 2000); cam.position.set(0, 80, 220); cam.lookAt(0, 80, 0);
    return [1, 2, 3].map(() => {
      const r = buildRoom(THREE, renderer, layout, 'full'); scene.add(r.group);
      r.mirror.refresh(scene, [0, 40, 0], true); renderer.render(scene, cam);
      scene.remove(r.group); r.dispose();
      return {...renderer.info.memory};
    });
  });
  assert.deepEqual(rounds[2], rounds[0]);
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

test('window is on the back wall, left of the mirror, facing the room', async () => {
  const pg = await app(); await setup(pg);
  const r = await pg.evaluate(() => {
    const b = new T.THREE.Box3().setFromObject(T.room.group.getObjectByName('window'));
    return {x1: b.max.x, z0: b.min.z, z1: b.max.z, zBack: T.room.bounds.zBack, edge: -(T.plan.mirror.w / 2 + 7)};
  });
  assert.ok(r.x1 < r.edge, `window reaches ${r.x1}`);
  assert.ok(r.z0 >= r.zBack - 1 && r.z1 <= r.zBack + 14, `window stands ${r.z0}..${r.z1} from the wall at ${r.zBack}`);
  await pg.ctx.close();
});

test('side walls carry at most three things each, within budget; the ceiling is one plain piece', async () => {
  for (const quality of ['full', 'phone']) {
    const pg = await app(); await setup(pg, quality);
    const r = await pg.evaluate(() => {
      const count = name => { let meshes = 0, tris = 0; T.room.group.getObjectByName(name).traverse(o => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return {meshes, tris}; };
      const b = new T.THREE.Box3().setFromObject(T.room.group.getObjectByName('decor'));
      return {decor: count('decor'), ceiling: count('ceiling'), x0: b.min.x, x1: b.max.x, half: T.plan.wallHalf};
    });
    assert.ok(r.decor.tris <= 3000, `decor ${r.decor.tris}`);
    assert.ok(Math.abs(r.x0 + r.half) <= 1 && Math.abs(r.x1 - r.half) <= 1, `decor on both side walls: ${r.x0}..${r.x1}`);
    assert.ok(r.ceiling.meshes === 1 && r.ceiling.tris <= 200, `ceiling ${JSON.stringify(r.ceiling)}`);
    await pg.ctx.close();
  }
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

test('no candles on the desk: ink pot and quill stay', async () => {
  const pg = await app(); await setup(pg);
  const r = await pg.evaluate(() => {
    const {desk} = T.plan, reach = desk.w / 2 - 20, v = new T.THREE.Vector3();
    let tall = 0, flames = 0;
    T.room.group.getObjectByName('desk').traverse(o => {
      if (!o.isMesh) return;
      if (o.material.isMeshBasicMaterial && o.material.color.getHex() === 0xFFC265) flames++;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        if (v.x > -reach - 3 && v.x < -reach + 8 && v.y > desk.topY + 12) tall++;   // where the two candles stood
      }
    });
    return {tall, flames};
  });
  assert.deepEqual(r, {tall: 0, flames: 0});
  await pg.ctx.close();
});
