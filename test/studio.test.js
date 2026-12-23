// The studio shell: the cube button, the camera move from the mat to eye level, Back to mat, and the edge cases.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, openApp, closeBrowser, THREE_LOCAL, closeName } = require('./helpers');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const PHONE = { width: 390, height: 844 };
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function sweater(opts = {}) {
  const pg = await openApp({ skipHome: false, ...opts });
  await pg.ctx.route(THREE_URL, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(THREE_LOCAL), headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
  await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
const tIs = (pg, test, timeout = 15000) => pg.waitForFunction(`(${test})(window.studioDebug.t)`, null, { timeout });
const atEnd = pg => tIs(pg, 't => t >= 0.999', 15000);   // the whole room and sweater build slowly on software graphics
const hidden = pg => pg.evaluate(() => document.getElementById('studio').hidden);

test('cube button opens the studio', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn');
  // the design screen stays until the room is ready (studio-handoff.test.js)
  await pg.waitForFunction(() => studioDebug.ready, null, { timeout: 15000 });
  assert.equal(await hidden(pg), false);
  await atEnd(pg);
  const primaries = await pg.evaluate(() => [...document.querySelectorAll('#studio .primary')].filter(b => b.offsetParent).map(b => b.id));
  assert.deepEqual(primaries, ['studioBack']);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('the move starts from above and ends at eye level', async () => {
  const pg = await sweater();
  const r = await pg.evaluate(() => {
    const b = cur.board || cur;
    const L = {matW: b.cols * 10 / b.gsts + 2, matD: b.rows * 10 / b.grows + 2, hoverY: 44, radius: 30, tableW: 200, tableD: 120};
    return {L, dist: studioPlan({...L, aspect: 1.5}).camera.dist, a: studioCameraAt(0, L, 1.5), z: studioCameraAt(1, L, 1.5), mid: studioCameraAt(0.2, L, 1.5)};
  });
  assert.deepEqual(r.a.up.map(Math.abs), [0, 0, 1]); assert.equal(r.a.up[2], -1);
  assert.ok(r.a.pos[1] > 3 * r.L.matD, `start height ${r.a.pos[1]} vs matD ${r.L.matD}`);
  // the end view is level at eye height, and a lens shift (not a tilt) lifts the mirror into shot
  assert.equal(r.a.shift, 0);
  assert.deepEqual(r.z.pos, [0, 80, r.dist]);
  assert.deepEqual(r.z.target, [0, 80, 0]);
  assert.ok(r.z.shift > 0, `shift ${r.z.shift}`);
  assert.ok(r.mid.pos[1] < r.a.pos[1] && r.mid.pos[1] > r.z.pos[1], 'steps down in between');
  await pg.ctx.close();
});

test('back to mat reverses and returns to the chart', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn'); await atEnd(pg);
  await pg.click('#studioBack');
  // generous: every frame is slow on software graphics ('slow frames' above is what holds the move to time)
  await tIs(pg, 't => t <= 0.001');
  await pg.waitForFunction(() => document.getElementById('studio').hidden, null, { timeout: 2000 });
  assert.ok(await pg.isVisible('#cv'));
  assert.equal(await pg.evaluate(() => studio.open), false);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

// The move follows the clock, not the frame count: a slow device draws fewer steps, not a longer move. Counting
// frames (each held for 250 ms) says so without depending on how fast this machine is.
test('slow frames do not drag the move out', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn'); await atEnd(pg);
  const frames = await pg.evaluate(async () => {
    let n = 0;
    studio.frameHooks.push(() => { n++; const s = performance.now(); while (performance.now() - s < 250); });
    await closeStudio();
    return n;
  });
  assert.ok(frames <= 12, `closing took ${frames} frames of 250 ms or more`);
  await pg.ctx.close();
});

test('Escape closes too', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn'); await atEnd(pg);
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => document.getElementById('studio').hidden, null, { timeout: 15000 });
  await pg.ctx.close();
});

test('back to mat mid-move reverses from where it is', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn');
  await tIs(pg, 't => t >= 0.28 && t < 0.9');
  // read t at the press itself: on slow software graphics one frame can carry t a long way, so a fixed bound flakes
  const [at, max] = await pg.evaluate(() => new Promise(res => {
    const at = studioDebug.t; document.getElementById('studioBack').click();
    let m = 0; const t0 = performance.now();
    (function tick() { m = Math.max(m, studioDebug.t); if (performance.now() - t0 > 1500) res([at, m]); else requestAnimationFrame(tick); })();
  }));
  assert.ok(max <= at + 0.02, `t rose from ${at} to ${max}`);
  await pg.waitForFunction(() => document.getElementById('studio').hidden, null, { timeout: 4000 });
  await pg.ctx.close();
});

