/* ---------- the studio's shared plan ---------- */
// Where everything stands. Pure numbers: room, mirror and camera all read this, so they always agree.
const STUDIO_EYE = 80;
// the bare wall the mirror hangs on: from the top of the wainscot's dado rail to the foot of the crown moulding
const STUDIO_RAIL_TOP = 36.75, STUDIO_CROWN = 209.5;
function studioPlan(layout){
  const aspect = layout.aspect || 1.5, tall = aspect < 1, tableW = layout.tableW, tableD = layout.tableD;
  const gw = layout.garmentW || 105, gh = layout.garmentH || 62;
  const hoverY = Math.max(44, gh / 2 + 8);
  const zBack = -Math.max(160, tableD / 2 + 100);
  const gTop = hoverY + gh / 2, mirror = {w: tall ? 48 : 64, h: tall ? 80 : 88};   // glass; the frame may add 8 at the sides, 10 below, 12 above
  mirror.centre = [0, (STUDIO_RAIL_TOP + STUDIO_CROWN) / 2, zBack + 8];
  // how high the camera frames: room for the gold above a floating piece, but never up into the ceiling
  const viewTop = Math.min(207, Math.max(100, gTop + 14) + mirror.h + 12);
  // the end view: a level camera at eye height, with a lens shift (top/bot are tangents above and below eye level)
  let dist = tall ? 260 : 220, top, bot, halfH;
  for(;;){
    top = Math.max((viewTop + 6 - STUDIO_EYE) / (dist - mirror.centre[2]), (gTop + 6 - STUDIO_EYE) / dist);   // a very big piece still fits
    bot = STUDIO_EYE / Math.max(100, dist - tableD / 4);
    if(tall){   // an upright phone is narrow: fit the garment's width, show more ceiling and floor
      halfH = Math.max(gw / 2 / (0.88 * dist), aspect * (top + bot) / 2);
      const extra = 2 * halfH / aspect - (top + bot); top += extra / 2; bot += extra / 2; break;
    }
    halfH = aspect * (top + bot) / 2;
    if(halfH * dist * 0.8 >= gw / 2 || dist > 900) break;
    dist += 10;
  }
  // A smaller glass keeps the sweater's top off the frame's foot, as the level camera sees them.
  // A piece too big for even the smallest glass hides its lower half anyway, so that one keeps its full size.
  const foot = STUDIO_EYE + (gTop + 2 - STUDIO_EYE) * (dist - mirror.centre[2]) / dist, fits = 2 * (mirror.centre[1] - 10 - foot);
  if(fits >= 56 && fits < mirror.h){ mirror.w *= fits / mirror.h; mirror.h = fits; }
  mirror.top = mirror.centre[1] + mirror.h / 2 + 12;
  const winZ = zBack + 62, seen = halfH * (dist - winZ) * 0.97;
  const inner = Math.max(seen / 3, mirror.w / 2 + 10);      // half width of the middle third
  const wallHalf = Math.max(seen, tableW / 2 + 20);         // side walls never cut through the table
  const desk = {w: 2 * inner - 6, d: 38, topY: 14, z: zBack + 20};
  return {tall, hoverY, zBack, zFront: Math.max(dist + 60, tableD / 2 + 300), inner, wallHalf, mirror, desk,
    window: {centre: [-wallHalf + 0.5, 108, winZ], w: 64, h: 140},
    lamps: [-1, 1].map(s => [s * (desk.w / 2 - 8), desk.topY + 44, desk.z]),
    camera: {eye: STUDIO_EYE, dist, top, bot, halfH}};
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
