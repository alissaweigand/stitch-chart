/* ---------- ribbing at the neck, hem and cuffs ---------- */
// buildGarmentTrim(THREE, loops, colourAt) -> {meshes, update(loops), setOpacity(o), dispose()}. A loop is
// {points: closed list of [x, y, z] (cm), r: band thickness}; colourAt(loop, i) is the colour of the edge stitch
// beside point i. The bands give the flat cloth an edge with some thickness; they only show once it has joined.
const GT_RADIAL = 8, GT_RIB_CM = 0.75;

// a band of ribs: light with a soft dark groove, multiplied by the stitch colours
function gtRibTexture(THREE){
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); g.fillStyle = '#F4F4F4'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#A99A8C'; g.fillRect(10, 0, 6, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function gtGeometry(THREE, loop, i, colourAt){
  const curve = new THREE.CatmullRomCurve3(loop.points.map(p => new THREE.Vector3(...p)), true, 'centripetal');
  const len = curve.getLength(), segs = Math.min(260, Math.max(48, Math.round(len * 2.2)));
  const g = new THREE.TubeGeometry(curve, segs, loop.r, GT_RADIAL, true);
  // TubeGeometry steps evenly along the length; each ring takes the colour of the point it is nearest to
  const P = loop.points, cum = [0];
  for(let k = 1; k <= P.length; k++){ const a = P[k - 1], b = P[k % P.length]; cum.push(cum[k - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
  const col = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color(), uv = g.attributes.uv, ribs = Math.round(len / GT_RIB_CM);
  let k = 0;
  for(let s = 0; s <= segs; s++){
    const d = s / segs * cum[P.length]; while(k < P.length - 1 && cum[k + 1] < d) k++;
    c.set(colourAt(loop, (d - cum[k] > cum[k + 1] - d ? k + 1 : k) % P.length));
    for(let r = 0; r <= GT_RADIAL; r++){ const v = s * (GT_RADIAL + 1) + r; c.toArray(col, 3 * v); uv.setX(v, uv.getX(v) * ribs); }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function buildGarmentTrim(THREE, loops, colourAt){
  const rib = gtRibTexture(THREE);
  const meshes = loops.map((loop, i) => {
    const m = new THREE.Mesh(gtGeometry(THREE, loop, i, colourAt),
      new THREE.MeshStandardMaterial({map:rib, bumpMap:rib, bumpScale:1.5, vertexColors:true, roughness:0.9, metalness:0, transparent:true, opacity:0}));
    m.name = 'trim'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false;
    return m;
  });
  return {
    meshes,
    update(next){ meshes.forEach((m, i) => { if(!next[i]) return; m.geometry.dispose(); m.geometry = gtGeometry(THREE, next[i], i, colourAt); }); },
    // (transparent stays on: three.js builds it into the shader, so switching it later would do nothing)
    setOpacity(o){ meshes.forEach(m => { m.visible = o > 0.01; m.material.opacity = o; }); },
    dispose(){ meshes.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); rib.dispose(); }
  };
}
