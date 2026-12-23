// The studio's light: warm (never white), one shadow caster, the window softer than the main light.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');
const { studioPage, stripes, openEnd, shot, DESK, PHONE } = require('./studio-helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function app(quality = 'full', opts = {}) {
  const pg = await openApp(opts);
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  // a scene with a stub room of lane 2's shape, a grey sphere at [0, 40, 0] over a dark plane, and the lighting rig
  await pg.evaluate(async (quality) => {
    const THREE = await loadThree();
    const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 150;
    const renderer = new THREE.WebGLRenderer({canvas, antialias: false, preserveDrawingBuffer: true});
    renderer.setSize(200, 150, false);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120c08);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(15, 32, 24), new THREE.MeshStandardMaterial({color: 0xcccccc, roughness: 0.8}));
    sphere.position.set(0, 40, 0); sphere.castShadow = true; scene.add(sphere);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({color: 0x3a2618, roughness: 0.9}));
    plane.rotation.x = -Math.PI / 2; plane.receiveShadow = true; scene.add(plane);
    const room = {lamps: [[-40, 58, -140], [40, 58, -140]], window: {centre: [-250, 110, -40], w: 70, h: 120}, bounds: {xMin: -250, xMax: 250, zBack: -300, ceilingY: 224}};
    const layout = {tableW: 300, tableD: 200, hoverY: 40};
    const camera = new THREE.PerspectiveCamera(40, 200 / 150, 1, 1000); camera.position.set(0, 100, 90); camera.lookAt(0, 30, 0);
    const rig = buildLighting(THREE, renderer, scene, room, layout, quality);
    scene.add(rig.group); rig.setTarget([0, 40, 0]);
    // the centre and a corner of what is on the canvas, as [r, g, b]
    const read = (fx, fy) => { const c = document.createElement('canvas'); c.width = 200; c.height = 150; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0); return Array.from(x.getImageData(Math.floor(fx * 199), Math.floor(fy * 149), 1, 1).data).slice(0, 3); };
    window.T = {THREE, renderer, scene, camera, rig, canvas, sphere, room, read};
  }, quality);
  return pg;
}
const lights = pg => pg.evaluate(() => { const o = []; T.rig.group.traverse(l => { if (l.isLight) o.push({name: l.name, type: l.type, r: l.color.r, g: l.color.g, b: l.color.b, intensity: l.intensity, cast: !!l.castShadow}); }); return o; });

test('light: no white light', async () => {
  const pg = await app();
  const ls = await lights(pg); assert.ok(ls.length >= 3);
  for (const l of ls) assert.ok(l.b < l.r && l.b < 0.95, `${l.type} is warm`);
  await pg.ctx.close();
});

test('light: only the main light casts shadows', async () => {
  const pg = await app();
  const ls = await lights(pg);
  assert.deepEqual(ls.filter(l => l.cast).map(l => l.type), ['SpotLight']);
  assert.equal(await pg.evaluate(() => T.renderer.shadowMap.enabled), true);
  await pg.ctx.close();
});

test('light: filmic tone mapping and sRGB output', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => ({tm: T.renderer.toneMapping === T.THREE.ACESFilmicToneMapping, cs: T.renderer.outputColorSpace === T.THREE.SRGBColorSpace}));
  assert.deepEqual(r, {tm: true, cs: true});
  await pg.ctx.close();
});

test('light: the piece is lit warm', async () => {
  const pg = await app();
  const px = await pg.evaluate(() => {
    T.renderer.render(T.scene, T.camera);
    const c = document.createElement('canvas'); c.width = 200; c.height = 150; const x = c.getContext('2d'); x.drawImage(T.canvas, 0, 0);
    // centre of the sphere on screen
    const v = T.sphere.position.clone().project(T.camera);
    return Array.from(x.getImageData(Math.round((v.x + 1) / 2 * 200), Math.round((1 - v.y) / 2 * 150), 1, 1).data);
  });
  assert.ok(px[0] > px[2] + 25, `sphere pixel ${px}`);
  assert.ok(px[0] > 40, 'and not black');
  await pg.ctx.close();
});

test('light: phone uses a small shadow map', async () => {
  const pg = await app('phone');
  assert.equal(await pg.evaluate(() => { let s; T.rig.group.traverse(l => { if (l.name === 'mainLight') s = l.shadow.mapSize.x; }); return s; }), 512);
  await pg.ctx.close();
  const pg2 = await app('full');
  assert.ok(await pg2.evaluate(() => { let s; T.rig.group.traverse(l => { if (l.name === 'mainLight') s = l.shadow.mapSize.x; }); return s; }) >= 1024);
  await pg2.ctx.close();
});

