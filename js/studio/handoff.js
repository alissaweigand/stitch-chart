/* ---------- from the mat on the screen to the mat on the table ---------- */
// The design screen and the room are one place: the first 3D picture is the room seen from straight above, with the
// mat, its lines and the pieces where the chart just had them. Screen points are measured from the studio's corner.
const HANDOFF_SHARE = 0.88;    // of the table's width and depth the mat covers once the camera has stepped back
// The camera is set to the height of the flat pieces, with the mat and oak a hair under them: zoomed far in the
// camera is close, and even 1.5 mm between them would slide the edges of the picture by several pixels.
const HANDOFF_PIECE_Y = 0.25, HANDOFF_MAT_Y = 0.23;
const HANDOFF_TILE = 10;       // cm: the mat's texture is one 10 cm square of lines, repeated from the board's corner

// At t = 0 the picture has the design screen's own colours: an even light with no tone curve, grade or dark corners,
// the screen's oak, and the pieces as charted. The room's golden light is all there by t = 0.6. 1 = flat, 0 = golden;
// post.js and the materials below read it.
const HANDOFF_GOLDEN_T = 0.6, studioFlat = {value: 0};
// the oak of css/board-frame.css: one 19 px period of its stripes, four texels to a px
const HANDOFF_STRIPE = 19, HANDOFF_ANGLE = 178 * Math.PI / 180;
function studioOakStripes(){
  const oak = getComputedStyle(document.documentElement).getPropertyValue('--oak').trim() || '#432C1C';
  const c = document.createElement('canvas'); c.width = 4; c.height = HANDOFF_STRIPE * 4;
  const x = c.getContext('2d');
  [[0, 2, oak, '#000000', 0.18], [2, 8], [8, 10, oak, '#FFDCB4', 0.07], [10, 19]].forEach(([a, b, base = oak, over = '#000000', k = 0]) => {
    x.globalAlpha = 1; x.fillStyle = base; x.fillRect(0, a * 4, 4, (b - a) * 4);
    x.globalAlpha = k; x.fillStyle = over; x.fillRect(0, a * 4, 4, (b - a) * 4);
  });
  return c;
}
// a tile of one piece as the chart shows it at its present zoom: the stitches' own colours and the grid over them
function studioFlatPiece(v, row0, rows){
  const cw = cellW(cur), ch = cellH(cur), s = Math.min(devicePixelRatio || 1, 4096 / (v.cols * cw), 4096 / (rows * ch));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.cols * cw * s)); c.height = Math.max(1, Math.round(rows * ch * s));
  const x = c.getContext('2d'), css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  x.scale(c.width / (v.cols * cw), c.height / (rows * ch));
  x.fillStyle = col('--cell-empty'); x.fillRect(0, 0, v.cols * cw, rows * ch);
  const live = (q, r) => q >= 0 && r >= 0 && q < v.cols && r < v.rows && v.cells[r * v.cols + q] !== NS;
  for(let r = row0; r < row0 + rows; r++) for(let q = 0; q < v.cols; q++){
    const cell = v.cells[r * v.cols + q];
    if(cell && cell !== NS) paintCell(x, v, cell, q * cw, (r - row0) * ch, cw + 0.5, ch + 0.5, q, r, {contrast: view.contrast});
  }
  // the same lines, at the same strengths, as drawPieceGrid
  const minor = new Path2D(), major = new Path2D(), M = cur.major;
  for(let r = row0; r <= row0 + rows; r++) for(let q = 0; q <= v.cols; q++){
    if(live(q, r) || live(q, r - 1)){ const P = M > 0 && (r === 0 || (v.rows - r) % M === 0) ? major : minor, Y = (r - row0) * ch + 0.5; P.moveTo(q * cw, Y); P.lineTo((q + 1) * cw, Y); }
    if(r < row0 + rows && (live(q, r) || live(q - 1, r))){ const P = M > 0 && (q === 0 || (v.cols - q) % M === 0) ? major : minor, X = q * cw + 0.5; P.moveTo(X, (r - row0) * ch); P.lineTo(X, (r - row0 + 1) * ch); }
  }
  x.globalAlpha = cw >= 8 ? 1 : 0.45; x.lineWidth = 1;
  if(cw >= 4){ x.strokeStyle = col('--grid-minor'); x.stroke(minor); }
  x.lineWidth = cw >= 8 ? 1.5 : 1; x.strokeStyle = col('--grid-major'); x.stroke(major);
  return c;
}
// a 10 cm square of the mat as the chart draws it at its present zoom (its lines are 1 px wide, and which
// show depends on the zoom); p = screen px per cm
function studioFlatMat(p){
  const dpr = Math.min(devicePixelRatio || 1, 2), side = HANDOFF_TILE * p, c = document.createElement('canvas');
  c.width = c.height = Math.max(2, Math.min(2048, Math.round(side * dpr)));
  const x = c.getContext('2d'); x.scale(c.width / side, c.width / side);
  drawMat(x, cur, p * 10 / cur.gsts, p * 10 / cur.grows, {x0: 0, x1: side, y0: 0, y1: side});
  return c;
}
// show `flatMap` in place of a material's own picture, as far as the look is flat
function studioFlatMix(material, flatMap){
  studioFlatMaterial(material, {flatMap, flatAmt: studioFlat}, null,
    {head: 'uniform sampler2D flatMap; uniform float flatAmt;\n', body: 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(flatMap, vMapUv).rgb, flatAmt);'});
}
// make a material show `map` instead of its own picture as far as the look is flat (extra: more shader code/uniforms)
function studioFlatMaterial(material, uniforms, vertex, fragment){
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    if(vertex) shader.vertexShader = vertex.head + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex.body);
    shader.fragmentShader = fragment.head + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + fragment.body);
  };
  material.customProgramCacheKey = () => fragment.body;
}

