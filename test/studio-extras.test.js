// The cosy things in the room: yarn on the shelves, the plush cat, the watercolour and the two blue armchairs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, stripes, openEnd, PHONE } = require('./studio-helpers');

const BIG = { width: 1440, height: 900 };
let server, pg;
before(async () => {
  server = await startServer();
  pg = await studioPage({ viewport: BIG });
  await stripes(pg); await openEnd(pg);
});
after(async () => { await closeBrowser(); await server.close(); });

// where an object lands on screen (-1..1), from its own points; `seen` is the share of them in the frame and not hidden
const onScreen = (name, sample = 0) => pg.evaluate(([name, sample]) => {
  const T = studio.THREE, cam = studio.camera, scene = studio.scene; cam.updateMatrixWorld(); scene.updateMatrixWorld(true);
  const o = scene.getObjectByName(name); if (!o) return null;
  const points = [], v = new T.Vector3();
  o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) points.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); });
  const ndc = points.map(p => p.clone().project(cam));
  const out = { x0: Math.min(...ndc.map(p => p.x)), x1: Math.max(...ndc.map(p => p.x)), y0: Math.min(...ndc.map(p => p.y)), y1: Math.max(...ndc.map(p => p.y)) };
  if (sample) {
    const ray = new T.Raycaster(), step = Math.max(1, Math.floor(points.length / sample));
    let n = 0, seen = 0;
    for (let i = 0; i < points.length; i += step) {
      n++;
      if (Math.abs(ndc[i].x) > 1 || Math.abs(ndc[i].y) > 1) continue;
      ray.setFromCamera(new T.Vector2(ndc[i].x, ndc[i].y), cam);
      let hit = ray.intersectObject(scene, true).find(h => h.object.isMesh && h.object.visible && !(h.object.material.transparent))?.object;
      while (hit && hit !== o) hit = hit.parent;
      if (hit) seen++;
    }
    out.seen = seen / n;
  }
  return out;
}, [name, sample]);
const inFrame = s => Math.max(-s.x0, s.x1, -s.y0, s.y1) <= 1;
// world box of a named part
const box = name => pg.evaluate(name => {
  studio.scene.updateMatrixWorld(true);
  const b = new studio.THREE.Box3().setFromObject(studio.scene.getObjectByName(name), true);
  return { x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z };
}, name);
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && a.z0 < b.z1 && b.z0 < a.z1;
const plan = () => pg.evaluate(() => studioPlan(studio.layout));

test('yarn: at least four groups of balls on the shelves, through no book and no shelf', async () => {
  const r = await pg.evaluate(() => {
    const T = studio.THREE; studio.scene.updateMatrixWorld(true);
    const balls = studio.scene.getObjectByName('yarn').userData.balls, solid = [];
    const bounds = new T.Box3().setFromObject(studio.scene.getObjectByName('yarn'), true);
    const m = new T.Matrix4();
    for (const side of ['backShelvesLeft', 'backShelvesRight']) studio.scene.getObjectByName(side).traverse(o => {
      if (!o.isInstancedMesh) return;
      o.geometry.computeBoundingBox();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); solid.push(o.geometry.boundingBox.clone().applyMatrix4(m)); }
    });
    const books = solid.length;
    // shelf boards: 3.4 thick, every SHELF_GAP from 14 above the floor
    for (let k = 0; k < 8; k++) { const y = ROOM_FLOOR_Y + 14 + k * SHELF_GAP; solid.push(new T.Box3(new T.Vector3(-1000, y - 1.7, -1000), new T.Vector3(1000, y + 1.7, 0))); }
    let hits = 0, held = 0, inside = 0;
    for (const b of balls) {
      const s = new T.Sphere(new T.Vector3(b.x, b.y, b.z), b.r - 0.2);
      if (solid.some(x => x.intersectsSphere(s))) hits++;
      if (bounds.containsPoint(s.center)) inside++;
    }
    const groups = new Set(balls.map(b => b.group)).size;
    for (const g of new Set(balls.map(b => b.group))) {   // the lowest ball of each group stands on a board
      const low = Math.min(...balls.filter(b => b.group === g).map(b => b.y - b.r));
      const k = (low - ROOM_FLOOR_Y - 15.7) / SHELF_GAP;
      if (Math.abs(k - Math.round(k)) * SHELF_GAP < 0.5) held++;
    }
    return { books, groups, hits, held, inside, balls: balls.length };
  });
  assert.ok(r.books > 200, 'the book boxes were found');
  assert.ok(r.groups >= 4, `${r.groups} groups`);
  assert.equal(r.held, r.groups, 'every group stands on a shelf');
  assert.equal(r.inside, r.balls, 'the balls are really drawn where they say');
  assert.equal(r.hits, 0, `${r.hits} balls pass through a book or a shelf`);
});

