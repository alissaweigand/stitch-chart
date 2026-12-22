// Interface polish round 1: files panel over the mat, dark-glass look, oak edge, name popup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, closeName } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const box = (pg, sel) => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const isOpen = pg => pg.evaluate(() => document.getElementById('library').classList.contains('open'));
const focusIn = (pg, sel) => pg.evaluate(s => !!document.activeElement.closest(s), sel);
// a desktop page with a pattern open and the files panel shut
async function board(opts = {}) {
  const pg = await openApp({ viewport: DESK, skipHome: false, ...opts });
  await pg.evaluate(() => { openPattern(newPattern(null)); save(); hideHome(); });
  await pg.waitForTimeout(200);
  return pg;
}

test('files panel starts closed and takes no width', async () => {
  const pg = await board();
  assert.equal(await pg.isVisible('#library'), false);
  assert.equal((await box(pg, '.work')).x, 0);
  assert.equal((await box(pg, '#stage')).x, 0);
  assert.ok(await pg.isVisible('#filesTab'));
  const t = await box(pg, '#filesTab');
  assert.equal(t.x, 0); assert.ok(t.w >= 44 && t.h >= 44, `tab ${t.w}x${t.h}`);
  assert.equal(await pg.getByRole('button', { name: 'Files', exact: true }).count(), 1);
  await pg.ctx.close();
});

test('the Files tab slides the panel over the chart, and focus goes in and back', async () => {
  const pg = await board();
  const before = await box(pg, '#stage');
  await pg.click('#filesTab'); await pg.waitForTimeout(300);
  assert.ok(await pg.isVisible('#library'));
  assert.deepEqual(await box(pg, '#stage'), before);
  assert.ok((await box(pg, '#library')).x >= 0);
  assert.ok(await focusIn(pg, '#library'), 'focus in panel');
  await pg.click('#filesClose'); await pg.waitForTimeout(300);
  assert.equal(await pg.isVisible('#library'), false);
  assert.ok(await focusIn(pg, '#filesTab'), 'focus back on tab');
  await pg.ctx.close();
});

test('the panel closes on Esc, a click outside and picking a pattern', async () => {
  const pg = await board();
  await pg.click('#filesTab'); await pg.keyboard.press('Escape');
  assert.equal(await isOpen(pg), false, 'Esc');
  await pg.click('#filesTab'); await pg.waitForTimeout(300);
  const cells = () => pg.evaluate(() => cur.cells.join());
  await pg.evaluate(() => { swatch = 0; renderPalette(); });
  const was = await cells();
  await pg.mouse.click(700, 500);
  assert.equal(await isOpen(pg), false, 'outside click');
  assert.equal(await cells(), was, 'the click that shuts the panel does not paint');
  await pg.click('#filesTab'); await pg.click('#newFolderBtn');
  await pg.click('#dlgInput'); await pg.keyboard.press('Escape');
  assert.ok(await isOpen(pg), 'dialogs opened from the panel leave it open');
  await pg.click('#tree .pat'); await pg.waitForTimeout(300);
  assert.equal(await isOpen(pg), false, 'pick');
  await pg.ctx.close();
});

test('on the phone the folder button opens the same panel', async () => {
  const pg = await openApp({ viewport: PHONE });
  await pg.click('#filesClose'); await pg.waitForTimeout(300);
  assert.equal(await pg.isVisible('#library'), false);
  assert.equal(await pg.isVisible('#filesTab'), false);
  await pg.click('#libToggle'); await pg.waitForTimeout(300);
  assert.ok(await pg.isVisible('#filesClose'));
  assert.ok((await box(pg, '#library')).w >= 390 * .7);
  await pg.click('#filesClose');
  assert.ok(await focusIn(pg, '#libToggle'));
  await pg.ctx.close();
});

test('no panel slide under reduced motion', async () => {
  const pg = await board({ reducedMotion: 'reduce' });
  const d = await pg.evaluate(() => getComputedStyle(document.getElementById('library')).transitionDuration);
  assert.ok(d.split(',').every(s => parseFloat(s) === 0), d);
  assert.ok(await pg.isVisible('#filesTab'));
  await pg.ctx.close();
});

