// Everything that worked before this round of changes must keep working.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, openApp, closeBrowser, fakeGitHub, text, cellPoint, openFiles, closeName, openSettings, closeSettings } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await closeBrowser(); await server.close(); });

async function newPatternWithStroke(pg, name, folder) {
  if (folder) { await openFiles(pg); await pg.click('#newFolderBtn'); await pg.fill('#dlgInput', folder); await pg.click('#dlgOk'); }
  await openFiles(pg); await pg.click('#newPatBtn'); await openFiles(pg); await pg.fill('#patName', name); await pg.press('#patName', 'Tab');
  if (folder) await pg.selectOption('#moveTo', { label: folder });
  // piece cells (2,3) to (19,17); the piece sits inside the 12-cell mat margin
  const a = await cellPoint(pg, 12 + 2, 12 + 3), b = await cellPoint(pg, 12 + 19, 12 + 17);
  await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(b.x, b.y, { steps: 30 }); await pg.mouse.up();
}
// A piece with progress resumes at once; a fresh one asks flat or round first.
async function startKnitting(pg) { await pg.click('#knitBtn'); await pg.waitForTimeout(100); if (await pg.isVisible('#kdlg')) await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(200); }
async function connectSync(pg, token = 'good') {
  await openFiles(pg); await pg.click('#syncBtn'); await pg.fill('#sOwner', 'alissa'); await pg.fill('#sRepo', 'stitch-chart-data'); await pg.fill('#sToken', token);
  await pg.click('#sConnect'); await pg.waitForTimeout(1500);
}
const syncNow = async pg => { await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(1200); };

test('sync carries patterns, row progress, deletes and conflicts between devices', async () => {
  const gh = fakeGitHub();
  const A = await openApp({ github: gh });
  await newPatternWithStroke(A, 'Bunny scarf', 'Scarves');
  await startKnitting(A);
  for (let i = 0; i < 3; i++) await A.click('#knitNext');
  assert.match(await text(A, '#knitRowLabel'), /Row 4 of 50 \(3 done\)/);
  await A.click('#knitBack');
  await connectSync(A, 'wrong');
  assert.match(await text(A, '#sMsg'), /didn.t accept that key/);
  await A.click('#sdlg button[value=cancel]');
  await connectSync(A);
  assert.match(await text(A, '#syncNote'), /^Synced/);

  const B = await openApp({ github: gh });
  await connectSync(B);
  assert.match(await text(B, '#tree'), /Scarves \(1\).*Bunny scarf/);
  await startKnitting(B);
  assert.match(await text(B, '#knitRowLabel'), /Row 4 of 50 \(3 done\)/);
  await B.click('#knitNext'); await B.waitForTimeout(5000);
  await syncNow(A); await startKnitting(A);
  assert.match(await text(A, '#knitRowLabel'), /Row 5 of 50 \(4 done\)/);
  await A.click('#knitBack');

  await openFiles(A); await A.click('#newPatBtn'); await openFiles(A); await A.fill('#patName', 'Test swatch'); await A.press('#patName', 'Tab'); await A.waitForTimeout(5000);
  await syncNow(B); assert.match(await text(B, '#tree'), /Test swatch/);
  await openSettings(A, 'pattern'); await A.click('#delBtn'); await A.click('#cdlgOk'); await A.waitForTimeout(5000);
  await syncNow(B); assert.doesNotMatch(await text(B, '#tree'), /Test swatch/);

  await openFiles(A); await A.click('.pat >> text=Bunny scarf'); await B.click('#knitBack').catch(() => {});
  let b = await cellPoint(A, 12 + 33, 12 + 37); await A.mouse.click(b.x, b.y);
  b = await cellPoint(B, 12 + 35, 12 + 39); await B.mouse.click(b.x, b.y);
  await new Promise(r => setTimeout(r, 5200)); await syncNow(A); await syncNow(B); await syncNow(A); await syncNow(B);
  for (const pg of [A, B]) assert.match(await text(pg, '#tree'), /Bunny scarf \(other device\)/);
  assert.deepEqual([...A.errors, ...B.errors], []);
  await A.ctx.close(); await B.ctx.close();
});

