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
    assert.ok(P.mirror.centre[1] - P.mirror.h / 2 >= P.hoverY + 31 + 13, 'mirror clears the sweater');
    assert.ok(P.mirror.w / 2 + 8 < P.inner, 'mirror sits in the middle third');
    assert.ok(P.wallHalf >= L.tableW / 2 + 20, 'walls stay clear of the table');
    assert.ok((P.mirror.top - 80) / (P.camera.dist - P.mirror.centre[2]) < P.camera.top, 'mirror top is in view');
    assert.ok(105 / 2 / P.camera.dist < P.camera.halfH, 'the sweater fits across');
    if (aspect > 1) assert.ok(62 / P.camera.dist / (P.camera.top + P.camera.bot) >= 0.35, 'the sweater fills the height');
    await pg.ctx.close();
  });
}
