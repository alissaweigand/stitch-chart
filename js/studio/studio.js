/* ---------- the studio: a full-screen 3D room the pieces lift into ---------- */
// Lane 1 (docs/2026-12-21-studio-3d-plan.md, Task 1): shell, mat on the table, the camera move, controls.
// World in cm, y up, origin at the centre of the table top. t runs 0..1 over STUDIO_MS, eased.
const STUDIO_MS = 2500, STUDIO_FADE_MS = 200;
// The most one frame may advance the move. It stops a hitch (first shader compile, a hidden tab) from skipping it,
// but is wide enough that a slow device draws fewer steps instead of stretching 2.5 s into many seconds.
const STUDIO_MAX_STEP = 250;
const studio = window.studio = {open: false, quality: 'full', THREE: null, renderer: null, scene: null, camera: null,
  layout: null, room: null, lights: null, post: null, assembly: null, handles: null, t: 0, frameHooks: [], requestRender(){ studioKick(); }};
// the test window every lane fills in
const studioDebug = window.studioDebug = {ready: false, t: 0, camera: null, quality: 'full', room: null, lights: [],
  pieces: [], seamGap: {}, handles: {}, mirrorRefreshes: 0, fps: 0, canvas: null};
// test hook: draw any point of the move at once
studioDebug.seek = p => { sx.p = p; studioRenderNow(); };
// private state: p is linear progress (0..1), dir the way it is going (+1 opening, -1 closing)
const sx = {n: 0, p: 0, dir: 1, moving: false, raf: 0, last: 0, want: false, built: false, zoom: 1, vel: 0, velX: 0,
  insideOut: false, pointers: new Map(), pinch: 0, waiters: [], hand: null, start: null, tempLight: null, fpsAcc: 0, fpsN: 0, ro: null, handlesShown: false};
const studioReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const studioBoard = () => cur && (cur.board || cur);
const studioEase = p => 0.5 - 0.5 * Math.cos(Math.PI * p);

function studioKick(){ sx.want = true; if(!sx.raf) sx.raf = requestAnimationFrame(studioFrame); }

function studioWaitText(msg){ const w = $('studioWait'); w.textContent = msg; w.hidden = !msg; }

async function openStudio(){
  if(studio.open){   // already open, or closing: opening again just turns round, never builds a second one
    if(sx.dir < 0 && sx.built){ sx.dir = 1; studioMove(); }
    return;
  }
  const board = studioBoard();
  if(!board) return;
  if(!board.pieces || !board.pieces.length){ toast('Add a piece to see it in 3D.'); return; }
  const my = ++sx.n, stale = () => my !== sx.n || !studio.open;
  studio.open = true; sx.start = studioStartPose(); sx.dir = 1; sx.built = false; sx.p = 0; studio.t = studioDebug.t = 0; sx.zoom = 1;
  studioDebug.ready = false;
  $('studio').hidden = false; $('studioBar').hidden = true;
  $('studioStage').style.opacity = studioReduced() ? '0' : '1';
  studioWaitText('Loading 3D…');
  await new Promise(r => requestAnimationFrame(r));   // let the screen take its size first
  if(stale()) return;
  let THREE;
  try { THREE = await loadThree(); }
  catch(e){ if(!stale()) studioWaitText("Couldn't load the 3D view. Check your connection and try again."); return; }
  if(stale()) return;
  try {
    if(!studio.renderer) studioMakeRenderer(THREE);
    studioBuild(THREE, board);
  } catch(e){
    console.error(e);
    studioWaitText("This device can't show 3D. The chart still works as usual."); return;
  }
  studioWaitText('');
  sx.built = true; studioDebug.ready = true;
  if(studioReduced()){   // no travelling: fade in already at the end
    sx.p = 1; studio.t = studioDebug.t = 1;
    studioRenderNow();
    requestAnimationFrame(() => { $('studioStage').style.opacity = '1'; });
  } else { studioMove(); }
  $('studioStage').focus({preventScroll: true});
}

function studioMove(){ sx.moving = true; sx.last = 0; studioKick(); }

