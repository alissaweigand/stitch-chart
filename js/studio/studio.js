/* ---------- the studio: a full-screen 3D room the pieces lift into ---------- */
// Lane 1 (docs/2026-12-21-studio-3d-plan.md, Task 1): shell, mat on the table, the camera move, controls.
// World in cm, y up, origin at the centre of the table top. t runs 0..1 over STUDIO_MS, eased.
// The room is built by warm.js, usually before 3D is pressed, and kept; this file shows it, moves it and hides it.
const STUDIO_MS = 2500, STUDIO_FADE_MS = 150, STUDIO_STAND_MS = 600;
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
  insideOut: false, stand: 0, standP: 0, standAim: 0, standTurn: null, pointers: new Map(), pinch: 0, waiters: [], hand: null, start: null,
  waiting: false, lost: false, handlesChoice: null, from: null, timer: 0, tempLight: null, fpsAcc: 0, fpsN: 0, handlesShown: false};
// a phone held either way: its short side is narrow
const studioSmallScreen = () => Math.min(innerWidth, innerHeight) < 600;
const studioReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const studioBoard = () => cur && (cur.board || cur);
const studioEase = p => 0.5 - 0.5 * Math.cos(Math.PI * p);

function studioKick(){ sx.want = true; if(!sx.raf) sx.raf = requestAnimationFrame(studioFrame); }

function studioWaitText(msg){ const w = $('studioWait'); w.textContent = msg; w.hidden = !msg; }

// 3D pressed before the room is ready: the design screen stays and only the button says it is busy
function studioBusy(on){
  sx.waiting = on;
  on ? $('view3dBtn').setAttribute('aria-busy', 'true') : $('view3dBtn').removeAttribute('aria-busy');
}
function studioCancelOpen(){ if(sx.waiting){ sx.n++; studioBusy(false); } }

async function openStudio(){
  if(studio.open){   // already open, or closing: opening again just turns round, never builds a second one
    if(sx.dir < 0) studioReturn();
    return;
  }
  if(sx.waiting) return;
  const board = studioBoard();
  if(!board) return;
  if(!board.pieces || !board.pieces.length){ toast('Add a piece to see it in 3D.'); return; }
  const my = ++sx.n;
  closeDrawer(); $('library').classList.remove('open');   // nothing left floating over the mat
  if(!studioWarmReady()){
    studioBusy(true);
    let ok = false;
    try { ok = await studioWarm(true); }
    catch(e){
      console.error(e);
      if(my !== sx.n) return;
      studioWarmDrop();
      toast(e.load ? "Couldn't load the 3D view. Check your connection and try again." : "This device can't show 3D. The chart still works as usual.");
      return;
    }
    if(my !== sx.n) return;
    if(!ok){ studioBusy(false); return; }
  }
  // the 3D picture starts as the whole mat: zoomed in or scrolled, the chart glides there first (knitting is left alone)
  if(!knit){
    sx.view = sx.view || studioView();   // hers, to give back
    studioBusy(true);
    await studioGlide(studioFittedView(), () => my === sx.n);
    if(my !== sx.n){ studioViewBack(); return; }
    studioBusy(false);
  }
  studioShow();
}

