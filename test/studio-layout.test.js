// The studio's shared numbers (studioPlan): the mirror on the wall, what each screen shape frames, and the chairs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');

let server, pg;
before(async () => { server = await startServer(); pg = await openApp(); });
after(async () => { await closeBrowser(); await server.close(); });

const L = { tableW: 235, tableD: 90, garmentW: 103, garmentH: 61 };
const plan = o => pg.evaluate(o => studioPlan(o), { ...L, ...o });
// the wall runs from the floor to the ceiling; the crown moulding's foot is 209.5
const FLOOR = -76, CEIL = 228, CROWN = 209.5, DESK_TOP = 14;
// share of the screen's width the sweater takes (camera-move adds 2 % of air)
const share = (P, gw = L.garmentW) => gw / 2 / (P.camera.dist * P.camera.halfH * 1.02);
// does the back-wall point (x, y) fall inside the end view
const seen = (P, x, y, z = P.zBack) => {
  const d = P.camera.dist - z, c = P.camera;
  return Math.abs(x) / d <= c.halfH * 1.02 && (y - c.eye) / d <= c.top + 0.01 * (c.top + c.bot) && (c.eye - y) / d <= c.bot + 0.01 * (c.top + c.bot);
};
const WIDE = [1920 / 1080, 1440 / 900, 1024 / 768, 1, 844 / 390];
const UPRIGHT = [390 / 844, 430 / 932, 360 / 640, 820 / 1180, 768 / 1024];

test('mirror: centred, from the desk to three quarters of the wall, well under the ceiling', async () => {
  for (const aspect of [...WIDE, ...UPRIGHT]) for (const [garmentW, garmentH] of [[34, 25], [103, 61], [207, 122]]) {
    const P = await plan({ aspect, garmentW, garmentH }), m = P.mirror;
    assert.equal(m.centre[0], 0);
    assert.ok(Math.abs(m.top - (FLOOR + 0.75 * (CEIL - FLOOR))) <= 1, `top ${m.top} (aspect ${aspect})`);
    assert.ok(m.top <= CROWN - 40, `top ${m.top} runs towards the ceiling`);
    const foot = m.centre[1] - m.h / 2 - 7;   // the frame reaches 7 past the glass
    assert.ok(foot >= DESK_TOP && foot <= DESK_TOP + 3, `foot ${foot}`);
    assert.ok(m.w >= 100 && m.w / 2 + 7 < P.bayOut - 40, `glass ${m.w} wide`);
  }
});

test('wide screens: the roomy framing shows mirror, window, painting and both chairs', async () => {
  for (const aspect of WIDE) {
    const P = await plan({ aspect });
    for (const s of [-1, 1]) {
      assert.ok(seen(P, s * (P.mirror.w / 2 + 7), P.mirror.top, P.zBack + 8), `mirror (aspect ${aspect})`);
      assert.ok(seen(P, s * P.chair.x, 0, P.chair.z), `chair (aspect ${aspect})`);
    }
    assert.ok(seen(P, P.window.centre[0] - P.window.w / 2, P.window.centre[1]), `window (aspect ${aspect})`);
    assert.ok(seen(P, P.painting.centre[0] + P.painting.w / 2, P.painting.centre[1]), `painting (aspect ${aspect})`);
    assert.ok(P.window.centre[0] < -P.mirror.w / 2 && P.painting.centre[0] > P.mirror.w / 2, 'window left of the mirror, painting right');
    assert.ok(share(P) <= 0.66, `sweater ${share(P)} (aspect ${aspect})`);
  }
});

test('upright screens: the sweater stays close, with the mirror and the cat’s bay in view', async () => {
  for (const aspect of UPRIGHT) {
    const P = await plan({ aspect });
    assert.ok(share(P) >= 0.83 && share(P) <= 0.89, `sweater ${share(P)} (aspect ${aspect})`);
    for (const s of [-1, 1]) assert.ok(seen(P, s * (P.mirror.w / 2 + 7), P.mirror.top, P.zBack + 8), `mirror (aspect ${aspect})`);
    // the cat sits 24 past the bookcase's inner edge, near the front of its shelf
    assert.ok(seen(P, P.inner + 24 + 14, 60, P.zBack + 20), `cat (aspect ${aspect})`);
  }
});

test('a hat on an upright phone does not zoom the room away', async () => {
  const P = await plan({ aspect: 390 / 844, garmentW: 34, garmentH: 25 });
  assert.ok(seen(P, P.mirror.w / 2 + 7, P.mirror.top, P.zBack + 8));
  assert.ok(seen(P, P.inner + 24 + 14, 60, P.zBack + 20));
});

test('no jump in framing as the screen changes shape', async () => {
  for (const at of [0.9, 1, 1.85, 2.1]) {
    const a = (await plan({ aspect: at - 0.002 })).camera, b = (await plan({ aspect: at + 0.002 })).camera;
    for (const k of ['dist', 'top', 'bot', 'halfH']) assert.ok(Math.abs(a[k] - b[k]) <= Math.abs(a[k]) * 0.03, `${k} jumps at ${at}: ${a[k]} -> ${b[k]}`);
  }
});

test('chairs stand clear of tables from 160 x 90 to 320 long, and the walls of the table', async () => {
  for (const [tableW, tableD] of [[160, 90], [320, 90], [160, 320], [320, 250]]) for (const aspect of [1.6, 390 / 844]) {
    const P = await plan({ tableW, tableD, aspect });
    // a chair reaches 36 forward, turned as it is (measured; studio-chairs and studio-together check the real shapes)
    assert.ok(P.chair.z + 37 <= -tableD / 2, `chair at ${P.chair.z} meets a ${tableD} deep table`);
    assert.ok(P.wallHalf >= tableW / 2 + 40 && P.wallHalf >= P.chair.x + 40, `walls ${P.wallHalf}`);
    assert.ok(P.zFront >= P.camera.dist * 1.6 + 60, 'the walls go on behind a zoomed-out camera');
  }
});
