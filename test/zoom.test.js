// Zoom the chart: trackpad pinch, Ctrl/⌘-scroll, Safari gestures, two fingers on a phone.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, closeName } = require('./helpers');
const { cellPoint, openSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function scarf(viewport) {
  const pg = await openApp({ skipHome: false, viewport });
  await pg.locator('.tile', { hasText: /^Scarf/ }).first().click();
  await pg.locator('.card', { hasText: 'Simple scarf' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
const zoom = pg => pg.evaluate(() => cur.zoom);
// the stitch (column, row) under a screen point, as fractions, so zoom changes can be compared
const stitchAt = (pg, x, y) => pg.evaluate(([x, y]) => {
  const r = document.getElementById('cvWrap').getBoundingClientRect(), m = M();
  return { q: (x - r.left - m.l) / cellW(cur), r: (y - r.top - m.t) / cellH(cur) };
}, [x, y]);
async function ctrlWheel(pg, x, y, dy) {
  await pg.mouse.move(x, y); await pg.keyboard.down('Control'); await pg.mouse.wheel(0, dy); await pg.keyboard.up('Control'); await pg.waitForTimeout(60);
}
const centre = pg => pg.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });

test('ctrl-scroll zooms around the pointer', async () => {
  const pg = await scarf();
  const { x, y } = await centre(pg);
  const z0 = await zoom(pg), s0 = await stitchAt(pg, x, y);
  await ctrlWheel(pg, x, y, -200);
  const z1 = await zoom(pg), s1 = await stitchAt(pg, x, y);
  assert.ok(z1 > z0, `zoom ${z0} -> ${z1}`);
  assert.ok(Math.abs(+(await pg.inputValue('#zoom')) - z1) <= 0.5);
  assert.equal(+(await pg.inputValue('#cellWpx')), z1);
  assert.ok(Math.abs(s1.q - s0.q) <= 1 && Math.abs(s1.r - s0.r) <= 1, `moved from ${JSON.stringify(s0)} to ${JSON.stringify(s1)}`);
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

test('plain scroll does not zoom', async () => {
  const pg = await scarf();
  const { x, y } = await centre(pg), z0 = await zoom(pg);
  await pg.mouse.move(x, y); await pg.mouse.wheel(0, -200); await pg.waitForTimeout(60);
  assert.equal(await zoom(pg), z0);
  await pg.ctx.close();
});

test('zoom stays between 2 and 80', async () => {
  const pg = await scarf();
  await pg.evaluate(() => openPattern(newPattern(null)));   // a board that fits above 2: the long scarf itself opens lower
  await pg.waitForTimeout(200);
  // near the chart's top-left corner, which stays under the pointer even when the chart shrinks to 2 px stitches
  const { x, y } = await pg.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left + 40, y: r.top + 30 }; });
  for (let i = 0; i < 40; i++) await ctrlWheel(pg, x, y, -400);
  assert.equal(await zoom(pg), 80);
  for (let i = 0; i < 80; i++) await ctrlWheel(pg, x, y, 400);
  assert.equal(await zoom(pg), 2);
  // at the clamp, more pinching does not scroll
  const sc = () => pg.evaluate(() => [stage.scrollLeft, stage.scrollTop]);
  const before = await sc(); await ctrlWheel(pg, x, y, 400);
  assert.deepEqual(await sc(), before);
  await pg.ctx.close();
});

test('two fingers pinch on a phone without painting', async () => {
  const pg = await scarf({ width: 390, height: 844 });
  const z0 = await zoom(pg), cells0 = await pg.evaluate(() => cur.cells.join('|')), undo0 = await pg.evaluate(() => undo.length);
  // the same piece cell the finger used to land on (150 px in), now inside the 12-cell mat margin
  const at = await pg.evaluate(() => [Math.floor((150 - M().l) / cellW(cur)) + 12, Math.floor((150 - M().t) / cellH(cur)) + 12]);
  const pt = await cellPoint(pg, at[0], at[1]);
  await pg.evaluate(({ x, y }) => {
    const cv = document.getElementById('cv');
    const ev = (type, id, dx) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x + dx, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
    ev('pointerdown', 1, 0); ev('pointerdown', 2, 30); ev('pointermove', 2, 120); ev('pointerup', 2, 120); ev('pointerup', 1, 0);
  }, pt);
  await pg.waitForTimeout(60);
  assert.ok(await zoom(pg) > z0, 'zoom grew');
  assert.equal(await pg.evaluate(() => cur.cells.join('|')), cells0, 'no paint left behind');
  assert.equal(await pg.evaluate(() => undo.length), undo0, 'no undo step added');
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

test('safari trackpad gesture zooms', async () => {
  const pg = await scarf();
  const z0 = await zoom(pg);
  await pg.evaluate(() => {
    const cv = document.getElementById('cv'), r = cv.getBoundingClientRect();
    const g = (type, scale) => { const e = new Event(type, { bubbles: true, cancelable: true }); e.scale = scale; e.clientX = r.left + 100; e.clientY = r.top + 100; cv.dispatchEvent(e); };
    g('gesturestart', 1); g('gesturechange', 1.5); g('gestureend', 1.5);
  });
  assert.ok(await zoom(pg) > z0);
  await pg.ctx.close();
});

test('picture layer still resizes the picture', async () => {
  const pg = await scarf();
  await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 200; c.getContext('2d').fillRect(0, 0, 200, 200);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    setImage(new File([blob], 'sq.png', { type: 'image/png' }));
  });
  await pg.waitForTimeout(800);
  await pg.evaluate(() => { cur.image.x = 0; cur.image.y = 0; cur.image.w = cur.image.h = 20; setLayer('picture'); draw(); });
  const pt = await pg.evaluate(() => { const r = document.getElementById('cvWrap').getBoundingClientRect(), m = M(), I = cur.image, u = cellW(cur); return { x: r.left + m.l + (I.x + I.w / 2) * u, y: r.top + m.t + (I.y + I.h / 2) * u }; });
  const z0 = await zoom(pg), w0 = await pg.evaluate(() => cur.image.w);
  await ctrlWheel(pg, pt.x, pt.y, -200);
  assert.equal(await zoom(pg), z0);
  assert.notEqual(await pg.evaluate(() => cur.image.w), w0);
  await pg.ctx.close();
});

test('picture layer but off the picture: chart zooms', async () => {
  const pg = await scarf();
  await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 200; c.getContext('2d').fillRect(0, 0, 200, 200);
    setImage(new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'sq.png', { type: 'image/png' }));
  });
  await pg.waitForTimeout(800);
  await pg.evaluate(() => { cur.image.w = 2; cur.image.h = 2; cur.image.x = 0; cur.image.y = 0; setLayer('picture'); draw(); });
  const { x, y } = await centre(pg), z0 = await zoom(pg);
  await ctrlWheel(pg, x + 100, y + 100, -200);
  assert.ok(await zoom(pg) > z0);
  await pg.ctx.close();
});

