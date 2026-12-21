// The yarn shelf: yarns you own, and stitches that use them.
// A stitch painted with a yarn stores the token "y:<yarnId>". Each pattern keeps its own copy of the
// yarns it uses (p.yarns), so its chart still shows the right colours if a yarn leaves the shelf.

const yarnToken = id => 'y:' + id;
const isYarn = v => typeof v === 'string' && v.startsWith('y:');

function yarnOf(p, v){
  if(!isYarn(v)) return null;
  const id = v.slice(2), snap = p && p.yarns && p.yarns[id], live = (store.yarns || []).find(y => y.id === id);
  if(live) return {name: live.name, colours: live.colours, design: snap ? snap.design : live.colours[0].hex};
  return snap || null;
}
function hexToRgb(h){ return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function rgbToHex(c){ return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
// the colour a yarn reads as from a little way off: its share-weighted average
function mixHex(colours){
  if(colours.length === 1) return colours[0].hex.toUpperCase();
  const t = [0, 0, 0]; let s = 0;
  colours.forEach(c => { const rgb = hexToRgb(c.hex); for(let i = 0; i < 3; i++) t[i] += rgb[i] * c.share; s += c.share; });
  return rgbToHex(t.map(v => v / (s || 1)));
}
function displayColour(p, v, opts){
  if(!isYarn(v)) return v;
  const y = yarnOf(p, v);
  if(!y) return '#9AA0AA';
  if(opts && opts.contrast && y.design) return y.design;
  return mixHex(y.colours);
}

/* ---------- the shelf ---------- */
function addYarn(y){
  store.yarns = store.yarns || [];
  const yarn = {id: y.id || uid(), name: String(y.name || 'Yarn'), brand: String(y.brand || ''), colours: y.colours.map(c => ({hex: c.hex.toUpperCase(), share: +c.share || 1})), url: y.url || '', photo: y.photo || '', updated: Date.now()};
  store.yarns.push(yarn); save(); renderYarns(); return yarn;
}
function updateYarn(id, changes){
  const y = (store.yarns || []).find(y => y.id === id); if(!y) return null;
  Object.assign(y, changes, {updated: Date.now()});
  // patterns using it pick up the change in their own copy too
  store.patterns.forEach(p => { if(p.yarns && p.yarns[id]){ p.yarns[id].name = y.name; p.yarns[id].colours = y.colours; p.updated = Date.now(); } });
  save(); renderYarns(); if(cur){ renderPalette(); draw(); } return y;
}
function deleteYarn(id){
  store.yarns = (store.yarns || []).filter(y => y.id !== id);
  (store.deleted = store.deleted || {})[id] = Date.now();
  save(); renderYarns();
}
// newest version of each yarn wins; yarns only one side has are kept
function mergeYarns(local, remote){
  const m = new Map();
  (remote || []).forEach(y => m.set(y.id, y));
  (local || []).forEach(y => { const r = m.get(y.id); if(!r || (y.updated || 0) > (r.updated || 0)) m.set(y.id, y); });
  return [...m.values()];
}

/* ---------- yarns on a pattern's palette ---------- */
function linkSwatch(p, slot, yarnId){
  const y = (store.yarns || []).find(y => y.id === yarnId); if(!y) return;
  const old = p.palette[slot], tok = yarnToken(yarnId);
  const design = isYarn(old) ? (yarnOf(p, old) || {}).design || mixHex(y.colours) : old;
  p.cells = p.cells.map(c => c === old ? tok : c);
  const b = p.board || p; b.yarns = b.yarns || {};   // on a piece view the board owns the yarns
  b.yarns[yarnId] = {name: y.name, colours: y.colours, design};
  p.palette[slot] = tok; p.updated = Date.now();
}
function unlinkSwatch(p, slot){
  const tok = p.palette[slot]; if(!isYarn(tok)) return;
  const design = (yarnOf(p, tok) || {}).design || '#000000';
  p.cells = p.cells.map(c => c === tok ? design : c);
  p.palette[slot] = design;
  if(!p.palette.includes(tok)) delete p.yarns[tok.slice(2)];
  p.updated = Date.now();
}

/* ---------- shelf screen ---------- */
function yarnChip(colours){
  const sw = document.createElement('span'); sw.className = 'ysw';
  sw.style.background = colours.length === 1 ? colours[0].hex : `conic-gradient(${(() => { let a = 0; return colours.map(c => { const s = `${c.hex} ${a}turn ${a + c.share}turn`; a += c.share; return s; }).join(','); })()})`;
  return sw;
}
function renderYarns(){
  const el = $('yarnList'); if(!el) return; el.textContent = '';
  const ys = store.yarns || [];
  if(!ys.length){ const p = document.createElement('p'); p.className = 'ratioinfo'; p.textContent = 'No yarns yet. Add the yarns you knit with to see the chart in their real colours.'; el.append(p); return; }
  ys.forEach(y => {
    const b = document.createElement('button'); b.className = 'ychip'; b.title = 'Use this yarn for one of your colours';
    const nm = document.createElement('span'); nm.className = 'ynm'; nm.textContent = y.brand ? `${y.name} \u00b7 ${y.brand}` : y.name;
    b.append(yarnChip(y.colours), nm); b.onclick = () => openLink(y.id);
    const del = document.createElement('button'); del.className = 'quiet ydel'; del.textContent = '\u2715'; del.title = 'Remove from shelf';
    del.onclick = ev => { ev.stopPropagation(); confirm2(`Remove \u201c${y.name}\u201d from your shelf? Charts that use it keep its colours.`, () => deleteYarn(y.id), 'Remove'); };
    const row = document.createElement('div'); row.className = 'yrow'; row.append(b, del); el.append(row);
  });
}
// "Use <yarn> for which colour?" — six swatch buttons
function openLink(yarnId){
  if(!cur){ toast('Open a pattern first.'); return; }
  const y = store.yarns.find(y => y.id === yarnId), d = $('ldlg'), box = $('ldlgSw');
  $('ldlgTitle').textContent = `Use ${y.name} for which colour?`; box.textContent = '';
  cur.palette.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = displayColour(cur, c); b.title = `Colour ${i + 1}`;
    b.onclick = () => { pushUndo(); linkSwatch(cur, i, yarnId); d.close(); renderPalette(); draw(); touch(); renderTree(); toast(`${y.name} is now colour ${i + 1}.`); };
    box.append(b);
  });
  d.returnValue = ''; d.showModal();
}
// the yarns menu for one swatch (right-click or press and hold)
function openSwatchYarns(slot){
  const d = $('sydlg'), box = $('sydlgList'); box.textContent = '';
  const c = cur.palette[slot];
  $('sydlgTitle').textContent = `Colour ${slot + 1}`;
  (store.yarns || []).forEach(y => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ychip';
    const nm = document.createElement('span'); nm.className = 'ynm'; nm.textContent = y.name; b.append(yarnChip(y.colours), nm);
    b.onclick = () => { pushUndo(); linkSwatch(cur, slot, y.id); d.close(); renderPalette(); draw(); touch(); renderTree(); };
    box.append(b);
  });
  if(!(store.yarns || []).length){ const p = document.createElement('p'); p.className = 'ratioinfo'; p.textContent = 'Your shelf is empty. Add a yarn in the Yarns panel first.'; box.append(p); }
  $('sydlgUnlink').hidden = !isYarn(c);
  $('sydlgUnlink').onclick = () => { pushUndo(); unlinkSwatch(cur, slot); d.close(); renderPalette(); draw(); touch(); };
  d.returnValue = ''; d.showModal();
}
$('yarnAddColour').onclick = () => { $('ycName').value = ''; $('ycHex').value = '#2B3A6B'; $('ycdlg').returnValue = ''; $('ycdlg').showModal(); };
$('ycSave').onclick = () => {
  const name = $('ycName').value.trim() || 'My colour', hex = $('ycHex').value;
  addYarn({name, colours: [{hex, share: 1}]}); $('ycdlg').close(); touch();
};

