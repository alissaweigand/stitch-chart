/* ---------- the cosy things: what they share, and putting them in the room ---------- */
// room.js calls buildRoomExtras; nothing here runs at load time. The things themselves are room-yarn.js, room-cat.js,
// room-decor.js and armchair.js. Each is one mesh (or a few), with the colours painted on its corners, so all of them
// together cost only a handful of draw calls.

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

// everything above, placed by the shared plan. `cuts` are the stretches of shelf the books leave free.
function buildRoomExtras(THREE, renderer, plan, quality){
  const phone = quality === 'phone', cuts = [];
  const group = new THREE.Group(); group.name = 'extras';
  const gold = studioGold(THREE, renderer, {roughness: 0.34});
  group.add(extrasYarn(THREE, plan, phone, cuts), extrasCat(THREE, plan, phone, cuts),
    extrasPainting(THREE, plan, gold), ...extrasChairs(THREE, {...plan, phone}));
  const dispose = () => {
    const seen = new Set(), kill = r => { if(r && !seen.has(r)){ seen.add(r); r.dispose(); } };
    group.traverse(o => { kill(o.geometry); for(const m of [].concat(o.material || [])){ if(!seen.has(m)){ seen.add(m); disposeMaterial(m); } } });
    group.clear();
  };
  return {group, cuts, dispose};
}