/* ---------- her zoom and scroll, put aside while 3D is open ---------- */
const STUDIO_GLIDE_MS = 300;
// the chart's view: its zoom, and where on the screen the middle of the board is
function studioView(){
  const w = $('cvWrap').getBoundingClientRect(), m = M();
  return {id: cur.id, zoom: cur.zoom, x: w.left + m.l + cur.cols * cellW(cur) / 2, y: w.top + m.t + cur.rows * cellH(cur) / 2,
    pos: viewPos()};
}
// the view fitBoard would give, without leaving it on screen
function studioFittedView(){
  const was = studioView();
  cur.zoom = matFit().zoom; draw(); centreBoard();
  const v = studioView();
  studioSetView(was);
  return v;
}
function studioSetView(v){
  cur.zoom = v.zoom; syncControls(); draw(); placeView(v.pos.x, v.pos.y); draw();
}
// from here to there in 0.3 s (at once under reduced motion); stops where it is when `still` turns false
function studioGlide(to, still){
  const from = studioView();
  const same = Math.abs(from.zoom - to.zoom) < 0.05 && Math.abs(from.x - to.x) < 2 && Math.abs(from.y - to.y) < 2;
  const done = () => { studioSetView(to); return true; };
  if(same) return Promise.resolve(true);
  if(studioReduced()) return Promise.resolve(done());
  return new Promise(resolve => {
    const t0 = performance.now();
    sx.gliding = (sx.gliding || 0) + 1;
    const res = arrived => { sx.gliding--; resolve(arrived); };
    requestAnimationFrame(function step(now){
      if(!still() || !cur || cur.id !== from.id) return res(false);
      const k = Math.min(1, (now - t0) / STUDIO_GLIDE_MS), e = studioEase(Math.max(0, k));
      if(k >= 1) return res(done());
      cur.zoom = from.zoom * Math.pow(to.zoom / from.zoom, e); draw();
      const at = studioView();   // then moved so the board's middle is where this step wants it
      placeView(at.pos.x + at.x - (from.x + (to.x - from.x) * e), at.pos.y + at.y - (from.y + (to.y - from.y) * e)); draw();
      requestAnimationFrame(step);
    });
  });
}
// the chart takes no press while it moves under the pointer: the stroke would smear
$('stage').addEventListener('pointerdown', ev => { if(sx.gliding){ ev.preventDefault(); ev.stopPropagation(); } }, true);
// back to the view she had before 3D, if the same chart is still there
async function studioViewBack(){
  const v = sx.view, my = sx.n;
  if(!v) return;
  if(!cur || cur.id !== v.id || knit){ sx.view = null; return; }
  const moved = Math.abs(cur.zoom - v.zoom) > 0.05;
  if(!(await studioGlide(v, () => my === sx.n && !knit))) return;
  if(sx.view !== v) return;
  sx.view = null;
  if(moved) save();   // in case the fitted zoom was saved while 3D was open
}

// the room as it was on screen, faded in over the design screen, and then the move
function studioShow(){
  const el = $('studio'), still = studioReduced();
  studio.open = true; sx.dir = 1; sx.zoom = 1; sx.vel = sx.velX = 0; sx.mirrorAtEnd = false;
  sx.p = still ? 1 : 0; studio.t = studioDebug.t = sx.p;   // under reduced motion: no travelling, only the fade
  studioStandReset();   // a folded piece always comes in lying down
  // knitting, there is no mat on screen to start from: the move starts from above the table instead
  sx.start = knit ? null : studioStartPose();
  // where the board really is now: the mat and table follow it (the room may have been built from a sum)
  if(sx.start){
    const r = $('studioStage').getBoundingClientRect();
    studioPlaceTable(studio.layout, matFit({x: sx.start.boardCentre.x + r.left, y: sx.start.boardCentre.y + r.top}));
  }
  document.body.classList.add('to-studio');
  el.style.opacity = '0'; el.hidden = false;
  studioWaitText('');
  studioSyncBar(studioBoard());
  // on an upright phone the handles crowd the sweater, so they start put away; once she presses the button, her choice holds
  studioSetHandles(sx.handlesChoice ?? !(innerWidth < 600 && innerHeight > innerWidth));
  studioResize();
  studio.assembly.setFlat(studioFlatPiece);
  studioRenderNow();
  studioDebug.ready = true;
  void el.offsetWidth; el.style.opacity = '1';
  $('studioStage').focus({preventScroll: true});
  if(!still) sx.timer = setTimeout(studioMove, STUDIO_FADE_MS);
}
function studioReturn(){
  clearTimeout(sx.timer); sx.dir = 1;
  $('studio').style.opacity = '1'; document.body.classList.add('to-studio');
  studioMove();
}

function studioMove(){ sx.moving = true; sx.last = 0; studioKick(); }

