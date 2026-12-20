// Start-up. Loaded last, after every other file.
/* ---------- misc ---------- */
let toastT; function toast(msg){ const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove('show'), 2200); }

(async () => {
  await load();
  try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist(); }catch(e){}
  renderTree(); fillMoveTo(); noteBackup(); renderYarns();
  const last = store.patterns.slice().sort((a,b)=>b.updated-a.updated)[0];
  if(last) openPattern(last);
  if(syncOn()){ setSync('Sync is on'); syncNow(); }
  showHome(); runSplash();
})();
if('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(()=>{});
