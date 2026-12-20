// The pictures wrapped onto the 3D piece. Each stitch is painted in its yarn (multicolour speckle included)
// and shaded like a knit V; the back of a single-layer piece is shaded like purl bumps.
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
  const rowPx = Math.max(2, Math.round(ppr * aspect(p)));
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
    if(ppr < 6){ fastTile(x, p, row0, rows, ppr, rowPx, side, swap); tiles.push({canvas: c, row0, rows}); continue; }
    for(let r = 0; r < rows; r++) for(let q = 0; q < p.cols; q++){
      const srcQ = side === 'back' ? p.cols - 1 - q : q;
      let v = p.cells[(row0 + r) * p.cols + srcQ];
      if(v === NS) continue;
      if(swap && v in swap) v = swap[v];
      const px = q * ppr, py = r * rowPx;
      if(!v){ x.fillStyle = TEX_BLANK; x.fillRect(px, py, ppr, rowPx); }
      else paintCell(x, p, v, px, py, ppr, rowPx, srcQ, row0 + r);
      shadeStitch(x, px, py, ppr, rowPx, purl);
    }
    tiles.push({canvas: c, row0, rows});
  }
  return tiles;
}

// soft shading that leaves the middle of each stitch its true colour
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
}

function shadeStitch(x, px, py, w, h, purl){
  x.fillStyle = 'rgba(20,24,40,0.28)';
  if(purl){
    // a purl bump: darker gaps above and below a horizontal ridge
    x.fillRect(px, py, w, Math.max(1, h * 0.16));
    x.fillRect(px, py + h - Math.max(1, h * 0.16), w, Math.max(1, h * 0.16));
    return;
  }
  // a knit V: a dark notch from the top between the two legs, and thin dark edges between stitches
  x.beginPath(); x.moveTo(px + w * 0.36, py); x.lineTo(px + w * 0.64, py); x.lineTo(px + w * 0.5, py + h * 0.32); x.closePath(); x.fill();
  x.fillRect(px, py, Math.max(1, w * 0.08), h);
  x.fillStyle = 'rgba(255,255,255,0.10)';
  x.fillRect(px + w * 0.14, py + h * 0.55, w * 0.22, h * 0.3);
  x.fillRect(px + w * 0.64, py + h * 0.55, w * 0.22, h * 0.3);
}
