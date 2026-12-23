// The studio's gold mirror on its own: frame size and look, and what the glass shows.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

// Page helper: a renderer, a scene holding only the mirror, kept on window.T.
async function mirrorPage(quality = 'full') {
  const pg = await openApp();
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.evaluate(async quality => {
    const THREE = await loadThree();
    const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
    renderer.setSize(600, 800);
    const scene = new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff, 2));
    const plan = studioPlan({tableW: 240, tableD: 105, aspect: 1.5});
    const part = buildMirror(THREE, renderer, quality, plan); scene.add(part.group);
    // the view a visitor has: in front of the mirror, a bit below it; returns the glass row through its middle
    const glassRow = () => {
      const cam = new THREE.PerspectiveCamera(40, 600 / 800, 1, 2000); cam.position.set(0, 100, 200);
      const [x, y, z] = plan.mirror.centre; cam.lookAt(x, y, z); cam.updateMatrixWorld(true);
      renderer.render(scene, cam);
      const c = document.createElement('canvas'); c.width = 600; c.height = 800;
      const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0);
      const px = dx => Math.round((new THREE.Vector3(x + dx, y, z).project(cam).x + 1) * 300);
      const py = Math.round((1 - new THREE.Vector3(x, y, z).project(cam).y) * 400);
      const x0 = px(-plan.mirror.w * 0.35), x1 = px(plan.mirror.w * 0.35);
      const d = g.getImageData(x0, py, x1 - x0, 1).data, row = [];
      for (let i = 0; i < d.length; i += 4) row.push([d[i], d[i + 1], d[i + 2]]);
      return row;
    };
    window.T = {THREE, renderer, scene, plan, part, glassRow};
  }, quality);
  return pg;
}

test('frame stays inside its margins', async () => {
  const pg = await mirrorPage();
  const r = await pg.evaluate(() => {
    const {THREE, part, plan} = T;
    part.group.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(part.group.getObjectByName('mirrorFrame'), true);
    const [x, y] = plan.mirror.centre;
    return {left: x - b.min.x, right: b.max.x - x, up: b.max.y - y, down: y - b.min.y, w: plan.mirror.w, h: plan.mirror.h};
  });
  assert.ok(r.left <= r.w / 2 + 8 && r.right <= r.w / 2 + 8, `sides ${r.left} ${r.right}`);
  assert.ok(r.up <= r.h / 2 + 12, 'top ' + r.up);
  assert.ok(r.down <= r.h / 2 + 10, 'bottom ' + r.down);
  await pg.ctx.close();
});

test('glass is a rounded rectangle that fills the frame, within the drawing budget', async () => {
  for (const [quality, most] of [['full', 30000], ['phone', 15000]]) {
    const pg = await mirrorPage(quality);
    const r = await pg.evaluate(() => {
      const {part, plan} = T;
      const glass = part.group.getObjectByName('mirror'), p = glass.geometry.attributes.position;
      glass.updateMatrixWorld(true);
      const pts = Array.from({length: p.count}, (_, i) => new T.THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(glass.matrixWorld));
      const [cx, cy] = plan.mirror.centre, hw = plan.mirror.w / 2, hh = plan.mirror.h / 2;
      // a rounded rectangle has points all along its straight sides and none in the very corner
      const side = pts.filter(q => Math.abs(q.x - cx - hw) < 0.1).map(q => q.y - cy);
      const corner = pts.some(q => Math.abs(q.x - cx) > hw - 1 && Math.abs(q.y - cy) > hh - 1);
      let tris = 0;
      part.group.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      return {sideSpan: Math.max(...side) - Math.min(...side), h: plan.mirror.h, corner, tris};
    });
    assert.ok(r.sideSpan > r.h * 0.6, `straight side ${r.sideSpan} of ${r.h}`);
    assert.equal(r.corner, false);
    assert.ok(r.tris <= most, `${quality}: ${r.tris} triangles`);
    await pg.ctx.close();
  }
});

