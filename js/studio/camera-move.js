/* ---------- the camera path from above the mat to eye level ---------- */
// Pure: t 0..1, layout, aspect -> where the camera is. The step back is t 0..0.35; after that the camera
// holds still at eye level while the pieces lift and join.
// `start` (studioStartPose) makes t = 0 the picture the design screen was showing: looking straight down from the
// height where 1 cm is as big as it was on the chart, with the board's centre in the same place.
const STUDIO_STEP = 0.35;
function studioCameraAt(t, layout, aspect, start){
  const fov0 = 30, rad = d => d * Math.PI / 180, tan0 = Math.tan(rad(fov0 / 2));
  // start: straight down, the whole mat in frame, and never nearer than 3.1 mat depths (a calm, flat view)
  const d0 = start ? start.screen.h / 2 / tan0 / start.pxPerCm + HANDOFF_PIECE_Y
    : Math.max(1.1 * Math.max(layout.matD / 2 / tan0, layout.matW / 2 / (tan0 * aspect)), 3.1 * layout.matD);
  // where the board's centre was on screen, as a share of the picture away from its middle
  const x0 = start ? 0.5 - start.boardCentre.x / start.screen.w : 0, y0 = start ? 0.5 - start.boardCentre.y / start.screen.h : 0;
  // end: level at eye height, where the shared plan says the whole mirror and the floating piece both fit
  const c = studioPlan({...layout, aspect}).camera;
  const fov1 = 2 * Math.atan(1.02 * (c.top + c.bot) / 2) * 180 / Math.PI;   // a little air, so the frame's crest never touches the edge
  // a lens shift, not a tilt, fits the mirror above and the table below, and the room's upright lines stay upright
  const shift1 = (c.bot - c.top) / (2 * (c.top + c.bot));
  const k = Math.min(1, Math.max(0, t / STUDIO_STEP)), u = k * k * (3 - 2 * k);
  const phi = (Math.PI / 2) * (1 - u), cs = Math.abs(Math.cos(phi)) < 1e-9 ? 0 : Math.cos(phi);   // elevation above the target: 90 degrees (down) to 0 (level); cs avoids 6e-17 at straight down
  const d = d0 + (c.dist - d0) * u, ty = c.eye * u;
  return {
    pos: [0, ty + d * Math.sin(phi), d * cs],
    target: [0, ty, 0],
    up: [0, cs, -Math.sin(phi)],   // -z at the top so straight down matches the 2D screen
    fov: fov0 + (fov1 - fov0) * u,
    shift: y0 + (shift1 - y0) * u, // share of the screen's height the picture's centre moves (see studioApplyCamera)
    shiftX: x0 * (1 - u),          // and of its width
  };
}