// Where the chart is right now. #stage's inner box is the mat on screen; #cvWrap is the board on it.
function studioStartPose(){
  const screen = $('studioStage').getBoundingClientRect(), st = $('stage'), sr = st.getBoundingClientRect();
  if(!st.clientWidth || !st.clientHeight || $('cvWrap').hidden) return null;
  const wr = $('cvWrap').getBoundingClientRect(), m = M();
  const app = document.querySelector('.app').getBoundingClientRect();
  return {
    app: {x: app.left - screen.left, y: app.top - screen.top, w: app.width, h: app.height},
    screen: {w: screen.width, h: screen.height},
    pxPerCm: cellW(cur) * cur.gsts / 10,
    matRect: {x: sr.left + st.clientLeft - screen.left, y: sr.top + st.clientTop - screen.top, w: st.clientWidth, h: st.clientHeight},
    boardCentre: {x: wr.left + m.l + cur.cols * cellW(cur) / 2 - screen.left, y: wr.top + m.t + cur.rows * cellH(cur) / 2 - screen.top},
  };
}

// The mat on the table and the oak round it. lay(t, start) puts both where they belong at point t of the move:
// at t = 0 the mat is the box on screen and oak fills the rest; by t = 0.35 the mat is its share of the table and
// the oak has drawn back to the table's own edge. The mat's corners move, never its scale, so 1 cm stays 1 cm.
function studioMakeHandoff(THREE, renderer, scene, room, lights, layout, board){
  const bw = board.cols * 10 / board.gsts, bd = board.rows * 10 / board.grows;
  const quad = (name, order, material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
    m.name = name; m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m;
  };
  const tex = new THREE.CanvasTexture(drawMatTexture(board, 25.6, {w: HANDOFF_TILE, h: HANDOFF_TILE}, {x: 0, y: 0}));
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = quad('mat', 101, new THREE.MeshStandardMaterial({map: tex, roughness: 1}));
  const matFlat = {value: tex};
  studioFlatMix(mat.material, matFlat);
  let drawnAt = 0;
  // the table top's own wood, read from the room: its highest mesh
  let top = null, high = -Infinity;
  room.group.getObjectByName('table').children.forEach(o => {
    o.geometry.computeBoundingBox(); if(o.geometry.boundingBox.max.y > high){ high = o.geometry.boundingBox.max.y; top = o.material; }
  });
  // its own copy, so the grain can run on past the table's edge, mirrored, with no hard line where it repeats
  const wood = top.clone(); wood.map = top.map.clone(); wood.map.wrapS = wood.map.wrapT = THREE.MirroredRepeatWrapping; wood.map.needsUpdate = true;
  wood.depthTest = false;   // walls and shelves stand higher than the oak: it is painted over them while it is out
  const oak = quad('oak-surround', 100, wood);
  // over the table's wood, the design screen's own oak for as long as the oak is drawing back
  oak.geometry.setAttribute('stripe', new THREE.BufferAttribute(new Float32Array(4), 1));
  const stripes = new THREE.CanvasTexture(studioOakStripes()), screenOak = {value: 0};
  stripes.colorSpace = THREE.SRGBColorSpace; stripes.wrapT = THREE.RepeatWrapping; stripes.anisotropy = tex.anisotropy;
  studioFlatMaterial(wood, {stripeMap: {value: stripes}, screenOak},
    {head: 'attribute float stripe; varying float vStripe;\n', body: 'vStripe = stripe;'},
    {head: 'uniform sampler2D stripeMap; uniform float screenOak; varying float vStripe;\n',
      body: 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(stripeMap, vec2(0.5, vStripe)).rgb, screenOak);'});
  // an even white light that shows colours exactly as they are, in place of the room's
  const even = new THREE.AmbientLight(0xffffff, 0); even.name = 'evenLight'; scene.add(even);
  // see-through things (shelf shading, the window beam) are drawn last, over the oak: they come up as the room does
  const thin = new Set();
  for(const g of [room.group, lights.group]) g.traverse(o => { if(o.material && o.material.transparent) thin.add(o.material); });

  // rect = [x0, z0, x1, z1] in cm; uv(x, z) says which part of the texture lies at a point
  function set(mesh, rect, y, uv){
    const pos = mesh.geometry.attributes.position, st = mesh.geometry.attributes.uv, [x0, z0, x1, z1] = rect;
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z], i) => { pos.setXYZ(i, x, y, z); st.setXY(i, ...uv(x, z)); });
    pos.needsUpdate = st.needsUpdate = true;
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  }
  const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const around = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  function lay(t, start){
    const k = Math.min(1, Math.max(0, t / STUDIO_STEP)), u = k * k * (3 - 2 * k);
    const end = [-layout.matW / 2, -layout.matD / 2, layout.matW / 2, layout.matD / 2];
    const table = [-layout.tableW / 2 + 2, -layout.tableD / 2 + 2, layout.tableW / 2 - 2, layout.tableD / 2 - 2];
    let rect = end, cover = table;
    if(start){
      const {matRect: r, boardCentre: c, screen: s, pxPerCm: p} = start;
      const world = (x, y, w, h) => [(x - c.x) / p, (y - c.y) / p, (x + w - c.x) / p, (y + h - c.y) / p];
      // never smaller than the board, however far the chart is zoomed in
      rect = mix(around(world(r.x, r.y, r.w, r.h), [-bw / 2, -bd / 2, bw / 2, bd / 2]), end, u);
      // half a screen to spare on every side, so the oak's own edge never shows while the camera tips
      cover = mix(around(world(-s.w / 2, -s.h / 2, 2 * s.w, 2 * s.h), table), table, u);
    }
    if(start && drawnAt !== start.pxPerCm){
      drawnAt = start.pxPerCm;
      if(matFlat.value !== tex) matFlat.value.dispose();
      const flatTex = matFlat.value = new THREE.CanvasTexture(studioFlatMat(drawnAt));
      flatTex.colorSpace = THREE.SRGBColorSpace; flatTex.wrapS = flatTex.wrapT = THREE.RepeatWrapping; flatTex.anisotropy = tex.anisotropy;
    }
    set(mat, rect, HANDOFF_MAT_Y, (x, z) => [(x + bw / 2) / HANDOFF_TILE, 1 - (z + bd / 2) / HANDOFF_TILE]);
    set(oak, cover, HANDOFF_MAT_Y - 0.03, (x, z) => [(x + layout.tableW / 2) / layout.tableW, 1 - (z + layout.tableD / 2) / layout.tableD]);
    // where each corner of the oak falls along the screen's stripes (the CSS gradient over .app)
    if(start){
      const {boardCentre: c, pxPerCm: p, app} = start, dx = Math.sin(HANDOFF_ANGLE), dy = -Math.cos(HANDOFF_ANGLE);
      const half = (Math.abs(app.w * dx) + Math.abs(app.h * dy)) / 2, pos = oak.geometry.attributes.position, st = oak.geometry.attributes.stripe;
      for(let i = 0; i < 4; i++){
        const along = (c.x + pos.getX(i) * p - app.x - app.w / 2) * dx + (c.y + pos.getZ(i) * p - app.y - app.h / 2) * dy + half;
        st.setX(i, 1 - along / HANDOFF_STRIPE);
      }
      st.needsUpdate = true;
    }
    screenOak.value = start ? 1 - u : 0;
    const g = Math.min(1, Math.max(0, t / HANDOFF_GOLDEN_T)), flat = start ? 1 - g * g * (3 - 2 * g) : 0;
    studioFlat.value = flat;
    lights.group.traverse(o => { if(!o.isLight) return; if(o.userData.intensity === undefined) o.userData.intensity = o.intensity; o.intensity = o.userData.intensity * (1 - flat); });
    even.intensity = Math.PI * flat;   // pi: a surface then comes out in exactly its own colour
    // while the oak is out it is painted over the whole room (desk, shelves), with the mat on top of it
    oak.visible = !!start && u < 1;
    mat.material.depthTest = !oak.visible;
    thin.forEach(m => { if(m.userData.opacity === undefined) m.userData.opacity = m.opacity; m.opacity = m.userData.opacity * (start ? u : 1); });
  }
  function dispose(){
    scene.remove(mat, oak, even); stripes.dispose(); if(matFlat.value !== tex) matFlat.value.dispose();
    mat.material.map.dispose(); mat.material.dispose(); mat.geometry.dispose();
    wood.map.dispose(); wood.dispose(); oak.geometry.dispose();
  }
  return {lay, dispose};
}
