/* ---------- the cosy things: yarn on the shelves, a plush cat, a watercolour, two blue armchairs ---------- */
// room.js calls buildRoomExtras; nothing here runs at load time. Each named thing is one mesh (or a few), with the
// colours painted on its corners, so all of them together cost only a handful of draw calls.

// Joins shaped parts, each in its own colour, into one mesh with one material.
function extrasMesh(THREE, parts, material){
  const position = [], normal = [], uv = [], color = [], index = [], c = new THREE.Color();
  for(const {geo, colour} of parts){
    const base = position.length / 3, p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv;
    if(colour != null) c.set(colour);
    for(let i = 0; i < p.count; i++){
      position.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(t.getX(i), t.getY(i));
      if(colour != null) color.push(c.r, c.g, c.b);
      else { const a = geo.attributes.color; color.push(a.getX(i), a.getY(i), a.getZ(i)); }
    }
    if(geo.index) for(const i of geo.index.array) index.push(base + i);
    else for(let i = 0; i < p.count; i++) index.push(base + i);
    geo.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true;
  return mesh;
}

// moves a geometry into place: scale, then turn, then shift
function extrasPlace(THREE, geo, x, y, z, {scale = [1, 1, 1], turn = [0, 0, 0]} = {}){
  return geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)));
}
const extrasTube = (THREE, points, r, steps, sides) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), steps, r, sides);

// ----- yarn -----
// pale wound strands in bundles that cross; each ball's colour comes from its corners
function yarnStrands(){
  const [c, g] = roomCanvas(256, 128), rnd = roomRand(33);
  g.fillStyle = '#D9D5D0'; g.fillRect(0, 0, 256, 128);
  for(let k = 0; k < 28; k++){
    const x = rnd() * 256, y = rnd() * 128, a = (rnd() - 0.5) * 2.4, cos = Math.cos(a) * 60, sin = Math.sin(a) * 60;
    for(let i = -3; i <= 3; i++) for(const [off, colour, w] of [[0, 'rgba(40,30,25,.55)', 3.4], [-1.1, 'rgba(255,255,255,.8)', 1.6]]){
      g.strokeStyle = colour; g.lineWidth = w;
      for(const dx of [-256, 0, 256]){
        g.beginPath(); g.moveTo(x + dx - cos, y + i * 5 + off - sin); g.lineTo(x + dx + cos, y + i * 5 + off + sin); g.stroke();
      }
    }
  }
  return c;
}

// five small heaps of balls, each on its own shelf; `cuts` are the gaps the books leave for them
function extrasYarn(THREE, plan, phone, cuts){
  const RED = '#C0543B', GOLD = '#E0AA3E', OAT = '#EADFC8', TEAL = '#3F8588', ROSE = '#CF7C88', SAGE = '#789A62', PLUM = '#85548C', BLUE = '#5F7FB8';
  const heaps = [
    // side, bay counted from the mirror, shelf, balls as [dx, dy, radius, colour]
    [-1, 0, 4, [[-7, 0, 7, RED], [7, 0, 6.6, GOLD], [0, 10.5, 6, OAT]]],
    [1, 0, 5, [[-6, 0, 6.6, TEAL], [7, 0, 6, ROSE]]],
    [-1, 0, 2, [[-7, 0, 6, SAGE], [6, 0, 7, OAT]]],
    [-1, 1, 3, [[-7, 0, 7, GOLD], [7, 0, 6, PLUM]]],
    [1, 0, 1, [[-7, 0, 6.5, OAT], [7, 0, 6.8, BLUE]]],
  ];
  const parts = [], balls = [], zFront = plan.zBack + SHELF_DEPTH;
  heaps.forEach(([side, i, k, list], group) => {
    const bays = roomBays(side > 0 ? plan.inner : -plan.wallHalf, side > 0 ? plan.wallHalf : -plan.inner);
    const [x0, x1] = bays[side > 0 ? Math.min(i, bays.length - 1) : Math.max(0, bays.length - 1 - i)];
    const s = Math.min(1, (x1 - x0 - 4) / 32), mid = (x0 + x1) / 2 - side * Math.min(4, (x1 - x0) / 2 - 16 * s);
    const y0 = roomShelfY(k);
    cuts.push({y: y0, x0: mid - 17 * s, x1: mid + 17 * s});
    list.forEach(([dx, dy, radius, colour], n) => {
      const r = radius * s, x = mid + dx * s, y = y0 + dy * s + r, z = zFront - 9 + (n % 2) * 1.2;
      balls.push({x, y, z, r, group});
      const ball = new THREE.SphereGeometry(r, phone ? 14 : 22, phone ? 10 : 16);
      parts.push({geo: extrasPlace(THREE, ball, x, y, z, {turn: [group + n, (group + n) * 2.3, 0.4]}), colour});
      if(n === 1 && group % 2 === 0){   // a loose end hanging over the shelf edge
        const tail = [[x + r * 0.5, y, z + r * 0.8], [x + r * 0.9, y0 + 0.5, z + r], [x + r * 1.1, y0 + 0.4, zFront + 2.5], [x + r, y0 - 8, zFront + 3.5]];
        parts.push({geo: extrasTube(THREE, tail, 0.45, 24, 5), colour});
      }
    });
  });
  const map = roomTex(THREE, yarnStrands());
  const mesh = extrasMesh(THREE, parts, new THREE.MeshStandardMaterial({map, bumpMap: map, bumpScale: 1.5, vertexColors: true, roughness: 0.9, emissive: 0x140C08}));
  const group = new THREE.Group(); group.name = 'yarn'; group.add(mesh); group.userData.balls = balls;
  return group;
}

