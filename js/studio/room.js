/* ---------- the library work room ---------- */
// The back wall in thirds: bookcases, then a panelled middle with the desk under the gold mirror, then bookcases.
// Also the side walls, left window, floor, rug and work table; the yarn, cat, painting and chairs are room-extras.js. Where things stand comes from studioPlan.
// World in cm, y up, origin at the table top's centre; the camera looks towards -z at the back wall.
// Everything is drawn on canvases in code. Lighting is another file's job: no lights here.

const ROOM_FLOOR_Y = -76, ROOM_CEIL_Y = 228;
const SHELF_GAP = 34, SHELF_DEPTH = 26;

function roomCanvas(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function roomTex(THREE, canvas, repX, repY){
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX || 1, repY || 1); t.anisotropy = 4; return t;
}

// dark wood: long grain streaks and a few knots; 'boards' adds plank seams, 'panel' a raised panel
function woodCanvas(tone, kind, size, seed){
  const [c, g] = roomCanvas(size, size), rnd = roomRand(seed);
  g.fillStyle = tone; g.fillRect(0, 0, size, size);
  for(let i = 0; i < size; i++){
    const y = rnd() * size, x = rnd() * size - size * 0.2, len = size * (0.2 + rnd() * 0.7), wave = () => (rnd() - 0.5) * size / 50;
    g.strokeStyle = rnd() < 0.45 ? `rgba(170,105,62,${0.05 + rnd() * 0.11})` : `rgba(12,5,2,${0.1 + rnd() * 0.2})`;
    g.lineWidth = 0.5 + rnd() * size / 200; g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + len / 3, y + wave(), x + len * 0.66, y + wave(), x + len, y + wave() / 2); g.stroke();
  }
  for(let k = 0; k < 3; k++){
    const x = rnd() * size, y = rnd() * size;
    g.strokeStyle = 'rgba(20,8,3,.25)'; g.lineWidth = 1;
    for(let r = 1; r < 6; r++){ g.beginPath(); g.ellipse(x, y, r * size / 60, r * size / 260, 0, 0, 7); g.stroke(); }
  }
  if(kind === 'boards'){
    const n = 5, ph = size / n;
    for(let i = 0; i < n; i++){
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '150,90,52'},${0.04 + rnd() * 0.1})`; g.fillRect(0, i * ph, size, ph);
      g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, i * ph, size, 2); g.fillRect(rnd() * size, i * ph, 2, ph);
      g.fillStyle = 'rgba(255,200,140,.06)'; g.fillRect(0, i * ph + 2, size, 1);
    }
  } else if(kind === 'panel'){
    const m = size * 0.1, line = (inset, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.strokeRect(inset, inset, size - 2 * inset, size - 2 * inset); };
    line(m, 'rgba(0,0,0,.6)', size / 60); line(m + size / 50, 'rgba(200,140,90,.16)', size / 100); line(m + size / 14, 'rgba(0,0,0,.45)', size / 120);
  }
  return c;
}

// faint damask on a dark plum-brown paper
function paperCanvas(size){
  const [c, g] = roomCanvas(size, size), rnd = roomRand(61);
  g.fillStyle = '#2E1E20'; g.fillRect(0, 0, size, size);
  const motif = (x, y) => {
    g.save(); g.translate(x, y); g.scale(size / 256, size / 256); g.fillStyle = 'rgba(222,188,130,.09)';
    for(let k = 0; k < 4; k++){
      g.rotate(Math.PI / 2);
      g.beginPath(); g.ellipse(0, -24, 8, 20, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(15, -15, 4, 11, 0.8, 0, 7); g.fill();
    }
    g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.restore();
  };
  for(const [x, y] of [[0.25, 0.25], [0.75, 0.75], [0.75, -0.25], [-0.25, 0.75], [0.25, 1.25], [1.25, 0.25]]) motif(x * size, y * size);
  for(let i = 0; i < size * 8; i++){ g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,230,190'},.05)`; g.fillRect(rnd() * size, rnd() * size, 1, 3); }
  return c;
}

