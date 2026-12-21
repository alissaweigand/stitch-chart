// The studio's assembly: pieces as meshes that lift off the mat and join along their seams.
// Each test builds its own assembly from the open board (no studio shell needed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const KEYS = ['A', 'B', 'C', 'D', 'E-body', 'E-sleeve', 'F-body', 'F-sleeve'];
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function app(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  return pg;
}
async function preset(pg, tile, card) {
  if (await pg.isHidden('#home')) await pg.click('#homeBtn');
  await pg.locator('.tile', { hasText: new RegExp('^' + tile) }).first().click(); await pg.locator('.card', { hasText: new RegExp('^' + card) }).click(); await pg.waitForTimeout(300);
}
const sweater = pg => preset(pg, 'Sweater', 'Whole sweater');
// Build an assembly of the open board in the page: window.asm. Helpers read vertices in world space.
async function build(pg, opts = {}) {
  return pg.evaluate(async o => {
    const THREE = window.T3 = await loadThree();
    const L = { matW: cur.cols * 10 / cur.gsts + 2, matD: cur.rows * 10 / cur.grows + 2, tableW: 200, tableD: 120, hoverY: 40, board: cur };
    const t0 = performance.now();
    window.asm = buildAssembly(THREE, cur, L, o);
    // every vertex of one piece's front-facing meshes, in world space
    window.verts = id => {
      asm.group.updateMatrixWorld(true);
      const p = asm.pieces.find(q => q.id === id), out = [], v = new THREE.Vector3();
      p.mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).toArray()); } });
      return out;
    };
    return performance.now() - t0;
  }, opts);
}
const id = (pg, kind, arm) => pg.evaluate(([k, a]) => cur.pieces.find(r => r.kind === k && (!a || r.arm === a)).id, [kind, arm]);
const mean = (vs, k) => vs.reduce((a, v) => a + v[k], 0) / vs.length;