// ----- the cat -----
// A generic plush cat with a split black-and-white face: black cap and ears, a white blaze down to the muzzle and
// chest. Its eyes are amber so the face reads even where the fur is black. It sits in front of a mustard cushion,
// which keeps the black halves clear of the dark shelf.
const CAT_BLACK = '#342E34', CAT_WHITE = '#F2ECE0';

// a ball squashed into an ellipsoid, coloured per corner from its direction
function catBall(THREE, phone, [sx, sy, sz], [x, y, z], white){
  const g = new THREE.SphereGeometry(1, phone ? 32 : 52, phone ? 24 : 38), p = g.attributes.position;
  const colours = new Float32Array(p.count * 3), c = new THREE.Color();
  for(let i = 0; i < p.count; i++){
    c.set(white && white(p.getX(i), p.getY(i), p.getZ(i)) ? CAT_WHITE : CAT_BLACK);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return extrasPlace(THREE, g, x, y, z, {scale: [sx, sy, sz]});
}

function extrasCat(THREE, plan, phone, cuts){
  const bays = roomBays(plan.inner, plan.wallHalf), [x0, x1] = bays[0];
  const x = Math.min((x0 + x1) / 2, plan.inner + 24), y = roomShelfY(4), z = plan.zBack + SHELF_DEPTH - 6;
  cuts.push({y, x0: x - 17, x1: x + 17});
  const parts = [], seg = phone ? 10 : 16;
  const add = (geo, colour, px, py, pz, o) => parts.push({geo: extrasPlace(THREE, geo, px, py, pz, o), colour});
  const ball = (colour, size, at) => add(new THREE.SphereGeometry(1, seg, seg * 0.75 | 0), colour, ...at, {scale: size});
  const fur = (size, at, white) => parts.push({geo: catBall(THREE, phone, size, at, white), colour: null});

  add(roomBox(THREE, 30, 25, 7, 3.4), '#AE8134', 0, 13, -10, {turn: [-0.12, 0, 0]});        // the cushion
  fur([6.4, 7.2, 5.6], [0, 6.8, 0], (x, y, z) => z > 0.35 && Math.abs(x) < 0.55 - y * 0.35);   // body and bib
  fur([8.4, 7.1, 6.8], [0, 17.2, 0.8], (x, y, z) => z > 0 && (y < -0.38 || Math.abs(x) < Math.max(0.07, (0.62 - y) * 0.46)));
  for(const s of [-1, 1]){
    add(new THREE.ConeGeometry(3.3, 5.6, seg), CAT_BLACK, s * 5.1, 23.2, 0.4, {turn: [0, 0, -s * 0.42], scale: [1, 1, 0.55]});
    add(new THREE.ConeGeometry(1.7, 3.3, seg), '#D9928C', s * 5, 22.7, 1.8, {turn: [0, 0, -s * 0.42], scale: [1, 1, 0.3]});
    ball('#F0AC32', [1.75, 1.9, 0.8], [s * 3.1, 17.3, 7.05]);       // amber eye
    ball('#130D0A', [0.85, 1.3, 0.5], [s * 3.05, 17.25, 7.7]);      // pupil
    ball('#FFFDF5', [0.36, 0.36, 0.2], [s * 3.05 - 0.45, 17.95, 8.15]);
    ball(CAT_WHITE, [2.4, 1.7, 3.4], [s * 3, 1.7, 5.2]);            // front paws
    ball(CAT_BLACK, [3.2, 2.6, 4.6], [s * 5.6, 2.6, 1.4]);          // haunches
    add(new THREE.TorusGeometry(0.85, 0.17, 5, 12, Math.PI), '#6A4640', s * 0.85, 14.5, 7.45, {turn: [0, 0, Math.PI]});
    if(!phone) for(const dy of [-0.5, 0.6]) add(new THREE.CylinderGeometry(0.07, 0.07, 6, 4), '#D9D2C4', s * 6.2, 14.9 + dy, 6.6, {turn: [0, s * 0.5, Math.PI / 2 + s * dy * 0.25]});
  }
  ball('#D9817C', [0.95, 0.65, 0.5], [0, 15.4, 7.6]);               // nose
  parts.push({geo: extrasTube(THREE, [[4, 3, -3], [9.5, 2, -0.5], [9.8, 1.9, 4], [6.5, 1.9, 7.4]], 1.7, 24, seg / 2 | 0), colour: CAT_BLACK});
  ball(CAT_WHITE, [1.9, 1.9, 1.9], [6.5, 1.9, 7.4]);                // tail tip
  add(new THREE.TorusGeometry(4.5, 0.6, 6, 28), '#B4452E', 0, 11.6, 0.9, {turn: [Math.PI / 2 + 0.12, 0, 0]});

  const mesh = extrasMesh(THREE, parts, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1, emissive: 0x17110F}));
  const group = new THREE.Group(); group.name = 'cat'; group.add(mesh);
  group.position.set(x, y, z); group.rotation.y = -0.22; group.scale.setScalar(1.14);
  return group;
}

