// The pictures wrapped onto the 3D piece. Each stitch is painted in its yarn (multicolour speckle included),
// then shaded like a real knit V: two plump legs leaning in to meet at the bottom, with a thin soft shadow
// between them (docs/reference/stitch-photo.png). The back of a single-layer piece shows purl bumps.
// Each tile also gets a bump map, so the 3D light catches the legs and shades the groove.
// Long pieces are cut into tiles of at most 4096 px a side, which every phone's graphics chip accepts.

const TEX_MAX = 4096, TEX_BLANK = '#F2F0EB';   // blank stitches (the main colour you didn't paint) read as natural wool

// knitType defaults: double knit for the double-knit presets and two-colour charts named "double"
function defaultKnitType(p){
  if(p.knitType) return p.knitType;
  const n = new Set(p.cells.filter(c => c !== NS)).size;
  return /double|checkerboard/i.test(p.name || '') && n <= 2 ? 'double' : 'single';
}

function buildTextures(p, opts){
  const side = opts.side || 'front', knitType = opts.knitType || 'single';
  let ppr = opts.ppr || 8;
  if(p.cols * ppr > TEX_MAX) ppr = Math.max(1, Math.floor(TEX_MAX / p.cols));
  // opts.rowPx lets the 3D view squash rows when the biggest charts would not fit its pixel budget
  const rowPx = opts.rowPx || Math.max(2, Math.round(ppr * aspect(p)));
  const perTile = Math.max(1, Math.floor(TEX_MAX / rowPx));
  // the back of double knitting swaps the two main colours
  let swap = null;
  if(side === 'back' && knitType === 'double'){
    const n = new Map(); p.cells.forEach(c => { if(c !== NS) n.set(c, (n.get(c) || 0) + 1); });
    const top = [...n.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
    if(top.length >= 2) swap = {[top[0]]: top[1], [top[1]]: top[0]};
  }
  const purl = side === 'back' && knitType !== 'double';
  const tiles = [];
  for(let row0 = 0; row0 < p.rows; row0 += perTile){
    const rows = Math.min(perTile, p.rows - row0);
    const c = document.createElement('canvas'); c.width = p.cols * ppr; c.height = rows * rowPx;
    const x = c.getContext('2d');
    if(ppr < 6){ fastTile(x, p, row0, rows, ppr, rowPx, side, swap); tiles.push({canvas: c, bump: null, row0, rows}); continue; }
    const bump = document.createElement('canvas'); bump.width = c.width; bump.height = c.height;
    const bx = bump.getContext('2d'), sprite = stitchSprites(ppr, rowPx, purl);
    for(let r = 0; r < rows; r++) for(let q = 0; q < p.cols; q++){
      const srcQ = side === 'back' ? p.cols - 1 - q : q;
      let v = p.cells[(row0 + r) * p.cols + srcQ];
      if(v === NS) continue;
      if(swap && v in swap) v = swap[v];
      const px = q * ppr, py = r * rowPx;
      if(!v){ x.fillStyle = TEX_BLANK; x.fillRect(px, py, ppr, rowPx); }
      else paintCell(x, p, v, px, py, ppr, rowPx, srcQ, row0 + r);
      x.drawImage(sprite.shade, px, py); bx.drawImage(sprite.bump, px, py);
    }
    tiles.push({canvas: c, bump, row0, rows});
  }
  return tiles;
}

// stitches under 6 px wide: write colours straight into the pixels (fast, and too small to show much texture)
function fastTile(x, p, row0, rows, ppr, rowPx, side, swap){
  const w = p.cols * ppr, img = x.createImageData(w, rows * rowPx), d = img.data, rgb = new Map();
  for(let r = 0; r < rows; r++) for(let q = 0; q < p.cols; q++){
    const srcQ = side === 'back' ? p.cols - 1 - q : q;
    let v = p.cells[(row0 + r) * p.cols + srcQ];
    if(v === NS) continue;
    if(swap && v in swap) v = swap[v];
    let c = rgb.get(v); if(!c){ c = hexToRgb(v ? displayColour(p, v) : TEX_BLANK); rgb.set(v, c); }
    for(let j = 0; j < rowPx; j++) for(let i = 0; i < ppr; i++){
      const o = ((r * rowPx + j) * w + q * ppr + i) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  if(ppr >= 3){   // a faint line down the middle of each stitch hints at the V even this small
    x.fillStyle = 'rgba(45,30,15,0.16)';
    for(let q = 0; q < p.cols; q++) x.fillRect(q * ppr + (ppr >> 1), 0, 1, rows * rowPx);
  }
}

// One stitch's shading, drawn once per stitch size and stamped onto every stitch:
// `shade` is a see-through shadow laid over the stitch's colour, `bump` the matching height map.
const stitchSpriteCache = new Map();
function stitchSprites(w, h, purl){
  const key = `${w}x${h}${purl ? 'p' : 'k'}`;
  if(stitchSpriteCache.has(key)) return stitchSpriteCache.get(key);
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const shade = make(), bump = make();
  (purl ? drawPurlStitch : drawKnitStitch)(shade.getContext('2d'), bump.getContext('2d'), w, h);
  const s = {shade, bump}; stitchSpriteCache.set(key, s); return s;
}

// The two legs of a knit stitch, in a 1×1 box that is stretched to the stitch's width and height,
// so the V follows the gauge. Each leg is a plump oval leaning about 24° so the legs meet at the bottom.
const KNIT_LEGS = [{cx: 0.265, lean: -0.42}, {cx: 0.735, lean: 0.42}], LEG_RX = 0.27, LEG_RY = 0.62;
function legPath(ctx, leg, draw){
  ctx.save(); ctx.translate(leg.cx, 0.5); ctx.rotate(leg.lean); ctx.scale(LEG_RX, LEG_RY);
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); draw(); ctx.restore();
}
function radial(ctx, stops){ const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }

function drawKnitStitch(shade, bump, w, h){
  shade.scale(w, h); bump.scale(w, h);
  // shadow everywhere, then cut the legs out of it: clear in the middle, a little shade left round their edges
  shade.fillStyle = 'rgba(45,30,15,0.5)'; shade.fillRect(0, 0, 1, 1);
  shade.globalCompositeOperation = 'destination-out';
  KNIT_LEGS.forEach(leg => legPath(shade, leg, () => { shade.fillStyle = radial(shade, [[0, 'rgba(0,0,0,1)'], [0.62, 'rgba(0,0,0,0.96)'], [1, 'rgba(0,0,0,0.45)']]); shade.fill(); }));
  shade.globalCompositeOperation = 'source-over';
  // the thin soft shadow down the middle of the V, fading out where the legs meet
  shade.filter = `blur(${Math.max(0.4, w * 0.02)}px)`;
  const groove = shade.createLinearGradient(0, 0, 0, 0.8);
  groove.addColorStop(0, 'rgba(35,22,10,0.62)'); groove.addColorStop(0.7, 'rgba(35,22,10,0.35)'); groove.addColorStop(1, 'rgba(35,22,10,0)');
  shade.fillStyle = groove;
  shade.beginPath(); shade.moveTo(0.455, 0); shade.lineTo(0.545, 0); shade.lineTo(0.512, 0.8); shade.lineTo(0.488, 0.8); shade.closePath(); shade.fill();
  shade.filter = 'none';
  // height map: legs rise in the middle, the groove sinks
  bump.fillStyle = 'rgb(70,70,70)'; bump.fillRect(0, 0, 1, 1);
  KNIT_LEGS.forEach(leg => legPath(bump, leg, () => { bump.fillStyle = radial(bump, [[0, 'rgb(240,240,240)'], [0.7, 'rgb(170,170,170)'], [1, 'rgb(110,110,110)']]); bump.fill(); }));
  bump.fillStyle = 'rgb(40,40,40)';
  bump.beginPath(); bump.moveTo(0.46, 0); bump.lineTo(0.54, 0); bump.lineTo(0.51, 0.8); bump.lineTo(0.49, 0.8); bump.closePath(); bump.fill();
}

// purl: one rounded bump lying across the stitch, with shadow in the gaps above and below it
function drawPurlStitch(shade, bump, w, h){
  shade.scale(w, h); bump.scale(w, h);
  const ridge = (ctx, draw) => { ctx.save(); ctx.translate(0.5, 0.5); ctx.scale(0.62, 0.36); ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); draw(); ctx.restore(); };
  shade.fillStyle = 'rgba(45,30,15,0.45)'; shade.fillRect(0, 0, 1, 1);
  shade.globalCompositeOperation = 'destination-out';
  ridge(shade, () => { shade.fillStyle = radial(shade, [[0, 'rgba(0,0,0,1)'], [0.6, 'rgba(0,0,0,0.95)'], [1, 'rgba(0,0,0,0.4)']]); shade.fill(); });
  shade.globalCompositeOperation = 'source-over';
  bump.fillStyle = 'rgb(70,70,70)'; bump.fillRect(0, 0, 1, 1);
  ridge(bump, () => { bump.fillStyle = radial(bump, [[0, 'rgb(235,235,235)'], [0.7, 'rgb(165,165,165)'], [1, 'rgb(105,105,105)']]); bump.fill(); });
}