test('sweater seam parts', async () => {
  const pg = await app(); await sweater(pg);
  assert.deepEqual(await pg.evaluate(() => seamParts(cur).map(s => s.key)), KEYS);
  const parts = await pg.evaluate(() => seamParts(cur).map(s => ({ key: s.key, letter: s.letter, n: s.pairs.length, ids: s.pieces.length })));
  assert.equal((await pg.evaluate(() => buildAssembly && cur.pieces.length)), 4);
  assert.equal(parts.find(s => s.key === 'C').n, 2);
  assert.equal(parts.find(s => s.key === 'E-body').letter, 'E');
  assert.ok(parts.every(s => s.ids >= 1), 'each seam names the pieces it joins');
  assert.equal(parts.find(s => s.key === 'A').ids, 2);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('cross-section keeps its length', async () => {
  const pg = await app();
  const r = await pg.evaluate(() => [0, 0.5, 1].map(r => {
    const P = 100, f = crossSection(P, r), pts = []; for (let i = 0; i <= 200; i++) pts.push(f((i % 200) / 200));
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    const w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs);
    const a = f(0), b = f(0.5), front = f(0.25), back = f(0.75);
    return { len, ratio: d / w, corners: [a.z, b.z].map(Math.abs), sides: [a.x < 0, b.x > 0], frontZ: front.z, backZ: back.z };
  }));
  r.forEach(c => { assert.ok(Math.abs(c.len - 100) < 1, 'perimeter kept ' + c.len); assert.ok(c.corners.every(z => z < 1e-6), 'seams on the x axis'); assert.deepEqual(c.sides, [true, true]); assert.ok(c.frontZ > 0 && c.backZ < 0, 'front is +z'); });
  assert.ok(r[0].ratio < 0.2, 'r = 0 is a lens ' + r[0].ratio);
  assert.ok(r[2].ratio > 0.5, 'r = 1 is round ' + r[2].ratio);
  assert.ok(r[0].ratio < r[1].ratio && r[1].ratio < r[2].ratio);
  await pg.ctx.close();
});

test('seams close at t = 1', async () => {
  const pg = await app(); await sweater(pg);
  for (const r of [0, 0.5, 1]) {
    await build(pg, { seamRound: Object.fromEntries(KEYS.map(k => [k, r])) });
    const gaps = await pg.evaluate(() => { asm.setT(1); return Object.fromEntries(asm.seamKeys.map(k => [k, asm.seamGap(k)])); });
    assert.deepEqual(Object.keys(gaps), KEYS);
    for (const k of KEYS) assert.ok(gaps[k] <= 0.3, `seam ${k} at r=${r}: ${gaps[k]}`);
  }
  // and after moving a handle, at the new r
  const gaps = await pg.evaluate(() => { ['E-body', 'C', 'A', 'F-sleeve'].forEach((k, i) => asm.setRound(k, i / 3)); return asm.seamKeys.map(k => asm.seamGap(k)); });
  gaps.forEach(g => assert.ok(g <= 0.3, 'after setRound ' + g));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('pieces lie on the mat at t = 0', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  await pg.evaluate(() => asm.setT(0));
  const front = await id(pg, 'front');
  const r = await pg.evaluate(fid => {
    const all = asm.pieces.flatMap(p => verts(p.id)), v = verts(fid);
    const f = cur.pieces.find(p => p.id === fid), I = pieceIsland(cur, f);
    return { minY: Math.min(...all.map(a => a[1])), maxY: Math.max(...all.map(a => a[1])), cx: (Math.min(...v.map(a => a[0])) + Math.max(...v.map(a => a[0]))) / 2, cz: (Math.min(...v.map(a => a[2])) + Math.max(...v.map(a => a[2]))) / 2,
      ex: ((I.q0 + I.q1 + 1) / 2 - cur.cols / 2) * 10 / cur.gsts, ez: ((I.r0 + I.r1 + 1) / 2 - cur.rows / 2) * 10 / cur.grows };
  }, front);
  assert.ok(r.minY >= 0 && r.maxY <= 0.5, `y ${r.minY}..${r.maxY}`);
  assert.ok(Math.abs(r.cx - r.ex) < 0.5 && Math.abs(r.cz - r.ez) < 0.5, JSON.stringify(r));
  await pg.ctx.close();
});

test('pieces lift to the garment, then join', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const r = await pg.evaluate(() => {
    const ys = t => { asm.setT(t); const all = asm.pieces.flatMap(p => verts(p.id)); return [Math.min(...all.map(a => a[1])), Math.max(...all.map(a => a[1]))]; };
    const flat = (t) => { asm.setT(t); return asm.pieces.every(p => { const v = verts(p.id); return Math.max(...v.map(a => a[1])) - Math.min(...v.map(a => a[1])) < 0.01; }); };
    return { y0: ys(0.3), flatLift: flat(0.5), flat6: flat(0.6), y6: ys(0.6), y8: ys(0.8), y1: ys(1), flat9: flat(0.9) };
  });
  assert.ok(r.y0[1] < 0.5);
  assert.ok(r.flatLift && r.flat6, 'still flat until the join starts');
  assert.ok(r.y6[0] > 5, 'lifted clear of the table at 0.6: ' + r.y6);
  assert.ok(r.y1[1] - r.y1[0] > 30, 'a standing garment at 1');
  assert.ok(!r.flat9, 'curling by 0.9');
  await pg.ctx.close();
});

test('front faces the camera', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const front = await id(pg, 'front'), back = await id(pg, 'back');
  const r = await pg.evaluate(([f, b]) => {
    asm.setT(1);
    const nz = pid => { const p = asm.pieces.find(q => q.id === pid); let sum = 0, n = 0; p.mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { const a = m.geometry.attributes.normal; for (let i = 0; i < a.count; i++) { sum += a.getZ(i); n++; } } }); return sum / n; };
    return { front: nz(f), back: nz(b), e: asm.seamNormal('E-body').toArray(), f: asm.seamNormal('F-body').toArray(), emid: asm.seamMid('E-body').toArray(), fmid: asm.seamMid('F-body').toArray(), centre: asm.centre };
  }, [front, back]);
  assert.ok(r.front > 0.5, 'front normal z ' + r.front);
  assert.ok(r.back < -0.5, 'back normal z ' + r.back);
  assert.ok(r.e[0] < 0 && r.f[0] > 0, 'wearer\'s right (E) is -x');
  assert.ok(r.emid[0] < 0 && r.fmid[0] > 0);
  assert.deepEqual(r.centre, [0, 40, 0]);
  await pg.ctx.close();
});

