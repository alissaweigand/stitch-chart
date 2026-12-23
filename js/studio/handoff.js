/* ---------- from the mat on the screen to the mat on the table ---------- */
// The design screen and the room are one place: the first 3D picture is the room seen from straight above, with the
// mat, its lines and the pieces where the chart just had them. Screen points are measured from the studio's corner.
// The camera is set to the height of the flat pieces, with the mat and mahogany a hair under them: zoomed far in the
// camera is close, and even 1.5 mm between them would slide the edges of the picture by several pixels.
const HANDOFF_PIECE_Y = 0.25, HANDOFF_MAT_Y = 0.23;

// At t = 0 the picture has the design screen's own colours: an even light with no tone curve, grade or dark corners,
// the screen's table and mat, and the pieces as charted. The room's golden light is all there by t = 0.6. 1 = flat, 0 = golden;
// post.js and the materials below read it.
const HANDOFF_GOLDEN_T = 0.6, studioFlat = {value: 0};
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
// show `flatMap` in place of a material's own picture, as far as the look is flat (assembly.js, for the pieces)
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

// Puts the table and the mat where the design screen's are (matFit's numbers), for this build of the room.
function studioPlaceTable(layout, fit){
  Object.assign(layout, {fit, mat: fit.matCm, matW: fit.matCm.x1 - fit.matCm.x0, matD: fit.matCm.z1 - fit.matCm.z0,
    tableW: fit.table.w, tableD: fit.table.d, tableX: fit.table.x, tableZ: fit.table.z});
}
// The mat on the table. Neither ever changes size: lay(t, start) only moves the look from the design screen's flat
// colours to the room's golden light, and the dark past the table's edge (only there on a screen wider than the table)
// gives way to the room as the camera steps back.
function studioMakeHandoff(THREE, renderer, scene, room, lights, layout, board){
  const quad = (name, order, material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
    // the mat lies on the table with nothing between them: painted over it in order, so nothing flickers from far away
    Object.assign(material, {depthTest: false, depthWrite: false});
    m.name = name; m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m;
  };
  const phone = studio.quality === 'phone';
  const texture = canvas => {
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
  };
  const mat = quad('mat', 101, new THREE.MeshStandardMaterial({roughness: 1, alphaTest: 0.5}));
  const side = quad('matSide', 100, new THREE.MeshStandardMaterial({color: MAT_SIDE, roughness: 1}));
  const shade = quad('matShadow', 99, new THREE.MeshBasicMaterial({blending: THREE.CustomBlending, toneMapped: false}));
  let drawn = '';
  // rect = [x0, z0, x1, z1] in cm; the texture covers it once
  function set(mesh, [x0, z0, x1, z1], y){
    const pos = mesh.geometry.attributes.position;
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z], i) => pos.setXYZ(i, x, y, z));
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  }
  // the mat's picture and place; drawn again only if the fitted view has moved since the room was built
  function place(){
    const f = layout.fit, m = layout.mat;
    room.group.getObjectByName('table').position.set(layout.tableX, 0, layout.tableZ);
    const key = [f.zoom, m.x0, m.z0, m.x1, m.z1].map(v => v.toFixed(2)).join();
    if(key === drawn) return;
    drawn = key;
    const w = m.x1 - m.x0, d = m.z1 - m.z0, sw = w * f.p, sd = d * f.p;
    const res = Math.min(Math.max(2, window.devicePixelRatio || 1), 3, (phone ? 2048 : 4096) / Math.max(sw, sd));
    const sh = drawMatShadow(w, d), e = sh.edge * w;
    for(const [mesh, art] of [[mat, drawMatTexture(board, f, m, res)], [shade, sh.canvas]]){
      if(mesh.material.map) mesh.material.map.dispose();
      mesh.material.map = texture(art); mesh.material.needsUpdate = true;
    }
    set(mat, [m.x0, m.z0, m.x1, m.z1], HANDOFF_MAT_Y);
    set(side, [m.x0 + 0.4, m.z0 + 0.6, m.x1 - 0.4, m.z1 + 0.5], HANDOFF_MAT_Y - 0.12);
    set(shade, [m.x0 - e, m.z0 - e, m.x1 + e, m.z1 + e], HANDOFF_MAT_Y - 0.16);
  }
  // everything beyond the table's edges, for the picture that starts wider than the table: the same floor as behind
  // #tableWood on the design screen, fading into the room's own as the camera leaves
  const around = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({transparent: true, depthTest: false, depthWrite: false, toneMapped: false}));
  around.name = 'beyondTable'; around.renderOrder = 98; around.frustumCulled = false; around.visible = false; scene.add(around);
  let floored = '';
  function layFloor(){
    const {screen: s, table: t} = layout.fit, key = [s.x0, s.z0, s.x1, s.z1, t.w, t.d, t.x, t.z].map(v => v.toFixed(2)).join();
    if(key === floored) return;
    floored = key;
    // well past the screen, as the camera pulls back while this fades
    const more = Math.max(s.x1 - s.x0, s.z1 - s.z0) / 2, r = {x0: s.x0 - more, z0: s.z0 - more, x1: s.x1 + more, z1: s.z1 + more};
    const rect = (x0, z0, x1, z1) => [new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z0), new THREE.Vector2(x1, z1), new THREE.Vector2(x0, z1)];
    const shape = new THREE.Shape(rect(r.x0, r.z0, r.x1, r.z1));
    shape.holes.push(new THREE.Path(rect(t.x - t.w / 2, t.z - t.d / 2, t.x + t.w / 2, t.z + t.d / 2).reverse()));
    const g = new THREE.ShapeGeometry(shape), pos = g.attributes.position, uv = g.attributes.uv;
    for(let i = 0; i < pos.count; i++){
      const x = pos.getX(i), z = pos.getY(i);
      pos.setXYZ(i, x, 0, z); uv.setXY(i, (x - r.x0) / (r.x1 - r.x0), 1 - (z - r.z0) / (r.z1 - r.z0));
    }
    around.geometry.dispose(); around.geometry = g;
    if(around.material.map) around.material.map.dispose();
    around.material.map = texture(floorArt(r, t, Math.min(layout.fit.p, (phone ? 1024 : 2048) / Math.max(r.x1 - r.x0, r.z1 - r.z0))));
    around.material.side = THREE.DoubleSide; around.material.needsUpdate = true;
  }
  // an even white light that shows colours exactly as they are, in place of the room's
  const even = new THREE.AmbientLight(0xffffff, 0); even.name = 'evenLight'; scene.add(even);
  // see-through things (shelf shading, the window beam) come up as the room does: none lies over the table at the start
  const thin = new Set();
  for(const g of [room.group, lights.group]) g.traverse(o => { if(o.material && o.material.transparent) thin.add(o.material); });

  function lay(t, start){
    const k = Math.min(1, Math.max(0, t / STUDIO_STEP)), u = start ? k * k * (3 - 2 * k) : 1;
    place();
    const out = !!start && pastTable(layout.fit.screen, layout.fit.table);
    around.visible = out && u < 1; around.material.opacity = 1 - u;
    if(around.visible) layFloor();
    const g = Math.min(1, Math.max(0, t / HANDOFF_GOLDEN_T)), flat = start ? 1 - g * g * (3 - 2 * g) : 0;
    studioFlat.value = flat;
    lights.group.traverse(o => { if(!o.isLight) return; if(o.userData.intensity === undefined) o.userData.intensity = o.intensity; o.intensity = o.userData.intensity * (1 - flat); });
    even.intensity = Math.PI * flat;   // pi: a surface then comes out in exactly its own colour
    thin.forEach(m => { if(m.userData.opacity === undefined) m.userData.opacity = m.opacity; m.opacity = m.userData.opacity * u; });
  }
  function dispose(){
    scene.remove(mat, side, shade, around, even);
    for(const m of [mat, side, shade, around]){ disposeMaterial(m.material); m.geometry.dispose(); }
  }
  return {lay, dispose};
}
