/* ---------- the studio's shared plan ---------- */
// Where everything stands. Pure numbers: room, mirror and camera all read this, so they always agree.
const STUDIO_EYE = 80;
// 0 below `from`, 1 above `to`, easing between: framing that follows the screen's shape never jumps
function studioBlend(v, from, to){ const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); }
const studioMix = (a, b, k) => a + (b - a) * k;

// The end view is a level camera at eye height with a lens shift: top and bot are tangents above and below eye
// level, halfH the tangent to each side. The camera move adds 2 % of air round all of them.
// Wide screens stand back far enough for the window and the painting on the back wall.
function studioFrameWide(aspect, o){
  // a phone on its side skips the ceiling, so the sweater is not tiny
  const viewTop = studioMix(216, o.mirrorTop + 24, studioBlend(aspect, 1.85, 2.1));
  let dist = 215, top, bot, halfH;
  for(;;){
    top = Math.max((viewTop - STUDIO_EYE) / (dist - o.zBack), (o.gTop + 6 - STUDIO_EYE) / dist);   // a very big piece still fits
    bot = STUDIO_EYE / Math.max(100, dist - o.tableD / 4);
    halfH = Math.max(aspect * (top + bot) / 2, 170 / (dist - o.zBack));   // back-wall x = ±170 stays on screen
    if(halfH * dist * 0.9 >= o.gw / 2 || dist > 900) break;
    dist += 10;
  }
  // a squarish screen has height to spare: more of it goes to floor and table than to ceiling
  const spare = Math.max(0, 2 * halfH / aspect - (top + bot));
  return {dist, top: top + spare * 0.35, bot: bot + spare * 0.65, halfH};
}
// Upright screens stay close: the sweater takes about 87 % of the width (its front is nearer than its middle,
// so it looks some 4 % wider than the flat sum below).
function studioFrameUpright(aspect, o){
  const dist = Math.max(205, o.tableD / 2 + 100);
  // wide enough for the sweater and, for a small piece, still wide enough for the cat on its shelf (108 cm out)
  const halfH = Math.max(o.gw / 2 / (0.835 * dist), 108 / (dist - o.zBack - 20)) / 1.02;
  const whole = 2 * halfH / aspect;
  // the table's front edge lands this far down the screen, under the button bar (two rows on a phone, one on a tablet)
  const edge = studioMix(0.885, 0.945, studioBlend(aspect, 0.58, 0.68));
  const top = Math.max(edge * whole - STUDIO_EYE / Math.max(60, dist - o.tableD / 2) / 1.02,
    (o.mirrorTop + 24 - STUDIO_EYE) / (dist - o.zBack), (o.gTop + 6 - STUDIO_EYE) / dist);
  return {dist, top, bot: whole - top, halfH};
}

function studioPlan(layout){
  const aspect = layout.aspect || 1.5, tableW = layout.tableW, tableD = layout.tableD;
  const gw = layout.garmentW || 105, gh = layout.garmentH || 62;
  const hoverY = Math.max(44, gh / 2 + 8), gTop = hoverY + gh / 2;
  const zBack = -Math.max(180, tableD / 2 + 115), wallHalf = Math.max(205, tableW / 2 + 40);
  // the mirror: its frame stands just above the desk and ends three quarters of the way up the wall.
  // The glass is inside 7 cm of moulding, with the crest 12 above.
  const foot = 15, top = ROOM_FLOOR_Y + 0.75 * (ROOM_CEIL_Y - ROOM_FLOOR_Y);
  const mirror = {w: 104, h: top - foot - 7 - 12, top};
  mirror.centre = [0, foot + 7 + mirror.h / 2, zBack + 8];

  const o = {zBack, tableD, gw, gTop, mirrorTop: top}, k = studioBlend(aspect, 0.9, 1);
  const narrow = studioFrameUpright(aspect, o), wide = studioFrameWide(aspect, o), camera = {eye: STUDIO_EYE};
  for(const key in wide) camera[key] = studioMix(narrow[key], wide[key], k);

  const desk = {w: 152, d: 38, topY: 14, z: zBack + 20};
  return {hoverY, zBack, zFront: Math.max(camera.dist * 1.6 + 90, tableD / 2 + 300), inner: 66, bayOut: 114, wallHalf, mirror, desk,
    window: {centre: [-148, 102, zBack + 0.6], w: 40, h: 128},
    painting: {centre: [148, 108, zBack + 0.5], w: 40, h: 56},
    // The armchairs stand behind the table however long it is (one is 72 deep and 78 wide).
    // Upright screens draw them in so they stay in view, and then further out from the wall to clear the desk.
    chair: {x: studioMix(82, 116, k), z: zBack + studioMix(77.7, 74, k)},
    lamps: [-1, 1].map(s => [s * (desk.w / 2 - 8), desk.topY + 44, desk.z]),
    camera};
}

// Gold needs something to reflect. A tiny warm room is baked once per renderer and given to gold only:
// as scene.environment it would wash out the wool.
const studioGoldEnv = new WeakMap();
function studioGoldTexture(THREE, renderer){
  let tex = studioGoldEnv.get(renderer);
  if(tex) return tex;
  const env = new THREE.Scene(); env.background = new THREE.Color('#40261a');
  const own = [];
  const panel = (colour, i, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(colour).multiplyScalar(i), side: THREE.DoubleSide}));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); own.push(m.geometry, m.material);
  };
  panel('#ffc070', 4, -8, 3, 2, 5, 8); panel('#ff8a3a', 3, 6, 1, 6, 4, 3); panel('#fff0d8', 2, 0, 8, 3, 8, 3);
  panel('#ff8a3a', 1.2, 7, -2, -2, 2, 6); panel('#5a3520', 1, 0, -8, 0, 14, 14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose(); own.forEach(o => o.dispose());
  studioGoldEnv.set(renderer, tex);
  return tex;
}
function studioGold(THREE, renderer, o){
  return new THREE.MeshStandardMaterial(Object.assign({color: 0xD9AE55, metalness: 1, roughness: 0.3, envMap: studioGoldTexture(THREE, renderer)}, o));
}
