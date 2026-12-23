// Graphics round 3: the design screen is all table, with one bottom bar and a Settings drawer.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser, openFiles, closeName } = require('./helpers');
let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const SIZES = [DESK, PHONE];

// a project made from the home screen, as she would make it
async function preset(viewport, tile, card) {
  const pg = await openApp({ viewport, skipHome: false });
  await pg.locator('.tile', { hasText: tile }).first().click();
  await pg.locator('.card', { hasText: card }).first().click();
  await closeName(pg); await pg.waitForTimeout(300);
  return pg;
}
const SCARF = [/^Scarf/, 'Stripes'], HAT = [/^Hat/, 'Simple beanie'], SWEATER = [/^Sweater/, 'Whole sweater'];
// #stage less its borders: the mat on screen
const mat = pg => pg.evaluate(() => { const s = document.getElementById('stage'), r = s.getBoundingClientRect(); return { x: r.x + s.clientLeft, y: r.y + s.clientTop, w: s.clientWidth, h: s.clientHeight }; });
// the pieces' box on screen
const piecesRect = pg => pg.evaluate(() => {
  const w = document.getElementById('cvWrap').getBoundingClientRect(), m = M(), I = cacheFor(cur).islands;
  const x0 = Math.min(...I.map(i => i.q0)), x1 = Math.max(...I.map(i => i.q1)) + 1, y0 = Math.min(...I.map(i => i.r0)), y1 = Math.max(...I.map(i => i.r1)) + 1;
  return { x0: w.x + m.l + x0 * cellW(cur), x1: w.x + m.l + x1 * cellW(cur), y0: w.y + m.t + y0 * cellH(cur), y1: w.y + m.t + y1 * cellH(cur) };
});