function closeStudio(){
  const done = new Promise(res => sx.waiters.push(res));
  if(!studio.open){ sx.waiters.splice(0).forEach(r => r()); return done; }
  if(!sx.built){ sx.n++; studioFinishClose(); return done; }   // still loading: nothing to play backwards
  sx.dir = -1;
  if(studioReduced()){
    sx.moving = false; $('studioStage').style.opacity = '0';
    const my = sx.n; setTimeout(() => { if(my === sx.n && studio.open && sx.dir < 0){ sx.p = 0; studio.t = studioDebug.t = 0; studioFinishClose(); } }, STUDIO_FADE_MS);
  } else studioMove();
  return done;
}

function studioFinishClose(){
  sx.moving = false; studio.open = false; studioDebug.ready = false;
  $('studio').hidden = true; studioWaitText('');
  studioTeardown();
  sx.waiters.splice(0).forEach(r => r());
}

function studioMakeRenderer(THREE){
  const stage = $('studioStage');
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  studio.THREE = THREE; studio.renderer = renderer;
  studio.quality = innerWidth < 600 || renderer.capabilities.maxTextureSize < 8192 ? 'phone' : 'full';
  studioDebug.quality = studio.quality;
  renderer.setPixelRatio(studio.quality === 'phone' ? Math.min(1.25, devicePixelRatio || 1) : Math.min(2, devicePixelRatio || 1));
  stage.prepend(renderer.domElement);
  studioDebug.canvas = renderer.domElement;
  studio.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 3000);
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); studioDebug.ready = false;
    studioWaitText('3D view stopped. It may come back on its own, or go back to the mat and open it again.');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if(!sx.built) return;
    studioWaitText(''); studioDebug.ready = true; studioKick();
  });
  sx.ro = new ResizeObserver(() => { if(studio.open && sx.built) studioResize(); });
  sx.ro.observe(stage);
  studioWireInput(stage);
}

function studioResize(){
  const stage = $('studioStage'), w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  studio.renderer.setSize(w, h); studio.camera.aspect = w / h; studio.camera.updateProjectionMatrix();
  if(studio.post) studio.post.setSize(w, h);
  // turned between upright and wide: the plan puts the mirror and walls elsewhere, so the room is made again
  const L = studio.layout;
  if(studio.room && (w / h < 1) !== (L.aspect < 1)){
    L.aspect = w / h; sx.hand.dispose(); studioDropRoom(); studioMakeRoom();
    sx.hand = studioMakeHandoff(studio.THREE, studio.renderer, studio.scene, studio.room, L, studioBoard());
  }
  studioKick();
}

// build the mat, pieces and room for this board (everything is thrown away again on close)
function studioBuild(THREE, board){
  const renderer = studio.renderer, quality = studio.quality;
  // the table is big enough for the board and its share of mat, and the mat then covers that share of it
  const tableW = Math.max(160, (board.cols * 10 / board.gsts + 2) / HANDOFF_SHARE), tableD = Math.max(90, (board.rows * 10 / board.grows + 2) / HANDOFF_SHARE);
  const layout = studio.layout = {matW: HANDOFF_SHARE * tableW, matD: HANDOFF_SHARE * tableD, tableW, tableD, hoverY: 40, radius: 30, board};
  const scene = studio.scene = new THREE.Scene(); scene.background = new THREE.Color('#14100C');
  studio.frameHooks.length = 0;
  const stage = $('studioStage'); layout.aspect = stage.clientWidth / stage.clientHeight;   // the plan differs for an upright screen
  // pieces come first: the mirror hangs above them and the camera frames them, so both need their size
  studioMakePieces(board);
  studioMakeRoom();
  sx.hand = studioMakeHandoff(THREE, renderer, scene, studio.room, layout, board);
  studioMountHandles(board);
  studio.renderer.domElement.style.touchAction = 'none';
  sx.insideOut = false;
  studioSyncBar(board);
  studioResize();
}

