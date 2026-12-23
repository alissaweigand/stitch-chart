// A scarf lies on the mat in a flat zigzag and a blanket in a folded stack (js/studio/pose.js).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');
const { studioPage, openEnd, DESK, PHONE } = require('./studio-helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const SIDEWAYS = { width: 844, height: 390 };
const SCARF = ['Scarf', 'Striped scarf'], BLANKET = ['Blanket', 'Checkerboard'];
const STS = 0.5, ROW = 10 / 28;   // cm per stitch and per row at the preset gauge

test('which pieces lie folded, from their shape and kind', async () => {
  const pg = await openApp();
  const got = await pg.evaluate(([sw, rh]) => {
    const view = (cols, rows, o = {}) => ({ cols, rows, round: !!o.round, cells: Array(cols * rows).fill(o.cell ?? '#B5533C'), piece: { kind: o.kind || 'other' } });
    const hole = view(120, 160); for (let i = 0; i < 2000; i++) hole.cells[i] = NS;
    const k = (v, n = 1) => poseKind(v, n, sw, rh);
    return {
      scarf: k(view(36, 450)), sideways: k(view(321, 25)), shortScarf: k(view(36, 280)), tooShort: k(view(36, 200)), headband: k(view(20, 140)),
      blanket: k(view(120, 160)), baby: k(view(100, 130)), square: k(view(40, 50)), shaped: k(hole), back: k(view(100, 170, { kind: 'back' })),
      cowl: k(view(120, 60, { round: true })), twoPieces: k(view(36, 450), 2),
    };
  }, [STS, ROW]);
  assert.deepEqual(got, { scarf: 'scarf', sideways: 'scarf', shortScarf: 'scarf', tooShort: null, headband: null, blanket: 'blanket', baby: 'blanket', square: null, shaped: null, back: null, cowl: null, twoPieces: null });
  await pg.ctx.close();
});

// sizes in cm: [across, along]
const CASES = [['scarf', 18, 161], ['scarf', 20, 100], ['scarf', 40, 180], ['blanket', 60, 57], ['blanket', 70, 64], ['blanket', 120, 150]];

test('folding keeps every length, never goes under the table, and ends with no layer inside another', async () => {
  const pg = await openApp();
  for (const [kind, W, L] of CASES) {
    const r = await pg.evaluate(([kind, W, L]) => {
      const plan = posePlan(kind, W, L), out = { min: 1e9, worst: 0, hits: [] };
      const len = (k, f, n = 600) => { let s = 0, was = null; for (let i = 0; i <= n; i++) { const q = poseAt(plan, ...f(i / n), k); out.min = Math.min(out.min, q[1]); if (was) s += Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]); was = q; } return s; };
      for (const k of [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) for (const u of [0.02, 0.3, 0.55, 0.98]) {
        out.worst = Math.max(out.worst, Math.abs(len(k, t => [(t - .5) * L, (u - .5) * W]) / L - 1), Math.abs(len(k, t => [(u - .5) * L, (t - .5) * W]) / W - 1));
      }
      // at the end: two places of the cloth that are far apart on the knitting but close seen from above are
      // one layer apart in height
      const cell = new Map(), pts = [];
      for (let a = -L / 2; a <= L / 2; a += 0.7) for (let b = -W / 2; b <= W / 2; b += 0.7) {
        const q = poseAt(plan, a, b, 1), p = { a, b, x: q[0], y: q[1], z: q[2] }; pts.push(p);
        const key = Math.floor(q[0]) + ',' + Math.floor(q[2]); (cell.get(key) || cell.set(key, []).get(key)).push(p);
      }
      for (const p of pts) for (const o of cell.get(Math.floor(p.x) + ',' + Math.floor(p.z))) {
        if (Math.hypot(p.a - o.a, p.b - o.b) > 16 && Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < plan.thick * 0.8) out.hits.push([p.a, p.b, o.a, o.b].map(Math.round));
      }
      const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
      out.w = Math.max(...xs) - Math.min(...xs); out.d = Math.max(...zs) - Math.min(...zs);
      out.cx = (Math.max(...xs) + Math.min(...xs)) / 2; out.cz = (Math.max(...zs) + Math.min(...zs)) / 2;
      return out;
    }, [kind, W, L]);
    const what = `${kind} ${W}x${L}: ${JSON.stringify({ ...r, hits: r.hits.slice(0, 3) })}`;
    assert.ok(r.worst < 0.025, 'length ' + what);
    assert.ok(r.min >= 0, 'under the table ' + what);
    assert.equal(r.hits.length, 0, 'layers cross ' + what);
    assert.ok(r.w <= 160 && r.d <= 90, 'fits the smallest table ' + what);
    assert.ok(Math.abs(r.cx) < 1 && Math.abs(r.cz) < 1, 'centred ' + what);
  }
  await pg.ctx.close();
});

