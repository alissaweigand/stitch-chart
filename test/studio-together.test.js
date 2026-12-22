// The studio with every part in: the Whole sweater lifts off the mat, joins in the room, and the seams close.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL, closeName } = require('./helpers');
const { studioPage, stripes, openEnd, DESK, PHONE } = require('./studio-helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function sweater(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
  await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await closeName(pg); await pg.waitForTimeout(300);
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

// where the mirror and the floating piece land on screen at the end of the move, in -1..1 units
const framing = pg => pg.evaluate(() => {
  const T = studio.THREE, cam = studio.camera;
  cam.updateMatrixWorld();
  const corners = o => { const b = new T.Box3().setFromObject(o, true), out = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new T.Vector3(x, y, z).project(cam));
    return out; };
  const span = v => ({x0: Math.min(...v.map(p => p.x)), x1: Math.max(...v.map(p => p.x)), y0: Math.min(...v.map(p => p.y)), y1: Math.max(...v.map(p => p.y))});
  const piece = studio.assembly.group, centre = new T.Box3().setFromObject(piece, true).getCenter(new T.Vector3());
  const r = studio.renderer.domElement.getBoundingClientRect();
  return {mirror: span(corners(studio.room.group.getObjectByName('mirror'))), frame: span(corners(studio.room.group.getObjectByName('mirrorFrame'))),
    piece: span(corners(piece)), centre: centre.toArray(), screenX: centre.clone().project(cam).x,
    handles: studioDebug.handles.filter(h => h.visible).map(h => [h.key, h.x, h.y]), w: r.width, h: r.height};
});
const whole = (s, what) => assert.ok(Math.max(-s.x0, s.x1, -s.y0, s.y1) <= 0.98, `${what} is cut off: ${JSON.stringify(s)}`);