// room, light and the post pass: all that depends on the screen being upright or wide
function studioMakeRoom(){
  const THREE = studio.THREE, renderer = studio.renderer, scene = studio.scene, layout = studio.layout, quality = studio.quality;
  studio.room = buildRoom(THREE, renderer, layout, quality); scene.add(studio.room.group);
  studio.lights = buildLighting(THREE, renderer, scene, studio.room, layout, quality); scene.add(studio.lights.group);
  // TEMPORARY: until lane 3's real lighting lands (its group is empty), a warm hemisphere light so shots aren't black
  if(!studio.lights.group.children.length){ sx.tempLight = new THREE.HemisphereLight(0xFFD7A8, 0x3A2616, 2.2); sx.tempLight.name = 'temp-warm-light'; scene.add(sx.tempLight); }
  studio.lights.setTarget([0, layout.hoverY, 0]);
  studio.post = createPost(THREE, renderer, scene, studio.camera, quality);
  sx.mirrorAtEnd = false;   // a new mirror has not shown the piece yet
  studioDebug.room = {name: studio.room.group.name || 'room', table: studio.room.table};
}
function studioDropRoom(){
  [studio.lights, studio.room].forEach(part => { studio.scene.remove(part.group); part.dispose(); });
  if(sx.tempLight){ studio.scene.remove(sx.tempLight); sx.tempLight = null; }
  studio.post.dispose();
  studio.room = studio.lights = studio.post = null;
}

// (re)make the pieces; the assembly decides where they go, the shared plan how high they float
function studioMakePieces(board){
  const THREE = studio.THREE, layout = studio.layout, old = studio.assembly;
  const rot = old ? [old.group.rotation.x, old.group.rotation.y] : [0, 0];
  if(studio.handles){ studio.handles.dispose(); studio.handles = null; }
  studio.frameHooks.length = 0;
  if(old){ studio.scene.remove(old.group); old.dispose(); }
  const a = studio.assembly = buildAssembly(THREE, board, layout, {seamRound: board.seamRound || {}, knitType: defaultKnitType(board), insideOut: sx.insideOut, quality: studio.quality});
  studio.scene.add(a.group);
  a.group.traverse(o => { if(o.isMesh) o.renderOrder = 102; });   // after the mat, which is drawn over the oak (handoff.js)
  layout.radius = a.radius;
  // the joined shape's own size sets the hover height, mirror and camera
  a.setT(1); const gsz = new THREE.Box3().setFromObject(a.group, true).getSize(new THREE.Vector3());
  layout.garmentW = gsz.x; layout.garmentH = gsz.y;
  layout.hoverY = studioPlan(layout).hoverY;
  a.setHover(layout.hoverY);
  a.group.rotation.x = rot[0]; a.group.rotation.y = rot[1];
  a.setT(studio.t);
  studioDebug.pieces = a.pieces.map(p => ({id: p.id, kind: p.kind}));
}
function studioMountHandles(board){
  studio.handles = mountSeamHandles($('studioHandleLayer'), studio.assembly, studio.camera, board, () => studioKick());
  // handles start hidden and show only once the pieces have joined (t = 1), if the Seam handles toggle is on
  sx.handlesShown = false; studio.handles.setVisible(false); studio.handles.update();
  studio.frameHooks.push(() => studio.handles && studio.handles.update());
  studioKick();
}
function studioBuildPieces(board){
  studioMakePieces(board);
  studio.lights.setTarget([0, studio.layout.hoverY, 0]);
  studioMountHandles(board);
}

function studioTeardown(){
  if(sx.raf){ cancelAnimationFrame(sx.raf); sx.raf = 0; }
  if(studio.handles){ studio.handles.dispose(); studio.handles = null; }
  if(studio.assembly){ studio.assembly.dispose(); studio.assembly = null; }
  if(studio.lights){ studio.lights.dispose(); studio.lights = null; }
  if(studio.post){ studio.post.dispose(); studio.post = null; }
  if(studio.room){ studio.room.dispose(); studio.room = null; }
  if(sx.hand){ sx.hand.dispose(); sx.hand = null; }
  if(sx.tempLight){ sx.tempLight = null; }
  studio.scene = null; studio.frameHooks.length = 0; sx.built = false; sx.pointers.clear();
}