test('the files panel is dark glass with readable text and finger-sized rows', async () => {
  const pg = await board();
  await pg.click('#filesTab'); await pg.waitForTimeout(300);
  const r = await pg.evaluate(() => {
    const css = e => getComputedStyle(e), q = s => document.querySelector(s);
    const num = s => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = c => { const v = c.slice(0, 3).map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    const smoke = num(css(q('#library')).backgroundColor), ink = num(css(q('#library')).color);
    const onWhite = smoke.slice(0, 3).map(v => v * smoke[3] + 255 * (1 - smoke[3]));   // the worst thing that can be behind it
    const on = q('.pat.active'), accent = num(css(on).backgroundColor);
    return { head: css(q('.fileshead h2')).color === css(q('#library')).color, blur: css(q('#library')).backdropFilter, alpha: smoke[3], text: cr(ink, onWhite), selected: cr(num(css(on).color), accent), accent: accent.join(),
      rows: [...document.querySelectorAll('.pat, .folder>.row')].map(e => e.getBoundingClientRect().height),
      buttons: [...document.querySelectorAll('.library .head button, .libfoot button')].map(b => [num(css(b).backgroundColor)[3], b.getBoundingClientRect().height]) };
  });
  assert.match(r.blur, /blur/);
  assert.ok(r.head, 'the heading is light too');
  assert.ok(r.alpha > .6 && r.alpha < .75, `alpha ${r.alpha}`);
  assert.ok(r.text >= 4.5, `text contrast ${r.text.toFixed(2)}`);
  assert.equal(r.accent, '169,83,47');
  assert.ok(r.selected >= 4.5, `selected contrast ${r.selected.toFixed(2)}`);
  assert.ok(Math.min(...r.rows) >= 44, `rows ${r.rows}`);
  for (const [alpha, h] of r.buttons) { assert.ok(alpha < .3, `button fill ${alpha}`); assert.ok(h >= 44, `button height ${h}`); }
  await pg.ctx.close();
});

test('the oak table frames the mat on desktop and phone', async () => {
  for (const viewport of [DESK, PHONE]) {
    const pg = await board({ viewport });
    const r = await pg.evaluate(() => {
      const st = document.getElementById('stage'), s = getComputedStyle(st);
      const probe = document.createElement('i'); probe.style.color = 'var(--oak)'; document.body.append(probe);
      const oak = getComputedStyle(probe).color; probe.remove();
      return { sides: [s.borderLeftWidth, s.borderRightWidth, s.borderBottomWidth].map(parseFloat), edge: s.borderLeftColor, mat: s.backgroundColor, clip: s.backgroundClip,
        app: getComputedStyle(document.querySelector('.app')).backgroundColor, oak };
    });
    assert.ok(Math.min(...r.sides) >= 8, `oak round the mat ${r.sides}`);
    // the edge is see-through, so the one wood surface behind shows round the mat
    assert.equal(r.edge, 'rgba(0, 0, 0, 0)'); assert.equal(r.clip, 'padding-box');
    assert.equal(r.app, r.oak); assert.equal(r.oak, 'rgb(67, 44, 28)');   // the table wood in js/studio/room.js
    assert.equal(r.mat, 'rgb(143, 168, 138)');
    await pg.ctx.close();
  }
});

test('the oak edge is not in the exported picture', async () => {
  const pg = await board();
  const corner = await pg.evaluate(() => [...draw(true).getContext('2d').getImageData(0, 0, 1, 1).data].slice(0, 3));
  assert.deepEqual(corner, [255, 255, 255]);
  await pg.ctx.close();
});

async function preset(viewport = DESK) {
  const pg = await openApp({ viewport, skipHome: false });
  await pg.locator('.tile', { hasText: /^Hat/ }).first().click();
  await pg.locator('.card', { hasText: 'Simple beanie' }).click(); await pg.waitForTimeout(300);
  return pg;
}
const popup = pg => pg.evaluate(() => {
  const d = document.getElementById('nameDlg'), i = document.getElementById('nameInput');
  return { open: d.open, value: i.value, selected: i.value.slice(i.selectionStart, i.selectionEnd), focused: document.activeElement === i,
    filled: [...d.querySelectorAll('button.primary')].map(b => b.textContent.trim()) };
});
const names = pg => pg.evaluate(() => ({ top: document.getElementById('patName').value, saved: cur.name, listed: document.querySelector('.pat.active .nm').textContent }));
const reload = async pg => { await pg.waitForTimeout(1200); await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700); };

