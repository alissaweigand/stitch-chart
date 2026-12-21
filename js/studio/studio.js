/* ---------- the studio: a full-screen 3D room the pieces lift into ---------- */
// Lane 1 (docs/2026-12-21-studio-3d-plan.md, Task 1). Scaffold stub: the agreed globals, nothing drawn yet.
const studio = window.studio = {open: false, quality: 'full', THREE: null, renderer: null, scene: null, camera: null,
  layout: null, room: null, lights: null, assembly: null, handles: null, t: 0, frameHooks: [], requestRender(){}};
// the test window every lane fills in
const studioDebug = window.studioDebug = {ready: false, t: 0, camera: null, quality: 'full', room: null, lights: [],
  pieces: [], seamGap: {}, handles: {}, mirrorRefreshes: 0, fps: 0};
async function openStudio(){}
async function closeStudio(){}
$('view3dBtn').onclick = () => openStudio();