test('backup downloads, and restore after a wipe brings everything back', async () => {
  const pg = await openApp();
  await newPatternWithStroke(pg, 'Bunny scarf', 'Scarves');
  await startKnitting(pg); for (let i = 0; i < 5; i++) await pg.click('#knitNext'); await pg.click('#knitBack');
  await openFiles(pg); const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#backupBtn')]);
  assert.match(dl.suggestedFilename(), /^stitch-chart-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = path.join(require('os').tmpdir(), 'sc-backup.json'); await dl.saveAs(file);
  await pg.evaluate(async () => { localStorage.clear(); await new Promise(r => { const q = indexedDB.deleteDatabase('stitchchart'); q.onsuccess = q.onerror = q.onblocked = r; }); });
  await pg.reload(); await pg.waitForTimeout(300); await pg.mouse.click(5, 5); await pg.waitForTimeout(700); await pg.click('#homeMine');
  assert.match(await text(pg, '#tree'), /No patterns yet/);
  await openFiles(pg); await pg.click('#restoreBtn'); await pg.waitForSelector('#rdlg[open]'); await pg.setInputFiles('#restoreFile', file); await pg.waitForTimeout(500);
  assert.equal(await pg.isVisible('#rdlg'), false);
  assert.match(await text(pg, '#tree'), /Scarves \(1\).*Bunny scarf/);
  await startKnitting(pg);
  assert.match(await text(pg, '#knitRowLabel'), /Row 6 of 50 \(5 done\)/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('old Claude-page storage loads, long charts print across pages, snapshots restore as copies', async () => {
  const old = fs.readFileSync(path.join(__dirname, 'fixtures', 'backup-v1.json'), 'utf8');
  const pg = await openApp({ init: { fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('stitchchart:v1', v); sessionStorage.setItem('seeded', '1'); } }, arg: old } });
  assert.match(await text(pg, '#tree'), /Bunny scarf/);
  await openSettings(pg, 'size'); await pg.fill('#rows', '1500');   // the piece is 40 wide and print works on the piece, so this gives 19 pages again
  await pg.press('#rows', 'Tab'); await pg.waitForTimeout(800);
  await pg.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await openSettings(pg, 'pattern'); await pg.click('#printBtn'); await pg.click('#pdlg button[value=ok]'); await pg.waitForTimeout(1500);
  assert.equal(await pg.locator('#printArea img').count(), 19);
  assert.equal(await pg.evaluate(() => window.__printed), 1);
  await pg.evaluate(() => dispatchEvent(new Event('afterprint')));
  await pg.click('#clearBtn'); await pg.click('#cdlgOk'); await pg.waitForTimeout(600);
  await openFiles(pg); await pg.click('#restoreBtn'); await pg.waitForTimeout(300); await pg.click('#rSnaps button'); await pg.waitForTimeout(600);
  assert.match(await text(pg, '#tree'), /Bunny scarf \([A-Z][a-z]{2} \d{1,2}\)/);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('presets: round hat crown gaps, Shape tool, whole sweater board', async () => {
  const pg = await openApp({ skipHome: false });
  await pg.locator('.tile', { hasText: 'Hat' }).click(); await pg.locator('.card', { hasText: 'Snowflake beanie' }).click(); await closeName(pg); await pg.waitForTimeout(400);
  assert.equal(await pg.inputValue('#patName'), 'Snowflake beanie');
  await pg.click('#knitBtn');
  assert.equal(await pg.evaluate(() => document.querySelector('[name=kHow]:checked').value), 'round');
  await pg.click('#kdlg button[value=ok]'); await pg.waitForTimeout(200);
  assert.match(await text(pg, '#knitDir'), /In the round/);
  for (let i = 0; i < 64; i++) await pg.keyboard.press('ArrowRight');   // knit mode works on the piece alone, no mat rows
  assert.match(await text(pg, '#knitRuns'), /gap of 5/);
  await pg.click('#knitBack');

  await pg.click('#homeBtn'); await pg.locator('.tile', { hasText: 'Triangle scarf' }).click(); await pg.locator('.card', { hasText: 'Heart kerchief' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  await pg.click('[data-tool=shape]');
  const count = async () => +(await text(pg, '#stCount')).match(/of (\d+)/)[1];
  const before = await count();
  const cell = await pg.evaluate(() => { const b = cur.pieces[0].box; return [b.q + Math.floor(b.w / 2), b.r + 3]; });   // a stitch near the top middle of the piece
  const b = await cellPoint(pg, cell[0], cell[1]);
  await pg.mouse.click(b.x, b.y); const mid = await count();
  await pg.mouse.click(b.x, b.y); const end = await count();
  assert.deepEqual([mid, end], [before - 1, before]);

  await pg.click('#homeBtn'); await pg.locator('.tile', { hasText: 'Sweater' }).click(); await pg.locator('.card', { hasText: 'Whole sweater' }).click(); await closeName(pg); await pg.waitForTimeout(300);
  assert.match(await text(pg, '#tree'), /Sweater.*4 pieces/);
  assert.equal(await pg.evaluate(() => store.folders.length), 0);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});

test('a snapshot that differs only in a piece\u2019s knitting progress can be restored', async () => {
  const pg = await openApp({ skipHome: true });
  await openFiles(pg); await pg.click('#newPatBtn'); await pg.waitForTimeout(300);
  const r = await pg.evaluate(async () => {
    const text = JSON.stringify(serialized(false)), o = JSON.parse(text);
    o.patterns.forEach(p => { if (p.id === cur.id) p.pieces[0].knit = { row: 7, done: {} }; });
    await idb.put('snap:2026-01-01', JSON.stringify(o));
    const n = store.patterns.length; await restoreSnapshot('2026-01-01');
    return { n, after: store.patterns.length };
  });
  assert.equal(r.after, r.n + 1);
  assert.deepEqual(pg.errors, []);
  await pg.ctx.close();
});
