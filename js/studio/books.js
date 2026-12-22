/* ---------- real books for the library shelves, and the geometry helpers the room is built with ---------- */
// room.js calls these while building; nothing here runs at load time.

// small repeatable random numbers, so each bookcase keeps its look every time
function roomRand(seed){ let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

// a box with rounded edges (they catch the light; a sharp box reads flat) and wood grain at one scale in cm on every face.
// Grain runs along the box: up a post, sideways along a shelf.
function roomBox(THREE, w, h, d, bevel){
  const b = Math.min(bevel || 0, w / 2.2, h / 2.2, d / 2.2), seg = b ? 3 : 1;
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  const half = [w / 2, h / 2, d / 2], upright = h > w && h > d, perFace = pos.count / 6;
  const FACE_AXES = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];   // which box axes run along u and v
  for(let i = 0; i < pos.count; i++){
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if(b){
      // move the inner grid lines out to the bevel, then round the corners about the inner box
      const q = p.map((v, a) => Math.abs(Math.abs(v) - half[a]) < 1e-4 ? v : Math.sign(v) * (half[a] - b));
      const core = q.map((v, a) => Math.max(b - half[a], Math.min(half[a] - b, v)));
      const out = q.map((v, a) => v - core[a]), len = Math.hypot(...out) || 1;
      for(let a = 0; a < 3; a++){ out[a] /= len; p[a] = core[a] + out[a] * b; }
      pos.setXYZ(i, ...p); nor.setXYZ(i, ...out);
    }
    let [u, v] = FACE_AXES[Math.floor(i / perFace)];
    if(upright && v === 1) [u, v] = [v, u];
    uv.setXY(i, p[u] / 64, p[v] / 64);
  }
  return g;
}

// Still meshes that share a material become one mesh: one draw call instead of dozens.
function roomMerge(THREE, group){
  const sets = new Map();
  for(const m of group.children){
    if(!m.isMesh || m.isInstancedMesh || m.name) continue;
    const key = m.material.uuid + m.castShadow + m.receiveShadow;
    (sets.get(key) || sets.set(key, []).get(key)).push(m);
  }
  for(const meshes of sets.values()){
    if(meshes.length < 2) continue;
    const parts = {position: [], normal: [], uv: []}, index = [];
    let base = 0;
    for(const m of meshes){
      m.updateMatrix();
      const g = m.geometry.applyMatrix4(m.matrix);
      for(const k in parts) for(const v of g.attributes[k].array) parts[k].push(v);
      for(const i of g.index.array) index.push(base + i);
      base += g.attributes.position.count;
      g.dispose(); group.remove(m);
    }
    const merged = new THREE.BufferGeometry();
    for(const k in parts) merged.setAttribute(k, new THREE.Float32BufferAttribute(parts[k], k === 'uv' ? 2 : 3));
    merged.setIndex(index);
    const mesh = new THREE.Mesh(merged, meshes[0].material);
    mesh.castShadow = meshes[0].castShadow; mesh.receiveShadow = meshes[0].receiveShadow;
    group.add(mesh);
  }
  return group;
}

// deep cloth and leather colours: a dark academic shelf, with a few pale spines to break it up
const BOOK_COLOURS = ['#6E2A22', '#31482F', '#85622C', '#22314D', '#5C3248', '#471C19', '#44573F', '#9C7C45', '#27505A', '#B09A72', '#33241D', '#7A3D22'];