for (const [name, viewport] of [['desktop', DESK], ['upright phone', PHONE]]) {
  test(`${name}: the sweater floats over the table centre with the whole mirror above it`, async () => {
    const pg = await studioPage({ viewport });
    await openEnd(pg);
    if (viewport === PHONE) { await pg.click('#studioHandles'); await pg.waitForTimeout(200); }   // put away until asked for
    const r = await framing(pg);
    whole(r.mirror, 'the mirror'); whole(r.frame, 'the gold frame');
    assert.ok(Math.abs(r.centre[0]) < 1 && Math.abs(r.centre[2]) < 6, `piece centre ${r.centre}`);
    assert.ok(Math.abs(r.screenX) < 0.04, `off centre on screen by ${r.screenX}`);
    assert.ok(r.piece.y1 < r.frame.y0, `the sweater (top ${r.piece.y1}) covers the mirror (bottom ${r.frame.y0})`);
    const h = (r.piece.y1 - r.piece.y0) / 2, w = (r.piece.x1 - r.piece.x0) / 2;
    if (viewport === DESK) assert.ok(h >= 0.33, `the sweater fills ${h} of the height`);
    else assert.ok(w >= 0.75 && w <= 0.98, `the sweater fills ${w} of the width`);
    assert.ok(r.handles.length > 0, 'seam handles show');
    for (const [key, x, y] of r.handles) assert.ok(x >= 0 && x <= r.w && y >= 0 && y <= r.h, `handle ${key} at ${x},${y} is off screen`);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

test('turning the phone rebuilds the room', async () => {
  const pg = await studioPage({ viewport: PHONE });
  await openEnd(pg);
  const upright = await pg.evaluate(() => studio.room.mirror.w);
  assert.ok(upright <= 48, `upright glass ${upright}`);
  await pg.setViewportSize({ width: 844, height: 390 });
  await pg.waitForFunction(w => studio.layout.aspect > 1 && studio.room.mirror.w > w, upright, { timeout: 10000 });
  await pg.waitForTimeout(600);
  const r = await framing(pg);
  whole(r.mirror, 'the mirror'); whole(r.frame, 'the gold frame');
  assert.ok(r.piece.y1 < r.frame.y0, 'the sweater stays below the mirror');
  const s = await pg.evaluate(() => ({canvas: document.querySelectorAll('#studioStage canvas').length,
    rooms: studio.scene.children.filter(o => o === studio.room.group).length, groups: studio.scene.children.length, t: studio.t}));
  assert.equal(s.canvas, 1); assert.equal(s.rooms, 1); assert.equal(s.t, 1);
  // and back upright: the old room is taken out each time, not stacked
  await pg.setViewportSize(PHONE);
  await pg.waitForFunction(w => studio.layout.aspect < 1 && studio.room.mirror.w === w, upright, { timeout: 10000 });
  assert.equal(await pg.evaluate(() => studio.scene.children.length), s.groups);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a hat opens in the room below the mirror', async () => {
  const pg = await studioPage({ preset: ['Hat', 'Simple beanie'] });
  await openEnd(pg);
  const r = await framing(pg);
  whole(r.frame, 'the gold frame');
  assert.ok(r.piece.y1 < r.frame.y0, `the hat (top ${r.piece.y1}) covers the mirror (bottom ${r.frame.y0})`);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// whole-scene budgets per frame (docs/2026-12-21-studio-v2-plan.md, Global Constraints)
const BUDGET = { full: { calls: 300, tris: 800000 }, phone: { calls: 200, tris: 600000 } };

for (const [name, viewport, quality] of [['desktop', DESK, 'full'], ['upright phone', PHONE, 'phone']]) {
  test(`studio v2 ${name}: a striped sweater ends within the drawing budget`, async () => {
    const pg = await studioPage({ viewport });
    await stripes(pg);
    await openEnd(pg);
    const r = await pg.evaluate(() => ({ cost: studioDebug.cost, quality: studioDebug.quality }));
    assert.equal(r.quality, quality);
    assert.ok(r.cost.calls <= BUDGET[quality].calls && r.cost.tris <= BUDGET[quality].tris, `over budget: ${JSON.stringify(r.cost)}`);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

for (const [name, opts] of [['under reduced motion', { viewport: DESK, reducedMotion: 'reduce' }], ['on a phone', { viewport: PHONE }]]) {
  test(`still when nothing changes, ${name}`, async () => {
    const pg = await studioPage(opts);
    await openEnd(pg);
    await pg.waitForTimeout(600);
    // headless Chromium can hold the last queued frame back until something else asks for one, so ask, and let it draw
    await pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const count = ms => pg.evaluate(async ms => {
      let n = 0; const real = studio.post.render;
      studio.post.render = () => { n++; real(); };
      await new Promise(r => setTimeout(r, ms));
      studio.post.render = real; return n;
    }, ms);
    assert.equal(await count(1000), 0);
    // the counter does see a redraw when there is one, so the 0 above means something
    const kicked = count(300); await pg.evaluate(() => studio.requestRender());
    assert.ok(await kicked >= 1);
    await pg.ctx.close();
  });
}

test('upright phone: the top of the end view is room, not a black band', async () => {
  const pg = await studioPage({ viewport: PHONE });
  await openEnd(pg);
  // right of "Back to mat", the top tenth of the picture (a black band measures 0; dark wood stays low)
  const png = await pg.screenshot({ clip: { x: 140, y: 0, width: 250, height: 84 } });
  const s = await pg.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data, l = [];
    for (let i = 0; i < d.length; i += 4) l.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    const mean = l.reduce((a, b) => a + b, 0) / l.length;
    return { mean, sd: Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length) };
  }, png.toString('base64'));
  assert.ok(s.mean > 8 && s.sd > 5, 'top of the view: ' + JSON.stringify(s));
  // from above, the ceiling must not come between the camera and the mat
  const seen = () => pg.evaluate(() => studio.room.group.getObjectByName('ceiling').visible);
  assert.equal(await seen(), true);
  await pg.evaluate(() => { sx.p = 0; studioRenderNow(); });
  assert.equal(await seen(), false);
  await pg.ctx.close();
});
