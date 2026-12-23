// The studio's assembly: pieces as meshes that lift off the mat and join along their seams.
// Each test builds its own assembly from the open board (no studio shell needed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL, closeName } = require('./helpers');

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
  await pg.locator('.tile', { hasText: new RegExp('^' + tile) }).first().click(); await pg.locator('.card', { hasText: new RegExp('^' + card) }).click(); await closeName(pg); await pg.waitForTimeout(300);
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
    const mats = []; asm.group.traverse(m => { if (m.isMesh) mats.push([m.material.type, m.material.roughness, m.castShadow, m.userData.face]); });
    asm.dispose(); let left = 0; asm.group.traverse(() => left++);
    return { a, b, back: sides() === a, mats, left };
  });
  assert.notEqual(r.a, r.b);
  // only the outside faces and the ribbed bands cast shadows: the inside faces would draw the same triangles twice
  assert.ok(r.mats.every(([t, ro, cs, face]) => t === 'MeshStandardMaterial' && ro === 0.9 && cs === (face !== 'back')), JSON.stringify(r.mats));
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
          // whole slices only: a column of stitches lying on a slice's edge would otherwise be split between two
          used.forEach(i => { const p = vs[i], s = Math.round(p[0]); if (Math.abs(s - mx) <= 4) { top.set(s, Math.max(top.get(s) ?? -1e9, p[1])); } });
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
  // the fastest of several drags is the work itself; a slower one is the machine busy with the other tests
  const ms = await pg.evaluate(() => { asm.setT(1); const t = []; for (let i = 0; i < 12; i++) { const t0 = performance.now(); asm.setRound('E-body', 0.2 + i * 0.05); t.push(performance.now() - t0); } return Math.min(...t); });
  // about 14 ms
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

// ---- the soft A-pose (studio v2): a worn shape, measured on the joined sweater
// every drawn vertex of one piece (stitches that exist), world space
const DRAWN = `window.drawn = id => { const p = asm.pieces.find(q => q.id === id), vs = verts(id), used = new Set(); let base = 0;
  p.mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { m.geometry.index.array.forEach(i => used.add(base + i)); base += m.geometry.attributes.position.count; } });
  return [...used].map(i => vs[i]); }`;
async function worn(opts = {}) {
  const pg = await app(); await sweater(pg); await build(pg, opts);
  await pg.evaluate(DRAWN); await pg.evaluate(() => asm.setT(1));
  const ids = { front: await id(pg, 'front'), back: await id(pg, 'back'), right: await id(pg, 'sleeve', 'right'), left: await id(pg, 'sleeve', 'left') };
  return { pg, ids };
}