// ----- the watercolour -----
// Soft washes of flowers in a jug. The camera sees the side wall at a slant, which squeezes the picture's width
// to a little over half, so everything is painted that much wider and looks round again from the chair.
const PAINT_STRETCH = 1.6;
function paintingCanvas(){
  const W = 360, H = 520, [c, g] = roomCanvas(W, H), rnd = roomRand(12);
  g.fillStyle = '#F4ECD9'; g.fillRect(0, 0, W, H);
  // a soft-edged wet dab: clear at the rim, stretched sideways
  const dab = (x, y, r, rgb, alpha) => {
    g.save(); g.translate(x, y); g.scale(PAINT_STRETCH, 1);
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, r);
    fade.addColorStop(0, `rgba(${rgb},${alpha})`); fade.addColorStop(0.7, `rgba(${rgb},${alpha * 0.8})`); fade.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = fade; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
  };
  for(let i = 0; i < 30; i++) dab(60 + rnd() * 240, 70 + rnd() * 280, 30 + rnd() * 40, ['166,196,180', '176,196,228', '244,200,180'][i % 3], 0.3);
  const heads = [[180, 115, 50, '214,72,100'], [85, 190, 44, '232,142,52'], [272, 185, 46, '82,112,186'], [175, 245, 46, '232,172,50'], [262, 298, 36, '214,72,100'], [92, 295, 36, '148,92,172']];
  g.lineCap = 'round';
  for(const [x, y] of heads){
    g.strokeStyle = 'rgba(84,122,70,.7)'; g.lineWidth = 6; g.beginPath(); g.moveTo(180 + (x - 180) * 0.12, 420); g.quadraticCurveTo((x + 180) / 2, 340, x, y); g.stroke();
  }
  for(let i = 0; i < 34; i++) dab(95 + rnd() * 170, 240 + rnd() * 140, 9 + rnd() * 13, rnd() < 0.5 ? '90,134,84' : '132,160,100', 0.62);
  for(const [x, y, r, rgb] of heads){
    for(let k = 0; k < 6; k++){ const t = k / 6 * 6.283 + x; dab(x + Math.cos(t) * r * 0.5 * PAINT_STRETCH * 0.8, y + Math.sin(t) * r * 0.5, r * 0.52, rgb, 0.78); }
    dab(x, y, r * 0.3, '126,74,34', 0.95);
  }
  // the jug, two washes and a darker edge on one side
  const jug = () => { g.beginPath(); g.moveTo(112, 390); g.bezierCurveTo(70, 430, 92, 478, 130, 488); g.lineTo(232, 488); g.bezierCurveTo(268, 478, 290, 430, 248, 390); g.closePath(); };
  jug(); g.fillStyle = 'rgba(96,132,176,.72)'; g.fill(); g.strokeStyle = 'rgba(62,92,140,.55)'; g.lineWidth = 4; g.stroke();
  dab(150, 432, 24, '226,236,246', 0.75); dab(225, 450, 26, '52,78,128', 0.35);
  dab(180, 494, 70, '150,126,104', 0.3);
  for(let i = 0; i < 6000; i++){ g.fillStyle = `rgba(${rnd() < 0.5 ? '120,96,70' : '255,252,240'},.09)`; g.fillRect(rnd() * W, rnd() * H, 2, 2); }   // paper grain
  return c;
}

