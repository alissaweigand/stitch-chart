// Shared helpers, the library in memory, and saving it on this device.
const $ = id => document.getElementById(id);
const KEY = 'stitchchart:v1';
const uid = () => Math.random().toString(36).slice(2,10);
const PRESETS = {square:[20,20],'20x28':[20,28],'18x24':[18,24],'20x25':[20,25],'20x40':[20,40]};
const DEFAULT_PALETTE = ['#2B2D42','#C8102E','#F2C14E','#2E8B57','#F6F1EB','#4F7CAC'];
const NS = '-';   // a "no stitch" cell: outside a triangle, a hat crown, a neckline…
const hatchCache = new WeakMap();
function hatch(x){
  let pat = hatchCache.get(x); if(pat) return pat;
  const t = document.createElement('canvas'); t.width = t.height = 8; const tx = t.getContext('2d');
  tx.fillStyle = '#EFE6D8'; tx.fillRect(0,0,8,8); tx.strokeStyle = '#D3C4AC'; tx.lineWidth = 1.2;
  tx.beginPath(); tx.moveTo(-2,10); tx.lineTo(10,-2); tx.moveTo(-2,2); tx.lineTo(2,-2); tx.moveTo(6,10); tx.lineTo(10,6); tx.stroke();
  pat = x.createPattern(t, 'repeat'); hatchCache.set(x, pat); return pat;
}
const fillOf = (x, c) => c===NS ? hatch(x) : displayColour(cur, c);

let store = {folders:[], patterns:[], open:{}, yarns:[]};
let cur = null, tool = 'paint', swatch = 0;
let undo = [], redo = [], downloads = null, saveTimer = null;

/* ---------- storage ---------- */
function packCells(cells){ const pal = [], idx = new Map(), out = []; let prev = null, n = 0;
  const flush = () => { if(n){ out.push(n===1 ? String(prev) : prev + '*' + n); } };
  for(const c of cells){ let k = idx.get(c); if(k===undefined){ k = pal.length; pal.push(c); idx.set(c,k); } if(k===prev) n++; else { flush(); prev = k; n = 1; } }
  flush(); return {pal, runs: out.join(',')}; }
function unpackCells(o, len){ const cells = []; if(o && o.runs){ for(const t of o.runs.split(',')){ const [k, n] = t.split('*'); const v = o.pal[+k] ?? ''; for(let i=0, m = n ? +n : 1; i<m; i++) cells.push(v); } } while(cells.length<len) cells.push(''); cells.length = len; return cells; }
const idb = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('stitchchart', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction('kv', mode), st = tx.objectStore('kv'); let out; const q = fn(st); if(q) q.onsuccess = () => { out = q.result; }; tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); };
  return { get: k => run('readonly', st => st.get(k)), put: (k, v) => run('readwrite', st => { st.put(v, k); }), del: k => run('readwrite', st => { st.delete(k); }) };
})();
function today(){ return new Date().toLocaleDateString('en-CA'); }
async function dailySnapshot(text){
  try{
    const list = (await idb.get('snaps')) || [], day = today();
    if(list.includes(day)) return;
    await idb.put('snap:' + day, text); list.push(day); list.sort();
    while(list.length > 14) await idb.del('snap:' + list.shift());
    await idb.put('snaps', list);
  }catch(e){}
}
async function load(){
  let text = null;
  try{ text = await idb.get('library'); }catch(e){}
  if(!text){ try{ text = localStorage.getItem(KEY); }catch(e){} }
  try{
    const s = JSON.parse(text);
    if(s && s.patterns){ s.patterns.forEach(p => { if(p.packed){ p.cells = unpackCells(p.packed, p.cols*p.rows); delete p.packed; } }); store = Object.assign({folders:[],patterns:[],open:{},deleted:{},yarns:[]}, s); dailySnapshot(text); }
  }catch(e){}
}
function save(noSync){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const text = JSON.stringify(serialized(false));
    try{ await idb.put('library', text); try{ localStorage.removeItem(KEY); }catch(e){} $('stSaved').textContent = 'Saved'; dailySnapshot(text); }
    catch(e){
      try{ localStorage.setItem(KEY, text); $('stSaved').textContent = 'Saved'; }
      catch(e2){ $('stSaved').textContent = 'Could not save: storage is full. Back up, then remove a picture or two.'; }
    }
    if(!noSync) scheduleSync();
    noteBackup();
  }, 350);
}
const touchHooks = [];   // other parts (the 3D view) follow edits through these
const patternHooks = [];   // called with the pattern when one opens, or null when it closes
// A press that only puts a card or panel away must do nothing else, and neither may a finger that joins it (the
// second half of a pinch would be read as a lone touch and paint). So every touch is ignored until all have lifted.
const fingers = new Set(); let fingersMuted = false;
function swallowPress(ev){ ev.preventDefault(); ev.stopPropagation(); if(ev.pointerType === 'touch') fingersMuted = true; }
if(typeof document !== 'undefined'){
  // added first, at the capture phase, so it sees every touch before anything on the page does
  document.addEventListener('pointerdown', ev => {
    if(ev.pointerType !== 'touch') return;
    if(ev.isPrimary){ fingers.clear(); fingersMuted = false; }   // a first finger: nothing else is down
    fingers.add(ev.pointerId);
    if(fingersMuted){ ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
  const lift = ev => { if(fingers.delete(ev.pointerId) && !fingers.size) fingersMuted = false; };
  document.addEventListener('pointerup', lift, true); document.addEventListener('pointercancel', lift, true);
}
function touch(){ if(cur && !cur.board) refreshPieces(cur); if(cur) cur.updated = Date.now(); save(); touchHooks.forEach(f => f()); }
function serialized(forBackup){ const out = Object.assign({}, store, {patterns: store.patterns.map(p => { const o = Object.assign({}, p); o.packed = packCells(p.cells); delete o.cells; return o; })}); if(forBackup) delete out.sync; return out; }

/* ---------- model ---------- */
function newPattern(folderId){
  const p = {id:uid(), folderId:folderId||null, name:'Untitled pattern', cols:0, rows:0, zoom:14,
    preset:'20x28', gsts:20, grows:28, major:10, numbers:true, palette:DEFAULT_PALETTE.slice(),
    cells:[], pieces:[], image:null, updated:Date.now(), fit:1};
  addPiece(p, {name:'Untitled pattern', kind:'rect', round:false, note:'', cells:new Array(40*50).fill(''), cols:40, rows:50});
  store.patterns.push(p); return p;
}
function aspect(p){ return Math.max(.2, Math.min(3, p.gsts / p.grows)); }
function cellW(p){ return p.zoom; }
function cellH(p){ return p.zoom * aspect(p); }