test('knit mode still zooms and taps rows', async () => {
  const pg = await scarf();
  await pg.evaluate(() => startKnit()); await pg.waitForTimeout(200);
  const { x, y } = await centre(pg), z0 = await zoom(pg);
  await ctrlWheel(pg, x, y, -200);
  assert.ok(await zoom(pg) > z0);
  await pg.mouse.click(x, y); await pg.waitForTimeout(60);
  assert.ok(Number.isInteger(await pg.evaluate(() => cur.knit.row)));
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

test('pinching beside a small chart zooms the chart, not the page', async () => {
  const pg = await scarf();
  await pg.evaluate(() => { cur.zoom = 2; syncControls(); draw(); });
  // a point in the stage to the right of the (now narrow) chart
  const p = await pg.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), w = document.getElementById('cvWrap').getBoundingClientRect(); return { x: Math.min(s.right - 10, w.right + 60), y: s.top + s.height / 2, beside: w.right + 60 < s.right - 10 }; });
  assert.ok(p.beside, 'the chart is narrower than the stage');
  const blocked = await pg.evaluate(([x, y]) => { const e = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true }); document.elementFromPoint(x, y).dispatchEvent(e); return e.defaultPrevented; }, [p.x, p.y]);
  assert.ok(blocked, 'the browser page zoom is held back');
  assert.ok(await zoom(pg) > 2, 'the chart zoomed');
  await pg.ctx.close();
});

