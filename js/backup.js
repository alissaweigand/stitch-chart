// Saving files, backups, restore and daily snapshots.
/* ---------- files: save to the device ---------- */
async function offerFile(filename, data, mime){
  if(downloads){
    try{ await downloads.save({filename, data}); return true; }
    catch(e){ if(e && e.code==='declined') return false; }
  }
  try{
    const blob = data instanceof Blob ? data : new Blob([data], {type: mime || 'application/octet-stream'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return true;
  }catch(e){ toast('Saving files isn\u2019t available here.'); return false; }
}

/* ---------- back up and restore ---------- */
function noteBackup(){
  const n = $('backupNote'); if(!n) return;
  if(syncOn()){ n.textContent = ''; return; }
  const lb = store.lastBackup || 0; let lc = 0; store.patterns.forEach(p => { if((p.updated||0) > lc) lc = p.updated; });
  if(!store.patterns.length){ n.textContent = 'Back up saves everything to one file.'; n.classList.remove('warn'); return; }
  if(lc > lb && Date.now() - lb > 3*864e5){
    n.textContent = (lb ? `Not backed up since ${new Date(lb).toLocaleDateString()}.` : 'Not backed up yet.') + ' Back up now, or turn on sync.';
    n.classList.add('warn');
  } else { n.textContent = lb ? 'Last backup: ' + new Date(lb).toLocaleString() : ''; n.classList.remove('warn'); }
}
$('backupBtn').onclick = async () => {
  const data = JSON.stringify(Object.assign({app:'stitch-chart', format:1, savedAt:new Date().toISOString()}, serialized(true)));
  if(await offerFile(`stitch-chart-backup-${today()}.json`, data, 'application/json')){
    store.lastBackup = Date.now(); save(true); noteBackup(); toast('Backup saved.');
  }
};
function mergeBackup(s){
  let added = 0, updated = 0, kept = 0;
  store.yarns = mergeYarns(store.yarns, s.yarns || []);
  (s.folders||[]).forEach(f => { if(f && f.id && !store.folders.some(x => x.id===f.id)) store.folders.push({id:String(f.id), name:String(f.name||'Folder'), updated:f.updated||Date.now()}); });
  s.patterns.forEach(p => {
    if(!p || !p.id || !p.cols || !p.rows) return;
    if(p.packed){ p.cells = unpackCells(p.packed, p.cols*p.rows); delete p.packed; }
    if(!Array.isArray(p.cells)) return;
    if(store.deleted && store.deleted[p.id]) delete store.deleted[p.id];
    const i = store.patterns.findIndex(x => x.id===p.id);
    if(i<0){ store.patterns.push(p); added++; }
    else if((p.updated||0) > (store.patterns[i].updated||0)){ store.patterns[i] = p; updated++; }
    else kept++;
  });
  save(); renderTree(); fillMoveTo();
  if(cur && !store.patterns.includes(cur.board || cur)){ const n = store.patterns.find(x => x.id===cur.id); if(n) openPattern(n); }
  else if(!cur && store.patterns.length) openPattern(store.patterns[store.patterns.length-1]);
  toast(`Restored: ${added} added, ${updated} updated` + (kept ? `, ${kept} already up to date` : '') + '.');
}
$('rFile').onclick = () => $('restoreFile').click();
$('restoreFile').onchange = () => {
  const f = $('restoreFile').files[0]; $('restoreFile').value = ''; if(!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    let s; try{ s = JSON.parse(fr.result); }catch(e){ s = null; }
    if(!s || !Array.isArray(s.patterns)){ toast('That file isn\u2019t a Stitch Chart backup.'); return; }
    if($('rdlg').open) $('rdlg').close();
    mergeBackup(s);
  };
  fr.readAsText(f);
};
const dayLabel = (day, long) => new Date(day + 'T12:00').toLocaleDateString(undefined, long ? {weekday:'short', month:'short', day:'numeric'} : {month:'short', day:'numeric'});
$('restoreBtn').onclick = async () => {
  const box = $('rSnaps'); box.textContent = '';
  let list = []; try{ list = (await idb.get('snaps')) || []; }catch(e){}
  if(!list.length){ const p = document.createElement('p'); p.className = 'ratioinfo'; p.textContent = 'No snapshots yet. The first one is taken today.'; box.append(p); }
  list.slice().reverse().forEach(day => {
    const row = document.createElement('div'); row.className = 'snaprow';
    const nm = document.createElement('span'); nm.textContent = dayLabel(day, true) + (day===today() ? ' (today)' : '');
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Restore as copies'; b.onclick = () => restoreSnapshot(day);
    row.append(nm, b); box.append(row);
  });
  const h = $('rHist');
  if(syncOn()){
    h.hidden = false; h.textContent = 'Every synced version is also kept on GitHub: ';
    const a = document.createElement('a'); a.href = `https://github.com/${encodeURIComponent(store.sync.owner)}/${encodeURIComponent(store.sync.repo)}/commits`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'see the history';
    h.append(a, '.');
  } else h.hidden = true;
  $('rdlg').returnValue = ''; $('rdlg').showModal();
};
async function restoreSnapshot(day){
  let s = null; try{ s = JSON.parse(await idb.get('snap:' + day)); }catch(e){}
  if(!s || !Array.isArray(s.patterns)){ toast('That snapshot couldn\u2019t be read.'); return; }
  const label = dayLabel(day); let n = 0;
  s.patterns.forEach(p => {
    if(!p || !p.packed) return;
    const now = store.patterns.find(x => x.id===p.id);
    if(now && JSON.stringify(packCells(now.cells))===JSON.stringify(p.packed) && JSON.stringify(now.knit||null)===JSON.stringify(p.knit||null) && JSON.stringify(now.pieces||null)===JSON.stringify(p.pieces||null)) return;
    p.cells = unpackCells(p.packed, p.cols*p.rows); delete p.packed;
    p.id = uid(); p.name = `${p.name} (${label})`; p.updated = Date.now();
    if(p.folderId && !store.folders.some(f => f.id===p.folderId)) p.folderId = null;
    store.patterns.push(p); n++;
  });
  $('rdlg').close(); save(); renderTree();
  toast(n ? `Added ${n} pattern${n>1?'s':''} from ${label}.` : 'Nothing in that snapshot differs from what you have now.');
}

