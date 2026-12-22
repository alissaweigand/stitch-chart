// The studio with every part in: the Whole sweater lifts off the mat, joins in the room, and the seams close.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function sweater(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
  await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await pg.waitForTimeout(300);
  return pg;
}
const atEnd = pg => pg.waitForFunction(() => studioDebug.ready && studioDebug.t >= 0.999, null, { timeout: 20000 });

test('whole sweater assembles in the room', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn'); await atEnd(pg); await pg.waitForTimeout(400);
  const r = await pg.evaluate(() => {
    const a = studio.assembly, gaps = {}; a.seamKeys.forEach(k => { gaps[k] = a.seamGap(k); });
    const lights = []; studio.lights.group.traverse(l => { if (l.isLight) lights.push(l.type); });
    const names = []; studio.room.group.traverse(o => { if (o.name) names.push(o.name); });
    return {keys: a.seamKeys, gaps, handles: document.querySelectorAll('#studioHandleLayer .seam-handle').length,
      lights, names, mirror: studioDebug.mirrorRefreshes};
  });
  assert.deepEqual(r.keys, ['A', 'B', 'C', 'D', 'E-body', 'E-sleeve', 'F-body', 'F-sleeve']);
  for (const [k, g] of Object.entries(r.gaps)) assert.ok(g <= 0.3, `seam ${k} is ${g} cm open`);
  assert.equal(r.handles, 8);
  assert.ok(r.lights.includes('SpotLight'), 'a main light');
  assert.ok(!r.names.includes('temp-warm-light'), 'the temporary light is gone once real lights exist');
  for (const n of ['backShelvesLeft', 'backShelvesRight', 'desk', 'mirror', 'mirrorFrame', 'window', 'table']) assert.ok(r.names.includes(n), `room has ${n}`);
  assert.ok(r.mirror >= 1, 'the mirror has shown the piece');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// todo until the camera is reframed for the shallower room (studio v2 lane E)
test('the sweater fills the eye-level view, with the mirror and window in shot', { todo: 'lane E' }, async () => {
  const pg = await sweater({ viewport: { width: 1100, height: 700 } });
  await pg.click('#view3dBtn'); await atEnd(pg);
  const r = await pg.evaluate(() => {
    const T = studio.THREE, cam = studio.camera, el = studio.renderer.domElement;
    const box = new T.Box3().setFromObject(studio.assembly.group, true);
    const a = box.min.clone().project(cam), b = box.max.clone().project(cam);
    const inShot = p => { const v = new T.Vector3(...p).project(cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1; };
    const m = studio.room.mirror, top = [m.centre[0], m.centre[1] + m.h / 2, m.centre[2]];
    return {h: Math.abs(b.y - a.y) / 2, w: Math.abs(b.x - a.x) / 2, mirrorTop: inShot(top), window: inShot(studio.room.window.centre), canvasW: el.clientWidth};
  });
  assert.ok(r.h >= 0.35, `the sweater fills ${Math.round(r.h * 100)} % of the height`);
  assert.ok(r.w <= 0.8, `and ${Math.round(r.w * 100)} % of the width`);
  assert.ok(r.mirrorTop, 'the top of the gold mirror shows behind the piece');
  assert.ok(r.window, 'the left window shows');
  await pg.ctx.close();
});