test('light: setTarget moves the aim, beams are soft, there is no pendant', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => {
    let spot; T.rig.group.traverse(l => { if (l.name === 'mainLight') spot = l; });
    T.rig.setTarget([30, 10, -20]);
    const names = []; T.rig.group.traverse(o => { if (o.name) names.push(o.name); });
    let opacity = 0; T.rig.group.traverse(o => { if (o.name === 'windowBeam' && o.material) opacity = Math.max(opacity, o.material.opacity); });
    let points = 0; T.rig.group.traverse(o => { if (o.isPoints || /dust|mote/i.test(o.name)) points++; });
    return {aim: spot.target.position.toArray(), names, opacity, points, studioLights: studioDebug.lights};
  });
  assert.deepEqual(r.aim, [30, 10, -20]);
  assert.ok(r.names.includes('windowBeam') && !r.names.includes('pendantShade'));
  assert.ok(r.opacity > 0 && r.opacity <= 0.14, `beam opacity ${r.opacity}`);
  assert.equal(r.points, 0, 'no dust motes');
  assert.ok(r.studioLights.length >= 3 && r.studioLights.every(l => l.type && /^#[0-9a-f]{6}$/.test(l.color)));
  await pg.ctx.close();
});

test('light: a lamp light per lamp, one on phone', async () => {
  for (const [quality, n] of [['full', 2], ['phone', 1]]) {
    const pg = await app(quality);
    assert.equal(await pg.evaluate(() => { let k = 0; T.rig.group.traverse(l => { if (l.isPointLight) k++; }); return k; }), n, quality);
    await pg.ctx.close();
  }
});

test('finish: a grey sweater stays true, not orange', async () => {
  const pg = await app();
  const px = await pg.evaluate(() => {
    T.sphere.visible = false;
    const card = new T.THREE.Mesh(new T.THREE.PlaneGeometry(40, 40), new T.THREE.MeshStandardMaterial({color: 0xbbbbbb, roughness: 0.9}));
    card.position.set(0, 44, 0); T.scene.add(card);
    T.camera.position.set(0, 80, 160); T.camera.lookAt(0, 44, 0); card.lookAt(T.camera.position);
    createPost(T.THREE, T.renderer, T.scene, T.camera, 'full').render();
    return T.read(0.5, 0.5);
  });
  const [r, g, b] = px;
  assert.ok(r - b >= 10 && r - b <= 70, `warm but not orange: ${px}`);
  assert.ok(g >= 0.78 * r, `not orange: ${px}`);
  assert.ok(r >= 70 && r <= 235, `neither black nor blown out: ${px}`);
  await pg.ctx.close();
});

test('finish: the edges are darker', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => {
    const scene = new T.THREE.Scene();
    const card = new T.THREE.Mesh(new T.THREE.PlaneGeometry(2000, 2000), new T.THREE.MeshBasicMaterial({color: 0x808080}));
    scene.add(card); T.camera.position.set(0, 0, 100); T.camera.lookAt(0, 0, 0);
    createPost(T.THREE, T.renderer, scene, T.camera, 'full').render();
    const sum = p => p[0] + p[1] + p[2];
    return {centre: sum(T.read(0.5, 0.5)), corner: sum(T.read(0, 0))};
  });
  assert.ok(r.corner < 0.8 * r.centre, `corner ${r.corner}, centre ${r.centre}`);
  await pg.ctx.close();
});

test('light: the room is still, so nothing asks for another frame', async () => {
  for (const quality of ['full', 'phone']) {
    const pg = await app(quality);
    assert.deepEqual(await pg.evaluate(() => [T.rig.tick(100), T.rig.tick(1)]), [false, false], quality);
    await pg.ctx.close();
  }
});

test('finish: a slow phone drops bloom, a full screen keeps it', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => {
    const run = q => { const p = createPost(T.THREE, T.renderer, T.scene, T.camera, q); const start = p.bloom; for (let i = 0; i < 5; i++) p.note(60); p.render(); const end = p.bloom; p.dispose(); return [start, end]; };
    const fast = createPost(T.THREE, T.renderer, T.scene, T.camera, 'phone'); for (let i = 0; i < 5; i++) fast.note(10);
    return {phone: run('phone'), full: run('full'), fast: fast.bloom};
  });
  assert.deepEqual(r, {phone: [true, false], full: [true, true], fast: true});
  await pg.ctx.close();
});

test('light: rebuilding does not pile up', async () => {
  const pg = await app();
  const counts = await pg.evaluate(() => {
    T.scene.remove(T.rig.group); T.rig.dispose();
    const out = [];
    for (let i = 0; i < 3; i++) {
      const rig = buildLighting(T.THREE, T.renderer, T.scene, T.room, {tableW: 300, tableD: 200, hoverY: 40}, 'full'); T.scene.add(rig.group);
      const post = createPost(T.THREE, T.renderer, T.scene, T.camera, 'full'); post.setSize(200, 150); post.render();
      T.scene.remove(rig.group); rig.dispose(); post.dispose();
      out.push([T.renderer.info.memory.geometries, T.renderer.info.memory.textures]);
    }
    return out;
  });
  assert.deepEqual(counts[1], counts[0]); assert.deepEqual(counts[2], counts[0]);
  await pg.ctx.close();
});

