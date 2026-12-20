// Pictures behind the chart: layers, moving and resizing, filling stitches from a picture, cropping.
/* ---------- reference image ---------- */
let replaceNext = false;
function setImage(file, replace){
  if(!cur || !file || !file.type.startsWith('image/')) { toast('That file isn’t an image.'); return; }
  const fr = new FileReader();
  fr.onload = () => {
    const im = new Image();
    im.onload = () => {
      // keep a modest copy so the library fits in browser storage; the chart only needs it as a guide
      const max = 1400, s = Math.min(1, max/Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.round(im.width*s); c.height = Math.round(im.height*s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const png = file.type==='image/png';
      const src = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
      const prev = cur.image || {}, nm = (file.name||'').replace(/\.[^.]+$/,'');
      if(replace && cur.image){ delete imgEls[cur.image.id]; Object.assign(cur.image, {src, w:null, h:null, name: nm || cur.image.name}); }
      else { cur.images.push({id:uid(), src, visible:true, opacity: prev.opacity ?? 0.5, name: nm}); cur.active = cur.images.length-1; }
      syncControls(); loadRefImage(); touch(); setLayer('picture');
    };
    im.src = fr.result;
  };
  fr.readAsDataURL(file);
}
$('imgDrop').onclick = () => { replaceNext = false; $('imgFile').click(); };
$('imgReplace').onclick = () => { replaceNext = true; $('imgFile').click(); };
$('imgFile').onchange = () => { setImage($('imgFile').files[0], replaceNext); replaceNext = false; $('imgFile').value=''; };
['imgDrop','stage'].forEach(id => {
  const el = $(id);
  el.addEventListener('dragover', e => { if(!cur) return; e.preventDefault(); el.classList.add('drag'); });
  el.addEventListener('dragleave', () => el.classList.remove('drag'));
  el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drag'); if(cur) setImage(e.dataTransfer.files[0]); });
});
$('imgVisible').onchange = () => { cur.image.visible = $('imgVisible').checked; if(!cur.image.visible) setLayer('stitches'); renderImgList(); draw(); touch(); };
$('opacity').oninput = () => { cur.image.opacity = +$('opacity').value/100; $('opVal').textContent = $('opacity').value; draw(); touch(); };
$('imgScale').oninput = () => { const fw = fitWidth('fit'); if(!fw || !cur.image || cur.image.w==null) return; scaleImage((+$('imgScale').value/100*fw)/cur.image.w); $('scVal').textContent = $('imgScale').value; draw(); touch(); };
$('imgFit').onclick = () => { fitImage('fit'); syncImageControls(); draw(); touch(); };
$('imgCover').onclick = () => { fitImage('cover'); syncImageControls(); draw(); touch(); };
$('imgCenter').onclick = () => { const I = cur.image; if(I && I.w!=null){ I.x = (cur.cols-I.w)/2; I.y = (cur.rows*aspect(cur)-I.h)/2; } draw(); touch(); };
$('imgRemove').onclick = () => confirm2('Remove this picture from the pattern? Your stitches stay.', () => { delete imgEls[cur.image.id]; cur.image = null; setLayer('stitches'); syncControls(); draw(); touch(); }, 'Remove');
$('imgCrop').onclick = () => openCrop();


/* ---------- fill chart from picture ---------- */
function pixelate(){
  const I = cur.image; if(!refImgOf() || !I || I.w==null){ toast('Add a picture first.'); return; }
  const im = refImgOf(), W = im.naturalWidth, H = im.naturalHeight;
  const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const ox = oc.getContext('2d'); ox.drawImage(im, 0, 0);
  const data = ox.getImageData(0, 0, W, H).data;
  const a = aspect(cur), K = +$('pxColors').value, ct = 1 + (+$('pxContrast').value)/100, bw = document.querySelector('[name=pxMode]:checked').value==='bw';
  const adj = v => Math.max(0, Math.min(255, (v-128)*ct + 128));
  const samples = [], where = [];
  for(let r=0;r<cur.rows;r++) for(let q=0;q<cur.cols;q++){
    if(cur.cells[r*cur.cols+q]===NS) continue;
    const ix0 = (q - I.x)/I.w*W, ix1 = (q+1 - I.x)/I.w*W, iy0 = (r*a - I.y)/I.h*H, iy1 = ((r+1)*a - I.y)/I.h*H;
    if(ix1<=0 || ix0>=W || iy1<=0 || iy0>=H) continue;
    const x0 = Math.max(0, ix0), x1 = Math.min(W, ix1), y0 = Math.max(0, iy0), y1 = Math.min(H, iy1);
    let sr=0, sg=0, sb=0, n=0; const steps = 4;
    for(let j=0;j<steps;j++) for(let i=0;i<steps;i++){
      const px = Math.min(W-1, Math.floor(x0 + (x1-x0)*(i+0.5)/steps)), py = Math.min(H-1, Math.floor(y0 + (y1-y0)*(j+0.5)/steps));
      const k = (py*W+px)*4; if(data[k+3] < 128) continue; sr += data[k]; sg += data[k+1]; sb += data[k+2]; n++;
    }
    if(!n) continue;
    samples.push([adj(sr/n), adj(sg/n), adj(sb/n)]); where.push(r*cur.cols+q);
  }
  if(bw){ // black and white: only the dark stitches get filled, everything else stays empty
    const cut = (+$('pxThresh').value)/100*255, L = c => 0.299*c[0] + 0.587*c[1] + 0.114*c[2];
    pushUndo();
    // dark stitches get your darkest colour (slots 1-5), light ones your lightest: with yarns linked, that's your two yarns
    const lum = v => { const h = displayColour(cur, v); return /^#[0-9a-f]{6}$/i.test(h) ? L([1,3,5].map(k => parseInt(h.slice(k, k+2), 16))) : 128; };
    const slots = cur.palette.slice(0, 5).filter(v => v && v !== NS).sort((a, b) => lum(a) - lum(b));
    const dark = slots[0] || '#000000', light = slots[slots.length - 1] || '#FFFFFF';
    const cells = cur.cells.slice(); let n = 0; // only the stitches under this picture change
    where.forEach((idx,i) => { if(L(samples[i]) < cut){ cells[idx] = dark; n++; } else cells[idx] = light; });
    cur.cells = cells; renderPalette(); draw(); touch(); renderTree();
    toast(n ? `Filled ${n} dark stitches and ${where.length - n} light ones.` : 'Nothing was dark enough. Raise the cutoff and try again.'); return;
  }
  if(!samples.length){ toast('The picture doesn\u2019t overlap the chart.'); return; }
  // k-means into K colors, seeded by brightness so the result is stable
  const lum = c => 0.299*c[0] + 0.587*c[1] + 0.114*c[2];
  const sorted = samples.slice().sort((p,q) => lum(p)-lum(q));
  let centers = []; for(let k=0;k<K;k++) centers.push(sorted[Math.floor((k+0.5)/K*sorted.length)].slice());
  let assign = new Array(samples.length).fill(0);
  for(let it=0; it<12; it++){
    const sum = centers.map(() => [0,0,0,0]);
    samples.forEach((s,i) => { let best=0, bd=Infinity; centers.forEach((c,k) => { const d = (s[0]-c[0])**2 + (s[1]-c[1])**2 + (s[2]-c[2])**2; if(d<bd){ bd=d; best=k; } }); assign[i]=best; const t = sum[best]; t[0]+=s[0]; t[1]+=s[1]; t[2]+=s[2]; t[3]++; });
    centers = centers.map((c,k) => sum[k][3] ? [sum[k][0]/sum[k][3], sum[k][1]/sum[k][3], sum[k][2]/sum[k][3]] : c);
  }
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2,'0')).join('');
  const order = centers.map((c,k) => k).sort((p,q) => lum(centers[q]) - lum(centers[p])); // lightest first
  const slot = {}; order.forEach((k,i) => slot[k] = i);
  pushUndo();
  const cells = cur.cells.slice(); // only the stitches under this picture change
  where.forEach((idx,i) => cells[idx] = hex(centers[assign[i]]));
  order.forEach((k,i) => cur.palette[i] = hex(centers[k]));
  cur.cells = cells; renderPalette(); draw(); touch(); renderTree();
  toast(`Filled the chart with ${K} colors — they\u2019re now in your palette.`);
}
$('pxBtn').onclick = pixelate;
$('pxColors').oninput = () => $('pxColorsVal').textContent = $('pxColors').value;
$('pxContrast').oninput = () => $('pxContrastVal').textContent = $('pxContrast').value;
$('pxThresh').oninput = () => $('pxThreshVal').textContent = $('pxThresh').value;
document.querySelectorAll('[name=pxMode]').forEach(r => r.onchange = () => { const bw = document.querySelector('[name=pxMode]:checked').value==='bw'; $('pxThreshWrap').hidden = !bw; $('pxColors').closest('.field').hidden = bw; });

/* ---------- crop ---------- */
let crop = null; // {I, im, scale, x,y,w,h in image pixels}
function openCrop(){
  const I = cur && cur.image, im = refImgOf(I); if(!I || !im){ toast('Add a picture first.'); return; }
  const W = im.naturalWidth, H = im.naturalHeight, maxW = Math.min(window.innerWidth*0.86, 560), maxH = window.innerHeight*0.6;
  const scale = Math.min(maxW/W, maxH/H, 1);
  const c = $('cropCv'); c.width = Math.round(W*scale); c.height = Math.round(H*scale); c.style.width = c.width+'px'; c.style.height = c.height+'px';
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  crop = {I, im, scale, x:0, y:0, w:W, h:H, W, H};
  layoutCrop(); $('crdlg').showModal();
}
function layoutCrop(){ const b = $('cropBox'), k = crop.scale; b.style.left = crop.x*k+'px'; b.style.top = crop.y*k+'px'; b.style.width = crop.w*k+'px'; b.style.height = crop.h*k+'px'; }
(() => {
  let g = null; const wrap = $('cropWrap');
  wrap.addEventListener('pointerdown', ev => {
    if(!crop) return; const h = ev.target.dataset && ev.target.dataset.h; if(!h && ev.target!==$('cropBox')) return;
    wrap.setPointerCapture(ev.pointerId); g = {h: h||'move', sx:ev.clientX, sy:ev.clientY, x:crop.x, y:crop.y, w:crop.w, hh:crop.h}; ev.preventDefault();
  });
  wrap.addEventListener('pointermove', ev => {
    if(!g) return; const dx = (ev.clientX-g.sx)/crop.scale, dy = (ev.clientY-g.sy)/crop.scale, min = 4;
    let {x,y,w,hh:h} = g; const R = x+w, B = y+h;
    if(g.h==='move'){ x = Math.max(0, Math.min(crop.W-w, x+dx)); y = Math.max(0, Math.min(crop.H-h, y+dy)); }
    else {
      if(g.h.includes('w')){ x = Math.max(0, Math.min(R-min, x+dx)); w = R-x; }
      if(g.h.includes('e')){ w = Math.max(min, Math.min(crop.W-x, w+dx)); }
      if(g.h.includes('n')){ y = Math.max(0, Math.min(B-min, y+dy)); h = B-y; }
      if(g.h.includes('s')){ h = Math.max(min, Math.min(crop.H-y, h+dy)); }
    }
    Object.assign(crop, {x,y,w,h}); layoutCrop();
  });
  const end = () => { g = null; }; wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
})();
$('cropReset').onclick = () => { Object.assign(crop, {x:0, y:0, w:crop.W, h:crop.H}); layoutCrop(); };
$('cropCancel').onclick = () => { $('crdlg').close(); crop = null; };
$('cropApply').onclick = () => {
  const {I, im, x, y, w, h, W, H} = crop; const cx = Math.round(x), cy = Math.round(y), cw2 = Math.max(1, Math.round(w)), ch2 = Math.max(1, Math.round(h));
  const c = document.createElement('canvas'); c.width = cw2; c.height = ch2; c.getContext('2d').drawImage(im, cx, cy, cw2, ch2, 0, 0, cw2, ch2);
  const png = I.src.startsWith('data:image/png'); const src = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
  // keep the kept region exactly where it was on the chart
  const nx = I.x + I.w*cx/W, ny = I.y + I.h*cy/H, nw = I.w*cw2/W, nh = I.h*ch2/H;
  delete imgEls[I.id]; Object.assign(I, {src, x:nx, y:ny, w:nw, h:nh});
  $('crdlg').close(); crop = null; syncControls(); loadRefImage(); touch(); toast('Picture cropped.');
};