function rugCanvas(){
  const [c, g] = roomCanvas(512, 384), rnd = roomRand(71);
  for(const [i, col] of [[0, '#4C1B19'], [12, '#9A7C47'], [18, '#1D2639'], [46, '#9A7C47'], [52, '#4C1B19']]){ g.fillStyle = col; g.fillRect(i, i, 512 - 2 * i, 384 - 2 * i); }
  const diamond = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill(); };
  for(let x = 32; x < 500; x += 28){ diamond(x, 32, 9, '#8C3A2C'); diamond(x, 352, 9, '#8C3A2C'); }
  for(let y = 60; y < 340; y += 28){ diamond(32, y, 9, '#8C3A2C'); diamond(480, y, 9, '#8C3A2C'); }
  for(let y = 90; y < 310; y += 44) for(let x = 90; x < 440; x += 44){ diamond(x, y, 15, '#9A7C47'); diamond(x, y, 8, '#22324A'); diamond(x + 22, y + 22, 5, '#8C3A2C'); }
  for(let i = 0; i < 9000; i++){ g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,220,180'},.09)`; g.fillRect(rnd() * 512, rnd() * 384, 2, 2); }   // pile
  return c;
}

// late sun through trees: warm but kept well under white
function skyCanvas(size){
  const [c, g] = roomCanvas(size, size * 2), rnd = roomRand(81), h = size * 2;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#C9803E'); sky.addColorStop(0.55, '#E5AF68'); sky.addColorStop(1, '#F0CF9A');
  g.fillStyle = sky; g.fillRect(0, 0, size, h);
  g.fillStyle = 'rgba(105,58,28,.5)';
  for(let i = 0; i < 50; i++){ g.beginPath(); g.arc(rnd() * size, h * (0.84 + rnd() * 0.18), size * (0.05 + rnd() * 0.13), 0, 7); g.fill(); }
  return c;
}

// soft shadow under a shelf board: dark at the top, clear below
function underShelfCanvas(){
  const [c, g] = roomCanvas(4, 64), shade = g.createLinearGradient(0, 0, 0, 64);
  shade.addColorStop(0, 'rgba(0,0,0,.82)'); shade.addColorStop(0.45, 'rgba(0,0,0,.32)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = shade; g.fillRect(0, 0, 4, 64);
  return c;
}

// one ceiling coffer: a sunk field inside stepped mouldings, with a small carved boss
function cofferCanvas(size){
  const c = woodCanvas('#4A2A16', null, size, 51), g = c.getContext('2d');
  const ring = (inset, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.strokeRect(inset, inset, size - 2 * inset, size - 2 * inset); };
  ring(size * 0.14, 'rgba(0,0,0,.7)', size / 14); ring(size * 0.2, 'rgba(232,170,100,.6)', size / 40);
  ring(size * 0.25, 'rgba(0,0,0,.55)', size / 30); ring(size * 0.29, 'rgba(232,170,100,.3)', size / 70);
  for(const [r, colour] of [[0.12, 'rgba(0,0,0,.6)'], [0.09, 'rgba(214,158,82,.65)'], [0.045, 'rgba(60,28,10,.8)']]){
    g.fillStyle = colour; g.beginPath(); g.arc(size / 2, size / 2, size * r, 0, 7); g.fill();
  }
  return c;
}

// adds a mesh at (x, y, z); cast = whether it throws a shadow
function roomAdd(THREE, group, geo, mat, x, y, z, cast){
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!cast; m.receiveShadow = true; group.add(m); return m;
}
function roomLathe(THREE, profile, segments){ return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments || 16); }
// a turned leg standing on y = 0, h tall, 1 unit of r = the foot's radius
function legGeometry(THREE, r, h){
  return roomLathe(THREE, [[0, 0], [0.6, 0], [1, 0.07], [0.7, 0.15], [0.85, 0.22], [1.3, 0.66], [1.5, 0.8], [0.9, 0.86], [1.4, 0.93], [1.4, 1]].map(([a, b]) => [a * r, b * h]), 14);
}

