/* ---------- from the mat on the screen to the mat on the table ---------- */
// The design screen and the room are one place: the first 3D picture is the room seen from straight above, with the
// mat, its lines and the pieces where the chart just had them. Screen points are measured from the studio's corner.
const HANDOFF_SHARE = 0.88;    // of the table's width and depth the mat covers once the camera has stepped back
// The camera is set to the height of the flat pieces, with the mat and oak a hair under them: zoomed far in the
// camera is close, and even 1.5 mm between them would slide the edges of the picture by several pixels.
const HANDOFF_PIECE_Y = 0.25, HANDOFF_MAT_Y = 0.23;
const HANDOFF_TILE = 10;       // cm: the mat's texture is one 10 cm square of lines, repeated from the board's corner

// Where the chart is right now. #stage's inner box is the mat on screen; #cvWrap is the board on it.
function studioStartPose(){
  const screen = $('studioStage').getBoundingClientRect(), st = $('stage'), sr = st.getBoundingClientRect();
  if(!st.clientWidth || !st.clientHeight || $('cvWrap').hidden) return null;
  const wr = $('cvWrap').getBoundingClientRect(), m = M();
  return {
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
  // the table top's own wood, read from the room: its highest mesh
  let top = null, high = -Infinity;
  room.group.getObjectByName('table').children.forEach(o => {
    o.geometry.computeBoundingBox(); if(o.geometry.boundingBox.max.y > high){ high = o.geometry.boundingBox.max.y; top = o.material; }
  });
  // its own copy, so the grain can run on past the table's edge, mirrored, with no hard line where it repeats
  const wood = top.clone(); wood.map = top.map.clone(); wood.map.wrapS = wood.map.wrapT = THREE.MirroredRepeatWrapping; wood.map.needsUpdate = true;
  const oak = quad('oak-surround', 100, wood);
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
    set(mat, rect, HANDOFF_MAT_Y, (x, z) => [(x + bw / 2) / HANDOFF_TILE, 1 - (z + bd / 2) / HANDOFF_TILE]);
    set(oak, cover, HANDOFF_MAT_Y - 0.03, (x, z) => [(x + layout.tableW / 2) / layout.tableW, 1 - (z + layout.tableD / 2) / layout.tableD]);
    // while the oak is out it is painted over the whole room (desk, shelves), with the mat on top of it
    oak.visible = !!start && u < 1;
    mat.material.depthTest = !oak.visible;
    thin.forEach(m => { if(m.userData.opacity === undefined) m.userData.opacity = m.opacity; m.opacity = m.userData.opacity * (start ? u : 1); });
  }
  function dispose(){
    scene.remove(mat, oak);
    mat.material.map.dispose(); mat.material.dispose(); mat.geometry.dispose();
    wood.map.dispose(); wood.dispose(); oak.geometry.dispose();
  }
  return {lay, dispose};
}