test('the scarf shows front, back, front side by side; the blanket shows its front', async () => {
  const pg = await openApp();
  const r = await pg.evaluate(() => {
    // which way the knit side of the cloth at (a, b) faces at the end: +1 up, -1 down
    const face = (plan, a, b, k = 1) => {
      const at = (x, y) => poseAt(plan, x, y, k), e = 0.05, o = at(a, b), A = at(a + e, b), B = at(a, b + e);
      const u = A.map((v, i) => v - o[i]), v = B.map((v, i) => v - o[i]);
      return Math.sign(v[2] * u[0] - v[0] * u[2]);
    };
    const s = posePlan('scarf', 18, 160), thirds = [-160 / 3, 0, 160 / 3];
    const b = posePlan('blanket', 60, 57);
    // the highest layer over the middle of the folded blanket
    let top = null; for (let a = -29; a <= 29; a += 1) for (let c = -28; c <= 28; c += 1) { const q = poseAt(b, a, c, 1); if (Math.hypot(q[0], q[2]) < 4 && (!top || q[1] > top.y)) top = { y: q[1], face: face(b, a, c) }; }
    const big = posePlan('blanket', 120, 150); let H = 0; for (let a = -74; a <= 74; a += 3) for (let c = -59; c <= 59; c += 3) H = Math.max(H, poseAt(big, a, c, 1)[1]);
    return { flat: face(s, 0, 0, 0), faces: thirds.map(a => face(s, a, 0)), x: thirds.map(a => poseAt(s, a, 0, 1)[0]), top, H };
  });
  assert.deepEqual(r.faces, [r.flat, -r.flat, r.flat], 'front, back, front');
  assert.equal(r.flat, 1, 'the front is up on the mat');
  assert.ok(r.x[1] - r.x[0] > 18 && r.x[2] - r.x[1] > 18, `side by side ${r.x}`);
  assert.equal(r.top.face, 1, 'the blanket is folded right side out');
  assert.ok(r.top.y > 2 && r.H < 15, `a low neat stack: ${r.top.y}, ${r.H}`);
  await pg.ctx.close();
});

// the pieces' own front-face vertices in the world, and their box on screen
const lie = pg => pg.evaluate(() => {
  const T = studio.THREE, cam = studio.camera, g = studio.assembly.group, v = new T.Vector3(); cam.updateMatrixWorld(); g.updateMatrixWorld(true);
  const w = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], s = [1e9, 1e9, -1e9, -1e9], rect = studio.renderer.domElement.getBoundingClientRect();
  g.traverse(m => {
    if (!m.isMesh || m.userData.face !== 'front') return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      v.toArray().forEach((x, c) => { w[c] = Math.min(w[c], x); w[c + 3] = Math.max(w[c + 3], x); });
      v.project(cam); const x = (v.x + 1) / 2 * rect.width + rect.left, y = (1 - v.y) / 2 * rect.height + rect.top;
      s[0] = Math.min(s[0], x); s[1] = Math.min(s[1], y); s[2] = Math.max(s[2], x); s[3] = Math.max(s[3], y);
    }
  });
  const bar = document.getElementById('studioBar').getBoundingClientRect(), c = studioDebug.camera, down = (c.pos[1] - c.target[1]) / Math.hypot(...c.pos.map((x, i) => x - c.target[i]));
  return { pose: studioDebug.pose, w, s, down, bar: {x: bar.left, y: bar.top, r: bar.right, b: bar.bottom},
    back: document.getElementById('studioBack').getBoundingClientRect().bottom, width: innerWidth, cost: studioDebug.cost };
});

