// Syncing the library through a private GitHub repository.
/* ---------- sync with a private GitHub repository ---------- */
const TOKEN_KEY = 'stitchchart:ghtoken';
let syncing = false, syncAgain = false, syncTimer = null, syncState = '';
function ghToken(){ try{ return localStorage.getItem(TOKEN_KEY) || ''; }catch(e){ return ''; } }
function syncOn(){ return !!(store.sync && store.sync.owner && store.sync.repo && ghToken()); }
function b64encode(str){ const bytes = new TextEncoder().encode(str); let bin = ''; for(let i=0;i<bytes.length;i+=0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000)); return btoa(bin); }
function b64decode(b64){ const bin = atob(String(b64).replace(/\s/g,'')); const bytes = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }
async function gh(path, opts){
  const o = opts || {}, S = o.cfg || store.sync, tok = (o.cfg && o.cfg.token) || ghToken();
  const headers = {Authorization: 'Bearer ' + tok, Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
  if(o.body) headers['Content-Type'] = 'application/json';
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(S.owner)}/${encodeURIComponent(S.repo)}${path}`, {method: o.method || 'GET', cache: 'no-store', headers, body: o.body ? JSON.stringify(o.body) : undefined});
  if(o.allow404 && r.status===404) return null;
  if(!r.ok){ let msg = ''; try{ msg = (await r.json()).message || ''; }catch(e){} const err = new Error(msg || ('GitHub answered ' + r.status)); err.status = r.status; throw err; }
  if(r.status===204) return null;
  return o.raw ? r.text() : r.json();
}
function setSync(text, bad){ syncState = text; const n = $('syncNote'); if(n){ n.textContent = text; n.classList.toggle('warn', !!bad); } }
function scheduleSync(ms){ if(!syncOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms==null ? 4000 : ms); }
async function putFile(path, content, sha, message){
  const body = {message, content: b64encode(content)}; if(sha) body.sha = sha;
  try{ return await gh('/contents/' + path, {method:'PUT', body}); }
  catch(e){
    if(e.status!==409 && e.status!==422) throw e;
    const meta = await gh('/contents/' + path, {allow404:true});   // the file is there under another version: write over it
    if(!meta || meta.sha===sha) throw e;
    body.sha = meta.sha; return gh('/contents/' + path, {method:'PUT', body});
  }
}
const folderKey = list => JSON.stringify(list.map(f => [f.id, String(f.name||'Folder'), f.updated||0]).sort());
async function syncNow(){
  if(!syncOn()) return;
  if(syncing){ syncAgain = true; return; }
  syncing = true; syncAgain = false; clearTimeout(syncTimer); setSync('Syncing\u2026');
  try{
    const S = store.sync; S.seen = S.seen || {}; store.deleted = store.deleted || {};
    const meta = await gh('/contents/index.json', {allow404:true});
    const idx = meta ? JSON.parse(b64decode(meta.content)) : {};
    idx.folders = idx.folders || []; idx.patterns = idx.patterns || {}; idx.deleted = idx.deleted || {};
    let changedLocal = false, changedRemote = !meta;

    // deletions: the newest mark wins over an older version
    const del = Object.assign({}, idx.deleted);
    for(const [id, t] of Object.entries(store.deleted)) if(!del[id] || t > del[id]) del[id] = t;
    if(JSON.stringify(del) !== JSON.stringify(idx.deleted)) changedRemote = true;
    for(const [id, t] of Object.entries(del)){
      const lp = store.patterns.find(p => p.id===id);
      if(lp && (lp.updated||0) <= t){ store.patterns = store.patterns.filter(p => p!==lp); if(cur && (cur.board || cur)===lp) closePattern(); changedLocal = true; }
      const lf = store.folders.find(f => f.id===id);
      if(lf && (lf.updated||0) <= t){ store.folders = store.folders.filter(f => f!==lf); store.patterns.forEach(p => { if(p.folderId===id) p.folderId = null; }); changedLocal = true; }
    }

    // folders: the most recent name wins
    const fmap = new Map();
    idx.folders.forEach(f => { if(!(del[f.id] >= (f.updated||0))) fmap.set(f.id, f); });
    store.folders.forEach(f => { const r = fmap.get(f.id); if(!r || (f.updated||0) > (r.updated||0)) fmap.set(f.id, f); });
    const merged = [...fmap.values()].map(f => ({id:f.id, name:String(f.name||'Folder'), updated:f.updated||0}));
    if(folderKey(merged) !== folderKey(idx.folders)) changedRemote = true;
    if(folderKey(merged) !== folderKey(store.folders)){ store.folders = merged.map(f => Object.assign({}, f)); changedLocal = true; }

    // yarns: newest version of each wins; removed ones stay removed
    const ymerged = mergeYarns((store.yarns || []).filter(y => !(del[y.id] >= (y.updated||0))), (idx.yarns || []).filter(y => !(del[y.id] >= (y.updated||0))));
    const ykey = list => JSON.stringify((list || []).map(y => [y.id, y.updated||0]).sort());
    if(ykey(ymerged) !== ykey(idx.yarns)) changedRemote = true;
    if(ykey(ymerged) !== ykey(store.yarns)){ store.yarns = ymerged; renderYarns(); changedLocal = true; }

    // bring in patterns that are newer on GitHub
    for(const [id, rem] of Object.entries(idx.patterns)){
      if(del[id] && del[id] >= rem.updated) continue;
      const lp = store.patterns.find(p => p.id===id), seen = S.seen[id] || 0, lu = lp ? (lp.updated||0) : 0;
      if(lp && lu === rem.updated) continue;
      if(lp && rem.updated <= seen) continue;              // only this device changed it: it is sent below
      if(lp && !seen && lu > rem.updated) continue;        // first sync on this device and ours is newer
      const both = lp && seen && lu > seen;                // changed here and elsewhere since the last sync
      const rp = JSON.parse(await gh('/contents/patterns/' + encodeURIComponent(id) + '.json', {raw:true}));
      if(rp.packed){ rp.cells = unpackCells(rp.packed, rp.cols*rp.rows); delete rp.packed; }
      if(both){
        // keep this device's version and save the other one beside it, so neither is lost
        const copy = Object.assign({}, rp, {id: uid(), name: rp.name + ' (other device)', updated: Date.now()});
        store.patterns.push(copy); lp.updated = Math.max(Date.now(), rem.updated + 1); S.seen[id] = rem.updated;
      } else if(lp){
        const i = store.patterns.indexOf(lp); store.patterns[i] = rp; S.seen[id] = rp.updated;
        if(cur && (cur.board || cur)===lp){ const wasKnit = knit, pid = cur.piece && cur.piece.id; openPattern(rp); const rec = wasKnit && (rp.pieces || []).find(r => r.id===pid); if(rec) knitPiece(rec); }
      } else { store.patterns.push(rp); S.seen[id] = rp.updated; }
      changedLocal = true;
    }

    // send patterns that are newer here
    for(const p of store.patterns.slice()){
      const rem = idx.patterns[p.id], u = p.updated || 0;
      if(rem && rem.updated >= u){ S.seen[p.id] = Math.max(S.seen[p.id]||0, rem.updated); continue; }
      if(del[p.id] && del[p.id] >= u) continue;
      const o = Object.assign({}, p); o.packed = packCells(p.cells); delete o.cells;
      const res = await putFile('patterns/' + p.id + '.json', JSON.stringify(o), rem && rem.sha, `Save \u201c${p.name}\u201d`);
      idx.patterns[p.id] = {updated: u, sha: res.content.sha, name: p.name}; S.seen[p.id] = u; changedRemote = true;
    }

    // remove deleted patterns from GitHub (their history stays)
    for(const [id, t] of Object.entries(del)){
      const rem = idx.patterns[id]; if(!rem || rem.updated > t) continue;
      try{ await gh('/contents/patterns/' + encodeURIComponent(id) + '.json', {method:'DELETE', body:{message:`Delete \u201c${rem.name || id}\u201d`, sha: rem.sha}}); }
      catch(e){ if(e.status!==404 && e.status!==409 && e.status!==422) throw e; }
      delete idx.patterns[id]; changedRemote = true;
    }

    if(changedRemote){
      Object.assign(idx, {format:1, folders: merged, yarns: ymerged, deleted: del, updated: Date.now()});
      const body = {message: 'Update library', content: b64encode(JSON.stringify(idx))}; if(meta) body.sha = meta.sha;
      try{ await gh('/contents/index.json', {method:'PUT', body}); }
      catch(e){ if(e.status===409 || e.status===422) syncAgain = true; else throw e; }   // another device wrote first: go again
    }
    store.deleted = del; S.last = Date.now();
    if(changedLocal){
      renderTree(); fillMoveTo();
      if(cur) draw(); else if(store.patterns.length) openPattern(store.patterns.slice().sort((a,b)=>b.updated-a.updated)[0]);
    }
    save(true);
    setSync('Synced ' + new Date().toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}));
  }catch(e){
    if(e instanceof TypeError || !navigator.onLine) setSync('Offline. Changes will sync when you\u2019re back online.', true);
    else if(e.status===401) setSync('The sync key expired or was removed. Open Sync to paste a new one.', true);
    else if(e.status===403 || e.status===404) setSync('This key can\u2019t save to the sync repository. Open Sync to check it.', true);
    else setSync('Sync didn\u2019t finish: ' + e.message, true);
  }finally{
    syncing = false; if(syncAgain) scheduleSync(1500);
  }
}
$('syncBtn').onclick = () => {
  const S = store.sync || {};
  $('sOwner').value = S.owner || ''; $('sRepo').value = S.repo || 'stitch-chart-data'; $('sToken').value = '';
  $('sToken').placeholder = ghToken() ? 'Saved on this device (paste to replace)' : 'github_pat_\u2026';
  $('sOff').hidden = !syncOn(); $('sMsg').textContent = syncOn() ? syncState : ''; $('sMsg').classList.remove('warn');
  $('sdlg').returnValue = ''; $('sdlg').showModal();
};
$('sConnect').onclick = async () => {
  const owner = $('sOwner').value.trim(), repo = $('sRepo').value.trim() || 'stitch-chart-data', token = $('sToken').value.trim() || ghToken(), msg = $('sMsg');
  const fail = t => { msg.textContent = t; msg.classList.add('warn'); };
  if(!owner || !token) return fail('Enter your GitHub username and an access key.');
  msg.classList.remove('warn'); msg.textContent = 'Checking\u2026';
  try{
    const info = await gh('', {cfg:{owner, repo, token}});
    if(!info.private) return fail('That repository is public, so anyone could see your designs. Use a private one.');
  }catch(e){
    return fail(e.status===401 ? 'GitHub didn\u2019t accept that key.' : e.status===404 ? 'No repository by that name that this key can see.' : (e instanceof TypeError ? 'Couldn\u2019t reach GitHub. Check your connection.' : e.message));
  }
  try{ localStorage.setItem(TOKEN_KEY, token); }catch(e){ return fail('This browser won\u2019t keep the key. Try another browser.'); }
  if(!store.sync || store.sync.owner!==owner || store.sync.repo!==repo) store.sync = {owner, repo, seen:{}};
  save(true); noteBackup(); $('sdlg').close(); toast('Sync is on.'); syncNow();
};
$('sOff').onclick = () => {
  try{ localStorage.removeItem(TOKEN_KEY); }catch(e){}
  store.sync = null; save(true); setSync(''); noteBackup(); $('sdlg').close();
  toast('Sync is off on this device. Your designs stay here and on GitHub.');
};
setInterval(() => { if(document.visibilityState==='visible') syncNow(); }, 90000);
document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible') syncNow(); });
window.addEventListener('online', () => syncNow());