test('cat: black and white, on the right bookcase, in full view and clear of the sweater', async () => {
  const p = await plan(), b = await box('cat'), s = await onScreen('cat', 300);
  assert.ok(b.x0 > p.inner && b.x1 < p.wallHalf && b.z0 >= p.zBack && b.z1 <= p.zBack + 34, `cat at ${JSON.stringify(b)}`);
  assert.ok(inFrame(s), `cat on screen ${JSON.stringify(s)}`);
  assert.ok(s.seen > 0.3, `only ${s.seen} of the cat shows`);
  const garment = await pg.evaluate(() => {
    const T = studio.THREE, b = new T.Box3().setFromObject(studio.assembly.group, true), v = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) v.push(new T.Vector3(x, y, z).project(studio.camera));
    return { x0: Math.min(...v.map(p => p.x)), x1: Math.max(...v.map(p => p.x)), y0: Math.min(...v.map(p => p.y)), y1: Math.max(...v.map(p => p.y)) };
  });
  assert.ok(s.x0 > garment.x1 || s.y0 > garment.y1, 'the sweater is not in front of the cat');
  const coat = await pg.evaluate(() => {
    let black = 0, white = 0, maps = 0;
    studio.scene.getObjectByName('cat').traverse(o => {
      if (!o.isMesh) return;
      if (o.material.map) maps++;
      const c = o.geometry.attributes.color;
      for (let i = 0; i < c.count; i++) { const l = 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i); if (l < 0.06) black++; if (l > 0.6) white++; }
    });
    return { black, white, maps };
  });
  assert.ok(coat.black > 500 && coat.white > 500, `coat ${JSON.stringify(coat)}`);
  assert.equal(coat.maps, 0, 'plain fur: no words or logo');
});

test('painting: on the right side wall, facing into the room and in view', async () => {
  const p = await plan(), b = await box('painting'), s = await onScreen('painting', 200);
  assert.ok(b.x0 > 0 && Math.abs(b.x1 - p.wallHalf) <= 1 && b.x1 - b.x0 < 8, `flat on the side wall: ${JSON.stringify(b)}`);
  const facing = await pg.evaluate(() => {
    const c = studio.scene.getObjectByName('painting').getObjectByName('canvas'), a = c.geometry.attributes.normal;
    return new studio.THREE.Vector3(a.getX(0), a.getY(0), a.getZ(0)).transformDirection(c.matrixWorld).x;
  });
  assert.ok(facing < -0.99, `faces ${facing}`);
  assert.ok(b.z0 > p.zBack + 30, 'on the side wall, not the back wall or behind the bookcase');
  assert.ok(inFrame(s), `painting on screen ${JSON.stringify(s)}`);
  assert.ok((s.x1 - s.x0) / 2 * BIG.width >= 60, `only ${(s.x1 - s.x0) / 2 * BIG.width} px wide`);
  assert.ok(s.seen > 0.4, `only ${s.seen} of the painting shows`);
});

test('armchairs: one in each back corner, clear of the furniture, at least half in view', async () => {
  for (const [name, side] of [['armchair-left', -1], ['armchair-right', 1]]) {
    const b = await box(name), s = await onScreen(name, 400);
    assert.ok((b.x0 + b.x1) / 2 * side > 0 && b.z0 < (await plan()).zBack + 60, `${name} in its corner`);
    assert.ok(Math.abs(b.y0 - (await pg.evaluate(() => ROOM_FLOOR_Y))) < 0.6, `${name} stands on the floor`);
    for (const other of ['table', 'desk', 'backShelvesLeft', 'backShelvesRight']) assert.ok(!overlap(b, await box(other)), `${name} runs into ${other}`);
    assert.ok(s.seen >= 0.5, `${name}: ${s.seen} in view`);
  }
});

test('the room is drawn cheaply on a phone, and closing it frees everything', async () => {
  const phone = await studioPage({ viewport: PHONE });
  const memory = async () => {
    await openEnd(phone);
    const calls = await phone.evaluate(() => studioDebug.cost.calls);
    await phone.evaluate(() => closeStudio());
    return { calls, ...await phone.evaluate(() => ({ ...studio.renderer.info.memory })) };
  };
  const one = await memory(), two = await memory(), three = await memory();
  assert.ok(one.calls <= 100, `${one.calls} draw calls`);
  assert.deepEqual([three.geometries, three.textures], [two.geometries, two.textures]);
  assert.deepEqual(phone.errors, []);
  await phone.ctx.close();
});
