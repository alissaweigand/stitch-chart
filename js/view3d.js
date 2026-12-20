/* ---------- 3D view: the piece at its real size, both sides, turned with a finger ---------- */
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const V3D_BG = '#E9ECF1', V3D_PIXELS = 24e6;   // background; most texture pixels one view may use
let threeP = null, v3 = null, v3Timer = 0;
const v3dDebug = window.v3dDebug = {ready: false};
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadThree(){ return threeP || (threeP = import(THREE_URL).catch(e => { threeP = null; throw e; })); }

// stitches per texture pixel, kept inside the pixel budget so huge charts still open quickly
function v3dPpr(p){
  let ppr = 8;   // the budget covers both sides, with each row at least 2 px tall
  while(ppr > 1 && 2 * p.cols * ppr * p.rows * Math.max(2, Math.round(ppr * aspect(p))) > V3D_PIXELS) ppr--;
  return ppr;
}

// real size in cm, from the gauge (stitches and rows per 10 cm)
function pieceSize(p){ return {W: p.cols / p.gsts * 10, L: p.rows / p.grows * 10}; }
function waveZ(y, W, L){ return L / W > 4 ? 0.06 * L * Math.sin(2 * Math.PI * y / L * 1.5) : 0; }

async function open3D(p){
  const dlg = $('v3d');
  $('v3dName').textContent = p.name || '';
  v3dDebug.ready = false;
  if(!dlg.open) dlg.showModal();
  $('v3dWait').hidden = false; $('v3dWait').textContent = 'Loading 3D…';
  let THREE;
  try { THREE = await loadThree(); }
  catch(e){ $('v3dWait').textContent = "Couldn't load the 3D view. Check your connection and try again."; return; }
  if(!v3){
    try { v3 = make3D(THREE); }
    catch(e){ $('v3dWait').textContent = "This device can't show 3D. The chart still works as usual."; return; }
  }
  v3.p = p;
  const {W, L} = pieceSize(p);
  // how much of the piece fits on screen at once: all of it, or a stretch about two widths long
  v3.span = Math.min(L, W * 2.2) * 1.15;
  v3.long = L > W * 2.6;
  v3.yaw = -0.45; v3.pitch = 0.3; v3.zoom = 1; v3.along = 0; $('v3dAlong').value = 0;
  $('v3dAlongWrap').hidden = !v3.long;
  buildPiece(); setKnitButtons(); placeCamera(); v3.resize();
  $('v3dWait').hidden = true;
  v3dDebug.ready = true;
}

function make3D(THREE){
  const stage = $('v3dStage');
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  stage.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(V3D_BG);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b4aa, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(0.6, 0.8, 1); camera.add(sun); scene.add(camera);
  const s = {THREE, renderer, scene, camera, piece: null, anim: null, queued: false};
  s.render = () => { if(s.queued) return; s.queued = true; requestAnimationFrame(() => { s.queued = false; renderer.render(scene, camera); }); };
  s.renderNow = () => renderer.render(scene, camera);
  s.resize = () => {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); s.renderNow();
  };
  new ResizeObserver(() => { if($('v3d').open) s.resize(); }).observe(stage);
  v3dDebug.canvas = renderer.domElement;
  v3dDebug.project = (x, y) => {
    const v = new THREE.Vector3(x, y, waveZ(y, v3dDebug.W, v3dDebug.L)).project(camera), c = renderer.domElement;
    return {x: (v.x + 1) / 2 * (c.width - 1), y: (1 - v.y) / 2 * (c.height - 1)};
  };
  return s;
}

// one mesh pair per texture tile: front faces show the front, back faces show the back
function buildPiece(){
  const {THREE, scene} = v3, p = v3.p;
  if(v3.piece){ scene.remove(v3.piece); disposePiece(v3.piece); }
  const {W, L} = pieceSize(p);
  const knitType = defaultKnitType(p), ppr = v3dPpr(p);
  const front = buildTextures(p, {side: 'front', knitType, ppr}), back = buildTextures(p, {side: 'back', knitType, ppr});
  const g = new THREE.Group(), wavy = L / W > 4;
  front.forEach((t, i) => {
    const h = t.rows / p.rows * L, yc = L / 2 - (t.row0 + t.rows / 2) / p.rows * L;
    const geo = new THREE.PlaneGeometry(W, h, 1, wavy ? Math.max(1, Math.ceil(t.rows / p.rows * 160)) : 1);
    geo.translate(0, yc, 0);
    if(wavy){ const pos = geo.attributes.position; for(let k = 0; k < pos.count; k++) pos.setZ(k, waveZ(pos.getY(k), W, L)); geo.computeVertexNormals(); }
    const bgeo = geo.clone(), uv = bgeo.attributes.uv;
    for(let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));   // the back texture is already mirrored
    g.add(new THREE.Mesh(geo, material(t.canvas, THREE.FrontSide)), new THREE.Mesh(bgeo, material(back[i].canvas, THREE.BackSide)));
  });
  scene.add(g); v3.piece = g;
  Object.assign(v3dDebug, {W, L, tiles: front.length});
}
function material(canvas, side){
  const {THREE, renderer} = v3, tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return new THREE.MeshLambertMaterial({map: tex, side, alphaTest: 0.5});
}
function disposePiece(g){ g.children.forEach(m => { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }); }