// on the right side wall, between the bookcase and the edge of the view, facing into the room
function extrasPainting(THREE, plan, gold){
  const w = 34, h = 50, frame = 3.2;
  const group = new THREE.Group(); group.name = 'painting';
  const map = roomTex(THREE, paintingCanvas());
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({map, emissiveMap: map, emissive: 0x4E4B45, color: 0xA8A49A, roughness: 0.9}));
  canvas.name = 'canvas'; canvas.position.z = 1.4; group.add(canvas);
  const parts = [];
  for(const s of [-1, 1]){
    parts.push({geo: extrasPlace(THREE, roomBox(THREE, w + 2 * frame, frame, 3.6, 1.2), 0, s * (h + frame) / 2, 1.8), colour: '#FFFFFF'});
    parts.push({geo: extrasPlace(THREE, roomBox(THREE, frame, h, 3.6, 1.2), s * (w + frame) / 2, 0, 1.8), colour: '#FFFFFF'});
  }
  gold.vertexColors = true;
  group.add(extrasMesh(THREE, parts, gold));
  // just clear of the bookcase's cornice
  group.position.set(plan.wallHalf - 0.1, 100, plan.zBack + SHELF_DEPTH + 6 + w / 2 + frame);
  group.rotation.y = -Math.PI / 2;
  return group;
}

// ----- the armchairs -----
// Small deep-blue velvet wingbacks: an arched back, two wings that curve forward, rolled arms, a plump seat,
// turned legs. Pale piping draws the shape so it reads even in the corner's dim light.
const CHAIR_LIFT = 11;
const CHAIR_BLUE = '#24468F', CHAIR_DEEP = '#0E1F48', CHAIR_PIPE = '#7596DA';

function chairSlab(THREE, shape, depth, round, phone){
  const g = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round,
    bevelSegments: phone ? 2 : 4, curveSegments: phone ? 8 : 18});
  g.translate(0, 0, -depth / 2);
  return g;
}