function closeStudio(){
  const done = new Promise(res => sx.waiters.push(res));
  studioCancelOpen();
  if(!studio.open){ sx.waiters.splice(0).forEach(r => r()); return done; }
  if(sx.dir < 0) return done;
  clearTimeout(sx.timer);
  sx.dir = -1; sx.vel = sx.velX = 0;
  if(sx.lost){ studioGone(); return done; }
  // the chart goes back to the fitted view out of sight, so the move ends on the table's own picture of it
  if(cur && sx.view){ cur.zoom = matFit().zoom; syncControls(); draw(); centreBoard(); }
  sx.start = knit ? null : studioStartPose();   // measured again: the window may have changed since
  // and drawn again: the pieces may have been remade. Not if sync has deleted the project: there is no chart to draw.
  if(cur) studio.assembly.setFlat(studioFlatPiece);
  const g = studio.assembly.group, turn = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));   // the short way back
  sx.from = {p: sx.p || 1, zoom: sx.zoom, x: g.rotation.x, y: turn(g.rotation.y)};
  if(studioReduced() || sx.p <= 0) studioFadeOut(); else studioMove();
  return done;
}
// zoom, turn and flip ease back to nothing as the move runs backwards (k: 1 where it was closed, 0 back on the mat)
function studioUnwind(k){
  const f = sx.from, a = studio.assembly;
  sx.zoom = 1 + (f.zoom - 1) * k; a.group.rotation.set(f.x * k, f.y * k, 0);
  if(sx.insideOut && k < 0.5){ sx.insideOut = false; a.setInsideOut(false); }
}
function studioFadeOut(){
  sx.moving = false; $('studio').style.opacity = '0';
  sx.timer = setTimeout(studioGone, STUDIO_FADE_MS);
}
// the design screen is back; the room stays, shrunk to one pixel
function studioGone(){
  sx.moving = false; studio.open = false; studioDebug.ready = false;
  studioStandReset();
  $('studio').hidden = true; document.body.classList.remove('to-studio'); studioWaitText('');
  if(sx.raf){ cancelAnimationFrame(sx.raf); sx.raf = 0; }
  if(sx.lost){ studioWarmDrop(); studioDiscardRenderer(); }
  else {
    if(studioReduced()){ studioUnwind(0); sx.p = studio.t = studioDebug.t = 0; studio.assembly.setT(0); }
    sx.handlesShown = false; studio.handles.setVisible(false);
    studio.renderer.setSize(1, 1, false); studio.post.setSize(1, 1);
  }
  sx.pointers.clear();
  sx.waiters.splice(0).forEach(r => r());
  studioViewBack();
}

function studioMakeRenderer(THREE){
  const stage = $('studioStage');
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  studio.THREE = THREE; studio.renderer = renderer; sx.lost = false;
  studio.quality = studioSmallScreen() || renderer.capabilities.maxTextureSize < 8192 ? 'phone' : 'full';
  studioDebug.quality = studio.quality;
  renderer.setPixelRatio(studio.quality === 'phone' ? Math.min(1.25, devicePixelRatio || 1) : Math.min(2, devicePixelRatio || 1));
  renderer.setSize(1, 1, false);
  stage.prepend(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  studioDebug.canvas = renderer.domElement;
  studio.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 3000);
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if(studio.renderer !== renderer) return;
    sx.lost = true; studioDebug.ready = false;
    if(studio.open) studioWaitText('3D view stopped. It may come back on its own, or go back to the mat and open it again.');
    else { studioWarmDrop(); studioDiscardRenderer(); }
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if(studio.renderer !== renderer || !studio.open) return;
    sx.lost = false; studioWaitText(''); studioDebug.ready = true; studioKick();
  });
}
// only after a lost graphics context: otherwise the one renderer is used for every open
function studioDiscardRenderer(){
  const r = studio.renderer; if(!r) return;
  studio.renderer = studio.camera = null; sx.lost = false;
  r.domElement.remove(); r.dispose(); r.forceContextLoss();
}

// The room for this board, as short steps (warm.js runs them with a breath between). What is already there is kept:
// the room is only made again when something studioPlan reads has changed.
function studioBuildSteps(THREE, board){
  const quality = () => studio.quality;
  let remake = false;
  return [
    () => { if(!studio.renderer) studioMakeRenderer(THREE); },
    () => {
      const fit = matFit();   // the design screen's mat and wood, in cm: the table is that size from start to end
      if(!studio.scene){
        studio.scene = new THREE.Scene(); studio.scene.background = new THREE.Color('#14100C');
        studio.layout = {hoverY: 40, radius: 30};
      }
      const stage = $('studioStage'), layout = studio.layout;
      studioPlaceTable(layout, fit);
      Object.assign(layout, {board,
        aspect: stage.clientWidth / stage.clientHeight});   // the plan differs for an upright screen
      sx.insideOut = false; studio.t = studioDebug.t = 0; sx.p = 0;
      // pieces come first: the mirror hangs above them and the camera frames them, so both need their size
      studioMakePieces(board);
    },
    () => {
      const L = studio.layout, key = [L.aspect < 1, L.tableW, L.tableD, Math.round(L.garmentW), Math.round(L.garmentH)].join();
      remake = !studio.room || key !== warm.planKey; warm.planKey = key;
      if(remake && studio.room) studioDropRoom();
      if(remake) studioMakeRoom(); else studio.lights.setTarget(studioLook(L));
    },
    () => {
      if(sx.hand) sx.hand.dispose();
      sx.hand = studioMakeHandoff(THREE, studio.renderer, studio.scene, studio.room, studio.lights, studio.layout, board);
      studioMountHandles(board);
    },
  ];
}
// the end view, drawn once at one pixel so that nothing is left to prepare when the room is first shown
function studioDrawAhead(){
  studio.renderer.setSize(1, 1, false); studio.post.setSize(1, 1);
  studio.t = 1; studio.assembly.setT(1); studioApplyCamera(); sx.hand.lay(1, null);
  studio.post.render();
  studio.t = 0; studio.assembly.setT(0);
}

