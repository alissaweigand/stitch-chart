// The studio's shared numbers (studioPlan): the mirror clears the sweater and both fit the end view, wide or upright.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const L = { tableW: 240, tableD: 105, garmentW: 105, garmentH: 62 };

for (const aspect of [1.5, 0.462]) {
  test('studioPlan at aspect ' + aspect, async () => {
    const pg = await openApp();
    const P = await pg.evaluate(L => studioPlan(L), { ...L, aspect });
    // the frame's foot (10 cm under the glass) stays above the sweater's top as the level camera at 80 cm sees them
    const seenFrame = (P.mirror.centre[1] - P.mirror.h / 2 - 10 - 80) / (P.camera.dist - P.mirror.centre[2]);
    assert.ok(seenFrame >= (P.hoverY + 31 - 80) / P.camera.dist, 'mirror clears the sweater');
    assert.ok(P.mirror.w / 2 + 8 < P.inner, 'mirror sits in the middle third');
    assert.ok(P.wallHalf >= L.tableW / 2 + 20, 'walls stay clear of the table');
    assert.ok((P.mirror.top - 80) / (P.camera.dist - P.mirror.centre[2]) < P.camera.top, 'mirror top is in view');
    assert.ok(105 / 2 / P.camera.dist < P.camera.halfH, 'the sweater fits across');
    if (aspect > 1) assert.ok(62 / P.camera.dist / (P.camera.top + P.camera.bot) >= 0.35, 'the sweater fills the height');
    await pg.ctx.close();
  });
}

// The mirror hangs centred between the wainscot's dado rail (top at 36.75 cm) and the crown moulding (bottom at 209.5 cm).
const RAIL_TOP = 36.75, CROWN = 209.5;
const GARMENTS = { hat: [34, 25], 'whole sweater': [103, 61], 'sweater at half gauge': [207, 122] };
for (const [name, [garmentW, garmentH]] of Object.entries(GARMENTS)) {
  test(`mirror stays in the middle of the wall and off the ceiling: ${name}`, async () => {
    const pg = await openApp();
    for (const aspect of [1.6, 0.462, 2.16]) {
      const m = await pg.evaluate(L => studioPlan(L).mirror, { ...L, garmentW, garmentH, aspect });
      assert.equal(m.centre[0], 0);
      assert.ok(Math.abs(m.centre[1] - (RAIL_TOP + CROWN) / 2) <= 2, `centre at ${m.centre[1]} (aspect ${aspect})`);
      assert.ok(m.top <= CROWN - 8, `frame top ${m.top} (aspect ${aspect})`);
      assert.ok(m.h >= 56 && m.w >= 30, `mirror ${m.w} x ${m.h}`);
    }
    await pg.ctx.close();
  });
}