function studioApplyCamera(){
  const c = studio.camera, L = studio.layout;
  const cam = studioCameraAt(studio.t, L, c.aspect, sx.start), z = sx.zoom;
  const pos = cam.pos.map((v, i) => cam.target[i] + (v - cam.target[i]) * z);
  c.position.set(...pos); c.up.set(...cam.up); c.lookAt(...cam.target);
  c.fov = cam.fov;
  // the lens shift moves the view up or down without tilting, so the plan's room above and below eye level is what shows
  const stage = $('studioStage'), w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  if(cam.shift || cam.shiftX) c.setViewOffset(w, h, cam.shiftX * w, cam.shift * h, w, h); else c.clearViewOffset();   // both update the projection
  if(studio.room) studio.room.ceiling.visible = pos[1] < ROOM_CEIL_Y - 10;   // from above, the mat shows through
  studioDebug.camera = {pos, target: cam.target};
}

function studioRenderNow(){
  if(!studio.scene || !studio.renderer) return;
  studio.t = studioDebug.t = studioEase(Math.min(1, Math.max(0, sx.p)));
  studioApplyCamera();
  if(sx.hand) sx.hand.lay(studio.t, sx.start);
  const beam = studio.lights && studio.lights.group.getObjectByName('windowBeam');
  if(beam){   // no light beam lies across the mat until the room has opened up round it
    if(beam.userData.opacity === undefined) beam.userData.opacity = beam.material.opacity;
    beam.material.opacity = beam.userData.opacity * Math.min(1, studio.t / STUDIO_STEP);
  }
  if(studio.assembly) studio.assembly.setT(studio.t);
  $('studioBar').hidden = studio.t < 0.99 || !studioDebug.ready;
  const hWant = studio.t >= 0.999 && $('studioHandles').getAttribute('aria-pressed') === 'true';
  if(studio.handles && hWant !== sx.handlesShown){ sx.handlesShown = hWant; studio.handles.setVisible(hWant); }
  // the mirror shows the piece once it leaves the mat; it limits its own rate, and always redraws when the move ends
  if(studio.room && studio.room.mirror && studio.t >= STUDIO_STEP){
    const end = studio.t >= 0.999 && !sx.mirrorAtEnd; if(end) sx.mirrorAtEnd = true;
    studio.room.mirror.refresh(studio.scene, [0, studio.layout.hoverY, 0], end);
  }
  if(studio.t < 0.999) sx.mirrorAtEnd = false;
  studioDraw();
}

// the one place the screen is drawn: it times the frame (post drops bloom on slow phones) and counts its cost
function studioDraw(){
  const info = studio.renderer.info;
  info.autoReset = false; info.reset();   // count every pass of this frame, not just the last
  const t0 = performance.now();
  studio.post.render();
  studio.post.note(performance.now() - t0);
  studioDebug.cost = {calls: info.render.calls, tris: info.render.triangles};
}

function studioFrame(now){
  sx.raf = 0; if(!studio.open || !sx.built) return;
  const dt = sx.last ? Math.min(STUDIO_MAX_STEP, now - sx.last) : 16; sx.last = now;
  sx.want = false;
  if(sx.moving){
    sx.p += sx.dir * dt / STUDIO_MS;
    if(sx.dir > 0 && sx.p >= 1){ sx.p = 1; sx.moving = false; }
    if(sx.dir < 0 && sx.p <= 0){ sx.p = 0; sx.moving = false; studioRenderNow(); studioFinishClose(); return; }
  }
  let gliding = false;   // a flick keeps turning, easing to a stop (never under reduced motion)
  if(studio.assembly && (Math.abs(sx.vel) > 0.00005 || Math.abs(sx.velX) > 0.00005) && !sx.pointers.size && !studioReduced()){
    studioTurn(sx.vel * dt, sx.velX * dt); sx.vel *= Math.pow(0.992, dt); sx.velX *= Math.pow(0.992, dt); gliding = true;
  }
  studioRenderNow();
  studio.frameHooks.forEach(f => f(dt));
  // the only redraws while nothing is moving: drifting dust, once the move has ended
  if(!studioReduced() && studio.t >= 0.999 && studio.lights.tick && studio.lights.tick(dt)) studioKick();
  sx.fpsAcc += dt; sx.fpsN++; if(sx.fpsAcc > 500){ studioDebug.fps = Math.round(sx.fpsN * 1000 / sx.fpsAcc); sx.fpsAcc = sx.fpsN = 0; }
  if(!sx.raf && (sx.moving || gliding || sx.want)) sx.raf = requestAnimationFrame(studioFrame);
  else if(!sx.raf) sx.last = 0;   // a kick during this frame already queued the next; keep its time step
}

