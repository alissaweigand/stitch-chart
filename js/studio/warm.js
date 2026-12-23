/* ---------- the room, built ahead of time and kept ---------- */
// When a board is open and the page is idle, the whole room is built behind the design screen (hidden, its renderer
// 1 x 1, drawing no frames), in short steps so painting stays smooth. Pressing 3D then has nothing to wait for.
// studioWarm() brings it up to date with the board, studioWarmDrop() throws it away. localStorage
// 'stitchchart:warm' = 'off' (and data saver) stop the building ahead; 3D then builds it when pressed.
const WARM_IDLE_MS = 800, WARM_EDIT_MS = 1500;
const warm = {run: null, n: 0, timer: 0, urgent: false, sig: '', planKey: '', compiling: null};

// everything on the board the room is made from: if this is unchanged, so is the room
function studioSig(){
  const b = studioBoard(), s = $('studioStage'), f = matFit();
  // the table's size, the mat and the ruler's numbers come from the screen: a resized window is another room
  const table = f && [f.zoom, ...Object.values(f.table), ...Object.values(f.matCm)].map(v => Math.round(v * 2));
  return JSON.stringify([table, cur.id, b.cols, b.rows, b.gsts, b.grows, b.knitType, b.seamRound, b.seams, b.pieces, b.palette, b.yarns,
    view.contrast, s.clientWidth < s.clientHeight]) + b.cells.join();
}
const studioWarmReady = () => sx.built && !sx.lost && !!cur && warm.sig === studioSig();

const warmAllowed = () => localStorage.getItem('stitchchart:warm') !== 'off' && !(navigator.connection && navigator.connection.saveData)
  && navigator.onLine && !!cur && $('home').hidden && !document.hidden;

// urgent: 3D has been pressed, so don't wait for idle moments and don't stop until it matches the board
function studioWarm(urgent){
  if(urgent) warm.urgent = true;
  if(warm.run) return warm.run;
  const n = warm.n;
  const run = warm.run = (async () => {
    do {
      const board = !studio.open && studioBoard();
      if(!board || !board.pieces || !board.pieces.length) return false;
      if(studioWarmReady()) return true;
      if(!(await warmBuild(board, n))) return false;
    } while(warm.urgent);
    if(!studioWarmReady()) studioWarmLater(WARM_EDIT_MS);   // edited while it was being built
    return studioWarmReady();
  })().finally(() => { if(warm.run === run){ warm.run = null; warm.urgent = false; } });
  return run;
}

// a breath between steps: an idle moment in the background, only a turn of the event loop once 3D is waiting
const warmBreath = () => new Promise(r => !warm.urgent && window.requestIdleCallback ? requestIdleCallback(r, {timeout: 200}) : setTimeout(r, warm.urgent ? 0 : 30));
// a step can take long enough to make a stroke or a drag stutter, so nothing is built while a pointer holds one
async function warmPause(){
  await warmBreath();
  while(!warm.urgent && (painting || pieceDrag || selDrag)) await new Promise(r => setTimeout(r, 100));
}

async function warmBuild(board, n){
  const t0 = performance.now(), sig = studioSig(), blocks = [];
  const THREE = await loadThree().catch(e => { e.load = true; throw e; });
  const step = async f => {
    await warmPause();
    if(n !== warm.n) return false;
    const t = performance.now(); f(); blocks.push(Math.round(performance.now() - t));
    return true;
  };
  sx.built = false;
  const [makeRenderer, ...steps] = studioBuildSteps(THREE, board);
  if(!(await step(makeRenderer))) return false;   // first: the renderer decides the quality, which sizes the pictures
  await loadStudioTextures(THREE, studio.quality);   // the building steps don't wait, and an unloaded picture draws blank
  if(n !== warm.n) return false;
  for(const f of steps) if(!(await step(f))) return false;
  // shaders, compiled ahead for the off-screen picture post.js draws into (they differ from the screen's)
  await warmPause(); if(n !== warm.n) return false;
  const rt = new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType}), renderer = studio.renderer;
  renderer.setRenderTarget(rt);
  const compiling = warm.compiling = renderer.compileAsync(studio.scene, studio.camera);
  renderer.setRenderTarget(null);
  try { await compiling; } finally { if(warm.compiling === compiling) warm.compiling = null; rt.dispose(); }
  // one drawing of the end view, and one of the mirror, so textures and shadows are on the graphics card
  if(!(await step(() => studioDrawAhead()))) return false;
  if(!(await step(() => studio.room.mirror && studio.room.mirror.refresh(studio.scene, [0, studio.layout.hoverY, 0], true)))) return false;
  sx.built = true; warm.sig = sig;
  studioDebug.warmMs = Math.round(performance.now() - t0); studioDebug.warmBlocks = blocks;
  return true;
}

function studioWarmLater(ms){
  clearTimeout(warm.timer);
  if(!warmAllowed()) return;
  warm.timer = setTimeout(() => {
    const go = () => { if(warmAllowed() && !studio.open) studioWarm().catch(e => console.warn('3D could not be built ahead', e)); };
    window.requestIdleCallback ? requestIdleCallback(go, {timeout: 1000}) : go();
  }, ms);
}

function studioWarmDrop(){
  if(studio.open) return;
  warm.n++; warm.run = null; warm.urgent = false; warm.sig = warm.planKey = ''; clearTimeout(warm.timer);
  studioCancelOpen();
  studioTeardown();
}

Object.defineProperty(studioDebug, 'warm', {get: studioWarmReady});
patternHooks.push(p => { studioWarmDrop(); if(p) studioWarmLater(WARM_IDLE_MS); });
touchHooks.push(() => studioWarmLater(WARM_EDIT_MS));
new MutationObserver(() => $('home').hidden ? studioWarmLater(WARM_IDLE_MS) : studioWarmDrop()).observe($('home'), {attributes: true, attributeFilter: ['hidden']});
window.addEventListener('resize', () => studioWarmLater(WARM_EDIT_MS));
document.addEventListener('visibilitychange', () => {   // a phone gets its memory back while the app is away
  if(!document.hidden) studioWarmLater(WARM_IDLE_MS);
  else if(studioSmallScreen()) studioWarmDrop();
});