function placeCamera(){
  const {camera} = v3, {W, L} = pieceSize(v3.p);
  // start just below the end so the cast-on edge shows, then travel to the other end
  const ty = v3.long ? (L / 2 - v3.span * 0.42) - v3.along * (L - v3.span * 0.84) : 0;
  const sway = L / W > 4 ? 0.12 * L : 0;   // the wave swings the piece toward and away from you
  const fit = Math.max(v3.span, (W + sway) * 1.2 / Math.max(0.3, camera.aspect));
  const d = fit / 2 / Math.tan(camera.fov * Math.PI / 360) * v3.zoom;
  const cp = Math.cos(v3.pitch);
  camera.position.set(Math.sin(v3.yaw) * cp * d, ty + Math.sin(v3.pitch) * d, Math.cos(v3.yaw) * cp * d + waveZ(ty, W, L));
  camera.lookAt(0, ty, waveZ(ty, W, L));
  camera.far = d + L * 2; camera.updateProjectionMatrix();
  v3dDebug.facing = Math.cos(v3.yaw) >= 0 ? 1 : -1;
}
function update3D(){ placeCamera(); v3.render(); }

function flip3D(){
  if(v3.anim) return;
  const from = v3.yaw, to = from + Math.PI;
  if(reduceMotion()){ v3.yaw = to; update3D(); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 400), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    v3.yaw = from + (to - from) * e; placeCamera(); v3.renderNow();
    v3.anim = k < 1 ? requestAnimationFrame(step) : null;
  };
  v3.anim = requestAnimationFrame(step);
}

function setKnitButtons(){
  const dbl = defaultKnitType(v3.p) === 'double';
  [['v3dDouble', dbl], ['v3dSingle', !dbl]].forEach(([id, on]) => { $(id).setAttribute('aria-pressed', on); $(id).classList.toggle('on', on); });
}
function setKnitType(t){
  if(!v3 || defaultKnitType(v3.p) === t && v3.p.knitType) return;
  v3.p.knitType = t; touch(); clearTimeout(v3Timer);
  setKnitButtons(); buildPiece(); v3.render();
}

function close3D(){
  clearTimeout(v3Timer);
  if(v3){ if(v3.anim) cancelAnimationFrame(v3.anim); v3.anim = null; if(v3.piece){ v3.scene.remove(v3.piece); disposePiece(v3.piece); v3.piece = null; } }
  v3dDebug.ready = false;
  if($('v3d').open) $('v3d').close();
}

// follow edits while the view is open
touchHooks.push(() => {
  if(!v3 || !v3.piece || !$('v3d').open || v3.p !== cur) return;
  clearTimeout(v3Timer);
  v3Timer = setTimeout(() => { if(v3.piece && $('v3d').open){ buildPiece(); setKnitButtons(); v3.render(); } }, 400);
});

/* ---------- turning and zooming ---------- */
(() => {
  const stage = $('v3dStage'), pts = new Map();
  let pinch = 0;
  stage.addEventListener('pointerdown', e => { if(!v3) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); pinch = 0; });
  stage.addEventListener('pointermove', e => {
    const last = pts.get(e.pointerId); if(!last || !v3 || v3.anim) return;
    if(pts.size === 1){
      v3.yaw -= (e.clientX - last.x) * 0.008;
      v3.pitch = Math.max(-1.3, Math.min(1.3, v3.pitch + (e.clientY - last.y) * 0.006));
    }
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if(pts.size === 2){
      const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if(pinch) v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * pinch / dist));
      pinch = dist;
    }
    update3D();
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { if(!v3) return; e.preventDefault(); v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * Math.exp(e.deltaY * 0.0015))); update3D(); }, {passive: false});
  stage.addEventListener('keydown', e => {
    if(!v3) return;
    const k = {ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12]}[e.key];
    if(k){ e.preventDefault(); v3.yaw += k[0]; v3.pitch = Math.max(-1.3, Math.min(1.3, v3.pitch + k[1])); update3D(); }
    else if(e.key === '+' || e.key === '-'){ v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * (e.key === '+' ? 0.85 : 1.18))); update3D(); }
  });
})();

$('view3dBtn').onclick = () => { if(cur) open3D(cur); };
$('v3dClose').onclick = close3D;
$('v3d').addEventListener('cancel', e => { e.preventDefault(); close3D(); });
$('v3dFlip').onclick = () => { if(v3 && v3.piece) flip3D(); };
$('v3dDouble').onclick = () => setKnitType('double');
$('v3dSingle').onclick = () => setKnitType('single');
$('v3dAlong').oninput = () => { if(!v3) return; v3.along = $('v3dAlong').value / 1000; update3D(); };