/* ---------- add a yarn I bought ---------- */
const HELPER_KEY = 'stitchchart:helper';
const helperUrl = () => { try{ return (localStorage.getItem(HELPER_KEY) || '').replace(/\/+$/, ''); }catch(e){ return ''; } };
let bought = null;   // {brand, colour, url, colours}
function byShow(step){
  $('byNameStep').hidden = step === 'colours';
  $('byList').hidden = step !== 'results';
  $('byColours').hidden = step !== 'colours'; $('bySave').hidden = step !== 'colours';
  $('byPhoto').hidden = step === 'colours';
}
function byMessage(t){ $('byMsg').textContent = t || ''; $('byMsg').hidden = !t; }
function byQuery(){ return [$('byBrand').value.trim(), $('byColour').value.trim()].filter(Boolean).join(' '); }
function byRefreshLink(){ $('byImageSearch').href = 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(byQuery() + ' yarn'); }
$('yarnAddBought').onclick = () => {
  bought = null; $('byBrand').value = ''; $('byColour').value = ''; $('byList').textContent = '';
  byMessage(''); byShow('name'); byRefreshLink(); $('bydlg').returnValue = ''; $('bydlg').showModal(); $('byBrand').focus();
};
$('byBrand').oninput = $('byColour').oninput = byRefreshLink;
$('byColour').onkeydown = ev => { if(ev.key === 'Enter'){ ev.preventDefault(); $('bySearch').click(); } };
$('bySearch').onclick = async () => {
  const q = byQuery(); byMessage(''); byShow('name');
  if(!q){ byMessage('Type the brand and the colour name first.'); return; }
  const h = helperUrl();
  if(!h){ byMessage("Yarn search isn't set up on this device. Use a photo, or set it up in Yarn search settings."); return; }
  $('bySearch').disabled = true; $('bySearch').textContent = 'Searching\u2026';
  let res = null, status = 0;
  try{ const r = await fetch(h + '/search?q=' + encodeURIComponent(q)); status = r.status; if(r.ok) res = await r.json(); }catch(e){ status = 0; }
  $('bySearch').disabled = false; $('bySearch').textContent = 'Search';
  if(status === 429){ byMessage("This month's free searches are used up. Use a photo until next month."); return; }
  if(!res){ byMessage("Couldn't reach yarn search. Try again, or use a photo."); return; }
  if(!res.results || !res.results.length){ byMessage('No shops found for that name. Check the spelling, or use a photo.'); return; }
  const list = $('byList'); list.textContent = '';
  res.results.forEach(it => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'byres';
    const th = document.createElement('span'); th.className = 'th';
    const t = document.createElement('b'); t.textContent = it.title || it.site; const s = document.createElement('span'); s.textContent = it.site;
    b.append(th, t, s); list.append(b);
    // load the shop's photo for the card; the same photo is read when the card is picked
    const photo = fetch(h + '/photo?page=' + encodeURIComponent(it.url)).then(r => r.ok ? r.blob() : null).catch(() => null);
    photo.then(bl => { if(bl) th.style.backgroundImage = `url(${URL.createObjectURL(bl)})`; else th.classList.add('none'); });
    b.onclick = async () => {
      const bl = await photo;
      if(!bl){ byMessage("That shop's page has no photo the app can read. Pick another, or use a photo."); return; }
      readYarnPhoto(bl, it.url);
    };
  });
  byShow('results'); list.querySelector('.byres').focus();
};
async function readYarnPhoto(blob, url){
  byMessage('');
  const src = URL.createObjectURL(blob), im = new Image();
  try{ await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; }); }
  catch(e){ byMessage("That file isn't a photo the app can read. Try a JPG or PNG."); return; }
  const c = document.createElement('canvas'), s = Math.min(1, 480 / Math.max(im.naturalWidth, im.naturalHeight));
  c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
  const res = extractYarnColours(x.getImageData(0, 0, c.width, c.height));
  bought = {brand: $('byBrand').value.trim(), url: url || '', colours: res.colours};
  $('byImg').src = src; $('byName').value = $('byColour').value.trim() || 'My yarn';
  renderBoughtColours(); byShow('colours');
}
function renderBoughtColours(){
  const box = $('bySw'); box.textContent = '';
  bought.colours.forEach((c, i) => {
    const l = document.createElement('label');
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = c.hex.toLowerCase(); inp.oninput = () => { bought.colours[i].hex = inp.value.toUpperCase(); };
    const bar = document.createElement('span'); bar.className = 'bar'; const fill = document.createElement('i'); fill.style.width = Math.round(c.share * 100) + '%'; bar.append(fill);
    const pc = document.createElement('span'); pc.textContent = Math.round(c.share * 100) + '%';
    l.append(inp, bar, pc); box.append(l);
  });
}
$('byFile').onchange = () => { const f = $('byFile').files[0]; $('byFile').value = ''; if(f) readYarnPhoto(f, ''); };
$('byDrop').ondragover = ev => { ev.preventDefault(); $('byDrop').classList.add('drag'); };
$('byDrop').ondragleave = () => $('byDrop').classList.remove('drag');
$('byDrop').ondrop = ev => { ev.preventDefault(); $('byDrop').classList.remove('drag'); const f = ev.dataTransfer.files[0]; if(f) readYarnPhoto(f, ''); };
$('bySave').onclick = () => {
  if(!bought) return;
  const y = addYarn({name: $('byName').value.trim() || 'My yarn', brand: bought.brand, colours: bought.colours, url: bought.url});
  $('bydlg').close(); touch(); toast(`Added ${y.name} to your shelf.`);
};
$('yarnSettings').onclick = () => { $('ysUrl').value = helperUrl(); $('ysMsg').textContent = ''; $('ysMsg').classList.remove('warn'); $('ysdlg').returnValue = ''; $('ysdlg').showModal(); };
$('ysTest').onclick = async () => {
  const h = $('ysUrl').value.trim().replace(/\/+$/, ''), m = $('ysMsg'); m.classList.add('warn');
  if(!/^https:\/\//.test(h)){ m.textContent = 'The address should start with https://'; return; }
  m.classList.remove('warn'); m.textContent = 'Testing\u2026';
  try{
    const r = await fetch(h + '/search?q=' + encodeURIComponent('test'));
    if(r.status === 429){ m.classList.add('warn'); m.textContent = "Yarn search works, but this month's free searches are used up."; return; }
    if(r.status === 403){ m.classList.add('warn'); m.textContent = 'The helper refused this website. Check the ALLOWED_ORIGINS line in yarn-helper.js.'; return; }
    if(!r.ok) throw 0;
    await r.json(); m.textContent = 'Yarn search is working.';
  }catch(e){ m.classList.add('warn'); m.textContent = "Couldn't reach the helper at that address."; }
};
$('ysSave').onclick = () => {
  const h = $('ysUrl').value.trim().replace(/\/+$/, '');
  try{ if(h) localStorage.setItem(HELPER_KEY, h); else localStorage.removeItem(HELPER_KEY); }catch(e){}
  $('ysdlg').close(); toast(h ? 'Yarn search address saved on this device.' : 'Yarn search turned off on this device.');
};

/* ---------- painting a stitch ---------- */
const view = {contrast: (() => { try{ return localStorage.getItem('stitchchart:contrast') === '1'; }catch(e){ return false; } })()};
// a small, steady random number for each spot in each stitch, so speckle doesn't shimmer between redraws
function speckleHash(q, r, i){ let h = (q * 374761393 + r * 668265263 + i * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function paintCell(ctx, p, v, x, y, w, h, q, r, opts){
  if(!v) return;
  if(v === NS){ ctx.fillStyle = hatch(ctx); ctx.fillRect(x, y, w, h); return; }
  const contrast = opts && opts.contrast, yn = yarnOf(p, v);
  if(!yn || contrast || yn.colours.length < 2){ ctx.fillStyle = displayColour(p, v, {contrast}); ctx.fillRect(x, y, w, h); return; }
  // a multicolour yarn: the main colour, speckled with the others in proportion to how much of each the yarn has
  const cs = yn.colours.slice().sort((a, b) => b.share - a.share), tot = cs.reduce((s, c) => s + c.share, 0) || 1;
  ctx.fillStyle = cs[0].hex; ctx.fillRect(x, y, w, h);
  const n = Math.max(2, Math.min(6, Math.round(Math.min(w, h) / 3))), sw = w / n, sh = h / n;
  for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){
    let u = speckleHash(q, r, j * n + i) * tot, k = 0;
    while(k < cs.length - 1 && u > cs[k].share){ u -= cs[k].share; k++; }
    if(k === 0) continue;
    ctx.fillStyle = cs[k].hex; ctx.fillRect(x + i * sw, y + j * sh, Math.ceil(sw), Math.ceil(sh));
  }
}
$('contrastBtn').onclick = () => {
  view.contrast = !view.contrast;
  try{ localStorage.setItem('stitchchart:contrast', view.contrast ? '1' : '0'); }catch(e){}
  $('contrastBtn').setAttribute('aria-pressed', String(view.contrast)); $('contrastBtn').classList.toggle('on', view.contrast);
  if(cur){ renderPalette(); draw(); }
};
$('contrastBtn').setAttribute('aria-pressed', String(view.contrast)); $('contrastBtn').classList.toggle('on', view.contrast);
