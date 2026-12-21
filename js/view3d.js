/* ---------- 3D view: the piece at its real size, both sides, turned with a finger ---------- */
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const V3D_BG = '#E4D8C6', V3D_PIXELS = 24e6;   // background; most texture pixels one view may use
let threeP = null, v3 = null, v3Timer = 0;
let v3Open = 0;   // counts opens and closes, so an open that was overtaken while loading does nothing
const v3dDebug = window.v3dDebug = {ready: false};
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadThree(){ return threeP || (threeP = import(THREE_URL).catch(e => { threeP = null; throw e; })); }

// stitches per texture pixel, kept inside the pixel budget so huge charts still open quickly
function v3dPpr(p){
  // the budget covers both sides (and their bump maps once stitches are big enough to have them),
  // with each row at least 2 px tall
  let ppr = 16;
  const cost = n => (n >= 6 ? 4 : 2) * p.cols * n * p.rows * Math.max(2, Math.round(n * aspect(p)));
  while(ppr > 1 && cost(ppr) > V3D_PIXELS) ppr--;
  return ppr;
}
// texture pixels per row: the gauge's shape, unless even 1 px per stitch is over budget (the biggest charts
// with tall stitches); then rows get squashed, down to 1 px, so the piece still shows at its real size
function v3dRowPx(p, ppr){
  const natural = Math.max(2, Math.round(ppr * aspect(p)));
  return Math.max(1, Math.min(natural, Math.floor(V3D_PIXELS / ((ppr >= 6 ? 4 : 2) * p.cols * ppr * p.rows))));
}

// real size in cm, from the gauge (stitches and rows per 10 cm)
function pieceSize(p){ return {W: p.cols / p.gsts * 10, L: p.rows / p.grows * 10}; }
function waveZ(y, W, L){ return L / W > 4 ? 0.06 * L * Math.sin(2 * Math.PI * y / L * 1.5) : 0; }

async function open3D(p){
  const my = ++v3Open, stale = () => my !== v3Open || !pane3dOn;
  $('v3dName').textContent = p.name || '';
  v3dDebug.ready = false;
  showPane3d(true);
  await new Promise(r => requestAnimationFrame(r));   // let the pane take its size first
  if(stale()) return;
  $('v3dWait').hidden = false; $('v3dWait').textContent = 'Loading 3D…';
  let THREE;
  try { THREE = await loadThree(); }
  catch(e){ if(!stale()) $('v3dWait').textContent = "Couldn't load the 3D view. Check your connection and try again."; return; }
  if(stale()) return;   // closed, or opened again, while three.js was loading
  if(!v3){
    try { v3 = make3D(THREE); }
    catch(e){ $('v3dWait').textContent = "This device can't show 3D. The chart still works as usual."; return; }
  }
  v3.p = p;
  const {W, L} = pieceSize(p);
  // how much of the piece fits on screen at once: all of it, or a stretch about two widths long
  v3.span = Math.min(L, W * 2.2) * 1.15;
  v3.long = L > W * 2.6;
  v3.yaw = -0.45; v3.pitch = 0.22; v3.zoom = 1; v3.along = 1; v3.spin = 0; $('v3dAlong').value = 1000;   // start at the cast-on end, on the platform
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
  scene.add(new THREE.HemisphereLight(0xFFFAF2, 0xC9B79C, 2.6));   // warm sky, oak-coloured bounce
  const sun = new THREE.DirectionalLight(0xFFF6EA, 1.6); sun.position.set(0.6, 0.8, 1); camera.add(sun); scene.add(camera);
  const s = {THREE, renderer, scene, camera, piece: null, anim: null, queued: false};
  s.render = () => { if(s.queued) return; s.queued = true; requestAnimationFrame(() => { s.queued = false; renderer.render(scene, camera); }); };
  s.renderNow = () => renderer.render(scene, camera);
  s.resize = () => {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); s.renderNow();
  };
  new ResizeObserver(() => { if(!$('pane3d').hidden && stage.clientHeight > 1) s.resize(); }).observe(stage);
  // the graphics card can drop the view (low memory, too many tabs); say so, and redraw when it comes back
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); v3dDebug.ready = false;
    $('v3dWait').hidden = false; $('v3dWait').textContent = '3D view stopped. It may come back on its own, or close it and open it again.';
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if(!s.piece || !pane3dOn) return;
    buildPiece(); s.resize(); $('v3dWait').hidden = true; v3dDebug.ready = true;
  });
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
  const knitType = defaultKnitType(p), ppr = v3dPpr(p), rowPx = v3dRowPx(p, ppr);
  const front = buildTextures(p, {side: 'front', knitType, ppr, rowPx}), back = buildTextures(p, {side: 'back', knitType, ppr, rowPx});
  const g = new THREE.Group(), wavy = L / W > 4;
  front.forEach((t, i) => {
    const h = t.rows / p.rows * L, yc = L / 2 - (t.row0 + t.rows / 2) / p.rows * L;
    const geo = new THREE.PlaneGeometry(W, h, 1, wavy ? Math.max(1, Math.ceil(t.rows / p.rows * 160)) : 1);
    geo.translate(0, yc, 0);
    if(wavy){ const pos = geo.attributes.position; for(let k = 0; k < pos.count; k++) pos.setZ(k, waveZ(pos.getY(k), W, L)); geo.computeVertexNormals(); }
    const bgeo = geo.clone(), uv = bgeo.attributes.uv;
    for(let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));   // the back texture is already mirrored
    g.add(new THREE.Mesh(geo, material(t, THREE.FrontSide)), new THREE.Mesh(bgeo, material(back[i], THREE.BackSide)));
  });
  g.add(buildPlatform(W, L));
  scene.add(g); v3.piece = g;
  Object.assign(v3dDebug, {W, L, tiles: front.length, name: p.name, span: v3.span});
}

