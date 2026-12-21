// The studio's light: warm (never white), one shadow caster, the window softer than the main light.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function app() {
  const pg = await openApp();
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
    const room = {pendant: [0, 120, 0], window: {centre: [-250, 110, -40], w: 70, h: 120}, bounds: {xMin: -250, xMax: 250, zBack: -300, ceilingY: 224}};
    const layout = {tableW: 300, tableD: 200, hoverY: 40};
    const camera = new THREE.PerspectiveCamera(40, 200 / 150, 1, 1000); camera.position.set(0, 100, 90); camera.lookAt(0, 30, 0);
    const rig = buildLighting(THREE, renderer, scene, room, layout, quality);
    scene.add(rig.group); rig.setTarget([0, 40, 0]);
    window.T = {THREE, renderer, scene, camera, rig, canvas, sphere, room};
  }, arguments[0] || 'full');
  return pg;
}
const lights = pg => pg.evaluate(() => { const o = []; T.rig.group.traverse(l => { if (l.isLight) o.push({name: l.name, type: l.type, r: l.color.r, g: l.color.g, b: l.color.b, intensity: l.intensity, cast: !!l.castShadow}); }); return o; });

test('light: no white light', async () => {
  const pg = await app();
  const ls = await lights(pg); assert.ok(ls.length >= 3);
  for (const l of ls) assert.ok(l.b < l.r && l.b < 0.95, `${l.type} is warm`);
  await pg.ctx.close();
});

test('light: main light is warmest and strongest', async () => {
  const pg = await app();
  const ls = await lights(pg), main = ls.find(l => l.name === 'mainLight');
  assert.ok(main);
  for (const l of ls) if (l !== main) { assert.ok(main.intensity > l.intensity, `${l.type} is weaker`); assert.ok(main.r - main.b > l.r - l.b, `${l.type} is less warm`); }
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

test('light: setTarget moves the aim; the shade and beam exist; dispose frees', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => {
    let spot; T.rig.group.traverse(l => { if (l.name === 'mainLight') spot = l; });
    T.rig.setTarget([30, 10, -20]);
    const aim = spot.target.position.toArray();
    const names = []; T.rig.group.traverse(o => { if (o.name) names.push(o.name); });
    let beamOpacity = 0; T.rig.group.traverse(o => { if (o.name === 'windowBeam' && o.material) beamOpacity = Math.max(beamOpacity, o.material.opacity); });
    const shade = T.rig.group.getObjectByName('pendantShade'); const sp = shade.position.toArray();
    T.renderer.render(T.scene, T.camera);
    const start = T.renderer.info.memory.geometries;
    T.rig.dispose(); T.scene.remove(T.rig.group);
    return {aim, names, beamOpacity, sp, studioLights: studioDebug.lights, geo: T.renderer.info.memory.geometries - start, left: T.rig.group.children.length};
  });
  assert.deepEqual(r.aim, [30, 10, -20]);
  assert.ok(r.names.includes('pendantShade') && r.names.includes('windowBeam'));
  assert.ok(r.beamOpacity > 0 && r.beamOpacity <= 0.12);
  assert.deepEqual(r.sp.map(Math.round), [0, 120, 0]);
  assert.ok(r.studioLights.length >= 3 && r.studioLights.every(l => l.type && /^#[0-9a-f]{6}$/.test(l.color)));
  assert.ok(r.geo < 0, `rig geometries released (${r.geo})`);
  assert.equal(r.left, 0);
  await pg.ctx.close();
});
