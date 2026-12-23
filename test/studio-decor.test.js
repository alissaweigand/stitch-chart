// The side-wall decor, and what the whole room costs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, stripes, openEnd, onScreen, box, inFrame, PHONE } = require('./studio-helpers');

const BIG = { width: 1440, height: 900 };
let server, pg;
before(async () => {
  server = await startServer();
  pg = await studioPage({ viewport: BIG });
  await stripes(pg); await openEnd(pg);
});
after(async () => { await closeBrowser(); await server.close(); });

const plan = () => pg.evaluate(() => studioPlan(studio.layout));

test('painting: on the back wall right of the mirror, facing us and in view', async () => {
  const p = await plan(), b = await box(pg, 'painting'), s = await onScreen(pg, 'painting');
  assert.ok(b.x0 > p.mirror.w / 2 + 7 && b.z0 >= p.zBack - 1 && b.z1 <= p.zBack + 8, `on the back wall: ${JSON.stringify(b)}`);
  const facing = await pg.evaluate(() => {
    const c = studio.scene.getObjectByName('painting').getObjectByName('canvas'), a = c.geometry.attributes.normal;
    return new studio.THREE.Vector3(a.getX(0), a.getY(0), a.getZ(0)).transformDirection(c.matrixWorld).z;
  });
  assert.ok(facing > 0.99, `faces ${facing}`);
  assert.ok(inFrame(s), `painting on screen ${JSON.stringify(s)}`);
  assert.ok((s.x1 - s.x0) / 2 * BIG.width >= 60, `only ${(s.x1 - s.x0) / 2 * BIG.width} px wide`);
  // rays to 25 spots across the picture: nothing (chair, bookcase, lamp) stands in front of it
  const hidden = await pg.evaluate(() => {
    const T = studio.THREE, painting = studio.scene.getObjectByName('painting'), c = painting.getObjectByName('canvas');
    const {width, height} = c.geometry.parameters, ray = new T.Raycaster(), out = [];
    for (let i = 0; i < 25; i++) {
      const at = new T.Vector3(((i % 5) / 4 - 0.5) * width * 0.96, (Math.floor(i / 5) / 4 - 0.5) * height * 0.96, 0).applyMatrix4(c.matrixWorld).project(studio.camera);
      ray.setFromCamera(new T.Vector2(at.x, at.y), studio.camera);
      const hit = ray.intersectObject(studio.scene, true).find(h => h.object.visible && !h.object.material.transparent);
      if (!hit || hit.object !== c) out.push([i, hit && (hit.object.parent.name || hit.object.name)]);
    }
    return out;
  });
  assert.deepEqual(hidden, []);
});

test('the painting is for the computer only', async () => {
  const phone = await studioPage({ viewport: PHONE });
  await openEnd(phone);
  assert.equal(await phone.evaluate(() => !!studio.scene.getObjectByName('painting')), false);
  await phone.ctx.close();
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