test('no cream anywhere on the design screen, and oak behind the mat', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...SWEATER);
    const r = await pg.evaluate(() => {
      const rgb = v => { const i = document.createElement('i'); i.style.color = `var(${v})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
      const cream = ['--bg', '--panel', '--panel2'].map(rgb);
      const bad = [...document.querySelectorAll('body *')].filter(e => {
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        const b = e.getBoundingClientRect(), w = Math.min(b.right, innerWidth) - Math.max(b.left, 0), h = Math.min(b.bottom, innerHeight) - Math.max(b.top, 0);
        return w > 40 && h > 40 && cream.includes(getComputedStyle(e).backgroundColor);
      }).map(e => e.id || e.className);
      const app = getComputedStyle(document.querySelector('.app'));
      return { bad, app: app.backgroundColor, oak: rgb('--oak'), top: getComputedStyle(document.querySelector('.top')).backgroundColor };
    });
    assert.deepEqual(r.bad, [], `cream at ${viewport.width}`);
    assert.equal(r.app, r.oak);
    assert.equal(r.top, 'rgba(0, 0, 0, 0)', 'the top bar is the table itself');
    await pg.ctx.close();
  }
});

test('the mat takes most of the window for every project, and stops at 260 cm wide', async () => {
  for (const viewport of SIZES) {
    const boxes = [];
    for (const p of [SCARF, HAT, SWEATER]) {
      const pg = await preset(viewport, ...p), box = await mat(pg);
      boxes.push({ ...box, cm: box.w / await pg.evaluate(() => cellW(cur) * cur.gsts / 10) }); await pg.ctx.close();
    }
    const full = boxes[1];   // the hat's: nothing caps it
    assert.ok(full.w >= .8 * viewport.width, `mat ${full.w} of ${viewport.width}`);
    for (const b of boxes) {
      for (const k of ['y', 'h']) assert.ok(Math.abs(b[k] - full[k]) <= 1, `${k} ${JSON.stringify(boxes)}`);
      assert.ok(b.cm <= 260.5, `mat ${b.cm} cm wide`);
      assert.ok(Math.abs(b.w - full.w) <= 1 || Math.abs(b.cm - 260) <= 1, `narrower only at 260 cm ${JSON.stringify(boxes)}`);
      assert.ok(Math.abs(b.x + b.w / 2 - (full.x + full.w / 2)) <= 1, `in the middle ${JSON.stringify(boxes)}`);
    }
  }
});

test('a scarf sits in the middle of the mat', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...SCARF);
    const s = await mat(pg), p = await piecesRect(pg);
    assert.ok(Math.abs((p.x0 + p.x1) / 2 - (s.x + s.w / 2)) <= 2, `scarf ${(p.x0 + p.x1) / 2}, mat ${s.x + s.w / 2}`);
    await pg.ctx.close();
  }
});

test('the mat lines run across the whole mat, in step with the board', async () => {
  const pg = await preset(DESK, ...HAT);
  const r = await pg.evaluate(() => {
    const s = document.getElementById('stage'), sr = s.getBoundingClientRect(), c = document.getElementById('cv'), cr = c.getBoundingClientRect(), w = document.getElementById('cvWrap').getBoundingClientRect();
    const m = M(), sx = cur.gsts / 10 * cellW(cur), x = c.getContext('2d'), base = 143 + 168 + 138;
    // a row of pixels near the top of the mat, well above the pieces, between two horizontal lines
    const read = y => { const d = x.getImageData(0, y, c.width, 1).data, out = []; for (let i = 0; i < c.width; i++) if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > base + 12) out.push(i); return out; };
    const bright = [30, 31, 32, 33, 34, 35, 36].map(read).sort((a, b) => a.length - b.length)[0];
    const origin = w.x + m.l - cr.x;   // the board's own lines are at origin + round(k cm), as its grid is drawn
    return { covers: [cr.x - (sr.x + s.clientLeft), cr.width - s.clientWidth, cr.y - (sr.y + s.clientTop), cr.height - s.clientHeight], n: bright.length,
      off: bright.map(px => { const k = Math.round((px - origin) / sx); return Math.abs(px + .5 - (origin + Math.round(k * sx) + .5)); }), first: bright[0], last: c.width - bright.at(-1), sx };
  });
  for (const d of r.covers) assert.ok(Math.abs(d) <= 1, `canvas covers the mat ${r.covers}`);
  assert.ok(r.n > 10 && Math.max(...r.off) <= 1.5, `${r.n} lines, offsets up to ${Math.max(...r.off)}`);
  assert.ok(r.first <= r.sx + 2 && r.last <= r.sx + 2, `lines reach both edges ${r.first} ${r.last}`);
  await pg.ctx.close();
});

test('a new project opens with every piece on the mat and above the bar; reopening keeps its zoom', async () => {
  for (const viewport of SIZES) for (const p of [SCARF, SWEATER]) {
    const pg = await preset(viewport, ...p);
    const s = await mat(pg), r = await piecesRect(pg);
    const bar = await pg.evaluate(() => document.getElementById('bottomBar').getBoundingClientRect().y);
    assert.ok(r.x0 >= s.x && r.x1 <= s.x + s.w && r.y0 >= s.y && r.y1 <= bar, `${p[1]} at ${viewport.width}: ${JSON.stringify(r)} mat ${JSON.stringify(s)} bar ${bar}`);
    await pg.ctx.close();
  }
  const pg = await preset(DESK, ...SWEATER);
  await pg.evaluate(() => { zoomChartAt(1.5, 700, 400); });
  const zoom = await pg.evaluate(() => cur.zoom);
  await pg.waitForTimeout(900); await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700); await pg.click('#contEdit'); await pg.waitForTimeout(200);
  assert.equal(await pg.evaluate(() => cur.zoom), zoom);
  await pg.ctx.close();
});

test('the design screen shows no project name, folder or app name', async () => {
  for (const viewport of SIZES) {
    const pg = await preset(viewport, ...HAT);
    for (const sel of ['#crumb', '#patName', '.top h1']) assert.equal(await pg.isVisible(sel), false, sel);
    await pg.ctx.close();
  }
});

test('renaming and choosing a folder happen on the open project in Files', async () => {
  const pg = await preset(DESK, ...HAT);
  await pg.evaluate(() => { store.folders.push({ id: 'f1', name: 'Gifts', updated: 1 }); renderTree(); fillMoveTo(); });
  await openFiles(pg);
  assert.ok(await pg.isVisible('#library .openproj #patName'));
  assert.ok(await pg.isVisible('#library .openproj #moveTo'));
  await pg.fill('#patName', 'Winter hat'); await pg.press('#patName', 'Tab');
  assert.equal(await pg.evaluate(() => cur.name), 'Winter hat');
  assert.equal(await pg.textContent('.pat.active .nm'), 'Winter hat');
  await pg.selectOption('#moveTo', 'f1');
  assert.equal(await pg.evaluate(() => cur.folderId), 'f1');
  assert.ok(await pg.isVisible('#patName'), 'still there after the list redraws');
  await pg.waitForTimeout(900); await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700);
  assert.deepEqual(await pg.evaluate(() => [store.patterns[0].name, store.patterns[0].folderId]), ['Winter hat', 'f1']);
  await pg.click('#contEdit'); await openFiles(pg);
  // any other project can be renamed from its row
  await pg.click('#newPatBtn'); await openFiles(pg);
  await pg.click('.pat:not(.active) button[title="Rename pattern"]');
  await pg.fill('#dlgInput', 'Summer hat'); await pg.click('#dlgOk'); await pg.waitForTimeout(100);
  assert.ok(await pg.evaluate(() => store.patterns.some(p => p.name === 'Summer hat')));
  await pg.ctx.close();
});

test('the name card says where to rename', async () => {
  const pg = await openApp({ viewport: DESK });
  assert.equal(await pg.textContent('#nameHelp'), 'You can rename it any time in Files.');
  await pg.ctx.close();
});

/* ---------- the bottom bar, the Settings drawer and the glass ---------- */
const sweater = viewport => preset(viewport, ...SWEATER);
const rect = (pg, sel) => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const drawerOpen = pg => pg.evaluate(() => document.getElementById('side').classList.contains('open'));
const cells = pg => pg.evaluate(() => cur.cells.join());
const openSec = async (pg, sec) => { await pg.evaluate(s => openDrawer(s), sec); await pg.waitForTimeout(300); };
const BAR = ['paint', 'bucket', 'erase', 'pick', 'shape', 'pieces', 'select', 'addPieceBtn', 'palette', 'undoBtn', 'redoBtn'];

test('the bottom bar holds the tools, the colours, Undo and Redo, in order; two rows on a phone', async () => {
  for (const viewport of SIZES) {
    const pg = await sweater(viewport);
    const r = await pg.evaluate(() => {
      const items = [...document.querySelectorAll('#bottomBar button[data-tool], #addPieceBtn, #palette, #undoBtn, #redoBtn')];
      return { ids: items.map(e => e.dataset.tool || e.id), rows: new Set([...document.querySelectorAll('#bottomBar button')].filter(b => b.offsetParent).map(b => Math.round((b.getBoundingClientRect().y + b.getBoundingClientRect().height / 2) / 10))).size,
        move: document.querySelector('[data-tool=pieces]').textContent.trim() };
    });
    assert.deepEqual(r.ids, BAR);
    assert.equal(r.rows, viewport.width < 600 ? 2 : 1, `rows at ${viewport.width}`);
    assert.equal(r.move, 'Move');
    await pg.ctx.close();
  }
});

test('the bar shows four colours including the chosen one; tapping it shows them all', async () => {
  const pg = await sweater(DESK);
  const shown = () => pg.evaluate(() => [...document.querySelectorAll('#palette .sw')].map((b, i) => [b, i]).filter(([b]) => b.offsetParent).map(([, i]) => i));
  assert.deepEqual(await shown(), [0, 1, 2, 3]);
  await pg.keyboard.press('6');
  assert.deepEqual(await shown(), [0, 1, 2, 5]);
  await pg.click('#palette .sw.on');
  assert.deepEqual(await shown(), [0, 1, 2, 3, 4, 5]);
  const card = await pg.evaluate(() => { const s = getComputedStyle(document.getElementById('palette')); return [s.backdropFilter, s.position]; });
  assert.match(card[0], /blur/); assert.equal(card[1], 'absolute');
  const fits = await openApp({ viewport: PHONE });
  await fits.evaluate(() => { openPattern(newPattern(null)); save(); });
  await fits.click('#palette .sw.on');
  const [c, bar] = [await rect(fits, '#palette'), await rect(fits, '#bottomBar')];
  assert.ok(c.x >= 0 && c.x + c.w <= 390 && c.y + c.h <= bar.y, `the card is on screen, above the bar ${JSON.stringify([c, bar])}`);
  await fits.ctx.close();
  await pg.locator('#palette .sw').nth(4).click();
  assert.equal(await pg.evaluate(() => swatch), 4);
  assert.deepEqual(await shown(), [0, 1, 2, 4]);
  await pg.click('#palette .sw.on'); await pg.keyboard.press('Escape');
  assert.deepEqual(await shown(), [0, 1, 2, 4], 'Esc closes the card');
  await pg.click('#palette .sw.on');
  const was = await cells(pg);
  await pg.mouse.click(300, 300);
  assert.deepEqual(await shown(), [0, 1, 2, 4], 'a press on the mat closes the card');
  assert.equal(await cells(pg), was, 'without painting');
  await pg.ctx.close();
});

test('the Settings tab opens a drawer of folding sections; it shuts without painting and hands focus back', async () => {
  const pg = await sweater(DESK);
  assert.equal(await pg.isVisible('#side'), false);
  assert.equal((await pg.textContent('#drawerTab')).trim(), 'Settings');
  await pg.click('#drawerTab'); await pg.waitForTimeout(300);
  assert.ok(await pg.isVisible('#side'));
  assert.ok(await pg.evaluate(() => !!document.activeElement.closest('#side')), 'focus in');
  assert.deepEqual(await pg.evaluate(() => [...document.querySelectorAll('#sideBody > details')].map(d => [d.querySelector('.h').textContent, d.open])),
    [['Yarns', false], ['Size and grid', false], ['Picture', false], ['Pattern', false]]);
  await pg.click('#yarnSec > summary'); assert.ok(await pg.isVisible('#yarnList'));
  await pg.click('#yarnSec > summary'); assert.equal(await pg.isVisible('#yarnAddColour'), false);
  await pg.click('#sideToggle'); await pg.waitForTimeout(300);
  assert.equal(await drawerOpen(pg), false, '✕');
  assert.ok(await pg.evaluate(() => document.activeElement.id === 'drawerTab'), 'focus back');
  await pg.click('#drawerTab'); await pg.keyboard.press('Escape');
  assert.equal(await drawerOpen(pg), false, 'Esc');
  await pg.click('#drawerTab'); await pg.waitForTimeout(300);
  const was = await cells(pg);
  const p = await piecesRect(pg);
  await pg.mouse.click(p.x0 + 40, p.y1 - 40);
  assert.equal(await drawerOpen(pg), false, 'mat press');
  assert.equal(await cells(pg), was, 'and no stitch painted');
  await pg.mouse.click(p.x0 + 40, p.y1 - 40);
  assert.notEqual(await cells(pg), was, 'the next press paints');
  await pg.ctx.close();
});

const HOMES = {
  yarnSec: ['yarnList', 'yarnAddBought', 'yarnAddColour', 'yarnSettings', 'contrastBtn'],
  sizeSec: ['cellWpx', 'cellHpx', 'zoom', 'preset', 'gsts', 'grows', 'major', 'numbers', 'cols', 'rows'],
  picSec: ['layerBtn', 'imgDrop'],
  patSec: ['printBtn', 'exportBtn', 'dupBtn', 'clearBtn', 'delBtn', 'stCount', 'stSaved', 'readerOpen']
};

test('every old control is still there, each in its new home', async () => {
  const pg = await sweater(DESK);
  const r = await pg.evaluate(h => Object.entries(h).flatMap(([sec, ids]) => ids.filter(id => !document.getElementById(sec).contains(document.getElementById(id))).map(id => `${id} not in ${sec}`)), HOMES);
  assert.deepEqual(r, []);
  const old = ['homeBtn', 'libToggle', 'crumb', 'patName', 'knitBtn', 'view3dBtn', 'sideToggle', 'filesTab', 'addPieceBtn', 'palette', 'undoBtn', 'redoBtn', 'stPos', 'moveTo', 'newPatBtn', 'newFolderBtn', 'backupBtn', 'restoreBtn', 'syncBtn', 'filesClose',
    'imgList', 'imgFile', 'imgHas', 'imgThumb', 'imgVisible', 'imgCrop', 'imgReplace', 'imgRemove', 'opacity', 'imgScale', 'imgFit', 'imgCover', 'imgCenter', 'pxColors', 'pxContrast', 'pxThresh', 'pxBtn', 'pieceName', 'pieceDup', 'pieceKnit', 'piece3d', 'pieceRemove'];
  assert.deepEqual(await pg.evaluate(ids => ids.filter(id => !document.getElementById(id)), old), []);
  await openSec(pg, 'pattern');
  for (const id of ['printBtn', 'exportBtn', 'dupBtn', 'clearBtn', 'delBtn']) assert.ok(await pg.isVisible('#' + id), id);
  assert.match(await pg.textContent('#stCount'), /stitches filled/);
  const [del, sec] = [await rect(pg, '#delBtn'), await rect(pg, '#patSec')];
  assert.ok(del.w >= sec.w - 2, `Delete has its own row ${del.w} of ${sec.w}`);
  await pg.ctx.close();
});

test('3D sits in the middle at the top, and the ⋯ menu is gone', async () => {
  for (const viewport of [...SIZES, { width: 320, height: 700 }]) {
    const pg = await sweater(viewport);
    const b = await rect(pg, '#view3dBtn');
    assert.ok(Math.abs(b.x + b.w / 2 - viewport.width / 2) <= 2, `3D at ${b.x + b.w / 2} of ${viewport.width}`);
    assert.equal(await pg.evaluate(() => !!(document.getElementById('moreBtn') || document.getElementById('moreMenu'))), false);
    const over = await pg.evaluate(() => { const r = [...document.querySelectorAll('.top button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).sort((a, b) => a.x - b.x); return r.slice(1).some((q, i) => q.left < r[i].right); });
    assert.equal(over, false, `top buttons overlap at ${viewport.width}`);
    await pg.ctx.close();
  }
});

// visible buttons and panels of the design screen: what each is painted on, and whether it is see-through
const glassCheck = pg => pg.evaluate(() => {
  const alpha = c => { const n = c.match(/[\d.]+/g).map(Number); return n.length > 3 ? n[3] : 1; };
  const bad = [];
  for (const e of document.querySelectorAll('.app button, .bottombar, .side, .library, .piecebubble')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('#studio, dialog')) continue;
    if (e.matches('button.primary, .sw, .pat.active button')) continue;
    let g = e; while (g && getComputedStyle(g).backdropFilter === 'none') g = g.parentElement;
    if (!g || !g.matches('.glass, .library')) bad.push((e.id || e.textContent.trim()) + ': no glass');
    if (alpha(getComputedStyle(e).backgroundColor) >= 1) bad.push((e.id || e.textContent.trim()) + ': solid');
  }
  return bad;
});

test('every button, bar, tab and drawer is glass, except the one filled button', async () => {
  for (const viewport of SIZES) {
    const pg = await sweater(viewport);
    assert.deepEqual(await glassCheck(pg), []);
    await pg.evaluate(() => selectPiece(cur.pieces[0].id));
    await openSec(pg, 'pattern'); await openSec(pg, 'size'); await openSec(pg, 'yarns');
    assert.deepEqual(await glassCheck(pg), []);
    assert.equal(await pg.evaluate(() => [...document.querySelectorAll('.app button.primary')].filter(b => b.offsetParent && b.checkVisibility({ visibilityProperty: true }) && !b.closest('#studio')).length), 1);
    await pg.ctx.close();
  }
});

test('text on the glass reads over the mat, white stitches and black stitches', async () => {
  const pg = await sweater(DESK);
  await pg.evaluate(() => selectPiece(cur.pieces[0].id));
  await openSec(pg, 'pattern'); await openSec(pg, 'size');
  const worst = await pg.evaluate(() => {
    const num = s => (s.match(/[\d.]+/g) || []).map(Number);
    const over = (top, under) => { const a = top.length > 3 ? top[3] : 1; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)); };
    const lum = c => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    let worst = { r: 99 };
    for (const g of document.querySelectorAll('.glass')) for (const e of [g, ...g.querySelectorAll('*')]) {
      if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('option, select, button.primary')) continue;
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.matches('input[type=text], input[type=number]')) continue;
      const chain = []; for (let n = e; n && n !== g.parentElement; n = n.parentElement) chain.unshift(n);
      for (const [name, under] of [['mat', [143, 168, 138]], ['white', [255, 255, 255]], ['black', [0, 0, 0]]]) {
        const bright = +(/brightness\(([\d.]+)\)/.exec(getComputedStyle(g).backdropFilter) || [0, 1])[1];
        let bg = under.map(v => v * bright);
        for (const n of chain) bg = over(num(getComputedStyle(n).backgroundColor), bg);
        const r = cr(over(num(getComputedStyle(e).color), bg), bg);
        if (r < worst.r) worst = { r, name, what: e.id || e.textContent.trim().slice(0, 30) };
      }
    }
    return worst;
  });
  assert.ok(worst.r >= 4.5, JSON.stringify(worst));
  await pg.ctx.close();
});

// every control she can press is at least 44 px both ways (a checkbox or radio is pressed by its label)
const small = pg => pg.evaluate(() => [...document.querySelectorAll('.app button, .app input, .app select, .app summary')]
  .filter(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('#studio, dialog') && !e.matches('[type=checkbox], [type=radio]'))
  .map(e => [e.id || e.textContent.trim() || e.className, Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)])
  .filter(([, w, h]) => w < 44 || h < 44));

test('targets are 44 px, nothing scrolls sideways, and Delete can be reached on a short screen', async () => {
  for (const viewport of [DESK, PHONE, { width: 320, height: 640 }, { width: 844, height: 390 }]) {
    const pg = await sweater(viewport);
    await pg.evaluate(() => selectPiece(cur.pieces[0].id));
    assert.deepEqual(await small(pg), [], `board at ${viewport.width}`);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    const bar = await rect(pg, '#bottomBar');
    assert.ok(bar.x >= 0 && bar.x + bar.w <= viewport.width && bar.y + bar.h <= viewport.height, `bar ${JSON.stringify(bar)}`);
    await openSec(pg, 'yarns'); await openSec(pg, 'size'); await openSec(pg, 'pattern');
    assert.deepEqual(await small(pg), [], `drawer at ${viewport.width}`);
    await pg.locator('#delBtn').scrollIntoViewIfNeeded();
    const del = await rect(pg, '#delBtn');
    assert.ok(del.y >= 0 && del.y + del.h <= viewport.height, `Delete ${JSON.stringify(del)}`);
    await pg.click('#delBtn'); assert.ok(await pg.isVisible('#cdlg'));
    await pg.ctx.close();
  }
});

test('the selected piece has its actions in a glass bubble beside it, on the mat', async () => {
  for (const viewport of SIZES) {
    const pg = await sweater(viewport);
    await pg.evaluate(() => selectPiece(null));
    assert.equal(await pg.isVisible('#pieceBox'), false);
    for (const i of [0, 3]) {
      await pg.evaluate(k => selectPiece(cur.pieces[k].id), i);
      const b = await rect(pg, '#pieceBox'), s = await mat(pg), bar = await rect(pg, '#bottomBar');
      assert.ok(await pg.isVisible('#pieceBox #pieceDup'));
      assert.ok(b.x >= s.x && b.x + b.w <= s.x + s.w && b.y >= s.y && b.y + b.h <= bar.y, `${JSON.stringify(b)} at ${viewport.width}`);
      assert.match(await pg.evaluate(() => getComputedStyle(document.getElementById('pieceBox')).backdropFilter), /blur/);
    }
    await pg.ctx.close();
  }
});

test('a long scarf: the bubble never covers it: above, or beside it where there is no room above', async () => {
  for (const viewport of [DESK, { width: 844, height: 390 }]) {
    const pg = await preset(viewport, 'Scarf', 'Striped scarf');
    await pg.evaluate(() => selectPiece(cur.pieces[0].id));
    const b = await rect(pg, '#pieceBox'), bar = await rect(pg, '#bottomBar'), piece = await pg.evaluate(() => {
      const I = pieceIsland(cur, cur.pieces[0]), w = $('cvWrap').getBoundingClientRect(), m = M();
      return { x0: w.left + m.l + I.q0 * cellW(cur), x1: w.left + m.l + (I.q1 + 1) * cellW(cur), y0: w.top + m.t + I.r0 * cellH(cur) };
    });
    const at = `${JSON.stringify({ b, piece })} at ${viewport.width}`;
    assert.ok(b.x >= piece.x1 || b.x + b.w <= piece.x0 || b.y + b.h <= piece.y0, 'over the scarf: ' + at);
    assert.ok(b.x >= 0 && b.y >= 0 && b.y + b.h <= bar.y, 'in the open: ' + at);
    assert.ok(b.h <= 112, 'at most two rows: ' + at);
    const covered = await pg.evaluate(() => ['pieceName', 'pieceDup', 'pieceKnit', 'piece3d', 'pieceRemove'].filter(id => { const r = $(id).getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !$(id).contains(h); }));
    assert.deepEqual(covered, [], at);
    await pg.ctx.close();
  }
});

test('in knit mode the drawer holds the knitting settings: open from 900 px up, shut below', async () => {
  for (const [viewport, open] of [[DESK, true], [{ width: 900, height: 700 }, true], [{ width: 800, height: 700 }, false], [PHONE, false]]) {
    const pg = await preset(viewport, ...HAT);
    await pg.click('#knitBtn'); await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(400);
    assert.equal(await drawerOpen(pg), open, `at ${viewport.width}`);
    if (!open) { await pg.click('#drawerTab'); await pg.waitForTimeout(300); }
    assert.ok(await pg.isVisible('#side #knitSide #knitOpts'));
    assert.ok(await pg.isVisible('#side #printBtn'), 'the knitted piece can still be printed');
    if (open) {
      const [st, side] = [await rect(pg, '#stage'), await rect(pg, '#side')];
      assert.ok(st.x + st.w <= side.x + 1, 'the drawer does not cover the rows');
      await pg.mouse.click(st.x + st.w / 2, st.y + 60);
      assert.equal(await drawerOpen(pg), true, 'tapping a row leaves it open');
    }
    if (!open) { await pg.click('#sideToggle'); await pg.waitForTimeout(300); }
    await pg.click('#knitNext'); assert.match(await pg.textContent('#knitRowLabel'), /Row \d+ of/);
    await pg.click('#knitBack'); await pg.waitForTimeout(300);
    assert.equal(await drawerOpen(pg), false);
    assert.ok(await pg.evaluate(() => document.getElementById('patSec').contains(document.getElementById('printBtn'))));
    await pg.ctx.close();
  }
});

test('opening the reader’s questions shuts the drawer', async () => {
  const pg = await sweater(DESK);
  await pg.evaluate(() => { cur.importSource = { text: 'BACK\nCast on 40 sts.\nWork 20 rows.\n', size: 0, answers: {}, version: 1 }; patternHooks.forEach(f => f(cur)); });
  await openSec(pg, 'pattern');
  await pg.click('#readerOpen'); await pg.waitForTimeout(300);
  assert.equal(await drawerOpen(pg), false);
  assert.ok(await pg.isVisible('#readerPanel'));
  await pg.click('#drawerTab'); await pg.waitForTimeout(300);
  assert.ok(await pg.isVisible('#side'), 'and the drawer still opens, putting the questions away');
  assert.equal(await pg.isVisible('#readerPanel'), false);
  await pg.ctx.close();
});

test('on the way into 3D the controls fade out; the 3D button shows when it is busy', async () => {
  for (const [rm, dur] of [['no-preference', '0.15s'], ['reduce', '0s']]) {
    const pg = await openApp({ viewport: DESK, reducedMotion: rm });
    await pg.evaluate(() => { openPattern(newPattern(null)); save(); });
    const before = await pg.evaluate(() => getComputedStyle(document.getElementById('view3dBtn')).animationName);
    await pg.evaluate(() => document.getElementById('view3dBtn').setAttribute('aria-busy', 'true'));
    const busy = await pg.evaluate(() => { const s = getComputedStyle(document.getElementById('view3dBtn')); return [s.animationName, s.cursor]; });
    assert.equal(before, 'none'); assert.equal(busy[0] === 'none', rm === 'reduce'); assert.equal(busy[1], 'progress');
    assert.match(await pg.evaluate(() => getComputedStyle(document.getElementById('toolbar')).transitionDuration), new RegExp('^' + dur.replace('.', '\\.')));
    await pg.evaluate(() => document.body.classList.add('to-studio')); await pg.waitForTimeout(300);
    assert.deepEqual(await pg.evaluate(() => ['.top', '#toolbar', '#filesTab', '#drawerTab', '#pieceBox'].filter(s => getComputedStyle(document.querySelector(s)).opacity !== '0')), []);
    await pg.ctx.close();
  }
});

// a pinch on the mat while a card is open: the first finger puts the card away, the second must not paint
for (const [card, openIt] of [['colour card', () => $('palette').classList.add('open')],
  ['Settings', () => openDrawer()], ['files panel', () => $('library').classList.add('open')]]) {
  test(`a pinch that starts while the ${card} is open paints nothing`, async () => {
    const pg = await preset(PHONE, 'Scarf', 'Simple scarf');
    await pg.evaluate(openIt); await pg.waitForTimeout(250);
    const r = await pg.evaluate(() => {
      const cells = () => cur.cells.join('|'), before = cells();
      const I = pieceIsland(cur, cur.pieces[0]), w = $('cvWrap').getBoundingClientRect(), m = M();
      const x = w.left + m.l + (I.q0 + 3.5) * cellW(cur), y = w.top + m.t + (I.r0 + 3.5) * cellH(cur);
      const ev = (type, id, dx) => $('cv').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x + dx, clientY: y, button: 0, bubbles: true }));
      swatch = 1; renderPalette();
      ev('pointerdown', 11, 0); ev('pointerdown', 12, 30); ev('pointermove', 12, 60); ev('pointerup', 12, 60); ev('pointerup', 11, 0);
      const pinched = cells() === before;
      ev('pointerdown', 11, 0); ev('pointerup', 11, 0);   // once every finger has lifted, a tap paints again
      return { pinched, tapPaints: cells() !== before };
    });
    assert.deepEqual(r, { pinched: true, tapPaints: true });
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}

// how much of the pieces' box shows on the mat, and how wide the mat is
const chartSeen = pg => pg.evaluate(() => {
  const s = $('stage'), sr = s.getBoundingClientRect(), w = $('cvWrap').getBoundingClientRect(), m = M(), b = piecesBox(cur);
  const L = sr.left + s.clientLeft, T = sr.top + s.clientTop;
  const part = (a0, a1, v0, v1) => Math.max(0, Math.min(a1, v1) - Math.max(a0, v0)) / (a1 - a0);
  return { mat: s.clientWidth,
    x: part(w.left + m.l + b.q0 * cellW(cur), w.left + m.l + (b.q1 + 1) * cellW(cur), L, L + s.clientWidth),
    y: part(w.top + m.t + b.r0 * cellH(cur), w.top + m.t + (b.r1 + 1) * cellH(cur), T, T + s.clientHeight) };
});
for (const [preset, from, to] of [
  [['Sweater', 'Whole sweater'], { width: 390, height: 844 }, { width: 844, height: 390 }],
  [['Scarf', 'Striped scarf'], { width: 390, height: 844 }, { width: 844, height: 390 }],
  [['Sweater', 'Whole sweater'], { width: 1440, height: 900 }, { width: 390, height: 844 }],
  [['Scarf', 'Striped scarf'], { width: 1440, height: 900 }, { width: 390, height: 844 }],
]) {
  test(`${preset[1]}: ${from.width} wide to ${to.width} and back keeps the chart`, async () => {
    const pg = await openApp({ skipHome: false, viewport: from });
    await pg.locator('.tile', { hasText: new RegExp('^' + preset[0]) }).first().click();
    await pg.locator('.card', { hasText: preset[1] }).click(); await closeName(pg);
    await pg.waitForTimeout(800);
    const was = await chartSeen(pg);
    await pg.setViewportSize(to); await pg.waitForTimeout(900);
    await pg.setViewportSize(from); await pg.waitForTimeout(900);
    const now = await chartSeen(pg);
    assert.ok(now.mat > from.width / 2, `mat ${now.mat}px wide`);
    assert.ok(now.x >= was.x - 0.05 && now.y >= was.y - 0.05, `showed ${JSON.stringify(was)}, shows ${JSON.stringify(now)}`);
    assert.deepEqual(pg.errors, []); await pg.ctx.close();
  });
}