// one chair, facing +z, standing on y = 0: [velvet mesh, legs and trimmings mesh]
function extrasChair(THREE, phone, velvet, trim){
  const soft = [], hard = [], seg = phone ? 10 : 24;
  const add = (list, geo, colour, x, y, z, o) => list.push({geo: extrasPlace(THREE, geo, x, y, z, o), colour});
  const pipe = (points, r) => soft.push({geo: extrasTube(THREE, points, r || 0.8, phone ? 16 : 32, phone ? 5 : 6), colour: CHAIR_PIPE});

  // the back: narrow at the seat, swelling to a rounded crown
  const back = new THREE.Shape();
  back.moveTo(-20, 34); back.lineTo(-21, 84); back.bezierCurveTo(-22, 102, -9, 108, 0, 108); back.bezierCurveTo(9, 108, 22, 102, 21, 84); back.lineTo(20, 34); back.closePath();
  add(soft, chairSlab(THREE, back, 12, 5, phone), CHAIR_BLUE, 0, 0, -20);
  pipe([[-20.6, 56, -13.6], [-21, 84, -13.6], [-17, 100, -13.6], [-9, 106, -13.6], [0, 108, -13.6], [9, 106, -13.6], [17, 100, -13.6], [21, 84, -13.6], [20.6, 56, -13.6]]);
  // tufting: little dimples in a diamond
  for(const [x, y] of [[-10, 88], [10, 88], [0, 76], [-10, 64], [10, 64], [0, 94]]) add(hard, new THREE.SphereGeometry(1.2, 8, 6), CHAIR_DEEP, x, y, -13.8, {scale: [1, 1, 0.5]});

  for(const s of [-1, 1]){
    // a wing, drawn from the side (x = forwards), then turned to stand along the chair and flare outwards
    const wing = new THREE.Shape();
    wing.moveTo(-4, 46); wing.lineTo(-4, 96); wing.bezierCurveTo(8, 104, 22, 96, 18, 80); wing.bezierCurveTo(15, 68, 20, 62, 30, 58); wing.lineTo(30, 46); wing.closePath();
    const flare = s * 0.2, at = (u, y) => [s * 22.5 + Math.sin(flare) * u, y, -22 + Math.cos(flare) * u];
    const g = chairSlab(THREE, wing, 9, 4, phone);
    g.rotateY(-Math.PI / 2);
    add(soft, g, CHAIR_BLUE, s * 22.5, 0, -22, {turn: [0, flare, 0]});
    pipe([at(-3, 97), at(6, 101), at(16, 95), at(18.4, 82), at(16.5, 70), at(21, 63), at(30, 58.5)]);
    // a rolled arm: its side, the roll on top and a round scroll on the front
    add(soft, roomBox(THREE, 9, 36, 46, 4), CHAIR_BLUE, s * 26, 34, 1);
    add(soft, new THREE.CylinderGeometry(7, 7, 42, seg), CHAIR_BLUE, s * 28, 52, 1, {turn: [Math.PI / 2, 0, 0]});
    add(soft, new THREE.SphereGeometry(7, seg, seg / 2 | 0), CHAIR_BLUE, s * 28, 52, 22, {scale: [1, 1, 0.65]});
    pipe([[s * 28, 59.2, -16], [s * 28, 59.3, 4], [s * 28, 59, 21], [s * 28, 56.5, 24.4]], 0.7);
    // turned legs, splayed a little
    for(const z of [-22, 20]) add(hard, legGeometry(THREE, 2.3, 17 + CHAIR_LIFT), '#8A5426', s * 25, -CHAIR_LIFT, z);
  }
  add(soft, roomBox(THREE, 54, 15, 50, 4), CHAIR_BLUE, 0, 24, 0);                  // the base
  add(soft, roomBox(THREE, 43, 13, 40, 6.4), CHAIR_BLUE, 0, 36.5, 6);              // the plump seat
  pipe([[-19, 41.5, 26], [0, 42.2, 26.4], [19, 41.5, 26]]);
  pipe([[-26, 17, 25.2], [0, 17, 25.4], [26, 17, 25.2]], 0.7);
  // a small square ochre cushion, propped against the back
  add(hard, roomBox(THREE, 22, 20, 8, 4), '#C9953E', 4, 53, -9, {turn: [-0.24, 0.1, 0.14]});

  // raised on longer legs, so the seat and arms show above the table's edge
  return [soft, hard].map((list, i) => {
    for(const p of list) p.geo.translate(0, CHAIR_LIFT, 0);
    return extrasMesh(THREE, list, i ? trim : velvet);
  });
}

// one in each back corner, turned a little towards the table
function extrasChairs(THREE, plan){
  const {camera, wallHalf, desk, zBack} = plan;
  const velvet = new THREE.MeshPhysicalMaterial({vertexColors: true, roughness: 0.82, sheen: 1, sheenRoughness: 0.4,
    sheenColor: new THREE.Color('#5C82DA'), emissive: 0x050B1E});
  const trim = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.55, emissive: 0x0E0905});
  // between the bookcases and the table's far edge, and in from the edges of the view
  const size = 0.9, z = zBack + 67, seen = camera.halfH * (camera.dist - z);
  const x = Math.max(desk.w / 2 + 36, Math.min(wallHalf - 39, seen - 42));
  return [-1, 1].map(s => {
    const group = new THREE.Group(); group.name = s < 0 ? 'armchair-left' : 'armchair-right';
    group.add(...extrasChair(THREE, plan.phone, velvet, trim));
    group.position.set(s * x, ROOM_FLOOR_Y, z); group.rotation.y = -s * 0.42; group.scale.setScalar(size);
    return group;
  });
}

// everything above, placed by the shared plan. `cuts` are the stretches of shelf the books leave free.
function buildRoomExtras(THREE, renderer, plan, quality){
  const phone = quality === 'phone', cuts = [];
  const group = new THREE.Group(); group.name = 'extras';
  const gold = studioGold(THREE, renderer, {roughness: 0.34});
  group.add(extrasYarn(THREE, plan, phone, cuts), extrasCat(THREE, plan, phone, cuts),
    extrasPainting(THREE, plan, gold), ...extrasChairs(THREE, {...plan, phone}));
  const dispose = () => {
    const seen = new Set(), kill = r => { if(r && !seen.has(r)){ seen.add(r); r.dispose(); } };
    group.traverse(o => { kill(o.geometry); for(const m of [].concat(o.material || [])){ kill(m.map); kill(m); } });
    group.clear();
  };
  return {group, cuts, dispose};
}