test('shoulders slope about 19 degrees', async () => {
  const { pg, ids } = await worn();
  const angles = await pg.evaluate(f => {
    const vs = drawn(f);
    return [-1, 1].map(side => {
      const pts = [];
      for (let a = 11; a < 21; a++) { const s = vs.filter(v => v[0] * side >= a && v[0] * side < a + 1); if (s.length) pts.push([a + 0.5, Math.max(...s.map(v => v[1]))]); }
      const mx = pts.reduce((n, p) => n + p[0], 0) / pts.length, my = pts.reduce((n, p) => n + p[1], 0) / pts.length;
      const b = pts.reduce((n, p) => n + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((n, p) => n + (p[0] - mx) ** 2, 0);
      return -Math.atan(b) * 180 / Math.PI;
    });
  }, ids.front);
  angles.forEach(a => assert.ok(a >= 14 && a <= 24, 'shoulder angles ' + angles));
  await pg.ctx.close();
});

test('sleeves in a soft A-pose', async () => {
  const { pg, ids } = await worn();
  for (const arm of ['left', 'right']) {
    const r = await pg.evaluate(([a, sid]) => {
      const L = asm.armLine(a), V = x => new T3.Vector3(...x), u = V(L.underarm), e = V(L.elbow), c = V(L.cuff);
      const d = c.clone().sub(u), deg = x => x * 180 / Math.PI;
      const vs = drawn(sid), low = Math.min(...vs.map(v => v[1])), cuff = vs.filter(v => v[1] < low + 3), m = [0, 1, 2].map(k => cuff.reduce((n, v) => n + v[k], 0) / cuff.length);
      return { out: deg(Math.atan2(d.x, -d.y)), bend: deg(e.clone().sub(u).angleTo(c.clone().sub(e))), off: c.distanceTo(V(m)) };
    }, [arm, ids[arm]]);
    const out = arm === 'right' ? -r.out : r.out;   // the wearer's right arm goes to -x
    assert.ok(out >= 27 && out <= 40, `${arm} sleeve angle ${out}`);
    assert.ok(r.bend >= 5 && r.bend <= 22, `${arm} elbow bend ${r.bend}`);
    assert.ok(r.off <= 8, `${arm} cuff is ${r.off} cm from the arm line`);
  }
  await pg.ctx.close();
});

test('armholes are open', async () => {
  const { pg, ids } = await worn();
  const r = await pg.evaluate(([f, b]) => {
    const F = drawn(f), B = drawn(b), hem = Math.min(...F.map(v => v[1])), top = Math.max(...F.map(v => v[1]));
    // the underarm, from the sleeve's arm line; 40 % of the way from there to the shoulder
    const under = asm.armLine('left').underarm[1], y = under + 0.4 * (top - under);
    return [-1, 1].map(side => {
      const edge = vs => { const s = vs.filter(v => Math.abs(v[1] - y) < 1.5 && v[0] * side > 0), w = Math.max(...s.map(v => v[0] * side)); const near = s.filter(v => v[0] * side > w - 3); return { w, z: near.map(v => v[2]) }; };
      const fe = edge(F), be = edge(B);
      return Math.max(...fe.z) - Math.min(...be.z);
    });
  }, [ids.front, ids.back]);
  r.forEach(d => assert.ok(d >= 6, 'armhole opening ' + r));
  await pg.ctx.close();
});

test('you can see the inside of the back neck', async () => {
  const { pg, ids } = await worn();
  const r = await pg.evaluate(([f, b]) => [f, b].map(pid => {
    // the neck's edge: the highest drawn point of the piece in the middle 1 cm
    const s = drawn(pid).filter(v => Math.abs(v[0]) < 0.6), top = s.reduce((a, v) => v[1] > a[1] ? v : a);
    return { y: top[1], z: top[2] };
  }), [ids.front, ids.back]);
  assert.ok(r[0].y <= r[1].y - 4, `front neck ${r[0].y} vs back neck ${r[1].y}`);
  assert.ok(r[1].z < -1.5, 'back neck z ' + r[1].z);
  await pg.ctx.close();
});

test('ribbing pulls in', async () => {
  const { pg, ids } = await worn();
  const r = await pg.evaluate(f => {
    const vs = drawn(f), hem = Math.min(...vs.map(v => v[1]));
    const width = (a, b) => { const s = vs.filter(v => v[1] >= hem + a && v[1] <= hem + b).map(v => v[0]); return Math.max(...s) - Math.min(...s); };
    return { hem: width(0, 1), up: width(7.5, 8.5) };
  }, ids.front);
  assert.ok(r.hem <= 0.97 * r.up, JSON.stringify(r));
  await pg.ctx.close();
});

test('rounded chest, no mannequin', async () => {
  const { pg, ids } = await worn();
  const r = await pg.evaluate(([f, b]) => {
    const all = drawn(f).concat(drawn(b)), under = asm.armLine('left').underarm[1];
    const z = all.filter(v => Math.abs(v[1] - under) < 2).map(v => v[2]);
    const names = []; asm.group.children.forEach(c => names.push(c.name));
    return { depth: Math.max(...z) - Math.min(...z), names };
  }, [ids.front, ids.back]);
  assert.ok(r.depth >= 14, 'chest depth ' + r.depth);
  assert.ok(r.names.every(n => /^(piece-|trim$)/.test(n)), r.names.join());
  assert.ok(r.names.filter(n => n === 'trim').length === 6, 'neck, hem, two cuffs and two armhole seams: ' + r.names);
  await pg.ctx.close();
});

test('sleeves stay outside the body', async () => {
  const { pg, ids } = await worn();
  const worst = await pg.evaluate(([f, b, rs, ls]) => {
    const body = drawn(f).concat(drawn(b)), under = asm.armLine('left').underarm[1], hem = Math.min(...body.map(v => v[1]));
    const half = new Map(); body.forEach(v => { const k = Math.round(v[1]); half.set(k, Math.max(half.get(k) || 0, Math.abs(v[0]))); });
    let worst = 0;
    drawn(rs).concat(drawn(ls)).forEach(v => { const k = Math.round(v[1]); if (v[1] < under - 1 && v[1] > hem && half.has(k)) worst = Math.max(worst, half.get(k) - Math.abs(v[0])); });
    return worst;
  }, [ids.front, ids.back, ids.right, ids.left]);
  assert.ok(worst <= 1, `a sleeve is ${worst} cm inside the body`);
  await pg.ctx.close();
});

test('trim is light', async () => {
  for (const quality of ['full', 'phone']) {
    const { pg } = await worn({ quality });
    const r = await pg.evaluate(() => {
      let tris = 0, meshes = 0;
      asm.group.traverse(m => { if (!m.isMesh) return; const n = m.castShadow ? 2 : 1; meshes += n; tris += n * m.geometry.index.count / 3; });
      return { tris, meshes, gaps: asm.seamKeys.map(k => asm.seamGap(k)) };
    });
    assert.ok(r.tris <= 340000 && r.meshes <= 40, `${quality}: ${JSON.stringify(r)}`);
    assert.ok(r.gaps.every(g => g <= 0.3), `${quality} gaps ${r.gaps}`);
    await pg.ctx.close();
  }
});

// written patterns often leave the back neck straight and cut the front deep: the shape must not rely on the preset's outline
test('an imported sweater keeps an open neck', async () => {
  for (const file of ['crew', 'vneck-uk-inches']) {
    const pg = await app();
    await pg.click('#importPatternBtn');
    await pg.fill('#importText', fs.readFileSync(`${__dirname}/fixtures/patterns/${file}.txt`, 'utf8'));
    await pg.click('#importMake'); await pg.waitForTimeout(300);
    await build(pg); await pg.evaluate(DRAWN);
    const front = await id(pg, 'front'), back = await id(pg, 'back');
    const r = await pg.evaluate(([f, b]) => {
      asm.setT(1);
      const F = drawn(f), B = drawn(b), top = Math.max(...F.concat(B).map(v => v[1]));
      // how wide the hole is just under the shoulders, and how far down the front opens
      const gap = 2 * Math.min(...F.filter(v => v[1] < top - 2 && v[1] > top - 4 && v[2] > 0).map(v => Math.abs(v[0])));
      const mid = vs => Math.max(...vs.filter(v => Math.abs(v[0]) < 0.6).map(v => v[1]));
      return { gap, dip: mid(B) - mid(F), gaps: asm.seamKeys.map(k => asm.seamGap(k)), keys: asm.seamKeys.length };
    }, [front, back]);
    assert.equal(r.keys, 8, file);
    assert.ok(r.gaps.every(g => g <= 0.3), `${file} seam gaps ${r.gaps}`);
    assert.ok(r.gap >= 8, `${file} neck opening is ${r.gap} cm wide`);
    assert.ok(r.dip >= 4, `${file} front neck is ${r.dip} cm below the back`);
    assert.deepEqual(pg.errors, []);
    await pg.ctx.close();
  }
});

// ---- round 4: the relaxed sweater
// the sweater as it was saved before round 4: 84-stitch sleeves, pieces with no rib
const OLD_SWEATER = `(() => {
  const old = () => grid(84, 150).shape((x, y) => { let half = y < 20 ? 22 : Math.min(42, 22 + Math.floor((y - 20) / 5) + 1);
    if(y >= 112){ const t = (y - 112) / 37; half = 7 + 35 * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, t)), 0.75); }
    return Math.abs(x + 0.5 - 42) <= half; });
  const p = boardFrom('Old sweater', [{name:'Back', kind:'back', g:bodyPiece(true)}, {name:'Front', kind:'front', g:bodyPiece(false)},
    {name:'Left sleeve', kind:'sleeve', arm:'left', g:old()}, {name:'Right sleeve', kind:'sleeve', arm:'right', g:old()}], null);
  p.pieces.forEach(r => { delete r.rib; }); p.cells = p.cells.map(c => c === NS ? NS : '#2E8B57'); forgetIslands(p); openPattern(p); save();
  return p.id;
})()`;
// the way round each row of a sleeve, from the cuff to a little above where the cap starts: [{h, girth}]
const SLEEVE_ROWS = `window.sleeveRows = id => {
  const rec = cur.pieces.find(r => r.id === id), v = pieceView(cur, rec), vs = verts(id), mesh = asm.pieces.find(q => q.id === id).mesh, uv = [];
  mesh.traverse(m => { if (m.isMesh && m.userData.face === 'front') { const a = m.geometry.attributes.uv; for (let i = 0; i < a.count; i++) uv.push([a.getX(i), a.getY(i)]); } });
  const jU = pieceEdges(v, 'sleeve').cap[0].r + 1, rows = new Map();
  uv.forEach(([u, t], i) => { const q = Math.round(u * v.cols), j = Math.round((1 - t) * v.rows); (rows.get(j) || rows.set(j, new Map()).get(j)).set(q, vs[i]); });
  const len = (v.rows - jU) * 10 / cur.grows, H0 = len - 9 * len / 40, out = [];
  [...rows.keys()].sort((a, b) => b - a).forEach(j => {
    const h = (v.rows - j) * 10 / cur.grows; if (h > H0 + 2 || j <= 0 || j >= v.rows) return;
    const live = q => [j - 1, j].every(r => v.cells[r * v.cols + q] !== NS), cols = [...Array(v.cols).keys()].filter(live);
    const pts = [...rows.get(j)].filter(([q]) => q >= cols[0] && q <= cols[cols.length - 1] + 1).sort((a, b) => a[0] - b[0]).map(e => e[1]);
    let girth = 0; for (let i = 1; i < pts.length; i++) girth += Math.hypot(...pts[i].map((x, c) => x - pts[i - 1][c]));
    out.push({ h, girth });
  });
  return out;
}`;
const biggestStep = rows => rows.reduce((m, r, i) => i ? Math.max(m, Math.abs(r.girth - rows[i - 1].girth)) : 0, 0);

for (const [name, make] of [['new', sweater], ['old 84-stitch', async pg => { await pg.evaluate(OLD_SWEATER); }]]) {
  test(`no step in the ${name} sleeve's girth at the cap`, async () => {
    const pg = await app(); await make(pg); await build(pg); await pg.evaluate(SLEEVE_ROWS); await pg.evaluate(() => asm.setT(1));
    for (const arm of ['left', 'right']) {
      const rows = await pg.evaluate(s => sleeveRows(s), await id(pg, 'sleeve', arm));
      assert.ok(rows.length > 40, 'rows measured ' + rows.length);
      // the chart itself widens two stitches (1 cm) at a time, and a fold lies across some rows
      assert.ok(biggestStep(rows) <= 1.5, `${arm}: ${biggestStep(rows).toFixed(2)} cm between neighbouring rows`);
    }
    const gaps = await pg.evaluate(() => asm.seamKeys.map(k => asm.seamGap(k)));
    assert.ok(gaps.length === 8 && gaps.every(g => g <= 0.3), `seam gaps ${gaps}`);
    await pg.ctx.close();
  });
}

test('the preset sweater has a 72-stitch upper arm and marks its rib', async () => {
  const pg = await app(); await sweater(pg);
  const r = await pg.evaluate(() => cur.pieces.map(rec => { const v = pieceView(cur, rec); return { kind: rec.kind, cols: v.cols, rib: rec.rib }; }));
  r.forEach(p => assert.equal(p.rib, 15, p.kind + ' rib rows (5.5 cm)'));
  assert.deepEqual(r.filter(p => p.kind === 'sleeve').map(p => p.cols), [72, 72]);
  for (const card of ['Plain front', 'Back', 'Sleeve']) {
    await preset(pg, 'Sweater', card);
    assert.equal(await pg.evaluate(() => cur.pieces[0].rib), 15, card);
  }
  await preset(pg, 'Scarf', 'Simple scarf');
  assert.equal(await pg.evaluate(() => cur.pieces[0].rib), undefined);
  await pg.ctx.close();
});

test('an old saved sweater opens with its own stitches and no rib', async () => {
  const pg = await app();
  const pid = await pg.evaluate(OLD_SWEATER);
  const snap = () => pg.evaluate(() => JSON.stringify([cur.cols, cur.rows, cur.cells, cur.pieces.map(r => [r.kind, r.box, r.rib ?? null])]));
  const was = await snap();
  await pg.waitForTimeout(800);   // the save is delayed
  await pg.reload(); await pg.waitForTimeout(500);
  await pg.evaluate(i => { hideHome(); openPattern(store.patterns.find(p => p.id === i)); }, pid);
  assert.equal(await snap(), was);
  await build(pg);
  assert.ok(await pg.evaluate(() => asm.seamKeys.every(k => asm.seamGap(k) <= 0.3)));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('rib pulls the hem and cuffs in; without it they stay easy', async () => {
  const measure = async strip => {
    const pg = await app(); await sweater(pg);
    if (strip) await pg.evaluate(() => { cur.pieces.forEach(r => { delete r.rib; }); });
    await build(pg); await pg.evaluate(DRAWN); await pg.evaluate(SLEEVE_ROWS); await pg.evaluate(() => asm.setT(1));
    const hem = await pg.evaluate(f => {
      const vs = drawn(f), low = Math.min(...vs.map(v => v[1]));
      const width = (a, b) => { const s = vs.filter(v => v[1] >= low + a && v[1] <= low + b).map(v => v[0]); return Math.max(...s) - Math.min(...s); };
      return { hem: width(0, 1), up: width(6, 7) };
    }, await id(pg, 'front'));
    const rows = await pg.evaluate(s => sleeveRows(s), await id(pg, 'sleeve', 'left'));
    const girth = h => rows.reduce((a, r) => Math.abs(r.h - h) < Math.abs(a.h - h) ? r : a).girth;
    await pg.ctx.close();
    return { ...hem, cuff: girth(2), above: girth(8) };
  };
  const rib = await measure(false), plain = await measure(true);
  assert.ok(rib.hem <= 0.92 * rib.up && rib.hem < plain.hem - 2, `hem ${JSON.stringify({ rib, plain })}`);
  assert.ok(rib.cuff <= 0.85 * rib.above && rib.cuff < plain.cuff - 1.5, `cuff ${JSON.stringify({ rib, plain })}`);
});

test('the armhole scoops in between underarm and shoulder', async () => {
  const { pg, ids } = await worn();
  const r = await pg.evaluate(f => {
    const vs = drawn(f), top = Math.max(...vs.map(v => v[1])), under = asm.armLine('left').underarm[1];
    const edge = t => Math.max(...vs.filter(v => Math.abs(v[1] - (under + t * (top - under))) < 0.8).map(v => Math.abs(v[0])));
    return { mid: edge(0.45), high: edge(0.8) };
  }, ids.front);
  assert.ok(r.mid <= r.high - 0.8, JSON.stringify(r));
  await pg.ctx.close();
});

test('a thin cord marks each armhole seam', async () => {
  const { pg } = await worn();
  assert.equal(await pg.evaluate(() => asm.group.children.filter(c => c.name === 'trim').length), 6, 'neck, hem, two cuffs and two armholes');
  await pg.ctx.close();
});

test('a sleeve with a flat top (no cap) still joins the body', async () => {
  const pg = await app();
  await pg.evaluate(() => {
    const flat = () => grid(72, 110).shape((x, y) => Math.abs(x + 0.5 - 36) <= Math.min(36, 22 + Math.floor(y / 6)));
    openPattern(boardFrom('Flat sleeves', [{name:'Back', kind:'back', g:bodyPiece(true)}, {name:'Front', kind:'front', g:bodyPiece(false)},
      {name:'Left sleeve', kind:'sleeve', arm:'left', g:flat()}, {name:'Right sleeve', kind:'sleeve', arm:'right', g:flat()}], null));
  });
  await build(pg);
  const r = await pg.evaluate(() => { asm.setT(1); return { keys: asm.seamKeys, gaps: asm.seamKeys.map(k => asm.seamGap(k)), arms: [!!asm.armLine('left'), !!asm.armLine('right')] }; });
  assert.deepEqual(r.keys, KEYS);
  assert.ok(r.gaps.every(g => g <= 0.3), `gaps ${r.gaps}`);
  assert.deepEqual(r.arms, [true, true]);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('rib changes neither the board picture nor the PNG export', async () => {
  const pg = await app(); await sweater(pg);
  const r = await pg.evaluate(() => { const a = draw(true).toDataURL(); cur.pieces.forEach(r => { delete r.rib; }); return a === draw(true).toDataURL(); });
  assert.ok(r);
  await pg.ctx.close();
});
