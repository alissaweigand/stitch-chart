// Printing or saving the chart as PDF, and exporting a PNG.
/* ---------- print or save as PDF ---------- */
// Prints the knitted piece, or the selected one, or every piece in turn (each page headed with its name).
function printPages(opt){
  const out = $('printArea'); out.textContent = '';
  const b = cur.board || cur, recs = cur.board ? [cur.piece] : selRec() ? [selRec()] : (b.pieces || []), saved = cur, imgs = [];
  try{ recs.forEach(rec => { const v = cur.board && cur.piece===rec ? cur : pieceView(b, rec); if(v){ cur = v; imgs.push(...printPiecePages(opt, out)); } }); }
  finally{ cur = saved; }
  return imgs;
}
function printPiecePages(opt, out){
  const p = cur, a = aspect(p), o = knitOpts(), unsure = readerWarning(p.board || p, p.piece), PW = 680, PH = 900, head = unsure ? 52 : 36, numW = 34, sideW = opt.marks ? 14 : 0;
  let cw = Math.min(18, (PW - 2*numW - sideW) / p.cols), ch = cw * a;
  if(ch < 4){ ch = 4; cw = ch / a; }
  const lo = Math.max(1, Math.min(p.rows, opt.from || 1)), hi = Math.max(lo, Math.min(p.rows, opt.to || p.rows));
  const per = Math.max(1, Math.floor((PH - head - 20) / ch)), pages = [];
  for(let s0 = lo; s0 <= hi; s0 += per) pages.push([s0, Math.min(hi, s0 + per - 1)]);
  const knitView = opt.view === 'knit';
  const fs = Math.min(10, Math.max(7, ch - 1)), every = ch >= 9 ? 1 : (ch >= 5 ? 5 : 10);
  return pages.map(([s0, e0], k) => {
    const n = e0 - s0 + 1, gx = numW, gy = head, GW = p.cols*cw, W = numW*2 + sideW + GW, H = head + n*ch + 14, sc = 2;
    const c = document.createElement('canvas'); c.width = Math.ceil(W*sc); c.height = Math.ceil(H*sc);
    const x = c.getContext('2d'); x.scale(sc, sc); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.textBaseline = 'top'; x.fillStyle = '#1E2430'; x.font = '600 13px Figtree, sans-serif'; x.fillText(p.name, 0, 2);
    x.fillStyle = '#5B6475'; x.font = '10px Figtree, sans-serif';
    x.fillText(`Rows ${s0}\u2013${e0} of ${p.rows}  \u00b7  page ${k+1} of ${pages.length}  \u00b7  ${knitView ? (o.round ? 'in the round: read every round right to left' : 'knitting view: even rows flipped, read every row left to right') : 'as designed'}`, 0, 19);
    if(unsure){ x.fillStyle = '#1E2430'; x.font = '600 11px Figtree, sans-serif'; x.fillText(unsure, 0, 34, W); }
    for(let i = 0; i < n; i++){
      const m = o.rowsFrom==='bottom' ? e0 - i : s0 + i, r = rowIdx(m), y = gy + i*ch, flip = knitView && !o.round && m % 2 === 0;
      for(let q = 0; q < p.cols; q++){ const v = p.cells[r*p.cols + (flip ? p.cols-1-q : q)]; if(v) paintCell(x, p, v, gx + q*cw, y, cw + 0.3, ch + 0.3, q, r); }
      if(opt.marks){
        const front = sideOf(m) === 'front', bx = gx + GW + 3, bh = Math.max(2, ch - 1.4);
        x.fillStyle = front ? '#3B2F26' : '#fff'; x.fillRect(bx, y + 0.7, 9, bh);
        x.strokeStyle = '#3B2F26'; x.lineWidth = 0.7; x.strokeRect(bx + 0.35, y + 1.05, 8.3, bh - 0.7);
        if(ch >= 9){ x.fillStyle = front ? '#fff' : '#3B2F26'; x.font = '600 7px Figtree, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(front ? 'F' : 'B', bx + 4.5, y + ch/2); }
      }
      if(m % every === 0 || m === s0 || m === e0){
        x.fillStyle = '#5B6475'; x.font = fs + 'px Figtree, sans-serif'; x.textBaseline = 'middle';
        x.textAlign = 'right'; x.fillText(m, gx - 4, y + ch/2); x.textAlign = 'left'; x.fillText(m, gx + GW + sideW + 4, y + ch/2);
      }
      x.textAlign = 'left';
    }
    x.strokeStyle = '#C9CFDA'; x.lineWidth = 0.5; x.beginPath();
    for(let q = 0; q <= p.cols; q++){ x.moveTo(gx + q*cw, gy); x.lineTo(gx + q*cw, gy + n*ch); }
    for(let i = 0; i <= n; i++){ x.moveTo(gx, gy + i*ch); x.lineTo(gx + GW, gy + i*ch); }
    x.stroke();
    if(p.major > 0){
      x.strokeStyle = '#5B6475'; x.lineWidth = 1; x.beginPath();
      for(let q = 0; q <= p.cols; q++) if(q % p.major === 0){ x.moveTo(gx + q*cw, gy); x.lineTo(gx + q*cw, gy + n*ch); }
      for(let i = 0; i < n; i++){ const m = o.rowsFrom==='bottom' ? e0 - i : s0 + i; if(m % p.major === 0){ const yy = gy + (o.rowsFrom==='bottom' ? i : i + 1)*ch; x.moveTo(gx, yy); x.lineTo(gx + GW, yy); } }
      x.stroke();
    }
    x.strokeStyle = '#5B6475'; x.lineWidth = 1; x.strokeRect(gx, gy, GW, n*ch);
    const img = new Image(); img.alt = `${p.name}, rows ${s0} to ${e0}`; img.style.width = W + 'px'; img.src = c.toDataURL('image/png'); out.append(img);
    return img;
  });
}
$('printBtn').onclick = () => {
  if(!cur) return;
  const recs = cur.board ? [cur.piece] : selRec() ? [selRec()] : (cur.pieces || []);
  if(!recs.length){ toast(PICK_MSG); return; }
  const most = Math.max(...recs.map(r => r.box.h));   // with no piece chosen the range is clamped to each piece's own rows
  $('pFrom').value = 1; $('pTo').value = most; $('pFrom').max = most; $('pTo').max = most;
  $('pdlg').returnValue = ''; $('pdlg').showModal();
};
$('pdlg').addEventListener('close', async () => {
  if($('pdlg').returnValue !== 'ok' || !cur) return;
  const imgs = printPages({view: document.querySelector('[name=pView]:checked').value, from: +$('pFrom').value, to: +$('pTo').value, marks: $('pMarks').checked});
  await Promise.all(imgs.map(i => i.decode ? i.decode().catch(()=>{}) : null));
  if(window.claude){ toast('Printing works in the website version of Stitch Chart.'); return; }
  window.print();
});
window.addEventListener('afterprint', () => { $('printArea').textContent = ''; });


/* ---------- export ---------- */
$('exportBtn').onclick = async () => {
  if(!cur) return;
  const c = draw(true); const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if(await offerFile((cur.name||'chart').replace(/[^\w\- ]+/g,'') + '.png', blob, 'image/png')) toast('Chart exported.');
};

