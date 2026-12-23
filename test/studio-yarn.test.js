// The yarn balls on the shelves.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, stripes, openEnd } = require('./studio-helpers');

const BIG = { width: 1440, height: 900 };
let server, pg;
before(async () => {
  server = await startServer();
  pg = await studioPage({ viewport: BIG });
  await stripes(pg); await openEnd(pg);
});
after(async () => { await closeBrowser(); await server.close(); });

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

test('yarn: wound with real strands that lie proud of each ball', async () => {
  const r = await pg.evaluate(() => {
    const yarn = studio.scene.getObjectByName('yarn'), p = yarn.children[0].geometry.attributes.position, v = new studio.THREE.Vector3();
    return yarn.userData.balls.map(b => {
      let proud = 0;
      for (let i = 0; i < p.count; i++) {
        const d = v.fromBufferAttribute(p, i).distanceTo(b) / b.r;
        if (d > 1.03 && d < 1.12) proud++;
      }
      return proud;
    });
  });
  r.forEach((proud, i) => assert.ok(proud > 100, `ball ${i}: ${proud} corners stand proud`));
});

test('yarn: balls only, no twisted hank', async () => {
  // every corner belongs to a ball, or to a thin loose end hanging below its ball
  const stray = await pg.evaluate(() => {
    const yarn = studio.scene.getObjectByName('yarn'), p = yarn.children[0].geometry.attributes.position;
    let n = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (!yarn.userData.balls.some(b => Math.hypot(x - b.x, y - b.y, z - b.z) < b.r * 1.12 || (Math.abs(x - b.x) < b.r * 3 && y < b.y))) n++;
    }
    return n;
  });
  assert.equal(stray, 0);
});

test('yarn: one mesh, within its triangle budget on a computer and a phone', async () => {
  const r = await pg.evaluate(() => [false, true].map(phone => {
    const g = extrasYarn(studio.THREE, studioPlan(studio.layout), phone, []);
    let meshes = 0, tris = 0;
    g.traverse(o => { if (!o.isMesh) return; meshes++; tris += o.geometry.index.count / 3; o.geometry.dispose(); disposeMaterial(o.material); });
    return { meshes, tris };
  }));
  r.forEach(x => assert.equal(x.meshes, 1));
  assert.ok(r[0].tris <= 22000, `computer: ${r[0].tris}`);
  assert.ok(r[1].tris <= 8000, `phone: ${r[1].tris}`);
});