// where a bookcase's k-th shelf board has its top, and the open stretches between its posts
const roomShelfY = k => ROOM_FLOOR_Y + 14 + k * SHELF_GAP + 1.7;
function roomBays(x0, x1){
  const n = Math.max(1, Math.round((x1 - x0) / 58)), bay = (x1 - x0 - 5) / n;
  return Array.from({length: n}, (_, i) => [x0 + 5 + i * bay, x0 + (i + 1) * bay]);
}

// bookcases filling x0..x1 against the back wall: posts between bays, moulded cornice, plinth, shelves, books.
// `cuts` = [{y, x0, x1}]: stretches of a shelf the books leave free for something else
function bookWall(THREE, x0, x1, zBack, mats, seed, cuts){
  const group = new THREE.Group(), w = x1 - x0, cx = (x0 + x1) / 2, top = 208;
  const zMid = zBack + SHELF_DEPTH / 2, zFront = zBack + SHELF_DEPTH;
  const box = (bw, bh, bd, x, y, z, m, bevel) => roomAdd(THREE, group, roomBox(THREE, bw, bh, bd, bevel), m, x, y, z);
  box(w, top - ROOM_FLOOR_Y, 1, cx, (top + ROOM_FLOOR_Y) / 2, zBack + 0.5, mats.deep);
  const spans = roomBays(x0, x1), bays = spans.length, bay = (w - 5) / bays;
  for(let i = 0; i <= bays; i++){
    const x = x0 + 2.5 + i * bay;
    box(5, top - ROOM_FLOOR_Y, SHELF_DEPTH + 1, x, (top + ROOM_FLOOR_Y) / 2, zMid + 0.5, mats.wood, 1);
    box(1.6, top - ROOM_FLOOR_Y - 30, 1, x, (top + ROOM_FLOOR_Y) / 2, zFront + 1.2, mats.wood, 0.4);   // a raised bead down the post
  }
  box(w, 8, SHELF_DEPTH + 5, cx, top - 1, zMid + 2.5, mats.wood, 2);
  box(w, 2, SHELF_DEPTH + 6.5, cx, top - 6, zMid + 3.25, mats.giltDull, 0.6);
  box(w, 3, SHELF_DEPTH + 7, cx, top + 4, zMid + 3.5, mats.wood, 1.2);
  box(w, 14, SHELF_DEPTH + 3, cx, ROOM_FLOOR_Y + 7, zMid + 1.5, mats.wood, 1.5);
  const shelves = [], shadow = new THREE.PlaneGeometry(w - 4, 14);
  for(let k = 0; k < 8; k++){
    const y = ROOM_FLOOR_Y + 14 + k * SHELF_GAP;
    box(w - 4, 3.4, SHELF_DEPTH + 1, cx, y, zMid + 0.5, mats.wood, 0.9);
    roomAdd(THREE, group, shadow.clone(), mats.under, cx, y + SHELF_GAP - 8.6, zBack + SHELF_DEPTH - 1.4).receiveShadow = false;
    for(const [from, to] of spans) shelves.push({x0: from, x1: to, y: y + 1.7, z: zBack + 1, depth: SHELF_DEPTH - 2, maxH: Math.min(29, SHELF_GAP - 4.5)});
  }
  shadow.dispose();
  roomMerge(THREE, group);
  let free = shelves;
  for(const c of cuts || []) free = free.flatMap(s => Math.abs(s.y - c.y) > 1 || c.x1 <= s.x0 || c.x0 >= s.x1 ? [s]
    : [{...s, x1: c.x0}, {...s, x0: c.x1}].filter(p => p.x1 - p.x0 > 3));
  group.add(buildBooks(THREE, free, seed));
  return group;
}

