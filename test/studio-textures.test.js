// The studio's picture files (mahogany): loading, freeing, and which devices get the lighter settings.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, closeBrowser } = require('./helpers');
const { studioPage, openEnd, DESK, PHONE } = require('./studio-helpers');

const SIDEWAYS = { width: 844, height: 390 };
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const load = (pg, quality) => pg.evaluate(async q => {
  const T = await loadThree(), tex = await loadStudioTextures(T, q);
  const read = t => t && { w: t.image.width, h: t.image.height, srgb: t.colorSpace === T.SRGBColorSpace, linear: t.colorSpace === T.NoColorSpace,
    repeats: t.wrapS === T.RepeatWrapping && t.wrapT === T.RepeatWrapping };
  return { mahogany: read(tex.mahogany), mahoganyNormal: read(tex.mahoganyNormal) };
}, quality);

test('textures: the mahogany loads, colour in sRGB, the normal map not', async () => {
  const pg = await studioPage({ viewport: DESK });
  const r = await load(pg, 'full');
  assert.deepEqual(r.mahogany, { w: 1024, h: 1024, srgb: true, linear: false, repeats: true });
  assert.deepEqual(r.mahoganyNormal, { w: 512, h: 512, srgb: false, linear: true, repeats: true });
  await pg.evaluate(() => dropStudioTextures());
  const small = await load(pg, 'phone');
  assert.equal(small.mahogany.w, 512, 'a phone gets a smaller colour picture');
  assert.equal(small.mahoganyNormal.w, 512);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('textures: a missing picture is no error, and 3D still opens', async () => {
  const pg = await studioPage({ viewport: DESK });
  await pg.ctx.route('**/wood/**', r => r.abort());
  assert.deepEqual(await load(pg, 'full'), { mahogany: null, mahoganyNormal: null });
  await openEnd(pg);
  assert.deepEqual(pg.errors, []);
  await pg.unroute('**/wood/**');
  await pg.ctx.unroute('**/wood/**');
  assert.ok((await load(pg, 'full')).mahogany, 'tried again once the picture can be reached');
  await pg.ctx.close();
});

test('textures: a download that hangs gives up, and the picture that did arrive is kept', async () => {
  const pg = await studioPage({ viewport: DESK });
  await pg.evaluate(() => { localStorage['stitchchart:warm'] = 'off'; studioWarmDrop(); dropStudioTextures(); });
  await pg.ctx.route('**/wood/mahogany-color.jpg', () => {});   // never answered
  const r = await pg.evaluate(async () => {
    const T = await loadThree(), t0 = performance.now(), first = await loadStudioTextures(T, 'full');
    window.kept = first.mahoganyNormal;
    return { ms: performance.now() - t0, colour: first.mahogany, normal: !!first.mahoganyNormal };
  });
  assert.equal(r.colour, null);
  assert.ok(r.normal && r.ms < 9000, JSON.stringify(r));
  await pg.ctx.unroute('**/wood/mahogany-color.jpg');
  assert.ok(await pg.evaluate(async () => (await loadStudioTextures(await loadThree(), 'full')).mahoganyNormal === kept), 'not loaded twice, which would leak the first');
  await pg.ctx.close();
});

test('textures: pictures that arrive after 3D was torn down are freed', async () => {
  const pg = await studioPage({ viewport: DESK });
  const freed = await pg.evaluate(async () => {
    localStorage['stitchchart:warm'] = 'off'; studioWarmDrop(); dropStudioTextures();
    const T = await loadThree(); let n = 0;
    const dispose = T.Texture.prototype.dispose;
    T.Texture.prototype.dispose = function(){ n++; dispose.call(this); };
    const p = loadStudioTextures(T, 'full'); dropStudioTextures(); await p;
    T.Texture.prototype.dispose = dispose;
    return n;
  });
  assert.equal(freed, 2);
  await pg.ctx.close();
});

test('textures: loaded before the room is built, and freed with it over three reopens', async () => {
  const pg = await studioPage({ viewport: DESK });
  const counts = [];
  for (let i = 0; i < 3; i++) {
    await openEnd(pg);
    const freed = await pg.evaluate(() => {
      const list = Object.values(studioTextures).filter(Boolean), seen = { n: list.length, freed: 0 };
      for (const t of list) { studio.renderer.initTexture(t); t.addEventListener('dispose', () => seen.freed++); }
      window.seen = seen;
      return seen.n;
    });
    assert.equal(freed, 2, 'both pictures were there when the room was built');
    await pg.evaluate(async () => { await closeStudio(); studioWarmDrop(); });
    await pg.waitForTimeout(200);
    counts.push(await pg.evaluate(() => ({ freed: seen.freed, textures: studio.renderer.info.memory.textures, left: Object.keys(studioTextures).length })));
  }
  assert.deepEqual(counts.map(c => [c.freed, c.left]), [[2, 0], [2, 0], [2, 0]]);
  assert.equal(counts[2].textures, counts[0].textures, JSON.stringify(counts));
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('textures: disposeMaterial frees every map, but not the shared reflection', async () => {
  const pg = await studioPage({ viewport: DESK });
  const freed = await pg.evaluate(async () => {
    const T = await loadThree(), out = [];
    const tex = name => { const t = new T.Texture(); t.addEventListener('dispose', () => out.push(name)); return t; };
    const m = new T.MeshStandardMaterial({ map: tex('map'), normalMap: tex('normal'), roughnessMap: tex('rough'), bumpMap: tex('bump'), emissiveMap: tex('emissive'), envMap: tex('env') });
    m.addEventListener('dispose', () => out.push('material'));
    disposeMaterial(m);
    return out.sort();
  });
  assert.deepEqual(freed, ['bump', 'emissive', 'map', 'material', 'normal', 'rough']);
  await pg.ctx.close();
});

test('quality: a phone held either way gets phone quality, a computer full', async () => {
  for (const [viewport, want] of [[PHONE, 'phone'], [SIDEWAYS, 'phone'], [DESK, 'full']]) {
    const pg = await studioPage({ viewport });
    await openEnd(pg);
    assert.equal(await pg.evaluate(() => studio.quality), want, JSON.stringify(viewport));
    await pg.ctx.close();
  }
});