test('every piece shows its stitches outward', async () => {
  // a mirrored mapping would put the textures on the inside; check the sleeves and body against the garment's axis
  const pg = await app(); await sweater(pg); await build(pg);
  const r = await pg.evaluate(() => {
    asm.setT(1); const out = {};
    asm.pieces.forEach(p => {
      let dot = 0, n = 0; const v = new T3.Vector3(), nv = new T3.Vector3(), c = new T3.Vector3();
      const vs = verts(p.id); vs.forEach(a => c.add(v.fromArray(a))); c.multiplyScalar(1 / vs.length);
      p.mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { const pa = m.geometry.attributes.position, na = m.geometry.attributes.normal;
        for (let i = 0; i < pa.count; i += 7) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); nv.fromBufferAttribute(na, i);
          // horizontal direction away from the piece's own vertical axis through its centroid
          const dx = v.x - c.x, dz = v.z - c.z, l = Math.hypot(dx, dz) || 1; dot += (nv.x * dx + nv.z * dz) / l; n++; } } });
      out[p.kind + (cur.pieces.find(q => q.id === p.id).arm || '')] = dot / n;
    });
    return out;
  });
  Object.entries(r).forEach(([k, d]) => assert.ok(d > 0, `${k} faces outward: ${d}`));
  await pg.ctx.close();
});

test('roundness changes only its seam', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const [front, right, left] = [await id(pg, 'front'), await id(pg, 'sleeve', 'right'), await id(pg, 'sleeve', 'left')];
  const r = await pg.evaluate(([f, rs, ls]) => {
    asm.setT(1);
    const snap = pid => verts(pid).flat();
    const before = { f: snap(f), r: snap(rs), l: snap(ls) };
    asm.setRound('E-sleeve', 0);
    const after = { f: snap(f), r: snap(rs), l: snap(ls) };
    const diff = (a, b) => a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
    return { front: diff(before.f, after.f), right: diff(before.r, after.r), left: diff(before.l, after.l) };
  }, [front, right, left]);
  assert.equal(r.front, 0, 'front untouched');
  assert.equal(r.left, 0, 'the other sleeve untouched');
  assert.ok(r.right > 0.5, 'right sleeve changed ' + r.right);
  await pg.ctx.close();
});

test('pointed and round differ, and nothing tears', async () => {
  const pg = await app(); await sweater(pg);
  for (const r of [0, 1]) {
    await build(pg, { seamRound: Object.fromEntries(KEYS.map(k => [k, r])) });
    const stats = await pg.evaluate(() => {
      asm.setT(1); const out = { worst: 0, depth: 0, bad: 0 };
      asm.pieces.forEach(p => { if (p.kind === 'sleeve') return;
        const vs = verts(p.id); out['z' + p.kind] = [Math.min(...vs.map(a => a[2])), Math.max(...vs.map(a => a[2]))]; });
      // longest 3D step along a mesh edge against the stitch size (a tear would show as a long step)
      asm.pieces.forEach(p => p.mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { const a = m.geometry.attributes.position, ix = m.geometry.index.array, v1 = new T3.Vector3(), v2 = new T3.Vector3();
        for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { v1.fromBufferAttribute(a, ix[i + k]); v2.fromBufferAttribute(a, ix[i + (k + 1) % 3]); const d = v1.distanceTo(v2); if (d > out.worst) out.worst = d; if (d > 5) out.bad++; } } }));
      return out;
    });
    assert.equal(stats.bad, 0, `a step longer than 5 cm at r=${r}: ${stats.worst}`);
    r === 0 ? (pg.d0 = stats.zfront[1] - stats.zback[0]) : (pg.d1 = stats.zfront[1] - stats.zback[0]);
  }
  assert.ok(pg.d1 > pg.d0 * 1.5, `round is deeper than pointed: ${pg.d0} -> ${pg.d1}`);
  await pg.ctx.close();
});

