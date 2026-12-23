// Shared by the studio tests and screenshots: open a preset, paint it, open the 3D room to the end of the move.
const fs = require('fs');
const path = require('path');
const { openApp, THREE_LOCAL, ROOT, closeName } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const DESK = { width: 1200, height: 800 }, PHONE = { width: 390, height: 844 };

const route = pg => pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
async function studioPage({ viewport = DESK, reducedMotion, preset = ['Sweater', 'Whole sweater'] } = {}) {
  const pg = await openApp({ skipHome: false, viewport, reducedMotion });
  await route(pg);
  await pg.locator('.tile', { hasText: new RegExp('^' + preset[0]) }).first().click();
  await pg.locator('.card', { hasText: preset[1] }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
// stripes in the 6th to 8th row of every eight, two colours in turn, so screenshots show how the chart sits
const stripes = pg => pg.evaluate(() => {
  const b = cur.board || cur;
  b.cells.forEach((c, i) => {
    const r = Math.floor(i / b.cols);
    if (c !== NS && r % 8 >= 5) b.cells[i] = Math.floor(r / 8) % 2 ? '#2F5D62' : '#B5533C';
  });
  touch();
});
async function openEnd(pg) {
  // on a phone the button lives in the top bar's menu, so call what it calls
  if (await pg.isVisible('#view3dBtn')) await pg.click('#view3dBtn'); else await pg.evaluate(() => openStudio());
  await pg.waitForFunction(() => studioDebug.ready && studioDebug.t >= 0.999, null, { timeout: 30000 });
  await pg.waitForTimeout(400);
}
async function shot(pg, name) {
  const dir = path.join(ROOT, 'docs', 'explore', 'studio-v2', 'build');
  fs.mkdirSync(dir, { recursive: true });
  await pg.screenshot({ path: path.join(dir, name + '.png') });
}

// where an object lands on screen (-1..1), from its own points; `seen` is the share of them in the frame and not hidden
const onScreen = (pg, name, sample = 0) => pg.evaluate(([name, sample]) => {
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
const box = (pg, name) => pg.evaluate(name => {
  studio.scene.updateMatrixWorld(true);
  const b = new studio.THREE.Box3().setFromObject(studio.scene.getObjectByName(name), true);
  return { x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z };
}, name);
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && a.z0 < b.z1 && b.z0 < a.z1;
module.exports = { route, studioPage, stripes, openEnd, shot, onScreen, box, inFrame, overlap, DESK, PHONE };