// the desk under the mirror, with drawers, turned legs, two lamps and a few things on top
function roomDesk(THREE, plan, mats){
  const gr = new THREE.Group(), {w, d, topY, z} = plan.desk;
  const add = (geo, m, x, y, dz, cast) => roomAdd(THREE, gr, geo, m, x, y, z + dz, cast);
  const box = (bw, bh, bd, x, y, dz, m, bevel) => add(roomBox(THREE, bw, bh, bd, bevel), m, x, y, dz, true);
  box(w, 4.5, d, 0, topY - 2.25, 0, mats.top, 1.6);
  box(w - 3, 1.2, d - 2, 0, topY - 5, 0, mats.gilt, 0.4);
  box(w - 6, 16, d - 5, 0, topY - 13.5, 0, mats.wood, 1);
  const front = (d - 5) / 2, drawers = w > 90 ? 3 : 2, each = (w - 10) / drawers;
  for(let i = 0; i < drawers; i++){
    const x = -(w - 10) / 2 + (i + 0.5) * each;
    box(each - 3, 11.5, 1.4, x, topY - 13.5, front, mats.deep, 0.6);
    box(each - 7, 8, 1.4, x, topY - 13.5, front + 0.5, mats.wood, 0.7);
    add(new THREE.TorusGeometry(2.6, 0.55, 8, 16, Math.PI), mats.gilt, x, topY - 12.6, front + 1.6).rotation.z = Math.PI;
  }
  const legH = topY - 21.5 - ROOM_FLOOR_Y;
  for(const sx of [-1, 1]) for(const sz of [-1, 1]) add(legGeometry(THREE, 2.6, legH), mats.wood, sx * (w / 2 - 6), ROOM_FLOOR_Y, sz * (d / 2 - 6), true);
  for(const [x, y] of plan.lamps){
    const stem = y - 5 - topY;
    add(roomLathe(THREE, [[0, 0], [6, 0], [6, 1.2], [2.6, 2.6], [0.9, 6], [0.8, stem - 9], [1.8, stem - 7], [0.7, stem - 5], [0.6, stem]]), mats.gilt, x, topY, 0, true);
    add(roomLathe(THREE, [[8, 0], [4.6, 10.5]], 24), mats.shade, x, y - 5, 0);
    for(const [r, ry] of [[8, -5], [4.6, 5.5]]) add(new THREE.TorusGeometry(r, 0.35, 6, 24), mats.gilt, x, y + ry, 0).rotation.x = Math.PI / 2;
  }
  // small things, inside the lamps so they stay clear of them
  const reach = w / 2 - 20;
  const stack = (x, dz, list) => { let y = topY; for(const [bw, bh, m] of list){ box(bw, bh, 11, x, y + bh / 2, dz, m, 0.5); box(bw - 0.8, bh - 1, 11.2, x + 0.8, y + bh / 2, dz, mats.wax, 0); y += bh; } };
  stack(-reach * 0.55, 5, [[14, 3.2, mats.red], [12.5, 2.6, mats.green], [11, 2.8, mats.tan]]);
  if(reach > 18){
    add(roomLathe(THREE, [[0, 0], [3.5, 0], [6, 4.5], [5, 10], [2.2, 13], [2.2, 15.5], [3, 16]], 20), mats.ink, reach * 0.8, topY, -3, true);
    add(roomLathe(THREE, [[0, 0], [3, 0], [3.3, 3.5], [1.4, 4.6], [1.6, 5.6], [0, 5.6]], 14), mats.ink, reach * 0.45, topY, 7, true);
    add(new THREE.ConeGeometry(0.7, 13, 6), mats.wax, reach * 0.45 + 2.5, topY + 11, 7).rotation.z = -0.4;   // a quill
  }
  return roomMerge(THREE, gr);
}