test('opening twice quickly opens once', async () => {
  const pg = await sweater();
  await pg.evaluate(() => { openStudio(); setTimeout(() => openStudio(), 50); });
  await pg.waitForFunction(() => studioDebug.ready, null, { timeout: 8000 });
  await atEnd(pg);
  assert.equal(await pg.evaluate(() => document.querySelectorAll('#studioStage canvas').length), 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('reduce motion fades straight to the end', async () => {
  const pg = await sweater({ reducedMotion: 'reduce' });
  // no motion: the camera never shows an in-between point of the move (building the room may take a moment)
  await pg.evaluate(() => { window.__mid = 0; (function tick() { const t = studioDebug.t; if (t > 0.02 && t < 0.98) window.__mid++; if (t < 0.999) requestAnimationFrame(tick); })(); openStudio(); });
  await pg.waitForFunction(() => studioDebug.t >= 0.999, null, { timeout: 6000 });
  assert.equal(await pg.evaluate(() => window.__mid), 0, 'the move played under reduced motion');
  await pg.ctx.close();
});

test('empty board says what to do', async () => {
  const pg = await sweater();
  await pg.evaluate(() => { (cur.board || cur).pieces = []; });
  await pg.click('#view3dBtn');
  await pg.waitForTimeout(200);
  assert.equal(await hidden(pg), true);
  assert.equal(await pg.textContent('#toast'), 'Add a piece to see it in 3D.');
  await pg.ctx.close();
});

test('lost graphics context shows the message', async () => {
  const pg = await sweater();
  await pg.click('#view3dBtn'); await atEnd(pg);
  await pg.evaluate(() => studioDebug.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  assert.match(await pg.textContent('#studioWait'), /3D view stopped/);
  assert.equal(await pg.isVisible('#studioWait'), true);
  await pg.click('#studioBack');
  await pg.waitForFunction(() => document.getElementById('studio').hidden, null, { timeout: 4000 });
  await pg.ctx.close();
});

test('phone', async () => {
  const pg = await sweater({ viewport: PHONE });
  await pg.evaluate(() => openStudio());
  await atEnd(pg);
  assert.equal(await pg.evaluate(() => studio.quality), 'phone');
  const small = await pg.evaluate(() => [...document.querySelectorAll('#studio button')].filter(b => b.offsetParent).map(b => [b.id, b.getBoundingClientRect().height]).filter(([, h]) => h < 44));
  assert.deepEqual(small, []);
  await pg.ctx.close();
});

test('cube button', async () => {
  const pg = await sweater();
  assert.equal(await pg.evaluate(() => !!document.querySelector('#view3dBtn svg')), true);
  assert.equal((await pg.textContent('#view3dBtn')).trim(), '3D');
  const look = await pg.evaluate(() => { const c = getComputedStyle(document.getElementById('view3dBtn')); return [c.backgroundColor, c.backdropFilter || c.webkitBackdropFilter]; });
  assert.match(look[0], /^rgba\(.*, 0\.\d+\)$/, 'smoky glass you can see through');
  assert.match(look[1], /blur/);
  await pg.ctx.close();
});

test('mat texture is sage with a ruler and no stitches', async () => {
  const pg = await sweater();
  const px = await pg.evaluate(() => {
    const b = cur.board || cur, f = matFit(), c = drawMatTexture(b, f, f.matCm, 1), x = c.getContext('2d');
    const at = (i, j) => [...x.getImageData(i, j, 1, 1).data];
    return {w: c.width, h: c.height, mid: at(c.width >> 1, c.height >> 1), band: at(c.width >> 1, 6), corner: at(0, 0), want: [f.mat.w, f.mat.h]};
  });
  assert.ok(Math.abs(px.w - px.want[0]) <= 1 && Math.abs(px.h - px.want[1]) <= 1);
  assert.ok(Math.abs(px.mid[1] - 0xA8) < 40);
  assert.ok(px.band[1] < 0xA8, 'the darker band round the edge ' + px.band);
  assert.equal(px.corner[3], 0, 'round corners');
  await pg.ctx.close();
});