test('hover moves the garment centre', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const r = await pg.evaluate(() => { asm.setT(1); const a = asm.pieces.flatMap(p => verts(p.id)); const y0 = (Math.min(...a.map(v => v[1])) + Math.max(...a.map(v => v[1]))) / 2;
    asm.setHover(60); const b = asm.pieces.flatMap(p => verts(p.id)); const y1 = (Math.min(...b.map(v => v[1])) + Math.max(...b.map(v => v[1]))) / 2; return { y0, y1, c: asm.centre, radius: asm.radius }; });
  assert.ok(Math.abs(r.y1 - r.y0 - 20) < 0.01, JSON.stringify(r));
  assert.deepEqual(r.c, [0, 60, 0]);
  assert.ok(r.radius > 20 && r.radius < 120, 'radius ' + r.radius);
  await pg.ctx.close();
});

test('boards that aren\'t sweaters', async () => {
  const pg = await app();
  await preset(pg, 'Scarf', 'Double-knit hearts');
  await build(pg); let r = await pg.evaluate(() => { asm.setT(1); return { keys: asm.seamKeys, n: asm.pieces.length }; });
  assert.deepEqual(r.keys, []); assert.equal(r.n, 1);
  await preset(pg, 'Hat', 'Simple beanie'); await build(pg);
  r = await pg.evaluate(() => {
    asm.setT(1); const p = asm.pieces[0], v = pieceView(cur, cur.pieces[0]), rings = roundRings(v), vs = verts(p.id);
    return { n: asm.pieces.length, maxR: Math.max(...vs.map(a => Math.hypot(a[0], a[2]))), want: rings.maxR, h: Math.max(...vs.map(a => a[1])) - Math.min(...vs.map(a => a[1])), wantH: rings.H };
  });
  assert.equal(r.n, 1);
  assert.ok(Math.abs(r.maxR - r.want) < 0.3, `tube radius ${r.maxR} vs ${r.want}`);
  assert.ok(Math.abs(r.h - r.wantH) < 0.3, `tube height ${r.h} vs ${r.wantH}`);
  // a front with an "other" rectangle beside it, and the lone sleeve
  await preset(pg, 'Sweater', 'Plain front');
  await pg.evaluate(() => { addPieceOfKind('rect'); touch(); });
  await build(pg);
  r = await pg.evaluate(() => { asm.setT(1); return { keys: asm.seamKeys, n: asm.pieces.length }; });
  assert.deepEqual(r.keys, []); assert.equal(r.n, 2);
  await preset(pg, 'Sweater', 'Sleeve'); await build(pg);
  r = await pg.evaluate(() => { asm.setT(1); return { keys: asm.seamKeys, gap: asm.seamKeys.map(k => asm.seamGap(k)) }; });
  assert.equal(r.keys.length, 1); assert.match(r.keys[0], /-sleeve$/); assert.ok(r.gap[0] <= 0.3);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('front and back make a sleeveless body', async () => {
  const pg = await app(); await sweater(pg);
  // remove the sleeves' stitches so the board really has two pieces
  await pg.evaluate(() => { const c = cur, q0 = 224; for (let r = 0; r < c.rows; r++) for (let q = q0 - 3; q < c.cols; q++) c.cells[r * c.cols + q] = NS; touch(); });
  await build(pg);
  const keys = await pg.evaluate(() => { asm.setT(1); return { keys: asm.seamKeys, gaps: asm.seamKeys.map(k => asm.seamGap(k)) }; });
  assert.deepEqual(keys.keys, ['A', 'B', 'E-body', 'F-body']);
  keys.gaps.forEach(g => assert.ok(g <= 0.3));
  await pg.ctx.close();
});

test('inside out swaps the faces, and dispose frees the meshes', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const r = await pg.evaluate(() => {
    const sides = () => { const s = []; asm.group.traverse(m => { if (m.isMesh) s.push(m.userData.face + ':' + m.material.side); }); return s.join(); };
    const a = sides(); asm.setInsideOut(true); const b = sides(); asm.setInsideOut(false);
    const mats = []; asm.group.traverse(m => { if (m.isMesh) mats.push([m.material.type, m.material.roughness, m.castShadow]); });
    asm.dispose(); let left = 0; asm.group.traverse(() => left++);
    return { a, b, back: sides() === a, mats, left };
  });
  assert.notEqual(r.a, r.b);
  assert.ok(r.mats.every(([t, ro, cs]) => t === 'MeshStandardMaterial' && ro === 0.9 && cs === true));
  assert.equal(r.left, 1, 'only the empty group is left');
  await pg.ctx.close();
});

test('big boards open in time', async () => {
  const pg = await app(); await sweater(pg);
  await pg.evaluate(() => { cur.gsts = 40; cur.grows = 56; touch(); });
  const ms = await build(pg);
  assert.ok(ms < 4000, `built in ${ms} ms`);
  assert.ok(await pg.evaluate(() => asm.seamKeys.length === 8 && asm.seamKeys.every(k => asm.seamGap(k) <= 0.3)));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the stepped shoulders lie along one smooth seam line', async () => {
  const pg = await app(); await sweater(pg);
  for (const r of [0, 0.5, 1]) {
    await build(pg, { seamRound: Object.fromEntries(KEYS.map(k => [k, r])) });
    const worst = await pg.evaluate(() => {
      asm.setT(1);
      let w = 0;
      for (const kind of ['front', 'back']) {
        const rec = cur.pieces.find(p => p.kind === kind), vs = verts(rec.id), used = new Set();
        asm.pieces.find(q => q.id === rec.id).mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') m.geometry.index.array.forEach(i => used.add(i)); });
        // around each shoulder seam, the highest point of the piece in each 1 cm slice of x (stitches that are drawn only)
        for (const k of ['A', 'B']) {
          const mx = asm.seamMid(k).x, top = new Map();
          used.forEach(i => { const p = vs[i]; if (Math.abs(p[0] - mx) <= 4.5) { const s = Math.round(p[0]); top.set(s, Math.max(top.get(s) ?? -1e9, p[1])); } });
          const xs = [...top.keys()].sort((a, b) => a - b);
          // a straight sloping seam has no bend; a stepped edge has a bend at every step
          for (let q = 1; q < xs.length - 1; q++) if (xs[q + 1] - xs[q] === 1 && xs[q] - xs[q - 1] === 1) w = Math.max(w, Math.abs(top.get(xs[q + 1]) - 2 * top.get(xs[q]) + top.get(xs[q - 1])));
        }
      }
      return w;
    });
    assert.ok(worst <= 0.5, `r=${r}: shoulder tops bend by ${worst.toFixed(2)} cm`);
  }
  await pg.ctx.close();
});

test('changing a body seam\'s roundness is quick', async () => {
  const pg = await app(); await sweater(pg); await build(pg);
  const ms = await pg.evaluate(() => { asm.setT(1); const t = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); asm.setRound('E-body', 0.2 + i * 0.1); t.push(performance.now() - t0); } return t.sort((a, b) => a - b)[2]; });
  // about 13 ms alone; the full suite loads the machine (the old code took 18-21 ms), so the bound is 30
  assert.ok(ms < 30, `setRound took ${ms.toFixed(1)} ms`);
  assert.ok(await pg.evaluate(() => asm.seamKeys.every(k => asm.seamGap(k) <= 0.3)));
  await pg.ctx.close();
});

test('a piece has at most 120 x 160 vertices however many stitches it has', async () => {
  const pg = await app(); await sweater(pg);
  await pg.evaluate(() => { const k = 2, p = cur, nc = p.cols * k, nr = p.rows * k, cells = new Array(nc * nr);
    for (let r = 0; r < nr; r++) for (let q = 0; q < nc; q++) cells[r * nc + q] = p.cells[Math.floor(r / k) * p.cols + Math.floor(q / k)];
    p.cells = cells; p.cols = nc; p.rows = nr; p.pieces.forEach(r => { r.box.q *= k; r.box.r *= k; if (r.box.w) { r.box.w *= k; r.box.h *= k; } }); islandCache.delete(p); refreshPieces(p); });
  await build(pg);
  const r = await pg.evaluate(() => ({ counts: asm.pieces.map(p => verts(p.id).length), gaps: asm.seamKeys.map(k => asm.seamGap(k)) }));
  assert.ok(r.counts.every(n => n <= 125 * 165 * 1.1), `vertex counts ${r.counts}`);
  assert.ok(r.gaps.every(g => g <= 0.3), `gaps ${r.gaps}`);
  await pg.ctx.close();
});