// a tall barred window in the left wall, facing +x
function roomWindow(THREE, {centre, w, h}, mats){
  const gr = new THREE.Group();
  const box = (bx, by, bz, x, y, z, bevel) => roomAdd(THREE, gr, roomBox(THREE, bx, by, bz, bevel), mats.wood, x, y, z);
  roomAdd(THREE, gr, new THREE.PlaneGeometry(w, h), mats.sky, 0, 0, 0).rotation.y = Math.PI / 2;
  for(const s of [-1, 1]){
    box(5, h + 14, 7, 2, 0, s * (w / 2 + 3.5), 1.2);
    box(5, 7, w + 14, 2, s * (h / 2 + 3.5), 0, 1.2);
    box(2, h, 2.4, 1, 0, s * w / 6, 0.5);
  }
  for(let j = 1; j < 5; j++) box(2, 2.2, w, 1, -h / 2 + j * h / 5, 0, 0.5);
  box(12, 4, w + 18, 5, -h / 2 - 8, 0, 1.2);
  box(8, 4, w + 18, 3, h / 2 + 9, 0, 1.2);
  gr.position.set(...centre);
  return roomMerge(THREE, gr);
}

// A coffered, beamed ceiling. An upright screen sees it above the bookcases. No lamp reaches its underside,
// so it carries its own dim golden glow. The studio hides it while the camera is above it, or it would cover the mat.
const COFFER = 40;
function roomCeiling(THREE, plan, mats, ts){
  const gr = new THREE.Group(), {wallHalf, zBack, zFront} = plan, width = 2 * wallHalf, length = zFront - zBack;
  const glow = (map, i) => new THREE.MeshStandardMaterial({map, emissiveMap: map, emissive: new THREE.Color('#FFC890').multiplyScalar(i), roughness: 0.8});
  // the coffers line up with the beams: a beam edge every COFFER cm from the middle and from the back wall
  const field = roomTex(THREE, cofferCanvas(ts), width / COFFER, length / COFFER);
  field.offset.set((0.5 - wallHalf / COFFER) % 1, (-length / COFFER) % 1);
  roomAdd(THREE, gr, new THREE.PlaneGeometry(width, length), glow(field, 0.45), 0, ROOM_CEIL_Y, (zBack + zFront) / 2).rotation.x = Math.PI / 2;
  const beam = glow(mats.wood.map, 0.55);
  const box = (bw, bh, bd, x, y, z, m, bevel) => roomAdd(THREE, gr, roomBox(THREE, bw, bh, bd, bevel), m, x, y, z);
  for(let x = COFFER / 2; x < wallHalf; x += COFFER) for(const s of [-1, 1]){
    box(7, 8, length, s * x, ROOM_CEIL_Y - 4, zBack + length / 2, beam, 1.6);
    box(1.2, 0.8, length, s * x, ROOM_CEIL_Y - 8.2, zBack + length / 2, mats.giltDull, 0.3);
  }
  for(let z = zBack + COFFER; z < zFront; z += COFFER) box(width, 6, 7, 0, ROOM_CEIL_Y - 3, z, beam, 1.6);
  return roomMerge(THREE, gr);
}

