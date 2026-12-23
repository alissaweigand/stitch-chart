// The splash, the home screen, and the ready-made designs.
/* ---------- splash: the title knitted in stitches ---------- */
const FONT = {
  S:['.####','#....','#....','.###.','....#','....#','####.'],
  T:['#####','..#..','..#..','..#..','..#..','..#..','..#..'],
  I:['###','.#.','.#.','.#.','.#.','.#.','###'],
  C:['.####','#....','#....','#....','#....','#....','.####'],
  H:['#...#','#...#','#...#','#####','#...#','#...#','#...#'],
  A:['.###.','#...#','#...#','#####','#...#','#...#','#...#'],
  R:['####.','#...#','#...#','####.','#.#..','#..#.','#...#']
};
function runSplash(){
  const sp = $('splash'), cvs = $('splashCv'); if(!sp) return;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let done = false;
  const finish = () => { if(done) return; done = true; sp.classList.add('out'); setTimeout(() => { sp.hidden = true; }, 650); };
  sp.addEventListener('pointerdown', finish); window.addEventListener('keydown', finish, {once:true});
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const lines = ['STITCH', 'CHART'], lineW = s => [...s].reduce((a, ch, i) => a + FONT[ch][0].length + (i ? 1 : 0), 0);
  const tw = Math.max(...lines.map(lineW)) + 6;
  const sw = Math.max(7, Math.min(30, Math.min(W * 0.86, 640) / tw)), sh = sw * 0.8;
  const cols = Math.ceil(W / sw) + 1, rows = Math.ceil(H / sh) + 1;
  const mark = new Map(), top = Math.max(5, Math.floor(rows * 0.42 - 8));
  lines.forEach((ln, li) => {
    let cx = Math.floor((cols - lineW(ln)) / 2); const y0 = top + li * 9;
    [...ln].forEach(ch => { FONT[ch].forEach((row, r) => [...row].forEach((c, k) => { if(c === '#') mark.set((y0 + r) + ',' + (cx + k), 'L'); })); cx += FONT[ch][0].length + 1; });
  });
  const zig = y => { for(let r = 0; r < 3; r++) for(let q = 0; q < cols; q++){ const m4 = q % 4; if((r === 0 && m4 === 0) || (r === 1 && (m4 === 1 || m4 === 3)) || (r === 2 && m4 === 2)) mark.set((y + r) + ',' + q, 'G'); } };
  zig(top - 5); zig(top + 18);
  const base = ['#EFE6D8', '#EAE0CF', '#F2EADF', '#E7DCCA'], light = ['#B4592F', '#A9532F', '#BF6238'], gold = ['#D9A441', '#CF9A38'];   // oat fabric, terracotta letters, gold zigzags
  const rnd = (q, r) => { const v = Math.sin(q * 12.9898 + r * 78.233) * 43758.5453; return v - Math.floor(v); };
  // draw the whole fabric once, then reveal it row by row from the bottom, the way it grows on the needles
  const off = document.createElement('canvas'); off.width = Math.ceil(W * dpr); off.height = Math.ceil(H * dpr);
  const o = off.getContext('2d'); o.scale(dpr, dpr); o.fillStyle = '#F6F0E6'; o.fillRect(0, 0, W, H);
  o.lineWidth = Math.max(0.6, sw * 0.06); o.strokeStyle = 'rgba(59,47,38,.16)';
  for(let r = 0; r < rows; r++) for(let q = 0; q < cols; q++){
    const k = mark.get(r + ',' + q), v = rnd(q, r);
    o.fillStyle = k === 'L' ? light[Math.floor(v * 3)] : k === 'G' ? gold[Math.floor(v * 2)] : base[Math.floor(v * 4)];
    const px = q * sw - sw * 0.5, py = r * sh;
    o.beginPath(); o.ellipse(px + sw * 0.31, py + sh * 0.5, sw * 0.25, sh * 0.68, -0.42, 0, 6.2832); o.fill(); o.stroke();
    o.beginPath(); o.ellipse(px + sw * 0.69, py + sh * 0.5, sw * 0.25, sh * 0.68, 0.42, 0, 6.2832); o.fill(); o.stroke();
  }
  cvs.width = off.width; cvs.height = off.height; const x = cvs.getContext('2d');
  const knitMs = reduce ? 0 : 1300, start = performance.now(), rowPx = sh * dpr;
  function frame(now){
    const t = now - start; x.fillStyle = '#F6F0E6'; x.fillRect(0, 0, cvs.width, cvs.height);
    let solid = rows;   // rows from here down are fully knitted
    for(let r = rows - 1; r >= 0; r--){
      const a = knitMs ? Math.max(0, Math.min(1, (t - knitMs * (rows - 1 - r) / rows) / 180)) : 1;
      if(a >= 1){ solid = r; continue; }
      if(a > 0){ x.globalAlpha = a; x.drawImage(off, 0, r * rowPx, off.width, rowPx, 0, r * rowPx, off.width, rowPx); x.globalAlpha = 1; }
    }
    if(solid < rows){ const y = solid * rowPx; x.drawImage(off, 0, y, off.width, off.height - y, 0, y, off.width, off.height - y); }
    if(t < knitMs + 260) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setTimeout(() => $('splashSub').classList.add('in'), reduce ? 0 : 900);
  setTimeout(finish, reduce ? 1500 : 2900);
}

/* ---------- presets ---------- */
const YARN = {navy:'#2B2D42', cream:'#F6F1EB', red:'#C8102E', gold:'#F2C14E', green:'#2E8B57', sky:'#4F7CAC', rose:'#D98BA0', plum:'#5B3A6B'};
const MOTIF = {
  heart:['.##.##.','#######','#######','.#####.','..###..','...#...'],
  flake:['....#....','.#..#..#.','..#.#.#..','...###...','#########','...###...','..#.#.#..','.#..#..#.','....#....'],
  diamond:['..#..','.#.#.','#...#','.#.#.','..#..'],
  tree:['...#...','..###..','.#####.','..###..','.#####.','#######','...#...']
};
const scaleMotif = (m, k) => m.flatMap(line => { const wide = [...line].map(ch => ch.repeat(k)).join(''); return Array(k).fill(wide); });
function grid(cols, rows){
  const cells = new Array(cols * rows).fill('');
  const at = (x, yb) => (rows - 1 - yb) * cols + x;     // yb counts rows from the bottom, the way it's knitted
  const inside = (x, yb) => x >= 0 && x < cols && yb >= 0 && yb < rows && cells[at(x, yb)] !== NS;
  const g = {cols, rows, cells,
    shape(fn){ for(let yb = 0; yb < rows; yb++) for(let x = 0; x < cols; x++) if(!fn(x, yb)) cells[at(x, yb)] = NS; return g; },
    set(x, yb, v){ if(inside(x, yb)) cells[at(x, yb)] = v; return g; },
    each(fn){ for(let yb = 0; yb < rows; yb++) for(let x = 0; x < cols; x++) if(cells[at(x, yb)] !== NS) fn(x, yb); return g; },
    fill(v){ return g.each((x, y) => g.set(x, y, v)); },
    rowsOf(y0, y1, v){ for(let y = y0; y <= y1; y++) for(let x = 0; x < cols; x++) g.set(x, y, v); return g; },
    stripes(h, colors, y0 = 0, y1 = rows - 1){ for(let y = y0; y <= y1; y++){ const v = colors[Math.floor((y - y0) / h) % colors.length]; for(let x = 0; x < cols; x++) g.set(x, y, v); } return g; },
    stamp(m, x0, yTop, v){ m.forEach((line, i) => [...line].forEach((ch, j) => { if(ch === '#') g.set(x0 + j, yTop - i, v); })); return g; },
    across(m, yTop, v, every){ const w = m[0].length; every = every || w + 3; const n = Math.max(1, Math.floor(cols / every)), pad = Math.floor((cols - n * every) / 2 + (every - w) / 2); for(let i = 0; i < n; i++) g.stamp(m, pad + i * every, yTop, v); return g; },
    frame(w, v){ return g.each((x, y) => { if(x < w || y < w || x >= cols - w || y >= rows - w) g.set(x, y, v); }); },
    edge(w, v){   // a border that follows the shape's outline
      const mark = []; g.each((x, y) => { for(let dx = -w; dx <= w; dx++) for(let dy = -w; dy <= w; dy++) if(!inside(x + dx, y + dy)){ mark.push([x, y]); return; } });
      mark.forEach(([x, y]) => g.set(x, y, v)); return g; },
    zigzag(yTop, v, h = 4){ const per = 2 * h - 2; for(let i = 0; i < h; i++) for(let x = 0; x < cols; x++){ const m = x % per; if(m === i || m === per - i) g.set(x, yTop - i, v); } return g; },
    dots(y, v, every = 2){ for(let x = 0; x < cols; x += every) g.set(x, y, v); return g; }
  };
  return g;
}
const triangle = R => { const cols = 2 * Math.floor((R - 1) / 2) + 1, c = (cols - 1) / 2; return grid(cols, R).shape((x, y) => Math.abs(x - c) <= Math.floor(y / 2)); };
const hat = (cols = 96, brim = 14, body = 40, crown = 22) => grid(cols, brim + body + crown).shape((x, y) => {
  if(y < brim + body) return true;
  const k = y - brim - body, keep = 12 - Math.floor((k + 1) / 2); return x % 12 < keep;   // 8 wedges, each losing a stitch every other round
});
function bodyPiece(back){
  const W = 100, H = 168, armAt = 100, depth = back ? 4 : 20;
  return grid(W, H).shape((x, y) => {
    if(y >= armAt){ const cut = Math.min(10, 5 + Math.ceil((y - armAt) / 2)); if(x < cut || x > W - 1 - cut) return false; }
    if(y >= H - 6){ const outer = 10 + 8 * Math.floor((y - (H - 6)) / 2); if(x < outer || x > W - 1 - outer) return false; }
    const d = y - (H - depth);
    if(d >= 0){ const hn = back ? 14 + Math.min(d, 2) : 8 + Math.min(d, 6) + Math.min(Math.max(0, Math.floor((d - 6) / 2)), 2); if(Math.abs(x + 0.5 - W / 2) < hn) return false; }
    return true;
  });
}
const sleeve = () => grid(72, 150).shape((x, y) => {   // 72 stitches (36 cm) round the upper arm
  let half = y < 20 ? 22 : Math.min(36, 22 + Math.floor((y - 20) / 6) + 1);   // one stitch more each side every 6 rows
  if(y >= 112){ const t = (y - 112) / 37; half = 7 + 29 * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, t)), 0.75); }   // bell-shaped cap
  return Math.abs(x + 0.5 - 36) <= half;
});
// Rows of ribbing at the bottom of each sweater piece (about 5.5 cm). Only the presets mark it: the 3D view draws
// rib where piece.rib says so, so saved and imported pieces stay as they were.
const RIB_ROWS = 15;
const mitten = () => grid(40, 73).shape((x, y) => { if(y < 64) return true; const k = y - 64, l = x % 20; return l >= k + 1 && l < 20 - (k + 1); });
const PROJECTS = [
  {id:'scarf', name:'Scarf', plural:'Scarves', icon:'<path d="M17 5h14v30H17z"/><path d="M17 13h14M17 21h14M17 29h14"/><path d="M17 35l-2 7M21 35v7M27 35v7M31 35l2 7"/>',
   sub:'Knit flat, back and forth. About 18 cm wide and 160 cm long.', presets:[
    {name:'Simple scarf', desc:'Plain from end to end. A blank canvas for your own picture or lettering.', make:() => grid(36, 450)},
    {name:'Striped scarf', desc:'Wide stripes in three colors, 14 rows each.', make:() => grid(36, 450).stripes(14, [YARN.navy, YARN.cream, YARN.gold])},
    {name:'Double-knit hearts', desc:'Two colors worked together, so the back shows the same hearts in reverse colors.', note:'Double knitting: work both colors on every stitch.',
     make:() => { const g = grid(44, 400).fill(YARN.cream).frame(2, YARN.navy).rowsOf(0, 5, YARN.navy).rowsOf(394, 399, YARN.navy); for(let y = 40; y < 380; y += 48) g.stamp(scaleMotif(MOTIF.heart, 2), 15, y + 12, YARN.navy); return g; }},
    {name:'Snowflake ends', desc:'Plain middle with a Fair Isle snowflake band near each end.',
     make:() => { const g = grid(40, 420); [18, 385].forEach(y0 => { g.rowsOf(y0, y0 + 16, YARN.navy).across(MOTIF.flake, y0 + 12, YARN.cream, 13).dots(y0 - 2, YARN.gold).dots(y0 + 18, YARN.gold); }); return g; }}
  ]},
  {id:'triangle', name:'Triangle scarf', plural:'Triangle scarves and shawls', icon:'<path d="M5 11h38L24 42z"/><path d="M11 16h26M17 24h14M21 32h6"/>',
   sub:'Starts at the tip and grows one stitch at each edge every other row. Grey means no stitches there.', presets:[
    {name:'Kerchief', desc:'A small plain triangle to tie at the neck.', make:() => triangle(60)},
    {name:'Bordered shawl', desc:'A big shawl with a contrast border that follows both edges and the top.', make:() => triangle(120).edge(3, YARN.navy)},
    {name:'Striped triangle', desc:'Eight-row stripes that get longer as the shawl widens.', make:() => triangle(100).stripes(8, [YARN.sky, YARN.cream, YARN.navy])},
    {name:'Heart kerchief', desc:'One big heart in the widest part.', make:() => { const g = triangle(70); return g.stamp(scaleMotif(MOTIF.heart, 3), (g.cols - 21) >> 1, 62, YARN.red); }}
  ]},
  {id:'hat', name:'Hat', plural:'Hats', round:true, icon:'<circle cx="24" cy="9" r="4"/><path d="M10 35c0-13 6-22 14-22s14 9 14 22"/><path d="M8 35h32v7H8z"/>',
   sub:'Knit in the round, 96 stitches around (about 48 cm). Grey at the top is the crown shaping.', presets:[
    {name:'Simple beanie', desc:'Plain body with eight-wedge crown decreases.', make:() => hat()},
    {name:'Snowflake beanie', desc:'A band of snowflakes between two dotted lines.', make:() => hat().rowsOf(0, 13, YARN.navy).rowsOf(20, 34, YARN.navy).across(MOTIF.flake, 31, YARN.cream, 12).dots(18, YARN.gold).dots(36, YARN.gold)},
    {name:'Striped beanie', desc:'A dark brim, then six-round stripes to the top.', make:() => hat().stripes(6, [YARN.cream, YARN.sky], 14).rowsOf(0, 13, YARN.navy)},
    {name:'Heart band beanie', desc:'A row of little hearts above a red brim.', make:() => hat().rowsOf(0, 13, YARN.red).across(MOTIF.heart, 27, YARN.red, 12)}
  ]},
  {id:'sweater', name:'Sweater', plural:'Sweaters', icon:'<path d="M17 7l-9 5-4 13 6 2 2-6v20h24V21l2 6 6-2-4-13-9-5c-1 3-4 5-7 5s-6-2-7-5z"/>',
   sub:'Knit flat in pieces, about 50 cm across. Grey shows the armholes, neck and shoulders.', presets:[
    {name:'Whole sweater', desc:'One board with the back, front and both sleeves, ready to fill in.', set:true},
    {name:'Front with a heart', desc:'Scoop neck and a big heart across the chest.', make:() => bodyPiece(false).stamp(scaleMotif(MOTIF.heart, 4), 36, 134, YARN.red)},
    {name:'Plain front', desc:'Scoop neck, shaped armholes and shoulders.', make:() => bodyPiece(false)},
    {name:'Back', kind:'back', desc:'Shallow back neck, same armholes as the front.', make:() => bodyPiece(true)},
    {name:'Sleeve', kind:'sleeve', desc:'Narrow at the cuff, widening to a rounded cap. Knit two.', note:'Knit two sleeves from this chart.', make:() => sleeve()}
  ]},
  {id:'mittens', name:'Mittens', plural:'Mittens', round:true, icon:'<path d="M16 41V21c0-8 3-14 9-14s9 6 9 14v20z"/><path d="M16 25c-5-1-8 1-8 6s3 6 8 5"/><path d="M16 35h18"/>',
   sub:'Knit in the round, 40 stitches: palm on one side, back of the hand on the other.', presets:[
    {name:'Simple mittens', desc:'Plain, with a pointed top. Yellow stitches mark the thumb.', note:'Knit the yellow stitches with scrap yarn, then pick them up later for the thumb.', make:() => { const g = mitten(); for(let x = 22; x < 29; x++) g.set(x, 26, YARN.gold); return g; }},
    {name:'Snowflake mittens', desc:'A snowflake on the back of each hand.', note:'Knit the yellow stitches with scrap yarn, then pick them up later for the thumb.', make:() => { const g = mitten().stamp(MOTIF.flake, 5, 50, YARN.navy); for(let x = 22; x < 29; x++) g.set(x, 26, YARN.gold); return g; }},
    {name:'Striped cuff mittens', desc:'Three-round stripes on the cuff, plain hand.', note:'Knit the yellow stitches with scrap yarn, then pick them up later for the thumb.', make:() => { const g = mitten().stripes(3, [YARN.navy, YARN.cream], 0, 17); for(let x = 22; x < 29; x++) g.set(x, 26, YARN.gold); return g; }}
  ]},
  {id:'socks', name:'Socks', plural:'Sock legs', round:true, icon:'<path d="M18 5h12v21l8 8c2 2 2 6-1 7s-5 0-7-2L18 30z"/><path d="M18 11h12"/>',
   sub:'The leg, knit in the round on 64 stitches. Work the heel, foot and toe from your sock pattern.', presets:[
    {name:'Plain sock leg', desc:'Ribbed cuff, then plain.', make:() => grid(64, 70).rowsOf(56, 69, YARN.navy)},
    {name:'Snowflake socks', desc:'A wide band of snowflakes down the leg.', make:() => grid(64, 70).rowsOf(56, 69, YARN.navy).rowsOf(26, 44, YARN.navy).across(MOTIF.flake, 40, YARN.cream, 16)},
    {name:'Striped socks', desc:'Four-round stripes from cuff to heel.', make:() => grid(64, 70).stripes(4, [YARN.green, YARN.cream])},
    {name:'Little trees', desc:'A forest of trees around the leg.', make:() => grid(64, 70).rowsOf(56, 69, YARN.green).across(MOTIF.tree, 40, YARN.green, 11)}
  ]},
  {id:'blanket', name:'Blanket', plural:'Blankets', icon:'<rect x="6" y="8" width="36" height="32" rx="2"/><path d="M6 19h36M6 30h36M18 8v32M30 8v32"/>',
   sub:'Knit flat. Big charts: zoom out to see the whole thing.', presets:[
    {name:'Checkerboard', desc:'Two-color squares. Works as double knitting too.', make:() => { const g = grid(120, 160); return g.each((x, y) => g.set(x, y, (Math.floor(x / 12) + Math.floor(y / 16)) % 2 ? YARN.navy : YARN.cream)); }},
    {name:'Hearts baby blanket', desc:'Rows of hearts inside a soft border.', make:() => { const g = grid(100, 130).frame(4, YARN.sky); for(let y = 22, i = 0; y < 120; y += 20, i++) for(let x = 10 + (i % 2) * 8; x < 86; x += 16) g.stamp(MOTIF.heart, x, y, YARN.rose); return g; }},
    {name:'Plain with border', desc:'A wide contrast border around a plain middle.', make:() => grid(140, 180).frame(6, YARN.navy)}
  ]},
  {id:'band', name:'Headband or cowl', plural:'Headbands and cowls', icon:'<ellipse cx="24" cy="15" rx="16" ry="6"/><path d="M8 15v15c0 3 7 6 16 6s16-3 16-6V15"/>',
   sub:'Small, quick projects. Headbands are knit flat; cowls in the round.', presets:[
    {name:'Diamond headband', desc:'A chain of diamonds down a narrow band.', make:() => { const g = grid(20, 140); for(let y = 8; y < 136; y += 8) g.stamp(MOTIF.diamond, 7, y, YARN.plum); return g; }},
    {name:'Striped cowl', desc:'Five-round stripes in three colors.', round:true, make:() => grid(120, 60).stripes(5, [YARN.navy, YARN.cream, YARN.gold])},
    {name:'Zigzag cowl', desc:'Bold zigzags on a light background.', round:true, make:() => { const g = grid(120, 56).fill(YARN.cream); for(let y = 8; y < 56; y += 14) g.zigzag(y, YARN.navy); return g; }}
  ]}
];
const presetGrid = d => d._g || (d._g = d.make());
function drawMini(c, cells, cols, rows, a, bw, bh, p){
  // tall pieces (a long scarf) show a close-up of the bottom, where the knitting starts, instead of a sliver
  const fit = Math.min(bw / cols, bh / (rows * a)), scale = Math.max(fit, Math.min(bw / cols, 0.34 * bw / cols));
  const showRows = Math.min(rows, Math.floor(bh / (a * scale))), skip = rows - showRows;
  if(skip > 0){ cells = cells.slice(skip * cols); rows = showRows; }
  const W = Math.max(1, Math.round(cols * scale)), H = Math.max(1, Math.round(rows * a * scale)), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
  const bm = document.createElement('canvas'); bm.width = cols; bm.height = rows; const bx = bm.getContext('2d'), img = bx.createImageData(cols, rows), d = img.data, rgb = {};
  const toRgb = v => rgb[v] || (rgb[v] = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]);
  for(let i = 0; i < cells.length; i++){ const v = displayColour(p, cells[i]); if(v === NS) continue; const c3 = toRgb(v && /^#[0-9a-f]{6}$/i.test(v) ? v : '#FFFFFF'); d[i*4] = c3[0]; d[i*4+1] = c3[1]; d[i*4+2] = c3[2]; d[i*4+3] = 255; }
  bx.putImageData(img, 0, 0); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.drawImage(bm, 0, 0, W, H);
}
const sizeText = (cols, rows, round) => {
  const w = Math.round(cols / 20 * 10), h = Math.round(rows / 28 * 10);
  return round ? `${cols} stitches around \u00b7 ${rows} rounds \u00b7 about ${w} cm around` : `${cols} \u00d7 ${rows} stitches \u00b7 about ${w} \u00d7 ${h} cm`;
};
// A board with the given parts laid left to right (PIECE_GAP apart, bottoms level, BOARD_MARGIN of mat round them).
// part: {name, kind, arm?, round?, note?, g: {cols, rows, cells}, mirror?}
function boardFrom(name, parts, folderId){
  const colors = [...new Set(parts.flatMap(t => t.g.cells).filter(c => c && c !== NS))];
  const palette = colors.concat(DEFAULT_PALETTE.filter(c => !colors.includes(c))).slice(0, 6);
  const wide = parts.reduce((a, t) => a + t.g.cols, 0) + PIECE_GAP * (parts.length - 1) + 2 * BOARD_MARGIN;
  const avail = Math.max(240, ($('stage').clientWidth || innerWidth) - 120), zoom = Math.max(6, Math.min(16, Math.floor(avail / wide)));
  const p = {id:uid(), folderId:folderId || null, name, cols:0, rows:0, zoom, preset:'20x28', gsts:20, grows:28, major:10, numbers:true, palette, cells:[], pieces:[], updated:Date.now(), fit:1};
  parts.forEach(t => {
    let cells = t.g.cells.slice();
    if(t.mirror){ cells = []; for(let r = 0; r < t.g.rows; r++) for(let q = 0; q < t.g.cols; q++) cells.push(t.g.cells[r * t.g.cols + t.g.cols - 1 - q]); }
    addPiece(p, {name:t.name, kind:t.kind, arm:t.arm, round:!!t.round, note:t.note || '', cells, cols:t.g.cols, rows:t.g.rows});
  });
  store.patterns.push(p); return p;
}
function patternFrom(name, g, round, note, folderId, kind){
  return boardFrom(name, [{name, kind: kind || 'other', round, note, g}], folderId);
}
// A new sweater on an upright chart area: sleeves in a second row, when that lets the whole board show bigger.
function fitSleeves(p){
  const st = $('stage'); if(st.clientHeight <= st.clientWidth) return;
  const row = {cells:p.cells, cols:p.cols, rows:p.rows}, boxes = p.pieces.map(r => ({...r.box})), was = fitZoom(p);
  stackSleeves(p);
  if(fitZoom(p) > was) return;
  Object.assign(p, row); p.pieces.forEach((r, i) => { r.box = boxes[i]; }); forgetIslands(p);
}
function startPreset(proj, d){
  let p;
  if(d.set){
    p = boardFrom('Sweater', [
      {name:'Back', kind:'back', g:bodyPiece(true)},
      {name:'Front', kind:'front', g:bodyPiece(false)},
      {name:'Left sleeve', kind:'sleeve', arm:'left', g:sleeve()},
      {name:'Right sleeve', kind:'sleeve', arm:'right', g:sleeve(), mirror:true}
    ], null);
    p.pieces.forEach(r => { r.rib = RIB_ROWS; });
    fitSleeves(p);
  } else {
    const g = presetGrid(d);
    p = patternFrom(d.name, { cols: g.cols, rows: g.rows, cells: g.cells }, d.round != null ? d.round : proj.round, d.note, null, d.kind || (proj.id === 'sweater' ? 'front' : proj.id));
    if(proj.id === 'sweater') p.pieces[0].rib = RIB_ROWS;
  }
  save(); renderTree(); fillMoveTo(); hideHome(); openPattern(p); askProjectName(p);
  toast(d.set ? 'Back, front and both sleeves are on your Sweater board.' : 'Paint on it, or tap Knit this design when you\u2019re ready.');
}
function showPresets(proj){
  $('homePick').hidden = true; $('homeCont').hidden = true; $('homePresets').hidden = false;
  $('presetTitle').textContent = proj.plural; $('presetSub').textContent = proj.sub;
  const box = $('cards'); box.textContent = '';
  proj.presets.forEach(d => {
    const b = document.createElement('button'); b.className = 'card';
    const pv = document.createElement('div'); pv.className = 'cpv'; const c = document.createElement('canvas'); pv.append(c);
    const nm = document.createElement('b'); nm.textContent = d.name;
    const ds = document.createElement('span'); ds.className = 'd'; ds.textContent = d.desc;
    const meta = document.createElement('span'); meta.className = 'm';
    b.append(pv, nm, ds, meta); b.onclick = () => startPreset(proj, d); box.append(b);
    requestAnimationFrame(() => {
      if(d.set){   // the four pieces side by side, as they sit on the board
        const parts = [bodyPiece(true), bodyPiece(false), sleeve(), sleeve()], rows = Math.max(...parts.map(t => t.rows)), cols = parts.reduce((a, t) => a + t.cols, 0) + 3 * 6, cells = new Array(cols * rows).fill(NS);
        let x0 = 0; parts.forEach(t => { for(let r = 0; r < t.rows; r++) for(let q = 0; q < t.cols; q++) cells[(rows - t.rows + r) * cols + x0 + q] = t.cells[r * t.cols + q]; x0 += t.cols + 6; });
        drawMini(c, cells, cols, rows, 0.714, Math.max(120, pv.clientWidth - 24), 156); meta.textContent = 'Back, front and two sleeves'; return;
      }
      const g = presetGrid(d); drawMini(c, g.cells, g.cols, g.rows, 0.714, Math.max(120, pv.clientWidth - 24), 156);
      meta.textContent = sizeText(g.cols, g.rows, d.round != null ? d.round : proj.round);
    });
  });
  $('home').scrollTop = 0;
}
function showPick(){ $('homePresets').hidden = true; $('homePick').hidden = false; renderContinue(); $('home').scrollTop = 0; }
// Which piece Continue resumes: the one last knitted, else any with progress; none for a pattern not yet opened as a board.
function continuePiece(p){
  const recs = Array.isArray(p.pieces) ? p.pieces : []; if(!recs.length) return null;
  return recs.find(r => r.id===p.lastKnit && r.knit && r.knit.opts) || recs.find(r => r.knit && r.knit.opts) || (recs.length===1 ? recs[0] : null);
}
function renderContinue(){
  const p = store.patterns.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))[0], box = $('homeCont');
  box.hidden = !p; if(!p) return;
  drawMini($('contThumb'), p.cells, p.cols, p.rows, aspect(p), 64, 64, p);
  $('contName').textContent = p.name;
  // the piece last knitted; a pattern not opened since boards came in still has its progress on the pattern itself
  const rec = continuePiece(p), k = rec ? rec.knit : p.knit, rows = rec && rec.box ? rec.box.h : p.rows, cols = rec && rec.box ? rec.box.w : p.cols;
  let done = 0; if(k && k.done) done = Object.keys(k.done).length;
  const many = (p.pieces || []).length > 1;
  $('contRow').textContent = k && k.opts ? `Row ${k.row} of ${rows} \u00b7 ${done} done${many ? ' \u00b7 ' + rec.name : ''}` : `${cols} \u00d7 ${rows} stitches \u00b7 not started yet`;
  $('contKnit').textContent = k && k.opts ? 'Keep knitting' : 'Start knitting';
  $('contKnit').onclick = () => {
    hideHome(); openPattern(p);
    const r = continuePiece(p) || (p.pieces.length===1 ? p.pieces[0] : null);
    if(r) knitPiece(r); else toast(PICK_MSG);
  };
  $('contEdit').onclick = () => { hideHome(); openPattern(p); };
}
function showHome(){
  const t = $('tiles');
  if(!t.childElementCount){
    PROJECTS.concat([{id:'blank', name:'Something else', sub2:'Start from a blank grid', icon:'<rect x="8" y="8" width="32" height="32" rx="3"/><path d="M8 16h32M8 24h32M8 32h32M16 8v32M24 8v32M32 8v32"/>'}]).forEach(proj => {
      const b = document.createElement('button'); b.className = 'tile';
      b.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${proj.icon}</svg>`;
      const nm = document.createElement('b'); nm.textContent = proj.name;
      const sub = document.createElement('span'); sub.textContent = proj.presets ? `${proj.presets.length} designs` : proj.sub2;
      b.append(nm, sub);
      b.onclick = () => { if(proj.presets) showPresets(proj); else { const p = newPattern(null); save(); renderTree(); hideHome(); openPattern(p); askProjectName(p); } };
      t.append(b);
    });
    $('homeLogo').innerHTML = '<svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#A9532F"/>' +
      ['..##.##..', '.#######.', '.#######.', '..#####..', '...###...', '....#....'].map((row, r) => [...row].map((ch, q) => `<rect x="${4.6 + q * 3}" y="${9 + r * 3}" width="2.4" height="2.4" rx=".6" fill="${ch === '#' ? '#FFF6EE' : '#BD6A45'}"/>`).join('')).join('') + '</svg>';
  }
  showPick(); $('home').hidden = false; $('home').scrollTop = 0;
}
function hideHome(){ $('home').hidden = true; }
$('homeBtn').onclick = showHome;
$('presetBack').onclick = showPick;
$('homeMine').onclick = () => { hideHome(); $('library').classList.add('open'); };

