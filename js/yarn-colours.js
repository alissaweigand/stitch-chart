// Reading a yarn's colours from a photo.
// Finds the background from the photo's edges, ignores it, groups what's left into at most five colours
// (centre of the photo counts most), merges colours that look the same, and drops tiny specks.

function srgbToLab(r, g, b){
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function labToHex([L, a, b]){
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = t => t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27);
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const out = [X * 3.2406 + Y * -1.5372 + Z * -0.4986, X * -0.9689 + Y * 1.8758 + Z * 0.0415, X * 0.0557 + Y * -0.2040 + Z * 1.0570]
    .map(v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255));
  return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
// CIEDE2000 colour difference
function deltaE00([L1, a1, b1], [L2, a2, b2]){
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2, Cb7 = Math.pow(Cb, 7);
  const G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + 6103515625))), a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hue = (x, y) => { const v = Math.atan2(y, x) / rad; return v < 0 ? v + 360 : v; }, h1 = hue(a1p, b1), h2 = hue(a2p, b2);
  let dh = h2 - h1; if(C1p * C2p === 0) dh = 0; else if(dh > 180) dh -= 360; else if(dh < -180) dh += 360;
  const dL = L2 - L1, dC = C2p - C1p, dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2), Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hb = h1 + h2; if(C1p * C2p !== 0){ hb = Math.abs(h1 - h2) > 180 ? (h1 + h2 + 360) / 2 : (h1 + h2) / 2; if(hb >= 360) hb -= 360; }
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.20 * Math.cos((4 * hb - 63) * rad);
  const SL = 1 + 0.015 * Math.pow(Lb - 50, 2) / Math.sqrt(20 + Math.pow(Lb - 50, 2)), SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T, Cbp7 = Math.pow(Cbp, 7);
  const RT = -2 * Math.sqrt(Cbp7 / (Cbp7 + 6103515625)) * Math.sin(60 * Math.exp(-Math.pow((hb - 275) / 25, 2)) * rad);
  return Math.sqrt(Math.pow(dL / SL, 2) + Math.pow(dC / SC, 2) + Math.pow(dH / SH, 2) + RT * (dC / SC) * (dH / SH));
}

function extractYarnColours(img){
  // 1. a small copy, at most 160 px on the long side
  const s = Math.min(1, 160 / Math.max(img.width, img.height)), W = Math.max(1, Math.round(img.width * s)), H = Math.max(1, Math.round(img.height * s));
  const px = [];   // {lab, x, y}
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
    const sx = Math.min(img.width - 1, Math.floor((x + 0.5) / s)), sy = Math.min(img.height - 1, Math.floor((y + 0.5) / s)), k = (sy * img.width + sx) * 4;
    if(img.data[k + 3] < 128) continue;
    px.push({lab: srgbToLab(img.data[k], img.data[k + 1], img.data[k + 2]), x, y});
  }
  if(!px.length) return {colours: [{hex: '#9AA0AA', share: 1}], multi: false};
  // 2. the background: the median colour of a thin ring around the edge
  const ring = Math.max(1, Math.round(Math.min(W, H) * 0.06));
  const edge = px.filter(p => p.x < ring || p.y < ring || p.x >= W - ring || p.y >= H - ring);
  const med = i => { const v = edge.map(p => p.lab[i]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = edge.length ? [med(0), med(1), med(2)] : null;
  // 3. drop background pixels; if almost nothing is left, trust the middle of the photo instead
  let keep = bg ? px.filter(p => deltaE00(p.lab, bg) > 10) : px;
  if(keep.length < px.length * 0.15){ const x0 = W * 0.3, x1 = W * 0.7, y0 = H * 0.3, y1 = H * 0.7; keep = px.filter(p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1); if(!keep.length) keep = px; }
  // 4. the centre counts most
  const cx = (W - 1) / 2, cy = (H - 1) / 2, maxD = Math.hypot(cx, cy) || 1;
  const w = keep.map(p => Math.max(0.02, 1 - Math.hypot(p.x - cx, p.y - cy) / maxD));
  // 5. weighted k-means in Lab, k = 5, seeded from lightness quantiles
  const order = keep.map((p, i) => i).sort((a, b) => keep[a].lab[0] - keep[b].lab[0]);
  const K = Math.min(5, keep.length);
  let C = []; for(let k = 0; k < K; k++) C.push(keep[order[Math.floor((k + 0.5) / K * order.length)]].lab.slice());
  const asg = new Array(keep.length).fill(0);
  for(let it = 0; it < 12; it++){
    const sum = C.map(() => [0, 0, 0, 0]);
    keep.forEach((p, i) => {
      let best = 0, bd = Infinity;
      for(let k = 0; k < C.length; k++){ const d = (p.lab[0] - C[k][0]) ** 2 + (p.lab[1] - C[k][1]) ** 2 + (p.lab[2] - C[k][2]) ** 2; if(d < bd){ bd = d; best = k; } }
      asg[i] = best; const t = sum[best]; t[0] += p.lab[0] * w[i]; t[1] += p.lab[1] * w[i]; t[2] += p.lab[2] * w[i]; t[3] += w[i];
    });
    C = C.map((c, k) => sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c);
  }
  let cl = C.map(c => ({lab: c, w: 0}));
  keep.forEach((p, i) => { cl[asg[i]].w += w[i]; });
  cl = cl.filter(c => c.w > 0);
  // 6. merge colours that look the same (closer than ΔE 12)
  for(;;){
    let bi = -1, bj = -1, bd = 12;
    for(let i = 0; i < cl.length; i++) for(let j = i + 1; j < cl.length; j++){ const d = deltaE00(cl[i].lab, cl[j].lab); if(d < bd){ bd = d; bi = i; bj = j; } }
    if(bi < 0) break;
    const a = cl[bi], b = cl[bj], t = a.w + b.w;
    a.lab = a.lab.map((v, k) => (v * a.w + b.lab[k] * b.w) / t); a.w = t; cl.splice(bj, 1);
  }
  // 7. drop specks and renormalise
  const total = cl.reduce((s, c) => s + c.w, 0);
  let out = cl.map(c => ({hex: labToHex(c.lab), share: c.w / total})).filter(c => c.share >= 0.06);
  if(!out.length) out = [cl.sort((a, b) => b.w - a.w).map(c => ({hex: labToHex(c.lab), share: 1}))[0]];
  const t2 = out.reduce((s, c) => s + c.share, 0);
  out = out.map(c => ({hex: c.hex, share: c.share / t2})).sort((a, b) => b.share - a.share);
  // 8. multicolour when two or more colours each cover at least 12%
  return {colours: out, multi: out.filter(c => c.share >= 0.12).length >= 2};
}