// floor, walls, the middle third's wainscot and the crown moulding
function roomShell(THREE, plan, mats, ts){
  const gr = new THREE.Group(), {wallHalf, zBack, zFront, inner} = plan;
  const width = 2 * wallHalf, length = zFront - zBack, wallH = ROOM_CEIL_Y - ROOM_FLOOR_Y, midY = (ROOM_CEIL_Y + ROOM_FLOOR_Y) / 2, midZ = (zBack + zFront) / 2;
  const std = o => new THREE.MeshStandardMaterial(Object.assign({roughness: 0.85}, o));
  const paper = std({map: roomTex(THREE, paperCanvas(ts), 2 * inner / 44, wallH / 44), roughness: 0.95});
  const sides = std({map: roomTex(THREE, woodCanvas('#2E1A10', 'panel', ts, 11), Math.round(length / 62), 2), roughness: 0.75});
  const floorMat = std({map: roomTex(THREE, woodCanvas('#35200F', 'boards', ts, 21), length / 120, width / 90), roughness: 0.5});
  const add = (geo, m, x, y, z) => roomAdd(THREE, gr, geo, m, x, y, z);
  const box = (bw, bh, bd, x, y, z, m, bevel) => add(roomBox(THREE, bw, bh, bd, bevel), m, x, y, z);

  const floor = add(new THREE.PlaneGeometry(length, width), floorMat, 0, ROOM_FLOOR_Y, midZ);
  floor.name = 'floor'; floor.rotation.set(-Math.PI / 2, 0, Math.PI / 2);   // boards run towards the back wall
  add(new THREE.PlaneGeometry(2 * inner, wallH), paper, 0, midY, zBack);   // only the middle shows: the bookcases cover the rest
  for(const s of [-1, 1]) add(new THREE.PlaneGeometry(length, wallH), sides, s * wallHalf, midY, midZ).rotation.y = -s * Math.PI / 2;

  // middle third: wainscot with raised panels under a dado rail
  box(2 * inner, 110, 2, 0, -21, zBack + 1, mats.wood, 0.5);
  box(2 * inner, 3.5, 5, 0, 35, zBack + 2.5, mats.wood, 1.4);
  box(2 * inner, 1.2, 4, 0, 32, zBack + 2, mats.giltDull, 0.4);
  box(2 * inner, 12, 4, 0, ROOM_FLOOR_Y + 6, zBack + 2, mats.wood, 1.5);
  const panels = Math.max(2, Math.round(2 * inner / 46)), each = 2 * inner / panels;
  for(let i = 0; i < panels; i++){
    const x = -inner + (i + 0.5) * each;
    box(each - 8, 82, 2, x, -20, zBack + 2, mats.deep, 0.8);
    box(each - 16, 73, 3, x, -20, zBack + 2.6, mats.wood, 1.4);
  }

  // stepped crown moulding along the back and side walls only, never out over the table
  for(const [h, d, y, m] of [[9, 6, 214, mats.wood], [3, 9, 219.5, mats.giltDull], [7.5, 13, 224.5, mats.wood]]){
    box(width, h, d, 0, y, zBack + d / 2, m, 1.4);
    for(const s of [-1, 1]) box(d, h, length, s * (wallHalf - d / 2), y, midZ, m, 1.4);
  }
  for(const s of [-1, 1]){                                   // skirting and rail on the side walls
    box(3, 12, length, s * (wallHalf - 1.5), ROOM_FLOOR_Y + 6, midZ, mats.wood, 1);
    box(3, 3.5, length, s * (wallHalf - 1.5), 25, midZ, mats.wood, 1.2);
  }
  return roomMerge(THREE, gr);
}

function roomTable(THREE, tableW, tableD, mats){
  const gr = new THREE.Group();
  const box = (bw, bh, bd, x, y, z, m, bevel) => roomAdd(THREE, gr, roomBox(THREE, bw, bh, bd, bevel), m, x, y, z, true);
  box(tableW, 5, tableD, 0, -2.5, 0, mats.top, 1.8);
  box(tableW - 4, 1.8, tableD - 4, 0, -5.8, 0, mats.wood, 0.8);
  box(tableW - 14, 9, tableD - 14, 0, -11, 0, mats.wood, 1);
  for(const sx of [-1, 1]) for(const sz of [-1, 1]){
    const x = sx * (tableW / 2 - 9), z = sz * (tableD / 2 - 9);
    box(9, 12, 9, x, -13, z, mats.wood, 1.2);
    roomAdd(THREE, gr, legGeometry(THREE, 3.6, -19 - ROOM_FLOOR_Y), mats.wood, x, ROOM_FLOOR_Y, z, true);
  }
  return roomMerge(THREE, gr);
}