function studioResize(){
  const stage = $('studioStage'), w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  studio.renderer.setSize(w, h); studio.camera.aspect = w / h; studio.camera.updateProjectionMatrix();
  if(studio.post) studio.post.setSize(w, h);
  // turned between upright and wide: the plan puts the mirror and walls elsewhere, so the room is made again
  const L = studio.layout;
  // a resized window shows another amount of table: it is made again to match, as is the room turned upright or wide
  if(studio.room && studioBoard()){
    const turned = (w / h < 1) !== (L.aspect < 1), f = matFit();
    if(turned || Math.abs(f.table.w - L.tableW) > 1 || Math.abs(f.table.d - L.tableD) > 1){
      L.aspect = w / h; studioPlaceTable(L, f); sx.hand.dispose(); studioDropRoom(); studioMakeRoom(); warm.planKey = '';
      sx.hand = studioMakeHandoff(studio.THREE, studio.renderer, studio.scene, studio.room, studio.lights, L, studioBoard());
    }
  }
  studioKick();
}

// room, light and the post pass: all that depends on the screen being upright or wide
function studioMakeRoom(){
  const THREE = studio.THREE, renderer = studio.renderer, scene = studio.scene, layout = studio.layout, quality = studio.quality;
  studio.room = buildRoom(THREE, renderer, layout, quality); scene.add(studio.room.group);
  studio.lights = buildLighting(THREE, renderer, scene, studio.room, layout, quality); scene.add(studio.lights.group);
  // TEMPORARY: until lane 3's real lighting lands (its group is empty), a warm hemisphere light so shots aren't black
  if(!studio.lights.group.children.length){ sx.tempLight = new THREE.HemisphereLight(0xFFD7A8, 0x3A2616, 2.2); sx.tempLight.name = 'temp-warm-light'; scene.add(sx.tempLight); }
  studio.lights.setTarget(studioLook(layout));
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
// what the light and the mirror look at: the floating piece, or the one lying on the table (or in between)
const studioLook = L => [0, L.lying ? L.lying.h / 2 + (L.hoverY - L.lying.h / 2) * sx.stand : L.hoverY, 0];

/* ---------- "Stand up" / "Lay flat", for a folded scarf or blanket ---------- */
// p: 0 lying .. 1 standing, as every flat piece floats
function studioStand(p){
  sx.standP = p; sx.stand = studioDebug.stand = studioEase(p);
  const a = studio.assembly; if(!a || !a.lying) return;
  a.setStand(sx.stand);
  const t = sx.standTurn;   // however she had turned it, it comes round to face the front on the way
  if(t && sx.standAim !== t.from){
    const left = 1 - studioEase(Math.min(1, Math.abs(p - t.from) / Math.abs(sx.standAim - t.from)));
    a.group.rotation.set(t.x * left, t.y * left, 0);
  }
  if(studio.lights) studio.lights.setTarget(studioLook(studio.layout));
  if(p === sx.standAim) sx.mirrorAtEnd = false;   // one last fresh picture in the mirror
}
function studioStandReset(){
  sx.standTurn = null; sx.standAim = 0; studioStand(0); studioStandLabel();
}
function studioStandLabel(){ $('studioStand').textContent = sx.standAim ? 'Lay flat' : 'Stand up'; }
function studioToggleStand(){
  const a = studio.assembly; if(!a || !a.lying) return;
  const turn = r => r - 2 * Math.PI * Math.round(r / (2 * Math.PI));
  sx.standTurn = {from: sx.standP, x: a.group.rotation.x, y: turn(a.group.rotation.y)};
  sx.standAim = sx.standAim ? 0 : 1; sx.vel = sx.velX = 0;
  studioStandLabel();
  if(studioReduced()) studioStand(sx.standAim);
  studioKick();
}
function studioMakePieces(board){
  const THREE = studio.THREE, layout = studio.layout, old = studio.assembly;
  const rot = old ? [old.group.rotation.x, old.group.rotation.y] : [0, 0];
  if(studio.handles){ studio.handles.dispose(); studio.handles = null; }
  studio.frameHooks.length = 0;
  if(old){ studio.scene.remove(old.group); old.dispose(); }
  const a = studio.assembly = buildAssembly(THREE, board, layout, {seamRound: board.seamRound || {}, knitType: defaultKnitType(board), insideOut: sx.insideOut, quality: studio.quality});
  studio.scene.add(a.group);
  a.group.traverse(o => { if(o.isMesh) o.renderOrder = 102; });   // after the mat, which is drawn over the mahogany (handoff.js)
  layout.radius = a.radius;
  // the joined shape's own size sets the hover height, mirror and camera
  layout.lying = a.lying;
  a.setStand(sx.stand);
  a.setT(1); let gsz = new THREE.Box3().setFromObject(a.group, true).getSize(new THREE.Vector3());
  // a folded piece plans the room as if it were standing, so standing it up needs nothing rebuilt
  if(a.lying) gsz = {x: a.lying.upright.w, y: a.lying.upright.h};
  layout.garmentW = gsz.x; layout.garmentH = gsz.y;
  layout.hoverY = studioPlan(layout).hoverY;
  a.setHover(layout.hoverY);
  a.group.rotation.x = a.lying && sx.stand < 1 ? 0 : rot[0]; a.group.rotation.y = rot[1];
  a.setT(studio.t);
  studioDebug.pieces = a.pieces.map(p => ({id: p.id, kind: p.kind}));
  studioDebug.pose = a.lying ? a.lying.kind : null;
}
function studioMountHandles(board){
  // a roundness change is already in the pieces, so the kept room still matches the board
  studio.handles = mountSeamHandles($('studioHandleLayer'), studio.assembly, studio.camera, board, () => {
    // sync may have swapped the project while 3D is open: then this room is of the old one, and the next 3D rebuilds
    warm.sig = board === studioBoard() ? studioSig() : '';
    studioKick();
  });
  // handles start hidden and show only once the pieces have joined (t = 1), if the Seam handles toggle is on
  sx.handlesShown = false; studio.handles.setVisible(false); studio.handles.update();
  studio.frameHooks.push(() => studio.handles && studio.handles.update());
  studioKick();
}
function studioBuildPieces(board){
  studioMakePieces(board);
  studio.lights.setTarget(studioLook(studio.layout));
  studioMountHandles(board);
  warm.sig = studioSig();
}

// throw the room away (the renderer stays). If its shaders are still compiling, the pieces of it are freed after.
function studioTeardown(){
  if(sx.raf){ cancelAnimationFrame(sx.raf); sx.raf = 0; }
  if(studio.handles){ studio.handles.dispose(); studio.handles = null; }
  const parts = [sx.hand, studio.assembly, studio.lights, studio.post, studio.room];
  sx.hand = studio.assembly = studio.lights = studio.post = studio.room = studio.scene = sx.tempLight = null;
  studio.frameHooks.length = 0; sx.built = false; sx.pointers.clear();
  const free = () => { parts.forEach(p => p && p.dispose()); dropStudioTextures(); };
  warm.compiling ? warm.compiling.then(free, free) : free();
}

function studioApplyCamera(){
  const c = studio.camera, L = studio.layout;
  let cam = studioCameraAt(studio.t, L, c.aspect, sx.start);
  if(L.lying && sx.stand) cam = studioMixCamera(cam, studioCameraAt(studio.t, {...L, lying: null}, c.aspect, sx.start), sx.stand);
  const z = sx.zoom;
  const pos = cam.pos.map((v, i) => cam.target[i] + (v - cam.target[i]) * z);
  c.position.set(...pos); c.up.set(...cam.up); c.lookAt(...cam.target);
  c.fov = cam.fov;
  // the lens shift moves the view up or down without tilting, so the plan's room above and below eye level is what shows
  const stage = $('studioStage'), w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  if(cam.shift || cam.shiftX) c.setViewOffset(w, h, cam.shiftX * w, cam.shift * h, w, h); else c.clearViewOffset();   // both update the projection
  if(studio.room) studio.room.ceiling.visible = studio.t > 0 && pos[1] < ROOM_CEIL_Y - 10;   // from above, the mat shows through
  studioDebug.camera = {pos, target: cam.target};
}

function studioRenderNow(){
  if(!studio.scene || !studio.renderer) return;
  studio.t = studioDebug.t = studioEase(Math.min(1, Math.max(0, sx.p)));
  studioApplyCamera();
  if(sx.hand) sx.hand.lay(studio.t, sx.start);
  if(studio.assembly) studio.assembly.setT(studio.t);
  $('studioBar').hidden = studio.t < 0.99 || !studioDebug.ready;
  const hWant = studio.t >= 0.999 && $('studioHandles').getAttribute('aria-pressed') === 'true';
  if(studio.handles && hWant !== sx.handlesShown){ sx.handlesShown = hWant; studio.handles.setVisible(hWant); }
  // the mirror shows the piece once it leaves the mat; it limits its own rate, and always redraws when the move ends
  if(studio.room && studio.room.mirror && studio.t >= STUDIO_STEP){
    const end = studio.t >= 0.999 && !sx.mirrorAtEnd; if(end) sx.mirrorAtEnd = true;
    studio.room.mirror.refresh(studio.scene, studioLook(studio.layout), end);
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
  sx.raf = 0; if(!studio.open || !sx.built || sx.lost) return;
  const dt = sx.last ? Math.min(STUDIO_MAX_STEP, now - sx.last) : 16; sx.last = now;
  sx.want = false;
  if(sx.standP !== sx.standAim){
    const step = dt / STUDIO_STAND_MS;
    studioStand(sx.standAim ? Math.min(1, sx.standP + step) : Math.max(0, sx.standP - step));
    sx.want = true;
  }
  if(sx.moving){
    sx.p += sx.dir * dt / STUDIO_MS;
    if(sx.dir > 0 && sx.p >= 1){ sx.p = 1; sx.moving = false; }
    if(sx.dir < 0){
      sx.p = Math.max(0, sx.p); studioUnwind(sx.p / sx.from.p);
      if(!sx.p){ studioRenderNow(); studioFadeOut(); return; }
    }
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
  g.rotation.y += dy;
  // a piece lying on the table only turns round: tipping it would push it through the wood
  if(!studio.assembly.lying || sx.stand === 1) g.rotation.x = Math.max(-0.35, Math.min(0.35, g.rotation.x + dx));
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
  $('studioStand').hidden = !(a && a.lying); studioStandLabel();
}
function studioSetKnit(type){
  const board = studioBoard(); if(!board || !studio.assembly || defaultKnitType(board) === type && board.knitType) return;
  board.knitType = type; touch();
  studioBuildPieces(board); studioSyncBar(board);
}
$('view3dBtn').onclick = () => openStudio();   // looked up at click time so tests can swap openStudio for a spy
$('studioBack').onclick = () => closeStudio();
$('studioFlip').onclick = () => { if(!studio.assembly) return; sx.insideOut = !sx.insideOut; studio.assembly.setInsideOut(sx.insideOut); studioKick(); };
$('studioStand').onclick = studioToggleStand;
$('studioSingle').onclick = () => studioSetKnit('single');
$('studioDouble').onclick = () => studioSetKnit('double');
function studioSetHandles(on){ $('studioHandles').setAttribute('aria-pressed', on); $('studioHandles').classList.toggle('on', on); }
$('studioHandles').onclick = () => {
  sx.handlesChoice = $('studioHandles').getAttribute('aria-pressed') !== 'true';
  studioSetHandles(sx.handlesChoice);
  studioKick();   // the next frame shows or hides them (studioRenderNow)
};
document.addEventListener('keydown', e => { if(e.key === 'Escape' && (studio.open || sx.waiting)){ e.preventDefault(); closeStudio(); } });
studioWireInput($('studioStage'));
new ResizeObserver(() => { if(studio.open && sx.built) studioResize(); }).observe($('studioStage'));