// turn the joined shape about its centre; up and down tilt only a little
function studioTurn(dy, dx){
  const g = studio.assembly && studio.assembly.group; if(!g) return;
  g.rotation.y += dy; g.rotation.x = Math.max(-0.35, Math.min(0.35, g.rotation.x + dx));
}

function studioWireInput(stage){
  const canTurn = () => studio.t >= 0.99 && !!studio.assembly;
  stage.addEventListener('pointerdown', e => {
    stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
    sx.pointers.set(e.pointerId, {x: e.clientX, y: e.clientY}); sx.vel = sx.velX = 0;
    if(sx.pointers.size === 2){ const [a, b] = [...sx.pointers.values()]; sx.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  stage.addEventListener('pointermove', e => {
    const q = sx.pointers.get(e.pointerId); if(!q) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if(sx.pointers.size === 2){
      const [a, b] = [...sx.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if(sx.pinch) sx.zoom = Math.min(1.6, Math.max(0.6, sx.zoom * sx.pinch / d));
      sx.pinch = d; studioKick(); return;
    }
    if(!canTurn()) return;
    studioTurn(dx * 0.008, dy * 0.004); sx.vel = dx * 0.008 / 16; sx.velX = 0; studioKick();
  });
  const up = e => { sx.pointers.delete(e.pointerId); sx.pinch = 0; if(!sx.pointers.size && Math.abs(sx.vel) > 0.0003) studioKick(); else sx.vel = 0; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => {
    e.preventDefault(); sx.zoom = Math.min(1.6, Math.max(0.6, sx.zoom * Math.exp(e.deltaY * 0.001))); studioKick();
  }, {passive: false});
  stage.addEventListener('keydown', e => {
    const k = {ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1]}[e.key];
    if(!k || !canTurn()) return;
    e.preventDefault(); studioTurn(k[0], k[1]); studioKick();
  });
}

// ----- controls -----
function studioSyncBar(board){
  const dbl = defaultKnitType(board) === 'double';
  [['studioDouble', dbl], ['studioSingle', !dbl]].forEach(([id, on]) => { $(id).setAttribute('aria-pressed', on); $(id).classList.toggle('on', on); });
  const a = studio.assembly, joined = (a && a.seamKeys.length > 0) || board.pieces.some(r => r.round);
  $('studioFlip').textContent = joined ? 'Turn inside out' : 'Flip over';
}
function studioSetKnit(type){
  const board = studioBoard(); if(!board || !studio.assembly || defaultKnitType(board) === type && board.knitType) return;
  board.knitType = type; touch();
  studioBuildPieces(board); studioSyncBar(board);
}
$('view3dBtn').onclick = () => openStudio();   // looked up at click time so tests can swap openStudio for a spy
$('studioBack').onclick = () => closeStudio();
$('studioFlip').onclick = () => { if(!studio.assembly) return; sx.insideOut = !sx.insideOut; studio.assembly.setInsideOut(sx.insideOut); studioKick(); };
$('studioSingle').onclick = () => studioSetKnit('single');
$('studioDouble').onclick = () => studioSetKnit('double');
$('studioHandles').onclick = () => {
  const on = $('studioHandles').getAttribute('aria-pressed') !== 'true';
  $('studioHandles').setAttribute('aria-pressed', on); $('studioHandles').classList.toggle('on', on);
  studioKick();   // the next frame shows or hides them (studioRenderNow)
};
document.addEventListener('keydown', e => { if(e.key === 'Escape' && studio.open){ e.preventDefault(); closeStudio(); } });