test('a new project from a preset asks for a name, with the preset name selected', async () => {
  const pg = await preset();
  assert.ok(await pg.isVisible('#cv'));
  assert.deepEqual(await popup(pg), { open: true, value: 'Simple beanie', selected: 'Simple beanie', focused: true, filled: ['Create'] });
  await pg.keyboard.type('Mum\u2019s jumper'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);   // the dialog's close event comes a tick later
  assert.equal((await popup(pg)).open, false);
  assert.deepEqual(await names(pg), { top: 'Mum\u2019s jumper', saved: 'Mum\u2019s jumper', listed: 'Mum\u2019s jumper' });
  await reload(pg);
  assert.equal(await pg.evaluate(() => store.patterns[0].name), 'Mum\u2019s jumper');
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('Esc and Cancel keep the default name and the project', async () => {
  for (const leave of [pg => pg.keyboard.press('Escape'), pg => pg.click('#nameCancel')]) {
    const pg = await preset();
    await pg.keyboard.type('Never mind'); await leave(pg);
    assert.equal((await popup(pg)).open, false);
    assert.deepEqual(await names(pg), { top: 'Simple beanie', saved: 'Simple beanie', listed: 'Simple beanie' });
    assert.equal(await pg.evaluate(() => store.patterns.length), 1);
    await pg.ctx.close();
  }
});

test('the blank grid asks too; opening an existing pattern does not', async () => {
  const pg = await openApp({ viewport: DESK, skipHome: false });
  await pg.locator('.tile', { hasText: 'Something else' }).click(); await pg.waitForTimeout(300);
  assert.equal((await popup(pg)).value, 'Untitled pattern');
  await pg.click('#nameDlg button.primary');
  await reload(pg);
  await pg.click('#contEdit'); await pg.waitForTimeout(300);
  assert.equal((await popup(pg)).open, false, 'Continue');
  await openFiles(pg); await pg.click('.pat'); await pg.waitForTimeout(300);
  assert.equal((await popup(pg)).open, false, 'library');
  await pg.ctx.close();
});

test('on the phone the name popup fits over a dimmed board', async () => {
  const pg = await preset(PHONE);
  const d = await box(pg, '#nameDlg'), i = await box(pg, '#nameInput');
  assert.ok(d.x >= 0 && d.y >= 0 && d.x + d.w <= 390 && d.y + d.h <= 844, JSON.stringify(d));
  assert.ok(i.h >= 44, `field ${i.h}`);
  for (const id of ['#nameCancel', '#nameDlg button.primary']) assert.ok((await box(pg, id)).h >= 44, id);
  const dim = await pg.evaluate(() => getComputedStyle(document.getElementById('nameDlg'), '::backdrop').backgroundColor);
  assert.match(dim, /rgba\(.+, 0\.\d+\)/);
  await pg.ctx.close();
});

test('picking a design goes straight to the board, with no step in between', async () => {
  const pg = await preset();
  await closeName(pg);
  const r = await pg.evaluate(() => ({ home: document.getElementById('home').hidden, dialogs: document.querySelectorAll('dialog[open]').length,
    drawn: [...cv.getContext('2d').getImageData(cv.width >> 1, cv.height >> 1, 1, 1).data][3] }));
  assert.deepEqual(r, { home: true, dialogs: 0, drawn: 255 });
  assert.ok(await pg.isVisible('#cv'));
  await pg.ctx.close();
});

test('the folder icon sits in the middle of its button on the phone', async () => {
  const pg = await openApp({ viewport: PHONE });
  const b = await box(pg, '#libToggle'), i = await box(pg, '#libToggle svg');
  assert.ok(Math.abs((b.y + b.h / 2) - (i.y + i.h / 2)) <= 1, `button ${b.y}+${b.h}, icon ${i.y}+${i.h}`);
  await pg.ctx.close();
});

// the reader's panel takes the side column; on a phone it is a sheet over the chart
const reading = async viewport => {
  const pg = await board({ viewport });
  await pg.evaluate(() => { document.querySelector('.app').classList.add('reading'); $('readerPanel').hidden = false; draw(); });
  await pg.waitForTimeout(200);
  return pg;
};

test('with the reader open the chart still gets all the width but the reader column', async () => {
  const pg = await reading(DESK);
  assert.equal((await box(pg, '.work')).w, 1440 - 320);
  await pg.ctx.close();
});

test('on a phone the chart can still scroll clear of the reader sheet', async () => {
  const pg = await reading(PHONE);
  assert.equal(await pg.evaluate(() => getComputedStyle($('cvWrap')).marginBottom), `${.6 * 844}px`);
  await pg.ctx.close();
});