test('a board that opens below 2 can be zoomed back down to it', async () => {
  const pg = await openApp({ skipHome: false, viewport: { width: 390, height: 844 } });
  await pg.locator('.tile', { hasText: /^Sweater/ }).first().click();
  await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  const z0 = await zoom(pg);
  assert.ok(z0 < 2, 'opens at ' + z0);
  const { x, y } = await centre(pg);
  const pinch = f => pg.evaluate(([f, x, y]) => zoomChartAt(f, x, y), [f, x, y]);
  await pinch(10); await pinch(0.01);
  assert.equal(await zoom(pg), z0, 'pinch or wheel');
  await pinch(10); await openSettings(pg, 'size');
  await pg.evaluate(() => { const s = $('zoom'); s.value = 0; s.dispatchEvent(new Event('input')); });
  assert.equal(await zoom(pg), z0, 'slider');
  await pinch(10);
  await pg.fill('#cellWpx', String(z0)); await pg.press('#cellWpx', 'Tab');
  assert.equal(await zoom(pg), z0, 'size field');
  assert.deepEqual(pg.errors, []); await pg.ctx.close();
});

// Where a board point (in stitches, fractions allowed) is on screen.
const screenOf = (pg, s) => pg.evaluate(([q, r]) => { const w = $('cvWrap').getBoundingClientRect(), m = M(); return { x: w.left + m.l + q * cellW(cur), y: w.top + m.t + r * cellH(cur) }; }, [s.q, s.r]);
const near = (a, b, what) => assert.ok(Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2, `${what}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
async function square(viewport) {
  const pg = await scarf(viewport);
  await pg.evaluate(() => openPattern(newPattern(null)));
  await pg.waitForTimeout(200);
  return pg;
}
// a point on the board, off centre
const onBoard = pg => pg.evaluate(() => { const s = $('stage').getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect(); return { x: Math.round(Math.max(w.left, s.left) + Math.min(w.width, s.width) * .3), y: Math.round(Math.max(w.top, s.top) + Math.min(w.height, s.height * .8) * .35) }; });

for (const [name, viewport] of [['computer', undefined], ['phone', { width: 390, height: 844 }]]) {
  test(`the stitch under the pointer stays put at every zoom, ${name}`, async () => {
    const pg = await square(viewport);
    const p = await onBoard(pg), s = await stitchAt(pg, p.x, p.y);
    for (const dy of [...Array(8).fill(400), ...Array(30).fill(-40), ...Array(14).fill(-100), ...Array(30).fill(100)]) {
      await pg.evaluate(([dy, x, y]) => $('cv').dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [dy, p.x, p.y]);
      near(p, await screenOf(pg, s), `zoom ${await zoom(pg)}`);
    }
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}

test('the stitch between two fingers follows them', async () => {
  const pg = await square({ width: 390, height: 844 });
  const p = await onBoard(pg), s = await stitchAt(pg, p.x, p.y);
  await pg.evaluate(({ x, y }) => {
    window.pev = (type, id, px, py) => $('cv').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: px, clientY: py, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
    pev('pointerdown', 1, x - 30, y); pev('pointerdown', 2, x + 30, y);
  }, p);
  // spread, pinch in and drift, in small uneven steps
  let c = { ...p }, half = 30;
  for (let i = 0; i < 60; i++) {
    half += i < 30 ? 2.3 : -2.7; c = { x: c.x + (i < 30 ? .7 : -.4), y: c.y + .6 };
    await pg.evaluate(([x, y, h]) => { pev('pointermove', 1, x - h, y); pev('pointermove', 2, x + h, y); }, [c.x, c.y, Math.max(12, half)]);
  }
  near(c, await screenOf(pg, s), 'after the pinch');
  await pg.ctx.close();
});

test('the slider and the size field keep the middle of the mat', async () => {
  const pg = await square();
  await pg.evaluate(() => { const st = $('stage'); st.scrollLeft += 60; st.scrollTop += 30; });
  await openSettings(pg, 'size');
  const p = await pg.evaluate(() => { const s = $('stage'), r = s.getBoundingClientRect(), room = matRoom(); return { x: r.left + s.clientLeft + room.w / 2, y: r.top + s.clientTop + room.h / 2 }; });
  const s = await stitchAt(pg, p.x, p.y);
  for (const v of [3, 40, 7, 2, 25]) {
    await pg.evaluate(v => { $('zoom').value = v; $('zoom').dispatchEvent(new Event('input')); }, v);
    assert.equal(await zoom(pg), v);
    near(p, await screenOf(pg, s), `slider ${v}`);
  }
  await pg.fill('#cellWpx', '12'); await pg.press('#cellWpx', 'Tab');
  near(p, await screenOf(pg, s), 'size field');
  await pg.ctx.close();
});