for (const [name, preset] of [['scarf', SCARF], ['blanket', BLANKET]]) {
  for (const viewport of [DESK, PHONE, SIDEWAYS]) {
    test(`${name} at ${viewport.width} x ${viewport.height}: resting on the mat, seen from above, whole and clear of the buttons`, async () => {
      const pg = await studioPage({ viewport, preset });
      await openEnd(pg);
      const r = await lie(pg), what = JSON.stringify(r);
      assert.equal(r.pose, name);
      assert.ok(r.w[1] >= 0.23, 'nothing under the mat ' + what);
      assert.ok(r.w[4] < 16, 'it lies flat ' + what);
      assert.ok(r.down > 0.45, 'the camera looks down ' + what);
      assert.ok(r.s[0] > 4 && r.s[2] < r.width - 4, 'whole, across ' + what);
      const under = r.s[2] < r.bar.x || r.s[0] > r.bar.r || r.s[3] < r.bar.y - 4 || r.s[1] > r.bar.b + 4;
      assert.ok(r.s[1] > r.back && under, 'clear of the buttons ' + what);
      assert.ok(r.s[2] - r.s[0] > r.width * (name === 'scarf' ? 0.45 : 0.3) || r.s[3] - r.s[1] > viewport.height * 0.35, 'big enough to see ' + what);
      if (viewport === PHONE) assert.ok(r.cost.calls <= 100, 'draw calls ' + r.cost.calls);
      assert.deepEqual(pg.errors, []);
      await pg.ctx.close();
    });
  }
}

