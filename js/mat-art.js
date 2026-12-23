// The cutting mat's art (speckle, angle lines, the ruler round its edge), the mahogany table, and where both lie:
// the design screen and the 3D room are drawn from the same numbers, so the table keeps one size and one grain
// from the chart into 3D. Screen only: print and export never come here.
const MAT_R = 11;                                  // corner radius, px
const MAT_BAND = '#748F6F', MAT_SIDE = '#4D6249';
const MAT_MAX_CM = 260;                            // wider than this and more wood shows at the mat's sides instead
const TABLE_RIM = 10, TABLE_MIN = [160, 90], TABLE_MAX = 320;   // cm
const matBand = () => Math.min(innerWidth, innerHeight) < 600 ? 19 : 26;

function matRnd(seed){ return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/* ---------- the mat ---------- */
let matSpeck = null;
function matSpeckle(){
  if(matSpeck) return matSpeck;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = matRnd(5);
  // the light specks stay faint, so they never read as one of the mat's cm lines
  for(let i = 0; i < 5200; i++){
    x.fillStyle = r() < 0.5 ? 'rgba(255,255,240,.02)' : `rgba(30,55,35,${(0.07 + r() * 0.09).toFixed(3)})`;
    const s = r() < 0.9 ? 0.7 : 1.3; x.fillRect(r() * 256, r() * 256, s, s);
  }
  return matSpeck = c;
}
// The surface under the knitting: grain fixed to the mat (not the board) and faint 30, 45 and 60 degree lines.
function matSurface(x, x0, y0, W, H){
  const b = matBand();
  x.save(); x.translate(x0, y0);
  x.fillStyle = x.createPattern(matSpeckle(), 'repeat'); x.fillRect(0, 0, W, H);
  x.beginPath(); x.rect(b, b + 14, W - 2 * b, H - 2 * b - 14); x.clip();
  x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = 1; x.fillStyle = 'rgba(255,255,255,.34)'; x.font = '9px Figtree, sans-serif';
  for(const a of [30, 45, 60]){
    const t = a * Math.PI / 180, L = Math.min((H - 2 * b) / Math.sin(t), (W - 2 * b) / Math.cos(t));
    x.beginPath(); x.moveTo(b, H - b); x.lineTo(b + L * Math.cos(t), H - b - L * Math.sin(t)); x.stroke();
    const d = Math.min(L - 26, 96 + a); x.fillText(a + '\u00b0', b + d * Math.cos(t) + 4, H - b - d * Math.sin(t) + 4);
  }
  x.restore();
}
// The printed edge, drawn with the mat's top left at 0,0. Its ruler reads the chart's own centimetres:
// o = {bx, by: where the board's corner lies, sx, sy: px per cm}.
function matBorder(x, W, H, o){
  const b = matBand(), small = b < 26;
  x.save(); x.beginPath(); x.roundRect(0, 0, W, H, MAT_R); x.clip();
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.rect(b, b, W - 2 * b, H - 2 * b); x.clip('evenodd');
  x.fillStyle = MAT_BAND; x.fillRect(0, 0, W, H);
  x.fillStyle = x.createPattern(matSpeckle(), 'repeat'); x.fillRect(0, 0, W, H); x.restore();
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1; x.strokeRect(b - 0.5, b - 0.5, W - 2 * b + 1, H - 2 * b + 1);
  if(o.sx > 0 && o.sy > 0){
    const t10 = b * 0.34, t5 = b * 0.25, t1 = b * 0.15, mid = (b - t10) / 2 + 0.5;
    x.fillStyle = '#FFFFFF'; x.font = `600 ${small ? 8.5 : 11}px Figtree, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = 'rgba(255,255,255,.78)';
    const line = (a, c, d, e) => { x.beginPath(); x.moveTo(a, c); x.lineTo(d, e); x.stroke(); };
    const run = (len, zero, s, tick, label) => {
      const gap = s * 10, every = 10 * Math.max(1, Math.ceil((small ? 22 : 30) / gap));   // numbers never crowd
      for(let k = Math.ceil((b - zero) / s); zero + k * s <= len - b; k++){
        const at = Math.round(zero + k * s) + 0.5, ten = k % 10 === 0, five = k % 5 === 0;
        if(!ten && !(five && s >= 2.5) && s < 4) continue;
        tick(at, ten ? t10 : five ? t5 : t1);
        if(k % every === 0 && at > b + 8 && at < len - b - 8) label(at, Math.abs(k));   // counted both ways from 0
      }
    };
    run(W, o.bx, o.sx, (X, l) => { line(X, b - l, X, b); line(X, H - b, X, H - b + l); }, (X, k) => { x.fillText(k, X, mid); x.fillText(k, X, H - mid); });
    const side = (X, Y, k) => { x.save(); x.translate(X, Y); x.rotate(-Math.PI / 2); x.fillText(k, 0, 0); x.restore(); };
    run(H, o.by, o.sy, (Y, l) => { line(b - l, Y, b, Y); line(W - b, Y, W - b + l, Y); }, (Y, k) => { side(mid, Y, k); side(W - mid, Y, k); });
  }
  // the cut edge: light catches the top and left, the far side falls away
  const g = x.createLinearGradient(0, 0, W * 0.18, H);
  g.addColorStop(0, 'rgba(240,255,232,.75)'); g.addColorStop(0.5, 'rgba(240,255,232,.18)'); g.addColorStop(1, 'rgba(25,45,25,.5)');
  x.strokeStyle = g; x.lineWidth = 3; x.beginPath(); x.roundRect(0.5, 0.5, W - 1, H - 1, MAT_R); x.stroke();
  x.strokeStyle = 'rgba(25,45,25,.13)'; x.lineWidth = 1; x.beginPath(); x.roundRect(3, 3, W - 6, H - 6, MAT_R - 2); x.stroke();
  x.restore();
}
// the shadow the mat casts on the wood and its 3 px of thickness, round the mat (the middle is left clear)
function matLift(x, W, H){
  const rr = dy => { x.beginPath(); x.roundRect(0, dy, W, H, MAT_R); };
  const scale = x.getTransform().a;   // shadows are sized in canvas px, not ours
  x.save(); x.shadowColor = 'rgba(10,4,0,.65)'; x.shadowBlur = 16 * scale; x.shadowOffsetY = 7 * scale; rr(0); x.fillStyle = '#000'; x.fill(); x.restore();
  x.save(); x.shadowColor = 'rgba(10,4,0,.7)'; x.shadowBlur = 3 * scale; x.shadowOffsetY = scale; rr(3); x.fillStyle = MAT_SIDE; x.fill(); x.restore();
  x.save(); x.globalCompositeOperation = 'destination-out'; rr(0); x.fillStyle = '#000'; x.fill(); x.restore();
}

// On the design screen the edge is its own canvas over the chart, fixed to the mat: the board scrolls and zooms
// under it and only the ruler's numbers move. draw() calls this through drawMat; area is the mat in board px.
let matEdgeKey = '';
function matEdge(p, cw, ch, area){
  let c = document.getElementById('matFrame');
  if(!c){
    c = document.createElement('canvas'); c.id = 'matFrame'; c.setAttribute('aria-hidden', 'true');
    document.querySelector('.work').appendChild(c); matEdgeKey = '';
  }
  const st = document.getElementById('stage'), r = st.getBoundingClientRect(), P = 24, dpr = window.devicePixelRatio || 1;
  const W = area.x1 - area.x0, H = area.y1 - area.y0;
  const o = {bx: -area.x0, by: -area.y0, sx: p.gsts / 10 * cw, sy: p.grows / 10 * ch};
  const left = r.left + st.clientLeft - P, top = r.top + st.clientTop - P;
  const key = [left, top, W, H, o.bx, o.by, o.sx, o.sy, dpr, matBand()].map(v => Math.round(v * 100)).join();
  if(key === matEdgeKey) return;
  matEdgeKey = key;
  c.width = Math.round((W + 2 * P) * dpr); c.height = Math.round((H + 2 * P) * dpr);
  Object.assign(c.style, {left: left + 'px', top: top + 'px', width: W + 2 * P + 'px', height: H + 2 * P + 'px'});
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, P * dpr, P * dpr);
  matLift(x, W, H); matBorder(x, W, H, o);
}

/* ---------- the mahogany table ---------- */
const WOOD_CM = 150;   // what one tile of the photo covers
const woodPhoto = {};
for(const [key, file] of [['color', 'wood/mahogany-color.jpg'], ['normal', 'wood/mahogany-normal.jpg']]){
  const img = new Image();
  img.onload = () => { woodPhoto[key] = img; tableScreenWood(); };
  img.onerror = () => { woodPhoto[key] = null; tableScreenWood(); };
  img.src = file;
}
// the photo's grain runs up and down: turn it so it runs along the table (and a normal map's x and y with it)
function woodTile(img, px, isNormal){
  const c = document.createElement('canvas'); c.width = c.height = Math.max(2, Math.round(px));
  const x = c.getContext('2d', {willReadFrequently: !!isNormal});
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0, c.width, c.height);
  if(isNormal){
    const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
    for(let i = 0; i < a.length; i += 4){ const nx = a[i]; a[i] = a[i + 1]; a[i + 1] = 255 - nx; }
    x.putImageData(d, 0, 0);
  }
  return c;
}
// without the photo (missing, or offline and not cached): a plain dark red wood with its grain drawn
function woodDrawn(px){
  const c = document.createElement('canvas'); c.width = c.height = Math.max(2, Math.round(px));
  const x = c.getContext('2d'), r = matRnd(23), k = c.width / 512;
  x.fillStyle = '#4A2416'; x.fillRect(0, 0, c.width, c.height);
  for(let i = 0; i < 520; i++){
    const y = r() * 512, len = 120 + r() * 380, at = r() * 512, wave = r() * 7 - 3.5;
    x.strokeStyle = r() < 0.55 ? `rgba(20,6,2,${(0.12 + r() * 0.3).toFixed(2)})` : `rgba(190,100,55,${(0.06 + r() * 0.2).toFixed(2)})`;
    x.lineWidth = (0.6 + r() * 2.2) * k;
    for(const shift of [-512, 0]){ x.beginPath(); x.moveTo((at + shift) * k, y * k); x.quadraticCurveTo((at + shift + len / 2) * k, (y + wave) * k, (at + shift + len) * k, y * k); x.stroke(); }
  }
  return c;
}
// A table top w x d cm at res px per cm, laid as boards cut from the tile, so no stretch of it shows twice in a row.
// The boards depend only on w and d: the design screen and the 3D table get the same ones at any resolution.
// normal: draw the normal map that goes with it (null without the photo).
function tableWood(w, d, res, images, normal){
  const img = images && (normal ? images.normal : images.color);
  if(normal && !img) return null;
  const tile = img ? woodTile(img, WOOD_CM * res, normal) : woodDrawn(WOOD_CM * res);
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * res)); c.height = Math.max(2, Math.round(d * res));
  const x = c.getContext('2d'), r = matRnd(771), pat = x.createPattern(tile, 'repeat');
  x.scale(res, res);
  pat.setTransform(new DOMMatrix([1 / res, 0, 0, 1 / res, 0, 0]));
  for(let y = -r() * 10; y < d; ){
    const h = 15 + r() * 6;
    for(let at = -r() * 60; at < w; ){
      const len = 90 + r() * 50, ox = r() * WOOD_CM, oy = r() * WOOD_CM, tone = r() - 0.5;
      x.save(); x.beginPath(); x.rect(at, y, len + 0.2, h + 0.2); x.clip(); x.translate(at - ox, y - oy);
      x.fillStyle = pat; x.fillRect(ox, oy, len + 0.2, h + 0.2); x.restore();
      if(!normal){
        x.fillStyle = tone > 0 ? `rgba(255,205,160,${tone * 0.11})` : `rgba(0,0,0,${-tone * 0.24})`; x.fillRect(at, y, len, h);
        x.fillStyle = 'rgba(8,3,0,.55)'; x.fillRect(at, y, 0.18, h); x.fillRect(at, y, len, 0.2);
        x.fillStyle = 'rgba(255,220,185,.09)'; x.fillRect(at + 0.18, y + 0.2, len - 0.18, 0.15);
      }
      at += len;
    }
    y += h;
  }
  return c;
}

/* ---------- past the table's edge ---------- */
// The room's floor seen from above, boards and rug as room.js lays them, kept dim so nothing competes with the chart,
// with the table's shadow on it. rect: what to draw, table: {w, d, x, z}; all cm from the board's centre, so the design
// screen and 3D draw the same floor wherever their pictures overlap.
function floorArt(rect, table, res){
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round((rect.x1 - rect.x0) * res)); c.height = Math.max(2, Math.round((rect.z1 - rect.z0) * res));
  const x = c.getContext('2d');
  x.scale(res, res); x.translate(-rect.x0, -rect.z0);
  const all = () => x.fillRect(rect.x0, rect.z0, rect.x1 - rect.x0, rect.z1 - rect.z0);
  // one tile is 90 cm across and 120 along, the boards running towards the back wall
  const boards = x.createPattern(woodCanvas('#35200F', 'boards', 256, 21), 'repeat');
  boards.setTransform(new DOMMatrix().rotate(90).scale(120 / 256, 90 / 256));
  x.fillStyle = boards; all();
  const wallHalf = Math.max(205, table.w / 2 + 40), rw = Math.min(2 * wallHalf - 30, table.w + 100), rd = table.d + 130;   // as room.js
  x.globalAlpha = 0.55; x.drawImage(rugCanvas(), -rw / 2, -15 - rd / 2, rw, rd); x.globalAlpha = 1;
  x.fillStyle = 'rgba(14,9,6,.55)'; all();
  x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 30 * res; x.shadowOffsetY = 5 * res;   // shadows are in canvas px
  x.fillStyle = '#000'; x.fillRect(table.x - table.w / 2, table.z - table.d / 2, table.w, table.d);
  return c;
}
// does the screen, seen from straight above, reach past the table?
const pastTable = (s, t) => s.x0 < t.x - t.w / 2 - 0.5 || s.x1 > t.x + t.w / 2 + 0.5 || s.z0 < t.z - t.d / 2 - 0.5 || s.z1 > t.z + t.d / 2 + 0.5;

/* ---------- where the mat and the table lie ---------- */
const tableBoard = () => cur && (cur.board || cur);
const tableClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// the zoom that shows every piece (as fitBoard rounds it), measured with the mat at its full width
function matZoom(b){
  const st = document.getElementById('stage'), was = st.style.overflow;
  st.style.removeProperty('--mat-side'); st.style.overflow = 'hidden';   // no scrollbar, as in the fitted view
  const z = tableClamp(Math.floor(fitZoom(b) * 10) / 10, 0.5, 16);
  st.style.overflow = was;
  return z;
}
let matFitted = {zoom: 0, side: 0};
// Caps the mat at MAT_MAX_CM (never narrower than the pieces) by widening the see-through border beside it.
// True if the mat changed width.
function matApply(){
  const b = tableBoard(), st = document.getElementById('stage');
  // the outer width: a cap set for a wider screen can leave no inner width at all, and this is what takes it off again
  if(!b || !st.offsetWidth || (typeof knit !== 'undefined' && knit)) return false;
  const before = st.style.getPropertyValue('--mat-side');
  // measuring widens the mat for a moment, which can clamp her scroll: put it back afterwards
  const {scrollLeft, scrollTop} = st;
  const zoom = matZoom(b), p = zoom * (b.gsts || 20) / 10, P = piecesBox(b);
  const edge = parseFloat(getComputedStyle(st).borderLeftWidth) || 0, room = st.getBoundingClientRect().width;
  // no cap beside the reader's questions: the chart's area is short there, and 260 cm would be a narrow strip
  const widest = st.closest('.app').classList.contains('reading') ? room : Math.max(MAT_MAX_CM * p, (P.q1 - P.q0 + 1) * zoom + 64);
  const side = Math.max(edge, (room - widest) / 2);
  if(side > edge) st.style.setProperty('--mat-side', side + 'px');
  st.scrollLeft = scrollLeft; st.scrollTop = scrollTop;
  matFitted = {zoom, side};
  return before !== st.style.getPropertyValue('--mat-side');
}
// The fitted view in numbers. p: screen px per cm; mat: the mat's box on screen; table: cm, x and z from the board's
// centre (the room's origin). centre: where the board's centre really is on screen, if the chart is showing the fitted
// view; left out, it is worked out, so the room can be built while she is zoomed somewhere else.
function matFit(centre){
  const b = tableBoard(); if(!b) return null;
  matApply();
  const st = document.getElementById('stage'), r = st.getBoundingClientRect(), app = document.querySelector('.app').getBoundingClientRect();
  const cs = getComputedStyle(st), side = parseFloat(cs.borderLeftWidth) || 0;
  const zoom = matFitted.zoom || matZoom(b), p = zoom * (b.gsts || 20) / 10;
  const mat = {x: r.left + side, y: r.top + st.clientTop, w: Math.max(200, r.width - 2 * side), h: Math.max(200, r.height - (parseFloat(cs.borderBottomWidth) || 0))};
  if(!centre){
    const P = piecesBox(b), bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-space')) || 0;
    centre = {x: mat.x + mat.w / 2 + (b.cols / 2 - (P.q0 + P.q1 + 1) / 2) * zoom,
      y: mat.y + Math.max(80, mat.h - bar) / 2 + (b.rows / 2 - (P.r0 + P.r1 + 1) / 2) * zoom * aspect(b)};
  }
  const m = {x0: (mat.x - centre.x) / p, z0: (mat.y - centre.y) / p};
  m.x1 = m.x0 + mat.w / p; m.z1 = m.z0 + mat.h / p;
  // the table: everything the screen shows and a rim beyond it, within the sizes a table comes in, the mat always on it
  const size = (screen, least, onIt) => Math.max(tableClamp(screen + 2 * TABLE_RIM, least, TABLE_MAX), onIt + 6);
  const w = size(app.width / p, TABLE_MIN[0], m.x1 - m.x0), d = size(app.height / p, TABLE_MIN[1], m.z1 - m.z0);
  const x = tableClamp((app.left + app.width / 2 - centre.x) / p, m.x1 + 3 - w / 2, m.x0 - 3 + w / 2);
  const z = tableClamp((app.top + app.height / 2 - centre.y) / p, m.z1 + 3 - d / 2, m.z0 - 3 + d / 2);
  const screen = {x0: (app.left - centre.x) / p, z0: (app.top - centre.y) / p, x1: (app.right - centre.x) / p, z1: (app.bottom - centre.y) / p};
  return {zoom, p, centre, mat, matCm: m, screen, table: {w, d, x, z}};
}

let floorKey = '';
function tableScreenFloor(f, app){
  let c = document.getElementById('tableFloor');
  if(!f || !pastTable(f.screen, f.table)){ if(c) c.hidden = true; return; }
  if(!c){ c = document.createElement('canvas'); c.id = 'tableFloor'; c.setAttribute('aria-hidden', 'true'); app.prepend(c); floorKey = ''; }
  c.hidden = false;
  const s = f.screen, res = Math.min(f.p, 2048 / Math.max(s.x1 - s.x0, s.z1 - s.z0));
  const key = [s.x0, s.z0, s.x1, s.z1, f.table.w, f.table.d, f.table.x, f.table.z, res].map(v => v.toFixed(2)).join();
  if(key !== floorKey){
    floorKey = key;
    const art = floorArt(s, f.table, res);
    c.width = art.width; c.height = art.height; c.getContext('2d').drawImage(art, 0, 0);
  }
  Object.assign(c.style, {left: f.centre.x + s.x0 * f.p + 'px', top: f.centre.y + s.z0 * f.p + 'px', width: (s.x1 - s.x0) * f.p + 'px', height: (s.z1 - s.z0) * f.p + 'px'});
}

// the wood behind the design screen: one canvas, the very table the 3D room has, where it has it
let tableWoodKey = '';
function tableScreenWood(){
  const old = document.getElementById('tableWood'), app = document.querySelector('.app');
  const f = app && cur && woodPhoto.color !== undefined && document.getElementById('stage').clientWidth ? matFit() : null;
  if(!f){ if(!cur){ if(old) old.hidden = true; tableScreenFloor(null); } return; }
  tableScreenFloor(f, app);
  let c = old;
  if(!c){ c = document.createElement('canvas'); c.id = 'tableWood'; c.setAttribute('aria-hidden', 'true'); app.prepend(c); tableWoodKey = ''; }
  c.hidden = false;
  const {w, d, x, z} = f.table;
  const res = Math.min(f.p * Math.min(2, window.devicePixelRatio || 1), 4096 / Math.max(w, d));
  const key = [w, d, res, !!woodPhoto.color].join();
  if(key !== tableWoodKey){
    tableWoodKey = key;
    const art = tableWood(w, d, res, woodPhoto);
    c.width = art.width; c.height = art.height; c.getContext('2d').drawImage(art, 0, 0);
  }
  Object.assign(c.style, {left: f.centre.x + (x - w / 2) * f.p + 'px', top: f.centre.y + (z - d / 2) * f.p + 'px', width: w * f.p + 'px', height: d * f.p + 'px'});
}

// keep the design screen in step: a project opened, an edit, the window or the chart's area resized
let tableTimer = 0;
function tableRefresh(){
  if(!cur) return tableScreenWood();
  if(matApply()) draw();
  tableScreenWood();
}
function tableLater(ms = 500){
  clearTimeout(tableTimer);
  // never under a held stroke or drag: the mat must not move under her finger
  tableTimer = setTimeout(() => painting || pieceDrag || selDrag ? tableLater() : tableRefresh(), ms);
}
// this file loads before the editor, so it listens once every script is in
addEventListener('DOMContentLoaded', () => {
  // at once when a project opens: fitBoard runs right after and must see the mat's real width
  patternHooks.push(p => { if(!p) return tableScreenWood(); matApply(); tableScreenWood(); tableLater(0); });
  touchHooks.push(() => tableLater());
  new ResizeObserver(() => tableLater(60)).observe(document.getElementById('stage'), {box: 'border-box'});
});
