/* ---------- the library work room ---------- */
// Lane 2 (Task 2). Walls, bookcases, desk with the gold mirror, window, floor, table.
// World in cm, y up, origin at the table top's centre; the camera looks towards -z at the back wall.
// Everything is drawn on canvases in code. Lighting is another file's job: only MeshStandardMaterial here.

const ROOM_FLOOR_Y = -76, ROOM_CEIL_Y = 224;
const BOOK_COLOURS = ['#7A3B2E', '#3F4F3A', '#8A6A3A', '#2F3B4F', '#6B4A5A', '#5B2F2A', '#4A5A44', '#9A7B45'];

// small repeatable random numbers, so each bookcase keeps its look every time
function roomRand(seed){ let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function roomCanvas(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function roomTex(THREE, canvas, repX, repY, colour){
  const t = new THREE.CanvasTexture(canvas);
  if(colour !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX || 1, repY || 1); t.anisotropy = 4; return t;
}
function shade(hex, f){ const n = parseInt(hex.slice(1), 16); const c = k => Math.max(0, Math.min(255, Math.round(((n >> k) & 255) * f))); return `rgb(${c(16)},${c(8)},${c(0)})`; }

// dark wood: a base colour with long grain streaks; kind 'boards' adds plank seams along the grain, 'panel' adds raised-panel rails
function woodTexture(THREE, tone, kind, size, seed, repX, repY){
  const [c, g] = roomCanvas(size, size), rnd = roomRand(seed);
  g.fillStyle = tone; g.fillRect(0, 0, size, size);
  for(let i = 0; i < size * 0.9; i++){                       // grain: thin horizontal streaks, light and dark
    const y = rnd() * size, x = rnd() * size, len = size * (0.15 + rnd() * 0.6), light = rnd() < 0.45;
    g.strokeStyle = light ? `rgba(120,80,48,${0.05 + rnd() * 0.08})` : `rgba(10,5,2,${0.08 + rnd() * 0.14})`;
    g.lineWidth = 0.6 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len / 3, y + (rnd() - .5) * 5, x + len * .66, y + (rnd() - .5) * 5, x + len, y + (rnd() - .5) * 3); g.stroke();
  }
  if(kind === 'boards'){
    const n = 4, ph = size / n;
    for(let i = 0; i < n; i++){
      g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '90,58,38'},${0.05 + rnd() * 0.08})`; g.fillRect(0, i * ph, size, ph);   // each board a little different
      g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, i * ph, size, 2);
      g.fillStyle = 'rgba(255,200,140,.05)'; g.fillRect(0, i * ph + 2, size, 1);
      const sx = rnd() * size; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(sx, i * ph, 2, ph);   // butt joint
    }
  } else if(kind === 'panel'){
    const m = size * 0.07;
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4; g.strokeRect(m, m, size - 2 * m, size - 2 * m);
    g.strokeStyle = 'rgba(160,110,70,.14)'; g.lineWidth = 2; g.strokeRect(m + 4, m + 4, size - 2 * m - 8, size - 2 * m - 8);
  }
  return roomTex(THREE, c, repX, repY);
}

// rows of book spines on a dark back; rows line up with the shelf boards built in bookcase()
function bookTexture(THREE, seed, w, h, shelves){
  const [c, g] = roomCanvas(w, h), rnd = roomRand(seed), sh = h / shelves;
  g.fillStyle = '#150e09'; g.fillRect(0, 0, w, h);
  for(let s = 0; s < shelves; s++){
    const base = (s + 1) * sh - 3;                           // spines stand on the board below
    let x = 3 + rnd() * 6;
    while(x < w - 10){
      const bw = w * (0.022 + rnd() * 0.04), bh = sh * (0.58 + rnd() * 0.34);
      if(rnd() < 0.07){ x += bw * (1 + rnd() * 2); continue; }       // a gap
      const col = BOOK_COLOURS[(rnd() * BOOK_COLOURS.length) | 0], f = 0.75 + rnd() * 0.4;
      const lean = rnd() < 0.05 ? (rnd() - .5) * 0.25 : 0;
      g.save(); g.translate(x, base); g.rotate(lean);
      g.fillStyle = shade(col, f); g.fillRect(0, -bh, bw, bh);
      g.fillStyle = 'rgba(255,220,170,.10)'; g.fillRect(0, -bh, Math.max(1, bw * 0.18), bh);   // lit edge
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(bw * 0.86, -bh, bw * 0.14, bh);               // shaded edge
      g.fillStyle = 'rgba(201,162,74,.75)';                                                     // gilt bands
      g.fillRect(0, -bh + bh * 0.1, bw, Math.max(1, bh * 0.025)); g.fillRect(0, -bh * 0.12, bw, Math.max(1, bh * 0.025));
      if(bw > w * 0.03){ g.fillStyle = shade('#C9A24A', 0.7); g.fillRect(bw * 0.25, -bh * 0.7, bw * 0.5, Math.max(1, bh * 0.07)); g.fillRect(bw * 0.3, -bh * 0.55, bw * 0.4, Math.max(1, bh * 0.04)); }   // title mark
      g.restore();
      x += bw + 0.5 + rnd() * 1.5;
    }
    const gr = g.createLinearGradient(0, s * sh, 0, s * sh + sh * 0.35);                           // dark under the board above
    gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, s * sh, w, sh * 0.35);
  }
  return roomTex(THREE, c, 1, 1);
}

// one bookcase, origin at the bottom centre of its back, front towards +z
function bookcase(THREE, w, h, depth, mats, shelves, shadows){
  const gr = new THREE.Group(), T = 4, plinth = 10, top = 5, inner = w - 2 * T, innerH = h - plinth - top;
  const part = (bw, bh, bd, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats.wood); m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = shadows; gr.add(m); return m;
  };
  part(T, h, depth, -(w / 2 - T / 2), h / 2, depth / 2); part(T, h, depth, w / 2 - T / 2, h / 2, depth / 2);
  part(w + 6, 6, depth + 3, 0, h - 3, depth / 2 + 1.5);              // cornice
  part(w, plinth, depth, 0, plinth / 2, depth / 2);
  const sh = innerH / shelves;
  for(let k = 1; k < shelves; k++) part(inner, 3, depth - 2, 0, plinth + k * sh - 1.5, depth / 2 - 1);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(inner, innerH), mats.books);   // spines, set back so the boards shade them
  back.position.set(0, plinth + innerH / 2, 11); back.receiveShadow = shadows; gr.add(back);
  return gr;
}

// a tall barred window set into the left wall; glows warm
function windowPane(THREE, w, h, wood, quality){
  const gr = new THREE.Group(), size = quality === 'phone' ? 128 : 256;
  const [c, g] = roomCanvas(size, size), gradient = g.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#FFF1CF'); gradient.addColorStop(0.5, '#FFD592'); gradient.addColorStop(1, '#E8A458');
  g.fillStyle = gradient; g.fillRect(0, 0, size, size);
  g.fillStyle = 'rgba(120,70,20,.18)';                                    // soft treetops against the sky
  for(let i = 0; i < 14; i++){ g.beginPath(); g.arc((i * 37 % size), size * (0.78 + (i % 3) * 0.05), size * (0.07 + (i % 4) * 0.02), 0, 7); g.fill(); }
  const tex = roomTex(THREE, c, 1, 1);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({color: 0x000000, emissive: 0xFFD9A0, emissiveMap: tex, emissiveIntensity: 1.5, roughness: 1}));
  glass.rotation.y = Math.PI / 2; gr.add(glass);                          // faces +x, into the room
  const bar = (bw, bh, bd, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bd, bh, bw), wood); m.position.set(bd / 2, y, z); gr.add(m); };
  bar(w + 14, 7, 5, h / 2 + 3.5, 0); bar(w + 14, 7, 5, -h / 2 - 3.5, 0);  // head and sill rails (bw runs along z)
  const side = (z, bw, bd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bd, h + 14, bw), wood); m.position.set(bd / 2, 0, z); gr.add(m); };
  side(-w / 2 - 3.5, 7, 5); side(w / 2 + 3.5, 7, 5);
  for(let i = 1; i < 3; i++) side(-w / 2 + i * w / 3, 3, 3);               // two upright bars
  for(let j = 1; j < 5; j++){ const m = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, w), wood); m.position.set(1.5, -h / 2 + j * h / 5, 0); gr.add(m); }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(14, 4, w + 24), wood); sill.position.set(7, -h / 2 - 9, 0); gr.add(sill);
  return gr;
}

// ornate oval gold frame: a flat rim, an inner ring, beads round the edge, a scroll crest on top
function goldFrame(THREE, w, h, mat){
  const gr = new THREE.Group(), rx = w / 2 + 3, ry = h / 2 + 3;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 12, 64), mat); rim.scale.set(rx, ry, 9); gr.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), mat); inner.scale.set(w / 2 + 0.2, h / 2 + 0.2, 7); inner.position.z = 0.5; gr.add(inner);
  const n = 40, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1.25, 8, 6), mat, n), m4 = new THREE.Matrix4();
  for(let i = 0; i < n; i++){ const a = i / n * Math.PI * 2; m4.makeTranslation(Math.cos(a) * (rx + 2.6), Math.sin(a) * (ry + 2.6), 0.6); beads.setMatrixAt(i, m4); }
  gr.add(beads);
  for(const s of [-1, 1]){                                                  // two curled scrolls and a finial
    const sc = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 8, 24, Math.PI * 1.5), mat); sc.scale.set(5, 5, 4);
    sc.position.set(s * 6, ry + 7, 0.5); sc.rotation.z = s > 0 ? Math.PI * 0.25 : Math.PI * 0.75; gr.add(sc);   // curl outwards
  }
  const fin = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10), mat); fin.position.set(0, ry + 8, 0.5); gr.add(fin);
  gr.userData.beads = beads;
  return gr;
}

function buildRoom(THREE, renderer, layout, quality){
  const phone = quality === 'phone', shadows = !phone;
  const width = Math.max(400, layout.tableW + 120),   // narrow enough that the left window shows at eye level
  xMin = -width / 2, xMax = width / 2;
  // 300 deep and about 400 wide: close enough that the mirror reads behind the piece, narrow enough that the left window shows at framing B
  const zBack = -Math.max(300, layout.tableD / 2 + 220),   // close enough that the mirror reads behind the piece
  zFront = layout.tableD / 2 + 300;
  const length = zFront - zBack, wallH = ROOM_CEIL_Y - ROOM_FLOOR_Y, wallMidY = (ROOM_CEIL_Y + ROOM_FLOOR_Y) / 2;
  const group = new THREE.Group(); group.name = 'room';
  const ts = phone ? 256 : 512;

  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({roughness: 0.85, metalness: 0}, o));
  const wallMat = std({map: woodTexture(THREE, '#33231A', 'panel', ts, 11, Math.max(2, Math.round(width / 120)), 2)});
  const floorMat = std({map: woodTexture(THREE, '#3A2618', 'boards', ts, 21, Math.max(2, Math.round(width / 120)), Math.round(length / 120)), roughness: 0.6});
  const woodMat = std({map: woodTexture(THREE, '#3A2618', null, ts, 31, 1, 1)});
  const darkOak = std({map: woodTexture(THREE, '#432C1C', null, ts, 41, 1, 1), roughness: 0.55});
  const ceilMat = std({map: woodTexture(THREE, '#2A1D15', 'boards', ts, 51, 3, 3)});
  const gold = std({color: 0xC9A24A, metalness: 0.65, roughness: 0.38, emissive: 0x2A1E08});
  const bookW = 170, bookH = 300, bookD = 34, shelves = 8;
  const bookMats = [1, 2].map(i => std({map: bookTexture(THREE, 100 + i * 17, ts, Math.round(ts * 1.4), shelves), roughness: 0.9}));
  const caseMats = k => ({wood: woodMat, books: bookMats[k % 2]});
  const put = (o, name, x, y, z, cast, recv) => { o.name = name; o.position.set(x, y, z); o.castShadow = !!cast; o.receiveShadow = !!recv; group.add(o); return o; };

  // floor, walls, ceiling
  const floor = put(new THREE.Mesh(new THREE.PlaneGeometry(width, length), floorMat), 'floor', 0, ROOM_FLOOR_Y, (zBack + zFront) / 2, false, true);
  floor.rotation.x = -Math.PI / 2;
  put(new THREE.Mesh(new THREE.PlaneGeometry(width, wallH), wallMat), 'backWall', 0, wallMidY, zBack, false, true);
  const lw = put(new THREE.Mesh(new THREE.PlaneGeometry(length, wallH), wallMat), 'leftWall', xMin, wallMidY, (zBack + zFront) / 2, false, true); lw.rotation.y = Math.PI / 2;
  const rw = put(new THREE.Mesh(new THREE.PlaneGeometry(length, wallH), wallMat), 'rightWall', xMax, wallMidY, (zBack + zFront) / 2, false, true); rw.rotation.y = -Math.PI / 2;
  const ceil = put(new THREE.Mesh(new THREE.PlaneGeometry(width, length), ceilMat), 'ceiling', 0, ROOM_CEIL_Y, (zBack + zFront) / 2, false, false); ceil.rotation.x = Math.PI / 2;

  // back wall: a bookcase each side of the desk
  const bx = xMax - bookW / 2;
  for(const [name, sx] of [['backShelvesLeft', -1], ['backShelvesRight', 1]]){
    const b = bookcase(THREE, bookW, bookH, bookD, caseMats(sx > 0 ? 1 : 0), shelves, shadows);
    b.name = name; b.position.set(sx * bx, ROOM_FLOOR_Y, zBack); group.add(b);
  }
  // right wall: more bookcases, from the back corner towards us, facing -x
  const right = new THREE.Group(); right.name = 'rightShelves'; group.add(right);
  const rightCount = Math.max(2, Math.floor((length - bookD - 60) / (bookW + 2)));
  for(let i = 0; i < rightCount; i++){
    const b = bookcase(THREE, bookW, bookH, bookD, caseMats(i), shelves, shadows);
    b.rotation.y = -Math.PI / 2; b.position.set(xMax, ROOM_FLOOR_Y, zBack + bookD + bookW / 2 + i * (bookW + 2)); right.add(b);
  }

  // left wall: the window, and a plain panelled wall around it
  // as far forward as the back bookcase allows (its side panel is bookD deep), so it is the part of the left wall nearest the camera that still shows
  const win = {centre: [xMin + 0.5, 120, zBack + bookD + 47], w: 90, h: 160};   // just in front of the back bookcase
  const winGroup = windowPane(THREE, win.w, win.h, woodMat, quality); winGroup.name = 'window'; winGroup.position.set(xMin + 0.5, win.centre[1], win.centre[2]); group.add(winGroup);

  // desk: top at y = 0 like the table, centred against the back wall
  const desk = new THREE.Group(); desk.name = 'desk';
  const dw = 120, dd = 46, dz = zBack + dd / 2 + 1;
  const dpart = (m, bw, bh, bd, x, y, z, cast) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); o.position.set(x, y, z); o.castShadow = cast !== false && shadows; o.receiveShadow = true; desk.add(o); return o; };
  dpart(darkOak, dw, 5, dd, 0, -2.5, dz);
  dpart(woodMat, dw - 8, 18, dd - 6, 0, -14, dz);                                        // apron with two drawers
  for(const sx of [-1, 1]) for(const sz of [-1, 1]) dpart(woodMat, 6, -ROOM_FLOOR_Y - 5, 6, sx * (dw / 2 - 5), (ROOM_FLOOR_Y - 5) / 2, dz + sz * (dd / 2 - 5));
  for(const sx of [-1, 1]){ const k = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), gold); k.position.set(sx * 20, -14, dz + dd / 2 - 2); desk.add(k); }
  dpart(woodMat, 34, 4, 12, 0, 2, zBack + 12, false);                                    // stand the mirror leans on
  group.add(desk);

  // mirror: glass oval facing +z, in a gold frame, on the stand
  // a large oval hung above the desk: its top rises behind the floating piece's neckline like a gold halo
  const mw = 80, mh = 115, mz = zBack + 10;
  const mirrorCentre = [0, 118, mz];
  const glassMat = std({color: 0x3A2A1A, roughness: 0.25, metalness: 0.4});
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glassMat);
  glass.name = 'mirror'; glass.scale.set(mw / 2, mh / 2, 1); glass.position.set(...mirrorCentre); group.add(glass);
  const frame = goldFrame(THREE, mw, mh, gold); frame.name = 'mirrorFrame'; frame.position.set(0, mirrorCentre[1], mz - 0.5); group.add(frame);
  const rig = mirrorRig(THREE, renderer, quality, mirrorCentre, mw, mh, glass);
  const mirror = {centre: mirrorCentre, w: mw, h: mh, mesh: glass, target: rig.target,
    refresh(scene, look, force){
      const drew = rig.refresh(scene, look, force);
      if(drew && !glassMat.emissiveMap){ glassMat.emissiveMap = rig.texture; glassMat.emissive.set(0xFFF4E0); glassMat.emissiveIntensity = 0.95; glassMat.color.set(0x0A0705); glassMat.needsUpdate = true; }
      return drew;
    }};

  // the work table: dark oak, holds the mat with room to spare
  const table = new THREE.Group(); table.name = 'table';
  const tpart = (bw, bh, bd, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m || darkOak); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; table.add(o); };
  tpart(layout.tableW, 5, layout.tableD, 0, -2.5, 0);
  tpart(layout.tableW - 14, 10, layout.tableD - 14, 0, -10, 0, woodMat);
  for(const sx of [-1, 1]) for(const sz of [-1, 1]) tpart(9, -ROOM_FLOOR_Y - 5, 9, sx * (layout.tableW / 2 - 9), (ROOM_FLOOR_Y - 5) / 2, sz * (layout.tableD / 2 - 9), woodMat);
  group.add(table);

  const dispose = () => {
    const seen = new Set();
    const kill = r => { if(r && !seen.has(r)){ seen.add(r); r.dispose(); } };
    group.traverse(o => {
      kill(o.geometry);
      for(const m of [].concat(o.material || [])){ for(const k of ['map', 'emissiveMap', 'bumpMap']) kill(m[k]); kill(m); }
      if(o.isInstancedMesh) o.dispose();
    });
    rig.dispose(); renderer.renderLists && renderer.renderLists.dispose();
    group.clear();
  };
  return {group, table: {w: layout.tableW, d: layout.tableD, topY: 0}, mirror,
    window: win, pendant: [0, 150, 0],
    bounds: {xMin, xMax, zBack, ceilingY: ROOM_CEIL_Y}, dispose};
}
