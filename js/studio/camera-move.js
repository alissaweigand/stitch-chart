/* ---------- the camera path from above the mat to eye level ---------- */
// Pure: t 0..1, layout, aspect -> where the camera is. The step back is t 0..0.35; after that the camera
// holds still at eye level while the pieces lift and join.
// `start` (studioStartPose) makes t = 0 the picture the design screen was showing: looking straight down from the
// height where 1 cm is as big as it was on the chart, with the board's centre in the same place.
const STUDIO_STEP = 0.35;
// A piece lying on the table is seen from above at an angle, close enough that it fills the picture.
// size: {w, d, h} of the folded piece; it may be turned by the viewer, so its longer side has to fit both ways.
const STUDIO_LIE_ELEV = 36 * Math.PI / 180, STUDIO_LIE_FOV = 38;
function studioLyingView(size, aspect){
  const tanV = Math.tan(STUDIO_LIE_FOV * Math.PI / 360), tanH = tanV * aspect;
  const dir = [0, Math.sin(STUDIO_LIE_ELEV), Math.cos(STUDIO_LIE_ELEV)], up = [0, Math.cos(STUDIO_LIE_ELEV), -Math.sin(STUDIO_LIE_ELEV)];
  const view = (dist, shift) => ({dist, elev: STUDIO_LIE_ELEV, y: size.h / 2, fov: STUDIO_LIE_FOV, shift});
  const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  const pts = size.pts.map(p => [p[0], p[1] - size.h / 2, p[2]]);
  if(aspect < 1){
    // upright: by the box round it, so that there is room to turn it
    let dist = 90;
    for(const x of [-size.w / 2, size.w / 2]) for(const y of [-size.h / 2, size.h / 2]) for(const z of [-size.d / 2, size.d / 2]){
      const p = [x, y, z];
      dist = Math.max(dist, dot(p, dir) + Math.abs(x) / (0.84 * tanH), dot(p, dir) + Math.abs(dot(p, up)) / (0.52 * tanV));
    }
    return view(dist, -0.08);   // the lens shift lowers it a little, so the room shows above
  }
  // wide: close up, until the cloth itself takes this share of the width or of the height, whichever comes first
  // (a phone on its side has its buttons down the right, so a little less across)
  const maxW = aspect > 1.9 ? 0.69 : 0.73, maxH = 0.6;
  const spans = dist => {
    const lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for(const p of pts){
      const depth = dist - dot(p, dir), at = [p[0] / (depth * tanH), dot(p, up) / (depth * tanV)];
      for(let c = 0; c < 2; c++){ lo[c] = Math.min(lo[c], at[c]); hi[c] = Math.max(hi[c], at[c]); }
    }
    return {w: (hi[0] - lo[0]) / 2, h: (hi[1] - lo[1]) / 2, middle: 0.5 - (hi[1] + lo[1]) / 4};
  };
  let near = 30, far = 600;
  for(let i = 0; i < 24; i++){ const mid = (near + far) / 2, s = spans(mid); if(s.w > maxW || s.h > maxH) near = mid; else far = mid; }
  return view(far, spans(far).middle - 0.56);   // its middle a little below the screen's, clear of the bar
}

// between two cameras, for standing a folded piece up
function studioMixCamera(a, b, k){
  const mix = (x, y) => Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * k) : x + (y - x) * k;
  const out = {};
  for(const key in a) out[key] = mix(a[key], b[key]);
  return out;
}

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
  const k = Math.min(1, Math.max(0, t / (layout.lying ? POSE_STEP : STUDIO_STEP))), u = k * k * (3 - 2 * k);
  const end = layout.lying ? studioLyingView(layout.lying, aspect) : {dist: c.dist, elev: 0, y: c.eye, fov: fov1, shift: shift1};
  const phi = Math.PI / 2 - (Math.PI / 2 - end.elev) * u, cs = Math.abs(Math.cos(phi)) < 1e-9 ? 0 : Math.cos(phi);   // elevation above the target: 90 degrees (down) to the end's (0 is level); cs avoids 6e-17 at straight down
  const d = d0 + (end.dist - d0) * u, ty = end.y * u;
  return {
    pos: [0, ty + d * Math.sin(phi), d * cs],
    target: [0, ty, 0],
    up: [0, cs, -Math.sin(phi)],   // -z at the top so straight down matches the 2D screen
    fov: fov0 + (end.fov - fov0) * u,
    shift: y0 + (end.shift - y0) * u, // share of the screen's height the picture's centre moves (see studioApplyCamera)
    shiftX: x0 * (1 - u),          // and of its width
  };
}