// one book, 1 x 1 x 1, spine towards +z with its corners taken off; scaled per instance
function bookGeometry(THREE){
  const outline = [[-0.5, -0.5], [-0.5, 0.42], [-0.33, 0.5], [0.33, 0.5], [0.5, 0.42], [0.5, -0.5]];
  const pos = [], nor = [], index = [];
  const vert = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  for(let i = 0; i < outline.length - 1; i++){
    const [ax, az] = outline[i], [bx, bz] = outline[i + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
    const a = vert(ax, -0.5, az, nx, 0, nz), b = vert(bx, -0.5, bz, nx, 0, nz), c = vert(bx, 0.5, bz, nx, 0, nz), d = vert(ax, 0.5, az, nx, 0, nz);
    index.push(a, b, c, a, c, d);
  }
  const top = outline.map(([x, z]) => vert(x, 0.5, z, 0, 1, 0));
  for(let i = 1; i < top.length - 1; i++) index.push(top[0], top[i], top[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

// shelves = [{x0, x1, y, z, depth, maxH}]: y is the top of the board, z its back edge
function buildBooks(THREE, shelves, seed){
  const rnd = roomRand(seed), books = [], bands = [];
  const colour = () => BOOK_COLOURS[(rnd() * BOOK_COLOURS.length) | 0];
  for(const s of shelves){
    let x = s.x0 + 0.3, set = 0, col, height, thick;
    while(x < s.x1 - 2){
      const roll = rnd(), room = s.x1 - x;
      if(roll < 0.035 && room > 14){                          // a few books lying flat
        const w = 9 + rnd() * 4;
        let y = s.y;
        for(let k = 0, n = 2 + (rnd() * 3 | 0); k < n; k++){
          const h = 2 + rnd() * 2, bw = w - k * (0.4 + rnd());
          books.push({x: x + w / 2 + (rnd() - 0.5), y: y + h / 2, z: s.z + s.depth - 5 - 7, w: bw, h, d: 14, lean: 0, col: colour()});
          y += h;
        }
        x += w + 1; set = 0; continue;
      }
      if(roll < 0.05){ x += 2 + rnd() * 5; set = 0; continue; }   // a gap
      // books often come in sets of one colour and size; a shelf of pure chance looks like confetti
      if(set <= 0){ set = rnd() < 0.3 ? 2 + (rnd() * 4 | 0) : 1; col = colour(); height = s.maxH * (0.6 + rnd() * 0.38); thick = 1.8 + rnd() * rnd() * 4.2; }
      set--;
      const lean = set === 0 && rnd() < 0.09 && x > s.x0 + 2 ? 0.16 + rnd() * 0.14 : 0;
      const w = thick, h = height, d = s.depth * (0.55 + rnd() * 0.15);
      const across = w * Math.cos(lean) + h * Math.sin(lean), up = h * Math.cos(lean) + w * Math.sin(lean);
      if(x + across > s.x1) break;
      const z = s.z + 1.5 + d / 2 + rnd() * 3;
      books.push({x: x + across / 2, y: s.y + up / 2, z, w, h, d, lean, col});
      if(!lean){                                              // gilt bands and a title label on the spine
        const front = z + d / 2 + 0.08, at = (dy, bw, bh) => bands.push({x: x + w / 2, y: s.y + h / 2 + dy, z: front, w: bw, h: bh});
        if(rnd() < 0.75){ at(h * 0.36, w * 0.66, 0.5); at(-h * 0.36, w * 0.66, 0.5); }
        if(rnd() < 0.4) at(h * 0.14, w * 0.5, 2 + rnd() * 2);
      }
      x += across + 0.15;
    }
  }
  const group = new THREE.Group(); group.name = 'books';
  const place = new THREE.Object3D(), tint = new THREE.Color();
  const instances = (geo, mat, list, each) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((b, i) => {
      place.position.set(b.x, b.y, b.z); place.scale.set(b.w, b.h, b.d || 1); place.rotation.z = b.lean || 0;
      place.updateMatrix(); mesh.setMatrixAt(i, place.matrix);
      if(each) each(mesh, b, i);
    });
    mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  };
  instances(bookGeometry(THREE), new THREE.MeshStandardMaterial({roughness: 0.62}), books,
    (mesh, b, i) => mesh.setColorAt(i, tint.set(b.col).multiplyScalar(0.8 + rnd() * 0.4)));
  instances(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({color: 0xC79D4C, metalness: 0.6, roughness: 0.38, emissive: 0x1C1204}), bands);
  return group;
}
