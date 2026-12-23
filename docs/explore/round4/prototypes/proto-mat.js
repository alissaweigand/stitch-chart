// PROTOTYPE ONLY: cutting-mat border, fine surface, table wood.
const MATV = localStorage.getItem('proto:mat') || 'B';
const WOOD = localStorage.getItem('proto:wood') || 'walnut';
const protoPhone = () => innerWidth < 600;
const matBand = () => MATV === 'A' ? (protoPhone() ? 11 : 16) : (protoPhone() ? 19 : 26);
const MAT_R = 11;
function protoRnd(seed){ return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const speck = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = protoRnd(5);
  for(let i = 0; i < 5200; i++){ x.fillStyle = r() < .5 ? `rgba(255,255,240,${.05 + r()*.09})` : `rgba(30,55,35,${.05 + r()*.09})`; const s = r() < .9 ? .7 : 1.3; x.fillRect(r()*256, r()*256, s, s); }
  return c; })();
// surface of the mat, under the pieces: grain anchored to the mat (not the board) and, in B, faint angle lines
function matSurface(x, x0, y0, x1, y1){
  x.save(); x.translate(x0, y0); const W = x1 - x0, H = y1 - y0;
  x.fillStyle = x.createPattern(speck, 'repeat'); x.fillRect(0, 0, W, H);
  if(MATV === 'B'){
    const b = matBand(); x.beginPath(); x.rect(b, b, W - 2*b, H - 2*b); x.clip();
    x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = 1; x.fillStyle = 'rgba(255,255,255,.34)'; x.font = '9px Figtree, sans-serif';
    for(const a of [30, 45, 60]){ const t = a * Math.PI/180, L = Math.min((H - 2*b) / Math.sin(t), (W - 2*b) / Math.cos(t));
      x.beginPath(); x.moveTo(b, H - b); x.lineTo(b + L*Math.cos(t), H - b - L*Math.sin(t)); x.stroke();
      const d = Math.min(L - 26, 96 + a); x.fillText(a + '°', b + d*Math.cos(t) + 4, H - b - d*Math.sin(t) + 4); }
  }
  x.restore();
}
// the printed border, origin at the mat's top left. o: {bx, by: the board's 0 in mat px; sx, sy: px per cm}
function matBorder(x, W, H, o){
  const b = matBand(), ph = protoPhone();
  x.save(); x.beginPath(); x.roundRect(0, 0, W, H, MAT_R); x.clip();
  x.beginPath(); x.rect(0, 0, W, H); x.rect(b, b, W - 2*b, H - 2*b);
  x.fillStyle = MATV === 'A' ? '#8AA383' : '#748F6F'; x.fill('evenodd');
  x.save(); x.clip('evenodd'); x.fillStyle = x.createPattern(speck, 'repeat'); x.fillRect(0, 0, W, H); x.restore();
  x.strokeStyle = MATV === 'A' ? 'rgba(255,255,255,.62)' : 'rgba(255,255,255,.75)'; x.lineWidth = 1;
  x.strokeRect(b - .5, b - .5, W - 2*b + 1, H - 2*b + 1);
  if(MATV === 'A'){   // tiny corner marks at each corner of the printed line
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.25; x.beginPath();
    for(const [cx, cy, dx, dy] of [[b, b, -1, -1], [W-b, b, 1, -1], [b, H-b, -1, 1], [W-b, H-b, 1, 1]]){
      x.moveTo(cx + dx*2, cy - .5); x.lineTo(cx + dx*(b - 4), cy - .5); x.moveTo(cx - .5, cy + dy*2); x.lineTo(cx - .5, cy + dy*(b - 4)); }
    x.stroke();
  } else {            // a ruler that reads the chart's own centimetres
    const {bx, by, sx, sy} = o, t10 = b * .34, t5 = b * .25, t1 = b * .15, fs = ph ? 8.5 : 11;
    x.fillStyle = '#FFFFFF'; x.font = `600 ${fs}px Figtree, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = 'rgba(255,255,255,.78)'; x.lineWidth = 1;
    const run = (len, zero, s, seg, label) => {
      const every = s * 10 >= (ph ? 22 : 30) ? 10 : 20;
      for(let k = Math.ceil((b - zero) / s); zero + k*s <= len - b; k++){
        const at = Math.round(zero + k*s) + .5, ten = k % 10 === 0, five = k % 5 === 0;
        if(!ten && !(five && s >= 2.5) && s < 4) continue;
        seg(at, ten ? t10 : five ? t5 : t1);
        if(k >= 0 && k % every === 0 && at > b + 8 && at < len - b - 8) label(at, k);
      }
    };
    const mid = (b - t10) / 2 + .5;
    const line = (a, c, d, e) => { x.beginPath(); x.moveTo(a, c); x.lineTo(d, e); x.stroke(); };
    run(W, bx, sx, (X, l) => { line(X, b - l, X, b); line(X, H - b, X, H - b + l); }, (X, k) => { x.fillText(k, X, mid); x.fillText(k, X, H - mid); });
    const side = (X, Y, k) => { x.save(); x.translate(X, Y); x.rotate(-Math.PI/2); x.fillText(k, 0, 0); x.restore(); };
    run(H, by, sy, (Y, l) => { line(b - l, Y, b, Y); line(W - b, Y, W - b + l, Y); }, (Y, k) => { side(mid, Y, k); side(W - mid, Y, k); });
  }
  // the cut edge: light catches the top and left, the far side falls away
  const g = x.createLinearGradient(0, 0, W * .18, H);
  g.addColorStop(0, 'rgba(240,255,232,.75)'); g.addColorStop(.5, 'rgba(240,255,232,.18)'); g.addColorStop(1, 'rgba(25,45,25,.5)');
  x.strokeStyle = g; x.lineWidth = 3; x.beginPath(); x.roundRect(.5, .5, W - 1, H - 1, MAT_R); x.stroke();
  x.strokeStyle = 'rgba(25,45,25,.13)'; x.lineWidth = 1; x.beginPath(); x.roundRect(3, 3, W - 6, H - 6, MAT_R - 2); x.stroke();
  x.restore();
}
// shadow and 3 px of thickness on the wood, round the mat (the middle is left clear)
function matLift(x, W, H){
  const rr = dy => { x.beginPath(); x.roundRect(0, dy, W, H, MAT_R); };
  x.save(); x.shadowColor = 'rgba(10,4,0,.65)'; x.shadowBlur = 16; x.shadowOffsetY = 7; rr(0); x.fillStyle = '#000'; x.fill(); x.restore();
  x.save(); x.shadowColor = 'rgba(10,4,0,.7)'; x.shadowBlur = 3; x.shadowOffsetY = 1; rr(3); x.fillStyle = '#4D6249'; x.fill(); x.restore();
  x.save(); x.globalCompositeOperation = 'destination-out'; rr(0); x.fill(); x.restore();
}
/* ---------- drawn oak: flat-sawn planks, cathedral grain, knots, butt joints ---------- */
function oakCanvas(W, H, k){
  const c = document.createElement('canvas'); c.width = Math.round(W); c.height = Math.round(H);
  const x = c.getContext('2d'), img = x.createImageData(c.width, c.height), d = img.data, r = protoRnd(20261);
  const P = 512, tab = Float32Array.from({length: P*P}, () => r());
  const sm = t => t*t*(3 - 2*t);
  const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j), at = (a, b) => tab[((b & 511) * P) + (a & 511)];
    const p = at(i, j) + (at(i+1, j) - at(i, j))*fu, q = at(i, j+1) + (at(i+1, j+1) - at(i, j+1))*fu; return p + (q - p)*fv; };
  const planks = []; let y = -r()*60*k;
  while(y < c.height){
    const h = (96 + r()*46)*k; let px = -r()*700*k; const boards = [];
    while(px < c.width){
      const len = (520 + r()*800)*k, knots = [];
      const n = r() < .55 ? 1 : r() < .3 ? 2 : 0;
      for(let i = 0; i < n; i++) knots.push({x: px + len*(.15 + r()*.7), y: h*(.2 + r()*.6), r: (3.5 + r()*r()*9)*k});
      boards.push({x0: px, x1: px + len, tone: (r() - .5), warm: r() - .5, cy: h*(-.3 + r()*1.6), seed: r()*400, knots});
      px += len;
    }
    planks.push({y0: y, y1: y + h, boards}); y += h;
  }
  let pi = 0;
  for(let j = 0; j < c.height; j++){
    while(j >= planks[pi].y1) pi++;
    const pl = planks[pi], v = j - pl.y0; let bi = 0;
    for(let i = 0; i < c.width; i++){
      while(i >= pl.boards[bi].x1) bi++;
      const b = pl.boards[bi], u = i/k, w = v/k, s = b.seed;
      let vv = w + (noise(u/190 + s, w/60) - .5)*16 + (noise(u/38 + s, w/19) - .5)*3.4, knot = 0, ringK = 0;
      for(const q of b.knots){
        const dx = (i - q.x)/(q.r*4.4), dy = (v - q.y)/(q.r*1.7), e = dx*dx + dy*dy;
        if(e < 6){ vv += -Math.sign(v - q.y)*q.r/k*1.5*Math.exp(-e); const ee = Math.hypot((i - q.x)/(q.r*1.5), (v - q.y)/q.r) + (noise(u/5, w/5) - .5)*.35; if(ee < 1.5){ knot = Math.max(knot, Math.min(1, (1.5 - ee)*1.7)); ringK = Math.sin(ee*13); } }
      }
      const depth = 14 + 120*noise(u/430 + s*1.7, 3.1) + 14*noise(u/90 + s, 9.7);
      const ring = Math.hypot((vv - b.cy/k)*1.25, depth)/10.5 + noise(u/260, w/40 + s)*1.2, f = ring - Math.floor(ring);
      const late = Math.pow(f, 4)*(1 - Math.max(0, (f - .9)*10));
      const pore = noise(u/5.5 + s, w/1.15), open = f < .24 || f > .93 ? 1 : .3;
      const fibre = noise(u/46 + s, w/1.7) - .5, broad = noise(u/300 + s, w/70) - .5;
      const fleck = Math.max(0, noise(u/9 + 60, w/2.6 + s) - .8)*5;
      let L = 1 + b.tone*.3 + broad*.22 + fibre*.17 - late*.33 - (pore > .68 ? (pore - .68)*1.25*open : 0) + fleck*.12;
      const seam = Math.min(v, pl.y1 - pl.y0 - v), joint = Math.min(i - b.x0, b.x1 - i);
      let R = 100*L*(1 + b.warm*.05), G = 66*L, B = 40*L*(1 - b.warm*.14);
      if(knot){ const m = Math.min(1, knot), t = .62 + ringK*.14 + (knot > .8 ? -.2 : 0); R += (58*t - R)*m; G += (33*t - G)*m; B += (20*t - B)*m; }
      let edge = 1;
      if(seam < 1.3*k || joint < 1.2*k) edge = .38; else if(v < 3*k && seam < 3*k) edge = 1.2; else if(seam < 3.2*k) edge = .82;
      const o = (j*c.width + i)*4, g = (tab[(i*7 + j*131) % (P*P)] - .5)*5;
      d[o] = R*edge + g; d[o+1] = G*edge + g; d[o+2] = B*edge + g; d[o+3] = 255;
    }
  }
  x.putImageData(img, 0, 0); return c;
}
/* ---------- photo wood: the tile cut into boards, so no stretch of it shows twice in a row ---------- */
const TILE_CM = {walnut: 80, mahogany: 150};
const woodImg = {};
if(WOOD !== 'drawn') for(const k of ['color', 'normal']){ const i = new Image(); i.src = 'wood/' + WOOD + '-' + k + '.jpg';
  i.onload = () => { woodImg[k] = i; if(woodImg.color && woodImg.normal) draw(); }; }
// the mahogany photo's grain runs up and down: turn it (and its normal map's x/y with it)
function woodTile(img, px, isNormal){
  const c = document.createElement('canvas'); c.width = c.height = Math.round(px); const x = c.getContext('2d');
  if(WOOD === 'mahogany'){ x.translate(c.width, 0); x.rotate(Math.PI/2); }
  x.drawImage(img, 0, 0, c.width, c.height);
  if(WOOD === 'mahogany' && isNormal){ const d = x.getImageData(0, 0, c.width, c.height), a = d.data; for(let i = 0; i < a.length; i += 4){ const nx = a[i], ny = a[i+1]; a[i] = ny; a[i+1] = 255 - nx; } x.putImageData(d, 0, 0); }
  return c;
}
function boardsCanvas(W, H, p, tile, isNormal){
  const c = document.createElement('canvas'); c.width = Math.round(W); c.height = Math.round(H);
  const x = c.getContext('2d'), r = protoRnd(771), tw = tile.width, pat = x.createPattern(tile, 'repeat');
  const [lo, extra] = WOOD === 'walnut' ? [48, 30] : [90, 50], k = p/6.6;
  for(let y = -r()*10*p; y < c.height; ){
    const h = (15 + r()*6)*p;
    for(let px = -r()*60*p; px < c.width; ){
      const len = (lo + r()*extra)*p, ox = r()*tw, oy = r()*tw, tone = r() - .5;
      x.save(); x.beginPath(); x.rect(px, y, len + 1, h + 1); x.clip(); x.translate(px - ox, y - oy); x.fillStyle = pat; x.fillRect(ox, oy, len + 1, h + 1); x.restore();
      if(!isNormal){
        x.fillStyle = tone > 0 ? `rgba(255,205,160,${tone*.11})` : `rgba(0,0,0,${-tone*.24})`; x.fillRect(px, y, len, h);
        x.fillStyle = 'rgba(8,3,0,.55)'; x.fillRect(px, y, Math.max(1, 1.2*k), h); x.fillRect(px, y, len, Math.max(1, 1.3*k));
        x.fillStyle = 'rgba(255,220,185,.09)'; x.fillRect(px + 1.2*k, y + 1.3*k, len - 1.2*k, Math.max(1, k));
      }
      px += len;
    }
    y += h;
  }
  return c;
}
/* ---------- on the design screen ---------- */
const PROTO_RIM = 10;   // cm of wood the table has beyond what the screen shows
const proto = {};
function protoGeom(){
  const app = document.querySelector('.app').getBoundingClientRect(), st = $('stage'), sr = st.getBoundingClientRect(), wr = $('cvWrap').getBoundingClientRect(), m = M();
  const mat = {x: sr.left + st.clientLeft, y: sr.top + st.clientTop, w: st.clientWidth, h: st.clientHeight};
  return {app, mat, bx: wr.left + m.l - mat.x, by: wr.top + m.t - mat.y, p: cellW(cur)*cur.gsts/10, sy: cellH(cur)*cur.grows/10};
}
function protoWood(){
  if(WOOD !== 'drawn' && !(woodImg.color && woodImg.normal)) return;
  const g = protoGeom(), rim = PROTO_RIM*g.p, w = Math.min(4096, g.app.width + 2*rim), h = Math.min(4096, g.app.height + 2*rim);
  const key = [Math.round(w), Math.round(h)].join();
  if(key !== proto.key){
    proto.key = key;
    if(WOOD === 'drawn') proto.oak = oakCanvas(w, h, g.p/6.6);
    else { const n = TILE_CM[WOOD]*g.p;
      proto.oak = boardsCanvas(w, h, g.p, woodTile(woodImg.color, n)); proto.normal = boardsCanvas(w, h, g.p, woodTile(woodImg.normal, n, true), true); }
    proto.url = proto.oak.toDataURL();
  }
  document.querySelector('.app').style.background = `url(${proto.url}) ${-rim}px ${-rim}px / ${w}px ${h}px no-repeat`;
}
function protoFrame(){
  if(!cur || $('cvWrap').hidden || knit) return;
  let c = $('matFrame');
  if(!c){
    c = document.createElement('canvas'); c.id = 'matFrame'; c.style.cssText = 'position:fixed;pointer-events:none;z-index:2'; document.querySelector('.work').appendChild(c);
    const s = document.createElement('style');
    s.textContent = '.stage{background-color:transparent!important}#cv{border-radius:11px}#toolbar{bottom:calc(var(--edge-bottom) + 30px)!important}';
    document.head.appendChild(s);
  }
  protoWood();
  const g = protoGeom(), P = 24, dpr = devicePixelRatio || 1, W = g.mat.w + 2*P, H = g.mat.h + 2*P;
  c.width = W*dpr; c.height = H*dpr; c.style.width = W+'px'; c.style.height = H+'px'; c.style.left = (g.mat.x - P)+'px'; c.style.top = (g.mat.y - P)+'px';
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, P*dpr, P*dpr);
  matLift(x, g.mat.w, g.mat.h);
  matBorder(x, g.mat.w, g.mat.h, {bx: g.bx, by: g.by, sx: g.p, sy: g.sy});
}
const protoDraw = draw;
draw = function(f){ protoDraw(f); if(!f) protoFrame(); };
/* ---------- on the table: one mat and one table, in cm from the board's centre ---------- */
function protoTable(){
  const g = protoGeom(), cx = g.mat.x + g.bx + cur.cols*cellW(cur)/2, cy = g.mat.y + g.by + cur.rows*cellH(cur)/2;
  const cm = (x, y, w, h) => ({x0: (x - cx)/g.p, z0: (y - cy)/g.p, x1: (x + w - cx)/g.p, z1: (y + h - cy)/g.p});
  const mat = cm(g.mat.x, g.mat.y, g.mat.w, g.mat.h), a = cm(g.app.left, g.app.top, g.app.width, g.app.height);
  const t = {x0: a.x0 - PROTO_RIM, z0: a.z0 - PROTO_RIM, x1: a.x1 + PROTO_RIM, z1: a.z1 + PROTO_RIM};
  return proto.table = {g, mat, W: Math.max(160, t.x1 - t.x0), D: Math.max(90, t.z1 - t.z0), cx: (t.x0 + t.x1)/2, cz: (t.z0 + t.z1)/2};
}
function protoMatCanvas(){
  const g = proto.table.g, s = Math.min(3, 4096/g.mat.w, 4096/g.mat.h);
  const c = document.createElement('canvas'); c.width = g.mat.w*s; c.height = g.mat.h*s;
  const x = c.getContext('2d'); x.scale(s, s);
  x.save(); x.beginPath(); x.roundRect(0, 0, g.mat.w, g.mat.h, MAT_R); x.clip();
  x.translate(g.bx, g.by); drawMat(x, cur, cellW(cur), cellH(cur), {x0: -g.bx, x1: g.mat.w - g.bx, y0: -g.by, y1: g.mat.h - g.by});
  x.translate(-g.bx, -g.by); matSurface(x, 0, 0, g.mat.w, g.mat.h); x.restore();
  matBorder(x, g.mat.w, g.mat.h, {bx: g.bx, by: g.by, sx: g.p, sy: g.sy});
  return c;
}
