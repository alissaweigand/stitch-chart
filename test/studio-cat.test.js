// The cat on the right bookcase.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, stripes, openEnd, onScreen, box, inFrame } = require('./studio-helpers');

const BIG = { width: 1440, height: 900 };
let server, pg;
before(async () => {
  server = await startServer();
  pg = await studioPage({ viewport: BIG });
  await stripes(pg); await openEnd(pg);
});
after(async () => { await closeBrowser(); await server.close(); });

const plan = () => pg.evaluate(() => studioPlan(studio.layout));

// the books' boxes, to check nothing on a shelf runs through them
const booksHit = name => pg.evaluate(name => {
  const T = studio.THREE; studio.scene.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(studio.scene.getObjectByName(name), true), m = new T.Matrix4();
  let books = 0, hits = 0;
  studio.scene.getObjectByName('backShelvesRight').traverse(o => {
    if (!o.isInstancedMesh) return;
    o.geometry.computeBoundingBox();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); books++; if (o.geometry.boundingBox.clone().applyMatrix4(m).intersectsBox(b)) hits++; }
  });
  return { books, hits };
}, name);

test('cat: on the right bookcase, between two posts, through no book, in view and clear of the sweater', async () => {
  const p = await plan(), b = await box(pg, 'cat'), s = await onScreen(pg, 'cat', 300);
  const [x0, x1] = await pg.evaluate(p => roomBays(p.inner, p.wallHalf)[0], p);
  assert.ok(b.x0 >= x0 && b.x1 <= x1 && b.z0 >= p.zBack && b.z1 <= p.zBack + 34, `cat at ${JSON.stringify(b)}, posts ${x0} ${x1}`);
  const shelf = await pg.evaluate(() => roomShelfY(4));
  assert.ok(Math.abs(b.y0 - shelf) < 1, `cat floats or sinks: ${b.y0} on a shelf at ${shelf}`);
  const r = await booksHit('cat');
  assert.ok(r.books > 50, 'the book boxes were found');
  assert.equal(r.hits, 0, 'no book runs through the cat');
  assert.ok(inFrame(s), `cat on screen ${JSON.stringify(s)}`);
  assert.ok(s.seen > 0.3, `only ${s.seen} of the cat shows`);
  const garment = await pg.evaluate(() => {
    const T = studio.THREE, b = new T.Box3().setFromObject(studio.assembly.group, true), v = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) v.push(new T.Vector3(x, y, z).project(studio.camera));
    return { x1: Math.max(...v.map(p => p.x)), y1: Math.max(...v.map(p => p.y)) };
  });
  assert.ok(s.x0 > garment.x1 || s.y0 > garment.y1, 'the sweater is not in front of the cat');
});

test('cat: asleep in a mustard scarf and a teal blanket, a mostly cream coat with dark patches', async () => {
  // what colour the painted sheet gives each corner of the cat
  const c = await pg.evaluate(() => {
    const mesh = studio.scene.getObjectByName('cat').children[0], map = mesh.material.map, uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position;
    const w = map.image.width, h = map.image.height, data = map.image.getContext('2d').getImageData(0, 0, w, h).data;
    const n = { mustard: 0, teal: 0, cream: 0, dark: 0, scarfFront: 0, all: uv.count };
    for (let i = 0; i < uv.count; i++) {
      const k = (Math.min(h - 1, (1 - uv.getY(i)) * h | 0) * w + Math.min(w - 1, uv.getX(i) * w | 0)) * 4;
      const [r, g, b] = data.slice(k, k + 3);
      if (r > 130 && g > 80 && g < r * 0.86 && b < g * 0.5) { n.mustard++; if (pos.getZ(i) > 8) n.scarfFront++; }
      if (g > r * 1.4 && b > r * 1.3) n.teal++;
      if (r > 190 && g > 180 && b > 165) n.cream++;
      if (r < 110 && g < 100 && b < 105) n.dark++;
    }
    return n;
  });
  assert.ok(c.mustard > 150, `scarf: ${JSON.stringify(c)}`);
  assert.ok(c.scarfFront > 20, `the scarf shows at the front: ${JSON.stringify(c)}`);
  assert.ok(c.teal > 50, `blanket: ${JSON.stringify(c)}`);
  assert.ok(c.cream > c.dark && c.dark > 100, `coat: ${JSON.stringify(c)}`);
});

test('cat: one mesh, within its triangle budget on a computer and a phone', async () => {
  const r = await pg.evaluate(() => [false, true].map(phone => {
    const g = extrasCat(studio.THREE, studioPlan(studio.layout), phone, []);
    let meshes = 0, tris = 0;
    g.traverse(o => { if (!o.isMesh) return; meshes++; tris += o.geometry.index.count / 3; o.geometry.dispose(); disposeMaterial(o.material); });
    return { meshes, tris };
  }));
  r.forEach(x => assert.equal(x.meshes, 1));
  assert.ok(r[0].tris <= 6000, `computer: ${r[0].tris}`);
  assert.ok(r[1].tris <= 2500, `phone: ${r[1].tris}`);
});

test('cat: a rebuilt room reuses the painted sheets and shapes, on new objects for the graphics card', async () => {
  const r = await pg.evaluate(() => {
    const make = () => extrasCat(studio.THREE, studioPlan(studio.layout), false, []).children[0];
    const a = make(), b = make(), pa = a.geometry.attributes.position, pb = b.geometry.attributes.position;
    const out = { sheet: a.material.map.image === b.material.map.image, pile: a.material.bumpMap.image === b.material.bumpMap.image,
      fresh: a.geometry !== b.geometry && a.material.map !== b.material.map,
      same: pa.count === pb.count && pa.array.every((v, i) => v === pb.array[i]) };
    for (const m of [a, b]) { m.geometry.dispose(); disposeMaterial(m.material); }
    return out;
  });
  assert.deepEqual(r, { sheet: true, pile: true, fresh: true, same: true });
});