// The whole studio, painted, at the end of the move: inside the drawing budget.
// SHOTS=1 also saves the pictures to docs/explore/studio-v2/build/.
for (const [name, viewport, calls, tris] of [['desk', DESK, 300, 800000], ['phone', PHONE, 200, 600000]]) {
  test(`light: the finished studio is within budget on ${name}`, async () => {
    const pg = await studioPage({ viewport });
    await stripes(pg); await openEnd(pg);
    const cost = await pg.evaluate(() => studioDebug.cost);
    assert.ok(cost.calls <= calls && cost.tris <= tris, `${cost.calls} calls, ${cost.tris} triangles`);
    if (process.env.SHOTS) await shot(pg, 'B-light-' + name);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  });
}

// ----- round 3: a brighter room, and a very light blur behind the piece -----

// the 3D canvas as numbers: mean brightness, and the pixels of boxes given as shares of the canvas
const picture = pg => pg.evaluate(() => {
  const c = studioDebug.canvas, o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
  const g = o.getContext('2d'); g.drawImage(c, 0, 0);
  window.boxPixels = ([x0, y0, x1, y1]) => Array.from(g.getImageData(Math.round(x0 * c.width), Math.round(y0 * c.height), Math.round((x1 - x0) * c.width), Math.round((y1 - y0) * c.height)).data);
  const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return s / (d.length / 4);
});

// the same view before round 3 (whole sweater preset, 1200 x 800, end of the move) measured 49.05
const LUMA_BEFORE = 49.05;
test('finish: the room is a little brighter, and white wool keeps its stitches', async () => {
  const pg = await studioPage();
  await openEnd(pg);
  const luma = await picture(pg);
  assert.ok(luma >= LUMA_BEFORE * 1.10 && luma <= LUMA_BEFORE * 1.35, `mean brightness ${luma.toFixed(1)}`);
  await pg.click('#studioBack'); await pg.waitForFunction(() => !studio.open);
  await pg.evaluate(() => { const b = cur.board || cur; b.cells.forEach((c, i) => { if (c !== NS) b.cells[i] = '#FFFFFF'; }); touch(); });
  await openEnd(pg);
  await picture(pg);
  const clipped = await pg.evaluate(() => { const d = boxPixels([0.45, 0.55, 0.55, 0.75]); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] >= 254 && d[i + 1] >= 254 && d[i + 2] >= 254) n++; return n / (d.length / 4); });
  assert.ok(clipped < 0.01, `${clipped} of the sweater's middle is pure white`);
  await pg.ctx.close();
});

// boxes of the desktop end view: bookshelves behind, and the sweater, table and mat in front
const SHELVES = [0.1, 0.08, 0.3, 0.5], SHARP = { sweater: [0.45, 0.55, 0.55, 0.75], mat: [0.4, 0.92, 0.6, 0.98] };
// a strip of bare table just inside its far edge; how deep the table is follows the mat, so the edge is asked of the camera
const tableStrip = () => { const e = (1 - new studio.THREE.Vector3(0, 0, (studio.layout.tableZ || 0) - studio.layout.tableD / 2).project(studio.camera).y) / 2; return [0.3, e + 0.005, 0.4, e + 0.015]; };
const drawn = (pg, how) => pg.evaluate(how => {
  studio.post.blur = how.blur !== false; studio.post.render();
}, how).then(() => picture(pg)).then(() => pg.evaluate(tableStrip)).then(table => pg.evaluate(([SHELVES, SHARP]) => {
  const d = boxPixels(SHELVES), w = Math.round((SHELVES[2] - SHELVES[0]) * studioDebug.canvas.width);
  let edges = 0; for (let i = 0; i + 4 < d.length; i += 4) if ((i / 4 + 1) % w) edges += Math.abs(d[i] - d[i + 4]);
  const sharp = {}; for (const k in SHARP) sharp[k] = boxPixels(SHARP[k]).join();
  return { edges: edges / (d.length / 4), shelves: d.join(), sharp };
}, [SHELVES, Object.assign({ table }, SHARP)]));

test('finish: a very light blur behind the piece only, at the end of the move', async () => {
  const pg = await studioPage();
  await stripes(pg); await openEnd(pg);
  const on = await drawn(pg, {}), off = await drawn(pg, { blur: false });
  assert.ok(on.edges < off.edges * 0.95, `shelf edges ${on.edges.toFixed(2)} with blur, ${off.edges.toFixed(2)} without`);
  assert.ok(on.edges > off.edges * 0.5, 'very light: the books can still be told apart');
  for (const k in on.sharp) assert.ok(on.sharp[k] === off.sharp[k], `${k} stays sharp`);
  // a slow phone that drops the glow drops the blur with it
  await pg.evaluate(() => { studio.post.bloom = false; });
  const slow = await drawn(pg, {}), slowOff = await drawn(pg, { blur: false });
  assert.ok(slow.shelves === slowOff.shelves, 'no blur without bloom');
  await pg.evaluate(() => { studio.post.bloom = true; sx.p = 0; studioRenderNow(); });
  const start = await drawn(pg, {}), startOff = await drawn(pg, { blur: false });
  assert.ok(start.shelves === startOff.shelves, 'none at the start of the move');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
