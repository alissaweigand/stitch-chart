/* ---------- the watercolour and the side-wall decor ---------- */
// Nothing here runs at load time; the shared helpers (extrasMesh and friends) are in room-extras.js.

// ----- the watercolour -----
// Soft washes of flowers in a jug.
function paintingCanvas(){
  const W = 360, H = 520, [c, g] = roomCanvas(W, H), rnd = roomRand(12);
  g.fillStyle = '#F4ECD9'; g.fillRect(0, 0, W, H);
  // a soft-edged wet dab: clear at the rim, stretched sideways
  const dab = (x, y, r, rgb, alpha) => {
    g.save(); g.translate(x, y);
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
    for(let k = 0; k < 6; k++){ const t = k / 6 * 6.283 + x; dab(x + Math.cos(t) * r * 0.5, y + Math.sin(t) * r * 0.5, r * 0.52, rgb, 0.78); }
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

// on the back wall right of the mirror. Computers only: a phone has no room for it, so it isn't made there.
function extrasPainting(THREE, plan, gold){
  if(plan.phone) return new THREE.Group();
  const {w, h, centre} = plan.painting, frame = 3.6;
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
  group.position.set(...centre);
  return group;
}

// ----- the side walls -----
// Pictures there are seen at a slant, which squeezes their width, so they are made wider than they should look.
function printCanvas(kind){
  const W = 300, H = 390, [c, g] = roomCanvas(W, H), rnd = roomRand(5);
  g.fillStyle = kind === 'sampler' ? '#E9DDC2' : '#EFE6CF'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90,70,45,.5)'; g.lineWidth = 3; g.strokeRect(16, 16, W - 32, H - 32);
  if(kind === 'sampler'){                                    // bands of knitted stitches
    g.lineWidth = 6; g.lineCap = 'round';
    ['#A8462F', '#2F5D62', '#C9953E', '#2F5D62', '#A8462F'].forEach((colour, k) => {
      g.strokeStyle = colour;
      for(let r = 0; r < 4; r++) for(let i = 0; i < 13; i++){
        const x = 36 + i * 19, y = 40 + k * 66 + r * 11;
        if(k % 2 ? (i + r) % 4 < 2 : Math.abs((i % 6) - 3) === r || r === 3){ g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + 9); g.lineTo(x + 12, y); g.stroke(); }
      }
    });
  } else {                                                   // a fern
    g.strokeStyle = '#4F6B3E'; g.lineWidth = 5; g.beginPath(); g.moveTo(150, 350); g.quadraticCurveTo(130, 210, 165, 50); g.stroke();
    for(let i = 0; i < 9; i++){
      const t = i / 9, y = 320 - t * 260, x = 147 - Math.sin(t * 3) * 10 + t * 14, len = 72 * (1 - t * 0.6);
      for(const s of [-1, 1]){
        g.save(); g.translate(x, y); g.rotate(s * (1.05 - t * 0.2)); g.fillStyle = rnd() < 0.5 ? '#5E7E48' : '#78905A';
        g.beginPath(); g.ellipse(0, -len / 2, len / 7, len / 2, 0, 0, 7); g.fill(); g.restore();
      }
    }
  }
  return c;
}

// three things a side, back to front: the first shows from where she usually sits, all three when zoomed out.
// A sconce's light is a glow painted on the wall, not a real lamp.
function roomDecor(THREE, plan, mats){
  const {wallHalf, zBack} = plan, hung = new THREE.Group();
  const print = kind => { const map = roomTex(THREE, printCanvas(kind)); return new THREE.MeshStandardMaterial({map, emissiveMap: map, emissive: 0x55504A, color: 0x9A958A, roughness: 0.9}); };
  const fern = print('fern'), sampler = print('sampler');
  const [c, g2] = roomCanvas(128, 128), fade = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,190,110,.5)'); fade.addColorStop(0.45, 'rgba(255,170,90,.22)'); fade.addColorStop(1, 'rgba(255,160,80,0)');
  g2.fillStyle = fade; g2.fillRect(0, 0, 128, 128);
  const glow = new THREE.MeshBasicMaterial({map: roomTex(THREE, c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});

  const framed = mat => {
    const g = new THREE.Group(), w = 44, h = 56;
    roomAdd(THREE, g, new THREE.PlaneGeometry(w, h), mat, 0, 0, 1.6);
    for(const s of [-1, 1]){
      roomAdd(THREE, g, new THREE.BoxGeometry(w + 7, 3.5, 3.6), mats.gilt, 0, s * (h + 3.5) / 2, 1.8);
      roomAdd(THREE, g, new THREE.BoxGeometry(3.5, h, 3.6), mats.gilt, s * (w + 3.5) / 2, 0, 1.8);
    }
    return g;
  };
  const sconce = () => {
    const g = new THREE.Group();
    roomAdd(THREE, g, new THREE.CylinderGeometry(5, 5, 2, 12), mats.gilt, 0, -8, 1).rotation.x = Math.PI / 2;
    roomAdd(THREE, g, new THREE.BoxGeometry(2, 2, 13), mats.gilt, 0, -8, 7);
    roomAdd(THREE, g, new THREE.BoxGeometry(2, 9, 2), mats.gilt, 0, -4, 13);
    roomAdd(THREE, g, roomLathe(THREE, [[10, 0], [5.5, 13]], 16), mats.shade, 0, 0, 13);
    roomAdd(THREE, g, new THREE.PlaneGeometry(120, 150), glow, 0, 6, 0.6);
    return g;
  };
  const clock = () => {
    const g = new THREE.Group();
    roomAdd(THREE, g, new THREE.CircleGeometry(20, 28), mats.wax, 0, 0, 2);
    roomAdd(THREE, g, new THREE.TorusGeometry(21, 2.8, 6, 32), mats.gilt, 0, 0, 2);
    for(let i = 0; i < 12; i++){ const a = i * Math.PI / 6; roomAdd(THREE, g, new THREE.BoxGeometry(1.4, 3.4, 0.4), mats.ink, Math.sin(a) * 16, Math.cos(a) * 16, 2.4).rotation.z = -a; }
    for(const [len, a] of [[11, -1.05], [15, 1.05]]) roomAdd(THREE, g, new THREE.BoxGeometry(1.6, len, 0.4), mats.ink, Math.sin(a) * len / 2, Math.cos(a) * len / 2, 2.8).rotation.z = -a;
    g.scale.x = 1.4;
    return g;
  };
  const z = zBack + 31;
  for(const [side, things] of [[-1, [framed(fern), sconce(), clock()]], [1, [framed(sampler), sconce(), framed(fern)]]])
    things.forEach((thing, i) => {
      thing.position.set(side * (wallHalf - 0.3), i === 1 ? 104 : i === 2 && side < 0 ? 108 : 100, z + [0, 68, 128][i]);
      thing.rotation.y = -side * Math.PI / 2;
      hung.add(thing);
    });
  // one mesh per material, so the six things cost a handful of draw calls
  hung.updateMatrixWorld(true);
  const flat = new THREE.Group(), meshes = [];
  hung.traverse(o => { if(o.isMesh) meshes.push(o); });
  for(const m of meshes){ m.geometry.applyMatrix4(m.matrixWorld); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); flat.add(m); }
  return roomMerge(THREE, flat);
}