test('the move folds it from flat and Back to mat unfolds it; turn over and double knit keep it lying', async () => {
  const pg = await studioPage({ preset: SCARF });
  await openEnd(pg);
  const at = t => pg.evaluate(t => {
    studio.assembly.setT(t); let lo = 1e9, hi = -1e9;
    studio.assembly.group.updateMatrixWorld(true);
    studio.assembly.group.traverse(m => { if (!m.isMesh || m.userData.face !== 'front') return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + studio.assembly.group.position.y; lo = Math.min(lo, y); hi = Math.max(hi, y); } });
    return [lo, hi];
  }, t);
  for (const t of [0, 0.1]) { const [lo, hi] = await at(t); assert.ok(Math.abs(lo - 0.25) < 0.01 && Math.abs(hi - 0.25) < 0.01, `flat at ${t}: ${lo} ${hi}`); }
  for (const t of [0.35, 0.5, 0.65, 0.8]) { const [lo, hi] = await at(t); assert.ok(lo >= 0.23 && hi > 1 && hi < 45, `folding at ${t}: ${lo} ${hi}`); }
  const end = await at(1); assert.ok(end[1] < 8, `lying at the end: ${end}`);
  // turning it: round, never tipped into the table
  await pg.locator('#studioStage').press('ArrowDown'); await pg.locator('#studioStage').press('ArrowLeft');
  assert.deepEqual(await pg.evaluate(() => [studio.assembly.group.rotation.x, studio.assembly.group.rotation.y !== 0]), [0, true]);
  await pg.click('#studioFlip');
  await pg.click('#studioDouble'); await pg.waitForTimeout(200);
  const r = await pg.evaluate(() => {
    const whites = []; studio.assembly.group.traverse(m => { if (m.userData.face) whites.push(m.material.color.getHexString()); });
    return { pose: studioDebug.pose, whites: [...new Set(whites)], handles: document.getElementById('studioHandles').hidden };
  });
  assert.deepEqual(r, { pose: 'scarf', whites: ['ffffff'], handles: true }, 'both sides in full light, no seam button');
  await pg.click('#studioBack');
  await pg.waitForFunction(() => !studio.open, null, { timeout: 15000 });
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('under reduced motion the blanket is folded at once, and sweaters do not lie down', async () => {
  const pg = await studioPage({ preset: BLANKET, reducedMotion: 'reduce' });
  await pg.click('#view3dBtn');
  await pg.waitForFunction(() => studioDebug.ready, null, { timeout: 30000 });
  assert.deepEqual(await pg.evaluate(() => [studioDebug.t, studioDebug.pose]), [1, 'blanket']);
  await pg.ctx.close();
  const two = await studioPage({ preset: ['Sweater', 'Whole sweater'] });
  await openEnd(two);
  assert.equal(await two.evaluate(() => studioDebug.pose), null);
  assert.deepEqual(two.errors, []);
  await two.ctx.close();
});

// how much of the screen the lying piece takes, as shares of its width and height
const shares = (r, vp) => [(r.s[2] - r.s[0]) / vp.width, (r.s[3] - r.s[1]) / vp.height];
for (const [name, preset] of [['scarf', SCARF], ['blanket', BLANKET]]) {
  for (const viewport of [{ width: 1440, height: 900 }, SIDEWAYS]) {
    test(`${name} at ${viewport.width} x ${viewport.height}: close up, about 70 % of the width or 60 % of the height`, async () => {
      const pg = await studioPage({ viewport, preset });
      await openEnd(pg);
      const r = await lie(pg), [w, h] = shares(r, viewport), what = `${w.toFixed(2)} x ${h.toFixed(2)} ${JSON.stringify(r)}`;
      assert.ok(w <= 0.76 && h <= 0.63, 'not too close ' + what);
      assert.ok(w >= 0.67 || h >= 0.56, 'close enough ' + what);
      assert.ok(r.s[1] > r.back && (r.s[2] < r.bar.x || r.s[3] < r.bar.y - 4), 'clear of the buttons ' + what);
      await pg.ctx.close();
    });
  }
}

// the piece's box in the world, the camera's tilt, and the button
const standing = pg => pg.evaluate(() => {
  const g = studio.assembly.group, v = new studio.THREE.Vector3(); g.updateMatrixWorld(true);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let back;
  g.traverse(m => {
    if (!m.isMesh || !m.userData.face) return;
    if (m.userData.face === 'back') { back = m.material.color.getHexString(); return; }
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray().forEach((x, c) => { lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); });
  });
  const c = studioDebug.camera, b = document.getElementById('studioStand'), L = studio.layout;
  const old = studioCameraAt(1, { ...L, lying: null }, studio.camera.aspect, null);
  return { lo, size: hi.map((x, i) => x - lo[i]), mid: (lo[1] + hi[1]) / 2, hover: L.hoverY, back,
    down: c.pos[1] - c.target[1], offOld: Math.hypot(...old.pos.map((x, i) => x - c.pos[i])), label: b.textContent, hidden: b.hidden,
    edge: studio.assembly.group.getObjectByName('edge').visible };
});