test('frame is gold and ornate', async () => {
  const pg = await mirrorPage();
  const r = await pg.evaluate(() => {
    let meshes = 0, verts = 0; const mats = [];
    T.part.group.getObjectByName('mirrorFrame').traverse(o => {
      if (!o.isMesh) return;
      meshes++; verts += o.geometry.attributes.position.count * (o.isInstancedMesh ? o.count : 1);
      mats.push({metalness: o.material.metalness, env: !!o.material.envMap});
    });
    return {meshes, verts, mats};
  });
  assert.ok(r.meshes >= 1 && r.meshes <= 4, 'meshes ' + r.meshes);
  assert.ok(r.verts >= 2000, 'vertices ' + r.verts);
  for (const m of r.mats) assert.deepEqual(m, {metalness: 1, env: true});
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('left stays left', async () => {
  const pg = await mirrorPage();
  const row = await pg.evaluate(() => {
    const {THREE, scene, part, glassRow} = T;
    for (const [c, x] of [[0xff0000, -35], [0x00ff00, 35]]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(40, 60, 20), new THREE.MeshBasicMaterial({color: c}));
      box.position.set(x, 44, 0); scene.add(box);
    }
    part.mirror.refresh(scene, [0, 44, 0], true);
    scene.children.filter(o => o.isMesh).forEach(o => o.visible = false);   // only the glass's picture of them
    return glassRow();
  });
  // where along the row each colour sits
  const at = pick => { const xs = row.map((p, i) => pick(p) ? i : -1).filter(i => i >= 0); return xs.reduce((a, b) => a + b, 0) / xs.length; };
  const red = at(([r, g]) => r > g + 40), green = at(([r, g]) => g > r + 40);
  assert.ok(red < row.length / 2 && green > row.length / 2, `red at ${red}, green at ${green} of ${row.length}`);
  await pg.ctx.close();
});

test('the picture is blurred', async () => {
  const pg = await mirrorPage();
  const row = await pg.evaluate(() => {
    const {THREE, scene, part, glassRow} = T;
    for (const [c, x] of [[0x000000, -100], [0xffffff, 100]]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(200, 90), new THREE.MeshBasicMaterial({color: c, side: THREE.DoubleSide}));
      wall.position.set(x, 45, 0); scene.add(wall);
    }
    part.mirror.refresh(scene, [0, 44, 0], true);
    scene.children.filter(o => o.isMesh).forEach(o => o.visible = false);   // only the glass's picture of them
    return glassRow();
  });
  const v = row.map(p => (p[0] + p[1] + p[2]) / 3), lo = Math.min(...v), hi = Math.max(...v);
  assert.ok(hi - lo > 60, `edge not visible: ${lo} to ${hi}`);
  const between = v.filter(b => b > lo + (hi - lo) * 0.2 && b < hi - (hi - lo) * 0.2).length;
  assert.ok(between >= 4, 'intermediate pixels ' + between);
  await pg.ctx.close();
});

for (const [quality, most] of [['full', 11], ['phone', 5]]) {
  test('refresh is rate limited: ' + quality, async () => {
    const pg = await mirrorPage(quality);
    const n = await pg.evaluate(async () => {
      let drew = 0; const t0 = performance.now();
      for (let i = 0; i < 30; i++) {
        if (T.part.mirror.refresh(T.scene, [0, 44, 0])) drew++;
        while (performance.now() - t0 < (i + 1) * 33) await new Promise(r => setTimeout(r, 2));
      }
      return drew;
    });
    assert.ok(n >= 1 && n <= most, 'refreshes ' + n);
    await pg.ctx.close();
  });
}

test('building and disposing leaves nothing behind', async () => {
  const pg = await mirrorPage();
  const counts = await pg.evaluate(() => {
    const {THREE, renderer, scene, plan} = T;
    scene.remove(T.part.group); T.part.dispose();
    const out = [];
    for (let i = 0; i < 3; i++) {
      const p = buildMirror(THREE, renderer, 'full', plan); scene.add(p.group);
      p.mirror.refresh(scene, [0, 44, 0], true);
      renderer.render(scene, new THREE.PerspectiveCamera(60, 1, 1, 2000));
      scene.remove(p.group); p.dispose();
      out.push([renderer.info.memory.textures, renderer.info.memory.geometries]);
    }
    return out;
  });
  assert.deepEqual(counts[2], counts[0]);
  await pg.ctx.close();
});
