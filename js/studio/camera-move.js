/* ---------- the camera path from above the mat to eye level ---------- */
// Pure: t 0..1, layout, aspect -> where the camera is. The step back is t 0..0.35; after that the camera
// holds still at eye level (framing B) while the pieces lift and join.
const STUDIO_STEP = 0.35;
function studioCameraAt(t, layout, aspect){
  const fov0 = 30, fov1 = 40, rad = d => d * Math.PI / 180;
  const tan0 = Math.tan(rad(fov0 / 2)), tan1 = Math.tan(rad(fov1 / 2));
  const R = layout.radius || 30, hy = layout.hoverY;
  // start: straight down, the whole mat in frame, and never nearer than 3.1 mat depths (a calm, flat view)
  const d0 = Math.max(1.1 * Math.max(layout.matD / 2 / tan0, layout.matW / 2 / (tan0 * aspect)), 3.1 * layout.matD);
  // end: the garment fills about 55 % of the height (and at most 90 % of the width on a tall phone screen)
  // framing B: eye level and close. The joined shape fills about half the height and at most 70 % of the width.
  const hw = (layout.garmentW || 2 * R) / 2, hh = (layout.garmentH || 2 * R) / 2;
  // an upright phone is narrow: let the piece span 92 % of the width there, or it shrinks under the handles
  const wFill = aspect < 1 ? 0.92 : 0.7;
  const d1 = Math.max(hh / (0.48 * tan1), hw / (wFill * tan1 * aspect));
  const k = Math.min(1, Math.max(0, t / STUDIO_STEP)), u = k * k * (3 - 2 * k);
  const phi = (Math.PI / 2) * (1 - u), cs = Math.abs(Math.cos(phi)) < 1e-9 ? 0 : Math.cos(phi);   // elevation above the target: 90 degrees (down) to 0 (level); cs avoids 6e-17 at straight down
  const d = d0 + (d1 - d0) * u, ty = hy * u;
  return {
    pos: [0, ty + d * Math.sin(phi), d * cs],
    target: [0, ty, 0],
    up: [0, cs, -Math.sin(phi)],   // -z at the top so straight down matches the 2D screen
    fov: fov0 + (fov1 - fov0) * u,
  };
}