function buildRoom(THREE, renderer, layout, quality){
  const phone = quality === 'phone', ts = phone ? 256 : 512;
  // depth, the thirds and the mirror's place come from the shared plan, so room, mirror and camera agree
  const plan = studioPlan(layout), {zBack, wallHalf, inner} = plan;
  const group = new THREE.Group(); group.name = 'room';

  const std = o => new THREE.MeshStandardMaterial(Object.assign({roughness: 0.8}, o));
  const wood = (tone, seed, o) => std(Object.assign({map: roomTex(THREE, woodCanvas(tone, null, ts, seed))}, o));
  const mats = {
    wood: wood('#40230F', 31, {roughness: 0.52}),
    deep: wood('#1F1008', 41, {roughness: 0.9}),
    top: wood('#4A2613', 91, {roughness: 0.38}),
    gilt: studioGold(THREE, renderer, {}),
    giltDull: studioGold(THREE, renderer, {color: 0x8C6C34, roughness: 0.48}),
    under: new THREE.MeshBasicMaterial({map: roomTex(THREE, underShelfCanvas()), transparent: true, depthWrite: false}),
    shade: std({color: 0x8A744E, emissive: 0xD08A40, emissiveIntensity: 0.75, side: THREE.DoubleSide, roughness: 0.9}),
    wax: std({color: 0xD9C8A2, emissive: 0x221606}),
    red: std({color: 0x4F201B}), green: std({color: 0x2A3D2C}), tan: std({color: 0x6E5126}),
    ink: std({color: 0x1F3A40, roughness: 0.2, metalness: 0.3}),
    sky: new THREE.MeshBasicMaterial({map: roomTex(THREE, skyCanvas(ts / 2))}),
  };
  const put = (o, name) => { o.name = name; group.add(o); return o; };

  const shell = roomShell(THREE, plan, mats, ts);
  group.add(shell.getObjectByName('floor'));                  // the floor is its own part of the room
  put(shell, 'walls');
  const ceiling = put(roomCeiling(THREE, plan, mats, ts), 'ceiling');
  const extras = buildRoomExtras(THREE, renderer, plan, quality); group.add(extras.group);
  put(bookWall(THREE, -wallHalf, -inner, zBack, mats, 101, extras.cuts), 'backShelvesLeft');
  put(bookWall(THREE, inner, wallHalf, zBack, mats, 118, extras.cuts), 'backShelvesRight');
  put(roomDesk(THREE, plan, mats), 'desk');
  put(roomWindow(THREE, plan.window, mats), 'window');
  put(roomTable(THREE, layout.tableW, layout.tableD, mats), 'table');

  const rug = put(new THREE.Mesh(new THREE.PlaneGeometry(Math.min(2 * wallHalf - 30, layout.tableW + 100), layout.tableD + 130),
    std({map: roomTex(THREE, rugCanvas()), color: 0xA89E96, roughness: 1})), 'rug');
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, ROOM_FLOOR_Y + 0.5, -15); rug.receiveShadow = true;

  const mirrorPart = buildMirror(THREE, renderer, quality, plan); group.add(mirrorPart.group);

  const dispose = () => {
    group.remove(mirrorPart.group); mirrorPart.dispose();   // the mirror and the extras free their own
    group.remove(extras.group); extras.dispose();
    const seen = new Set();
    const kill = r => { if(r && !seen.has(r)){ seen.add(r); r.dispose(); } };
    group.traverse(o => {
      kill(o.geometry);
      for(const m of [].concat(o.material || [])){ kill(m.map); kill(m); }   // not envMap: the gold's is cached per renderer
      if(o.isInstancedMesh) o.dispose();
    });
    Object.values(mats).forEach(m => { kill(m.map); kill(m); });
    renderer.renderLists && renderer.renderLists.dispose();
    group.clear();
  };
  return {group, table: {w: layout.tableW, d: layout.tableD, topY: 0}, mirror: mirrorPart.mirror, ceiling,
    window: plan.window, pendant: [0, 150, 0], lamps: plan.lamps,
    bounds: {xMin: -wallHalf, xMax: wallHalf, zBack, ceilingY: ROOM_CEIL_Y}, dispose};
}
