// The two blue armchairs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, stripes, openEnd, onScreen, box, overlap } = require('./studio-helpers');

const BIG = { width: 1440, height: 900 };
let server, pg;
before(async () => {
  server = await startServer();
  pg = await studioPage({ viewport: BIG });
  await stripes(pg); await openEnd(pg);
});
after(async () => { await closeBrowser(); await server.close(); });

const plan = () => pg.evaluate(() => studioPlan(studio.layout));

test('armchairs: one in each back corner, clear of the furniture, at least half in view', async () => {
  for (const [name, side] of [['armchair-left', -1], ['armchair-right', 1]]) {
    const b = await box(pg, name), s = await onScreen(pg, name, 400);
    assert.ok((b.x0 + b.x1) / 2 * side > 0 && b.z0 < (await plan()).zBack + 60, `${name} in its corner`);
    assert.ok(Math.abs(b.y0 - (await pg.evaluate(() => ROOM_FLOOR_Y))) < 0.6, `${name} stands on the floor`);
    for (const other of ['table', 'desk', 'backShelvesLeft', 'backShelvesRight']) assert.ok(!overlap(b, await box(pg, other)), `${name} runs into ${other}`);
    assert.ok(s.seen >= 0.5, `${name}: ${s.seen} in view`);
  }
});

test('armchairs: buildArmchair makes one chair on its own: velvet, wood and a soft shadow, standing on the floor', async () => {
  const r = await pg.evaluate(() => [false, true].map(phone => {
    const g = buildArmchair(studio.THREE, { phone }), b = new studio.THREE.Box3().setFromObject(g, true);
    return { meshes: g.children.map(m => m.name), x: g.position.x, scale: g.scale.x, w: b.max.x - b.min.x, floor: b.min.y };
  }));
  for (const c of r) {
    assert.deepEqual([c.meshes, c.x, c.scale], [['velvet', 'wood', 'contact'], 0, 1]);
    assert.ok(c.w > 55 && c.w < 90 && Math.abs(c.floor) < 0.6, JSON.stringify(c));
  }
});

// Every solid part of one chair: joined up by shared points, with its volume and whether it has an open edge.
const parts = phone => pg.evaluate(phone => {
  const g = buildArmchair(studio.THREE, { phone }), out = { nan: 0, solids: [], triangles: 0 };
  for (const name of ['velvet', 'wood']) {
    const p = g.getObjectByName(name).geometry.toNonIndexed().attributes.position, ids = new Map(), up = [], P = [], tris = [];
    const find = i => up[i] === i ? i : (up[i] = find(up[i]));
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)];
      if (v.some(Number.isNaN)) out.nan++;
      const k = v.map(c => Math.round(c * 200)).join();
      if (!ids.has(k)) { ids.set(k, P.length); up.push(P.length); P.push(v); }
      tris.push(ids.get(k));
    }
    out.triangles += tris.length / 3;
    for (let i = 0; i < tris.length; i += 3) for (let k = 1; k < 3; k++) up[find(tris[i + k])] = find(tris[i]);
    const by = new Map();
    for (let i = 0; i < tris.length; i += 3) {
      const t = tris.slice(i, i + 3), id = find(t[0]);
      const s = by.get(id) || by.set(id, { volume: 0, edges: new Map() }).get(id);
      const [a, b, c] = t.map(j => P[j]);
      s.volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (let k = 0; k < 3; k++) { const x = t[k], y = t[(k + 1) % 3]; if (x === y) continue; const e = x < y ? x + '-' + y : y + '-' + x; s.edges.set(e, (s.edges.get(e) || 0) + 1); }
    }
    for (const s of by.values()) out.solids.push({ name, volume: s.volume, open: [...s.edges.values()].some(n => n === 1) });
  }
  return out;
}, phone);

test('armchairs: each part faces outward and has no broken points', async () => {
  for (const phone of [false, true]) {
    const r = await parts(phone), closed = r.solids.filter(s => !s.open);
    assert.equal(r.nan, 0);
    assert.ok(closed.length >= 8, `only ${closed.length} closed parts`);
    // every cushion, panel and loop of piping is sewn shut, with no slit to see through
    assert.equal(r.solids.filter(s => s.open && s.name === 'velvet').length, 0, `${phone ? 'phone' : 'full'}: upholstery with a gap in it`);
    for (const s of closed) assert.ok(s.volume > 0, `${phone ? 'phone' : 'full'}: an inside-out ${s.name} part, ${s.volume}`);
  }
});

test('armchairs: both chairs together stay within 17k triangles on a computer and 9k on a phone', async () => {
  for (const [phone, limit] of [[false, 17000], [true, 9000]]) {
    const n = 2 * ((await parts(phone)).triangles + 2);   // plus the shadow's two
    assert.ok(n <= limit, `${phone ? 'phone' : 'full'}: ${n}`);
  }
});

test('armchairs: the piping, which draws every outline, bends smoothly with no sharp corners', async () => {
  for (const [phone, limit] of [[false, 30], [true, 45]]) {
    const r = await pg.evaluate(phone => {
      const lines = buildArmchair(studio.THREE, { phone }).userData.piping;
      const V = p => new studio.THREE.Vector3(...p);
      return { n: lines.length, worst: Math.max(...lines.map(({ points, closed }) => {
        const d = points.slice(1).map((p, i) => V(p).sub(V(points[i])));
        if (closed) d.push(V(points[0]).sub(V(points[points.length - 1])), d[0]);
        return Math.max(...d.slice(1).map((v, i) => v.angleTo(d[i]) * 180 / Math.PI));
      })) };
    }, phone);
    assert.ok(r.n >= 8, `${r.n} lines of piping`);
    assert.ok(r.worst <= limit, `${phone ? 'phone' : 'full'}: a ${r.worst.toFixed(0)} degree corner`);
  }
});

test('armchairs: deep blue velvet, the pair sharing one set of shapes', async () => {
  const r = await pg.evaluate(() => {
    const at = n => studio.scene.getObjectByName(n), mean = [0, 0, 0];
    const col = at('armchair-left').getObjectByName('velvet').geometry.attributes.color;
    for (let i = 0; i < col.count; i++) [col.getX(i), col.getY(i), col.getZ(i)].forEach((v, k) => { mean[k] += v / col.count; });
    return { mean, shared: ['velvet', 'wood'].every(n => at('armchair-left').getObjectByName(n).geometry === at('armchair-right').getObjectByName(n).geometry) };
  });
  assert.ok(r.mean[2] > 2.5 * r.mean[0] && r.mean[2] < 0.35, JSON.stringify(r.mean));   // linear colour values
  assert.ok(r.shared);
});

test('armchairs: a second chair reuses the baked shapes and drawn fabric, on new objects for the graphics card', async () => {
  const r = await pg.evaluate(() => {
    const [a, b] = [0, 1].map(() => buildArmchair(studio.THREE, { leg: 42 }));
    const part = (g, n) => g.getObjectByName(n), out = {};
    for (const n of ['velvet', 'wood']) {
      const x = part(a, n), y = part(b, n);
      out[n] = x.material.map.image === y.material.map.image && x.geometry !== y.geometry &&
        ['position', 'color', 'uv'].every(k => x.geometry.attributes[k].array.every((v, i) => v === y.geometry.attributes[k].array[i]));
    }
    out.contact = part(a, 'contact').material.map.image === part(b, 'contact').material.map.image;
    for (const g of [a, b]) g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); disposeMaterial(o.material); } });
    return out;
  });
  assert.deepEqual(r, { velvet: true, wood: true, contact: true });
});