// a soft round platform the piece stands on, with a contact shadow on top and a glow of shadow beneath
const PLATFORM_H = 2.5;   // cm
function buildPlatform(W, L){
  const {THREE} = v3, R = Math.max(0.6 * v3.span, 0.6 * W, 12), top = -L / 2 - 0.3;
  const g = new THREE.Group(); g.userData.platform = true;
  const side = new THREE.MeshLambertMaterial({color: 0xB8976F}), cap = new THREE.MeshLambertMaterial({color: 0xD8BC96});   // light oak, like a turntable
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.03, PLATFORM_H, 96, 1), [side, cap, side]);
  disc.position.y = top - PLATFORM_H / 2; g.add(disc);
  const shade = (w, d, y, a) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({map: softShadow(a), transparent: true, depthWrite: false}));
    m.rotation.x = -Math.PI / 2; m.position.set(0, y, waveZ(-L / 2, W, L)); return m;
  };
  g.add(shade(W * 1.25, Math.max(4, W * 0.28), top + 0.02, 0.32));          // where the piece meets the platform
  const under = shade(R * 2.8, R * 2.8, top - PLATFORM_H - 0.05, 0.22); under.position.z = 0; g.add(under);
  v3dDebug.platform = {top, r: R};
  return g;
}
function softShadow(alpha){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(59,47,38,${alpha})`); gr.addColorStop(1, 'rgba(59,47,38,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new v3.THREE.CanvasTexture(c); t.colorSpace = v3.THREE.SRGBColorSpace; return t;
}
function material(tile, side){
  const {THREE, renderer} = v3, aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const tex = new THREE.CanvasTexture(tile.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
  const opts = {map: tex, side, alphaTest: 0.5};
  if(tile.bump){ const b = new THREE.CanvasTexture(tile.bump); b.anisotropy = aniso; opts.bumpMap = b; opts.bumpScale = 3; }
  return new THREE.MeshLambertMaterial(opts);
}
function disposePiece(g){
  g.traverse(m => { if(!m.isMesh) return; m.geometry.dispose(); [].concat(m.material).forEach(t => { if(t.map) t.map.dispose(); if(t.bumpMap) t.bumpMap.dispose(); t.dispose(); }); });
}

function placeCamera(){
  const {camera} = v3, {W, L} = pieceSize(v3.p);
  // start just below the end so the cast-on edge shows, then travel to the other end
  // aim a little low so the platform shows, and leave room for the controls along the bottom
  const ty = (v3.long ? (L / 2 - v3.span * 0.42) - v3.along * (L - v3.span * 0.84) : 0) - v3.span * 0.15;
  const sway = L / W > 4 ? 0.12 * L : 0;   // the wave swings the piece toward and away from you
  const fit = Math.max(v3.span, (W + sway) * 1.2 / Math.max(0.3, camera.aspect));
  const d = fit / 2 / Math.tan(camera.fov * Math.PI / 360) * v3.zoom;
  const cp = Math.cos(v3.pitch);
  camera.position.set(Math.sin(v3.yaw) * cp * d, ty + Math.sin(v3.pitch) * d, Math.cos(v3.yaw) * cp * d + waveZ(ty, W, L));
  camera.lookAt(0, ty, waveZ(ty, W, L));
  camera.far = d + L * 2; camera.updateProjectionMatrix();
  v3dDebug.facing = Math.cos(v3.yaw) >= 0 ? 1 : -1; v3dDebug.yaw = v3.yaw;
}
function update3D(){ placeCamera(); v3.render(); }

// after a flick the piece keeps turning and eases to a stop
function startGlide(v){
  v3.spin = v; v3dDebug.spin = v;
  if(reduceMotion() || Math.abs(v) < 0.0004) { v3.spin = 0; return; }
  let last = performance.now();
  const step = now => {
    if(!v3.spin) return;
    const dt = Math.min(48, now - last); last = now;
    v3.yaw += v3.spin * dt; v3.spin *= Math.pow(0.92, dt / 16);
    if(Math.abs(v3.spin) < 0.00015) v3.spin = 0;
    v3dDebug.spin = v3.spin; placeCamera(); v3.renderNow();
    if(v3.spin) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function flip3D(){
  if(v3.anim) return;
  v3.spin = 0;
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
  v3Open++; clearTimeout(v3Timer);
  if(v3){ v3.spin = 0; if(v3.anim) cancelAnimationFrame(v3.anim); v3.anim = null; if(v3.piece){ v3.scene.remove(v3.piece); disposePiece(v3.piece); v3.piece = null; } }
  v3dDebug.ready = false;
  showPane3d(false);
}

// follow edits while the view is open
touchHooks.push(() => {
  if(!v3 || !v3.piece || !pane3dOn || v3.p !== cur) return;
  clearTimeout(v3Timer);
  v3Timer = setTimeout(() => { if(v3.piece && pane3dOn){ buildPiece(); setKnitButtons(); v3.render(); } }, 400);
});

/* ---------- turning and zooming ---------- */
(() => {
  const stage = $('v3dStage'), pts = new Map();
  let pinch = 0;
  let vel = 0, lastT = 0;   // turning speed in radians per ms, for the glide
  stage.addEventListener('pointerdown', e => { if(!v3) return; v3.spin = 0; vel = 0; lastT = performance.now(); stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); pinch = 0; });
  stage.addEventListener('pointermove', e => {
    const last = pts.get(e.pointerId); if(!last || !v3 || v3.anim) return;
    if(pts.size === 1){
      const dYaw = -(e.clientX - last.x) * 0.008, now = performance.now(), dt = Math.max(1, now - lastT);
      v3.yaw += dYaw; vel = vel * 0.3 + (dYaw / dt) * 0.7; lastT = now;
      v3.pitch = Math.max(-0.15, Math.min(1.2, v3.pitch + (e.clientY - last.y) * 0.006));   // stay above the platform
    }
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if(pts.size === 2){
      const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if(pinch) v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * pinch / dist));
      pinch = dist;
    }
    update3D();
  });
  const up = e => {
    if(pts.size === 1 && v3 && performance.now() - lastT < 80) startGlide(vel);
    pts.delete(e.pointerId); pinch = 0;
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { if(!v3) return; e.preventDefault(); v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * Math.exp(e.deltaY * 0.0015))); update3D(); }, {passive: false});
  stage.addEventListener('keydown', e => {
    if(!v3) return;
    const k = {ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12]}[e.key];
    if(k){ e.preventDefault(); v3.yaw += k[0]; v3.pitch = Math.max(-0.15, Math.min(1.2, v3.pitch + k[1])); update3D(); }
    else if(e.key === '+' || e.key === '-'){ v3.zoom = Math.max(0.25, Math.min(3, v3.zoom * (e.key === '+' ? 0.85 : 1.18))); update3D(); }
  });
})();

$('view3dBtn').onclick = () => { if(cur) open3D(cur); };
$('v3dClose').onclick = close3D;
// the pane follows whichever pattern is open
patternHooks.push(p => { if(!pane3dOn) return; if(p) open3D(p); else close3D(); });
$('v3dFlip').onclick = () => { if(v3 && v3.piece) flip3D(); };
$('v3dDouble').onclick = () => setKnitType('double');
$('v3dSingle').onclick = () => setKnitType('single');
$('v3dAlong').oninput = () => { if(!v3) return; v3.along = $('v3dAlong').value / 1000; update3D(); };