test('Stand up shows it as before (hanging in the air, level camera); Lay flat lays it down again', async () => {
  const pg = await studioPage({ preset: SCARF });
  await openEnd(pg);
  const flat = await standing(pg);
  assert.equal(flat.label, 'Stand up');
  assert.equal(flat.hidden, false);
  for (const s of [0.2, 0.4, 0.6, 0.8]) {
    await pg.evaluate(s => studio.assembly.setStand(s), s);
    const mid = await standing(pg);
    assert.ok(mid.lo[1] >= 0.23 && mid.size[1] > 8 && mid.size[1] < 160, `on the way ${s}: ${mid.lo[1]} ${mid.size[1]}`);
  }
  await pg.evaluate(() => studio.assembly.setStand(0));
  await pg.evaluate(() => { window.seen = []; const f = () => { seen.push(studioDebug.stand); if (seen.length < 40) requestAnimationFrame(f); }; f(); });
  await pg.click('#studioStand');
  await pg.waitForFunction(() => studioDebug.stand === 1, null, { timeout: 15000 });
  assert.ok((await pg.evaluate(() => seen)).some(s => s > 0 && s < 1), 'a smooth change, not a jump');
  const up = await standing(pg), what = JSON.stringify(up);
  assert.equal(up.label, 'Lay flat');
  assert.ok(Math.abs(up.size[0] - 18) < 0.1 && Math.abs(up.size[1] - 450 * ROW) < 0.1 && up.size[2] < 0.01, 'the flat sheet, upright ' + what);
  assert.ok(Math.abs(up.mid - up.hover) < 0.1 && up.hover > 80, 'floating where it did ' + what);
  assert.ok(Math.abs(up.down) < 0.01 && up.offOld < 0.01, 'the old camera ' + what);
  assert.equal(up.back, 'b09c8b', 'shaded inside, as before');
  assert.equal(up.edge, false);
  // knitting it another way keeps it standing
  await pg.click('#studioDouble'); await pg.waitForTimeout(300);
  assert.ok((await standing(pg)).size[1] > 155);
  await pg.click('#studioStand'); await pg.waitForTimeout(1100);
  const down = await standing(pg);
  assert.equal(down.label, 'Stand up');
  assert.ok(down.size[1] < 8 && Math.abs(down.down - flat.down) < 0.5 && down.back === 'ffffff', JSON.stringify(down));
  // Back to mat from standing; opened again it lies
  await pg.click('#studioStand'); await pg.waitForTimeout(1100);
  await pg.click('#studioBack');
  await pg.waitForFunction(() => !studio.open, null, { timeout: 15000 });
  await openEnd(pg);
  const again = await standing(pg);
  assert.ok(again.label === 'Stand up' && again.size[1] < 8, JSON.stringify(again));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the stand-up button: instant under reduced motion, only for folded pieces, and the bar fits a phone', async () => {
  for (const viewport of [PHONE, SIDEWAYS]) {
    const pg = await studioPage({ viewport, preset: BLANKET, reducedMotion: 'reduce' });
    await pg.evaluate(() => openStudio());
    await pg.waitForFunction(() => studioDebug.ready, null, { timeout: 30000 });
    await pg.click('#studioStand');
    await pg.waitForTimeout(60);
    assert.ok((await standing(pg)).size[1] > 55, 'at once');
    const bad = await pg.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(), bar = r('studioBar'), back = r('studioBack'), out = [];
      if (bar.left < 0 || bar.right > innerWidth || bar.top < 0 || bar.bottom > innerHeight) out.push('bar off screen');
      if (bar.left < back.right && bar.top < back.bottom) out.push('bar over Back');
      for (const b of document.querySelectorAll('#studioBar button:not([hidden])')) {
        const x = b.getBoundingClientRect();
        if (x.width < 44 || x.height < 44) out.push('small ' + b.textContent);
        if (x.left < bar.left || x.right > bar.right || b.scrollWidth > b.clientWidth) out.push('spills ' + b.textContent);
      }
      return out;
    });
    assert.deepEqual(bad, []);
    await pg.ctx.close();
  }
  const two = await studioPage({ preset: ['Sweater', 'Whole sweater'] });
  await openEnd(two);
  assert.equal(await two.isVisible('#studioStand'), false);
  await two.ctx.close();
});
