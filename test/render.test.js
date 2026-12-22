// How stitches look: multicolour yarns speckle inside each stitch, High contrast shows the design colours,
// and black-and-white fill paints with the darkest and lightest of your colours.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, openSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const SRC = ['#C8102E', '#F2C14E', '#2F5FB3'];
// colours inside stitch (q, r): every pixel, as hex
const cellPixels = (pg, q, r) => pg.evaluate(([q, r]) => {
  $('stage').scrollTo(0, 0); draw();   // the board opens centred: bring its top-left stitches into view
  const m = M(), dpr = devicePixelRatio, b = $('cvWrap').getBoundingClientRect(), c = cv.getBoundingClientRect();   // the canvas covers the whole mat
  const x0 = Math.ceil((b.x - c.x + m.l + q * cellW(cur)) * dpr) + 1, y0 = Math.ceil((b.y - c.y + m.t + r * cellH(cur)) * dpr) + 1;
  const w = Math.floor(cellW(cur) * dpr) - 2, h = Math.floor(cellH(cur) * dpr) - 2;
  const d = document.getElementById('cv').getContext('2d').getImageData(x0, y0, w, h).data, out = [];
  for(let i = 0; i < d.length; i += 4) out.push('#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase());
  return out;
}, [q, r]);
const near = (a, b) => { const x = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), y = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 25; };

async function multiYarnPattern(pg) {
  await openFiles(pg); await pg.click('#newPatBtn');
  await pg.evaluate(src => {
    cur.zoom = 16;
    const y = addYarn({ id: 'ymix', name: 'Rainbow', colours: [{ hex: src[0], share: 0.4 }, { hex: src[1], share: 0.3 }, { hex: src[2], share: 0.3 }] });
    cur.cells[0] = yarnToken(y.id); draw();
  }, SRC);
}

test('multicolour-cell-has-speckle', async () => {
  const pg = await openApp(); await multiYarnPattern(pg);
  const px = await cellPixels(pg, 0, 0);
  const found = SRC.filter(s => px.some(p => near(p, s)));
  assert.deepEqual(found, SRC);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('speckle-is-stable', async () => {
  const pg = await openApp(); await multiYarnPattern(pg);
  const a = await cellPixels(pg, 0, 0);
  await pg.evaluate(() => { draw(); draw(); });
  assert.deepEqual(await cellPixels(pg, 0, 0), a);
  await pg.ctx.close();
});

test('contrast-shows-design', async () => {
  const pg = await openApp(); await openFiles(pg); await pg.click('#newPatBtn');
  await pg.evaluate(() => {
    cur.palette[0] = '#000000'; cur.cells = cur.cells.map((c, i) => i < 3 ? '#000000' : c);
    const y = addYarn({ name: 'Navy', colours: [{ hex: '#2B3A6B', share: 1 }] }); linkSwatch(cur, 0, y.id); draw();
  });
  const centre = async () => (await cellPixels(pg, 1, 0))[40];
  assert.ok(near(await centre(), '#2B3A6B'), 'yarn colour by default');
  await openSettings(pg, 'yarns'); await pg.click('#contrastBtn');
  assert.ok(near(await centre(), '#000000'), 'design colour with High contrast on');
  assert.equal(await pg.getAttribute('#contrastBtn', 'aria-pressed'), 'true');
  await pg.click('#contrastBtn');
  assert.ok(near(await centre(), '#2B3A6B'), 'yarn colour again');
  await pg.ctx.close();
});

test('bw-fill-uses-yarns', async () => {
  const pg = await openApp(); await openFiles(pg); await pg.click('#newPatBtn');
  await pg.evaluate(async () => {
    const navy = addYarn({ id: 'yn', name: 'Navy', colours: [{ hex: '#2B3A6B', share: 1 }] }), cream = addYarn({ id: 'yc', name: 'Cream', colours: [{ hex: '#F3EBDD', share: 1 }] });
    cur.palette = [yarnToken(navy.id), yarnToken(cream.id), '#C8102E', '#F2C14E', '#2E8B57', '#4F7CAC'];
    cur.yarns = { yn: { name: 'Navy', colours: navy.colours, design: '#000000' }, yc: { name: 'Cream', colours: cream.colours, design: '#FFFFFF' } };
    const c = document.createElement('canvas'); c.width = 200; c.height = 200; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 200, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 200, 200);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    setImage(new File([blob], 'gradient.png', { type: 'image/png' }));
  });
  await pg.waitForTimeout(800);
  await openSettings(pg, 'picture'); await pg.check('input[name=pxMode][value=bw]'); await pg.click('#pxBtn'); await pg.waitForTimeout(200);
  const used = await pg.evaluate(() => [...new Set(cur.cells.filter(c => c && c !== NS))].sort());
  assert.deepEqual(used, ['y:yc', 'y:yn']);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
