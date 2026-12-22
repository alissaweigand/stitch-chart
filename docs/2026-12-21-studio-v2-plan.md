# Studio v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A golden-hour, dark-academia library room (shelves in the outer thirds, desk and whole gold mirror in the middle) with a soft A-pose sweater floating over the table centre.

**Architecture:** Task 0 puts every shared number and hook on `main` (`js/studio/layout.js`, stub files, a test helper). Then lanes A–E run in parallel worktrees, each editing only its own files. Task F checks them together.

**Tech Stack:** Classic scripts sharing globals, three.js 0.160.0 core only (**no three.js addons**: there is no import map, and tests serve only `three.module.min.js`), Node 22 `node:test` + Playwright.

**Spec:** `docs/2026-12-21-studio-v2-design.md`. Read it with this plan.

## Global Constraints

- World units cm, y up, origin at the table top's centre, floor y = −76, back wall faces +z, camera ends on +z. The mat and board mapping do not change.
- Mood: golden hour, **mellow**: darker and less orange than the prototype; wool colours stay true. Warm lights only, never pure white.
- The whole mirror shows on 1200×800 and on 390×844. The sweater is centred over the table centre and does not cover the mirror.
- Sweater: shoulders slope about 19°, sleeves 30–40° out and down with a soft elbow bend, open armholes, rounded torso, rib pull-in at neckband, hem and cuffs, inside back neck visible. **No visible mannequin.** The real board's chart shows on it.
- Seam keys `A B C D E-body E-sleeve F-body F-sleeve`, `board.seamRound[key]` 0–1, default 0.7, joined edges ≤ 0.3 cm.
- No downloaded models, textures or paid services. Everything is made in code.
- Reduced motion: no drifting dust, and the move jumps to its end (as today).
- Phone quality is `studio.quality === 'phone'`. Draw only when something changes. Budgets are per frame, read from `studioDebug.cost = {calls, tris}`: whole scene phone ≤ 200 draw calls and ≤ 600k triangles, desktop ≤ 300 and ≤ 800k.
- Existing names and APIs stay: room groups `backShelvesLeft backShelvesRight desk mirror mirrorFrame window floor table`, `buildRoom(THREE, renderer, layout, quality)`, `buildLighting(THREE, renderer, scene, room, layout, quality)`, `buildAssembly(THREE, board, layout, opts)`.
- Code style (CLAUDE.md): small files with one job, comments that say why. Test-first. Never push. Commit only your own files by path; messages end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Phone turned sideways (or window resized across square) with the studio open: the room rebuilds for the new shape and the mirror stays whole. (Lane E)
2. A hat or scarf board: opens in the new room, nothing throws, it floats below the mirror. (Lane E)
3. A wide board on a phone (table wider than the view): at t = 0 the whole mat is visible; no moulding, wall or shelf covers it. (Lane A)
4. Open and close many times: textures and geometries do not pile up. (Lanes A, B, C)
5. Reduced motion, or a slow phone: nothing moves on its own; bloom drops rather than the move stuttering. (Lane B)

## Lanes

| Lane | Port | Owns |
|---|---|---|
| 0 scaffold (first, alone, on `main`) | 8766 | `layout.js`, stubs, shared files |
| A room | 8771 | `js/studio/room.js`, `js/studio/books.js`, `test/studio-room.test.js` |
| B light and finish | 8772 | `js/studio/lighting.js`, `js/studio/post.js`, `test/studio-light.test.js` |
| C mirror | 8773 | `js/studio/mirror.js`, `test/studio-mirror.test.js` |
| D sweater | 8774 | `js/studio/garment-shape.js`, `js/studio/assembly.js`, `js/studio/garment-trim.js`, `js/studio/seam-handles.js` (only if needed), `test/studio-assembly.test.js`, `test/studio-handles.test.js` |
| E framing | 8775 | `js/studio/camera-move.js`, `js/studio/studio.js`, `test/studio.test.js`, `test/studio-together.test.js` |

`index.html`, `css/*`, `sw.js`, `MAP.md`, `js/studio/layout.js` and `test/studio-helpers.js` belong to Task 0 and then to the lead at merge. Lanes do not edit them; report any MAP.md wording you want. (Another session may be editing UI/CSS in the main checkout: leave CSS alone.)

**Every lane, to start:** make a worktree from `main` after Task 0, `npm install` once, run tests as `TEST_PORT=<port> node --test test/<file>` with Node from `/opt/homebrew/opt/node@22/bin`. **To finish:** `TEST_PORT=<port> npm test` passes; screenshots saved; look at them with the Read tool and compare with the option pictures; commit.

Look references: `docs/explore/studio-v2/room/proto.html` (mode `?m=2`) and `opt2-desk.png` / `opt2-phone.png`; `docs/explore/studio-v2/sweater/proto.html` (`?opt=2`), `notes.md`, `opt2.png`. The prototypes use addons, their own camera and their own outlines: take the look and the maths, not the setup.

---

### Task 0: Scaffold (on `main`, before any lane)

**Files:** Create `js/studio/layout.js`, `js/studio/books.js`, `js/studio/post.js`, `js/studio/garment-trim.js`, `test/studio-helpers.js`, `test/studio-layout.test.js`. Modify `index.html`, `sw.js`, `MAP.md`, `js/studio/room.js`, `js/studio/mirror.js`, `js/studio/studio.js`, `test/studio-room.test.js`, `.gitignore` (nothing else).

**Interfaces (Produces):**
- `studioPlan(layout)` in `layout.js`, exactly:

```js
// Where everything stands. Pure numbers: room, mirror and camera all read this, so they always agree.
const STUDIO_EYE = 80;
function studioPlan(layout){
  const aspect = layout.aspect || 1.5, tall = aspect < 1, tableW = layout.tableW, tableD = layout.tableD;
  const gw = layout.garmentW || 105, gh = layout.garmentH || 62;
  const hoverY = Math.max(44, gh / 2 + 8);
  const zBack = -Math.max(160, tableD / 2 + 100);
  const mirror = {w: tall ? 48 : 64, h: tall ? 80 : 88};   // glass; the frame may add 8 at the sides, 10 below, 12 above
  mirror.centre = [0, Math.max(100, hoverY + gh / 2 + 14) + mirror.h / 2, zBack + 8];
  mirror.top = mirror.centre[1] + mirror.h / 2 + 12;
  // the end view: a level camera at eye height, with a lens shift (top/bot are tangents above and below eye level)
  let dist = tall ? 260 : 220, top, bot, halfH;
  for(;;){
    top = (mirror.top + 6 - STUDIO_EYE) / (dist - mirror.centre[2]);
    bot = STUDIO_EYE / Math.max(100, dist - tableD / 4);
    if(tall){   // an upright phone is narrow: fit the garment's width, show more ceiling and floor
      halfH = Math.max(gw / 2 / (0.88 * dist), aspect * (top + bot) / 2);
      const extra = 2 * halfH / aspect - (top + bot); top += extra / 2; bot += extra / 2; break;
    }
    halfH = aspect * (top + bot) / 2;
    if(halfH * dist * 0.8 >= gw / 2 || dist > 900) break;
    dist += 10;
  }
  const winZ = zBack + 62, seen = halfH * (dist - winZ) * 0.97;
  const inner = Math.max(seen / 3, mirror.w / 2 + 10);      // half width of the middle third
  const wallHalf = Math.max(seen, tableW / 2 + 20);         // side walls never cut through the table
  const desk = {w: 2 * inner - 6, d: 38, topY: 14, z: zBack + 20};
  return {tall, hoverY, zBack, zFront: Math.max(dist + 60, tableD / 2 + 300), inner, wallHalf, mirror, desk,
    window: {centre: [-wallHalf + 0.5, 108, winZ], w: 64, h: 140},
    lamps: [-1, 1].map(s => [s * (desk.w / 2 - 8), desk.topY + 44, desk.z]),
    camera: {eye: STUDIO_EYE, dist, top, bot, halfH}};
}
```
- `studioGold(THREE, renderer, o)` in `layout.js`: new `MeshStandardMaterial` `{color: 0xD9AE55, metalness: 1, roughness: 0.3}` plus `o`, with `envMap` from a tiny warm environment (the prototype's "environment for gold reflections" block, through `PMREMGenerator`), cached in a `WeakMap` by renderer. `scene.environment` stays unset (it would wash out the wool).
- `buildMirror(THREE, renderer, quality, plan) -> {group, mirror: {centre, w, h, mesh, target, refresh(scene, look, force)}, dispose()}` in `mirror.js`: **move** `goldFrame`, the glass mesh and the `mirror` object out of `room.js` unchanged in look, sized from `plan.mirror`. `group` holds meshes named `mirror` and `mirrorFrame`. `room.js` calls it and returns its `mirror`.
- `room.js` also returns `lamps: plan.lamps`, takes `zBack = plan.zBack` and `zFront = plan.zFront`.
- `createPost(THREE, renderer, scene, camera, quality) -> {render(), setSize(w, h), dispose(), note(ms), bloom}`; stub `render()` is `renderer.render(scene, camera)`.
- `buildBooks` / `buildGarmentTrim`: empty stub files (lanes A and D define what is in them).
- `studio.js`: `layout.aspect = stage.clientWidth / stage.clientHeight` before `buildRoom`; `studio.post` created after the pieces, resized in `studioResize`, disposed in teardown; one function `studioDraw()` does `renderer.info.autoReset = false; renderer.info.reset(); const t0 = performance.now(); studio.post.render(); studio.post.note(performance.now() - t0); studioDebug.cost = {calls: renderer.info.render.calls, tris: renderer.info.render.triangles};` and `studioRenderNow` uses it; in `studioFrame`, `if(!studioReduced() && studio.t >= 0.999 && studio.lights.tick && studio.lights.tick(dt)) studioKick();` (this is the only source of idle redraws).
- `test/studio-helpers.js`: `studioPage({viewport, reducedMotion, preset = ['Sweater','Whole sweater']})` (routes `THREE_URL` to `THREE_LOCAL`, clicks the preset tile and card, as `test/studio.test.js` does); `stripes(pg)` (paints every 6th–8th row of the stitch cells two yarn colours, then `touch()`); `openEnd(pg)` (click `#view3dBtn`, wait for `studioDebug.ready && studioDebug.t >= 0.999`, then 400 ms); `shot(pg, name)` (screenshot to `docs/explore/studio-v2/build/<name>.png`). `DESK = {width:1200,height:800}`, `PHONE = {width:390,height:844}`.

- [ ] Commit the prototypes first so worktrees have them: `git add -- docs/explore/studio-v2` and commit "Studio v2 option pictures and prototypes".
- [ ] Write `test/studio-layout.test.js` (open the app, evaluate `studioPlan`) with `L = {tableW:240, tableD:105, garmentW:105, garmentH:62}` at `aspect` 1.5 and 0.462: `mirror.centre[1] - mirror.h/2 >= hoverY + 31 + 13`; `mirror.w/2 + 8 < inner`; `wallHalf >= tableW/2 + 20`; `(mirror.top - 80)/(camera.dist - mirror.centre[2]) < camera.top`; `105/2/camera.dist < camera.halfH`; desktop `62/camera.dist/(camera.top+camera.bot) >= 0.35`. Run: FAIL (`studioPlan` not defined).
- [ ] Write the code above and the other items. Add the four new scripts to `index.html` (`layout.js`, `books.js` before `room.js`; `garment-trim.js` before `assembly.js`; `post.js` before `studio.js`) and to `sw.js` `SHELL`, bump `CACHE` by one, add MAP.md lines.
- [ ] In `test/studio-room.test.js` update only the assertions that depend on the old depth (mirror `z < -140`, camera in "window shows at eye level"). If only the framing test in `studio-together` fails because the camera is not reframed yet, mark it `{todo: 'lane E'}`.
- [ ] `npm test` passes. Commit "Studio v2 scaffold".

---

### Task A: Room (port 8771)

**Files:** `js/studio/room.js`, `js/studio/books.js`, `test/studio-room.test.js`.

**Interfaces:** Consumes `studioPlan(layout)` (`inner, wallHalf, zBack, zFront, desk, window, lamps`), `studioGold`, `buildMirror`. Produces the same return object as now: `{group, table:{w,d,topY}, mirror, window, lamps, pendant, bounds:{xMin,xMax,zBack,ceilingY}, dispose}` with `window = plan.window`, `bounds.xMin = -plan.wallHalf`. `books.js`: `buildBooks(THREE, shelves, seed) -> THREE.Group` where `shelves = [{x0, x1, y, z, depth, maxH}]`.

**What to build:** Back wall in thirds: bookcases from `±inner` to `±wallHalf` (moulded cornice, posts, plinth, about 8 shelves with soft dark under each); real 3D books of varied width, height, depth, colour, some leaning, some flat stacks, gilt bands (prototype "bookcases with real books"). Middle third: wainscot with raised panels, dark papered wall above, desk `plan.desk.w` wide with drawers, gold pulls, turned legs, a lamp at each `plan.lamps` point (geometry and glowing shade only, **no lights**), a few small desk objects. Stepped crown moulding along back and side walls only, never over the table. Left window with bars and sill at `plan.window`. Plank floor, a patterned rug, a richer table. All textures from canvases, `MeshStandardMaterial`/`MeshBasicMaterial` only. Books are `InstancedMesh`; still meshes sharing a material are merged into one geometry inside each named group (write the small merge helper in `books.js`; dispose the sources).

- [ ] **Step 1: failing tests** (add to the existing page `setup`, which now passes `{tableW:240, tableD:105, aspect}`; drop the `rightShelves` name and the old width assertions):
  - `shelves fill the outer thirds`: `Box3` of `backShelvesLeft` has `max.x <= -plan.inner + 1`; right has `min.x >= plan.inner - 1`; `desk` box is within `±plan.inner`; each shelves group reaches `plan.zBack` within 1.
  - `books are real and varied`: under `backShelvesLeft` there is an `InstancedMesh` with `count >= 100` whose instance matrices give at least 10 different heights and 8 different colours.
  - `room is cheap to draw`: render room alone with the camera at `(0,80,220)`; `renderer.info.render.calls <= 60` and `triangles <= 120000`, at `'full'` and `'phone'`.
  - `nothing covers the mat from above`: with tableW 300 at aspect 0.462, camera at `(0,600,0)` looking down; a `Raycaster` through each mat corner `(±140, 0.1, ±40)` hits `table` first.
  - `rebuilding does not pile up`: build and dispose 3 times; `renderer.info.memory.geometries` and `.textures` end where they were after the first (the env texture from `studioGold` is allowed once).
- [ ] **Step 2:** run, see them fail.
- [ ] **Step 3:** build it.
- [ ] **Step 4:** tests pass.
- [ ] **Step 5: screenshots** with `studioPage`, `stripes`, `openEnd`, `shot` at `DESK` and `PHONE`: `A-room-desk`, `A-room-phone`. Framing and light are other lanes'; for judging the room you may also save `A-room-near` from your own level camera at `(0,80,220)` with temporary warm lights.
- [ ] **Step 6:** `npm test`, commit "Studio v2: library room in thirds".

**Done looks like:** reads as the option picture's room: two full walls of varied books, a panelled middle with desk, nothing flat or repeating, within budget.

---

### Task B: Light and finish (port 8772)

**Files:** `js/studio/lighting.js`, `js/studio/post.js`, `test/studio-light.test.js`.

**Interfaces:** Consumes `room.window {centre,w,h}`, `room.lamps [[x,y,z]]`, `room.bounds`. Produces `buildLighting(...) -> {group, setTarget(pos), tick(dt) -> boolean, dispose()}` and `createPost(...)` as in Task 0 (`bloom` is a boolean).

**What to build:** Low warm sun from the window side, a soft key from above-front on the sweater, warm hemisphere fill, a small point light per lamp (one on phone). **Exactly one shadow caster** (the key spot, named `mainLight`; map 512 phone, 1024 full), soft. Remove the pendant shade and cord (they would hang in front of the mirror). Soft window beams (additive planes from `room.window` down toward the table, group name `windowBeam`, opacity ≤ 0.14) and dust (`Points` named `dust`, about 250 on full, 90 on phone). `tick(dt)` drifts the dust and returns true on every call while the dust is live (full quality, motion allowed), so the idle redraw loop keeps going: returning false on a skipped frame would stop the loop (`studioFrame` only re-kicks on true) and freeze the dust. On phone and under `prefers-reduced-motion` it moves nothing and returns false.
`post.js`, hand-written with `ShaderMaterial`: scene into a `HalfFloatType` target (4 samples on full, 0 on phone), bright pass and two-pass blur at quarter size, then one composite to screen with gentle bloom, a slight warm grade, vignette, and `#include <tonemapping_fragment>` + `#include <colorspace_fragment>` (three.js does not tone-map into a render target). `note(ms)`: on phone, if the median of the first 5 notes is over 40 ms, set `bloom = false` for good; with bloom off, `render()` skips the bright and blur passes.

- [ ] **Step 1: failing tests** (the existing stub room gets `lamps:[[-40,58,-140],[40,58,-140]]`; delete the pendant test parts and "main light is warmest and strongest"; keep "no white light", "one shadow caster", "phone small shadow map", "tone mapping"):
  - `a grey sweater stays true, not orange`: render a `0xbbbbbb` card at `(0,44,0)` facing the camera through `createPost(...).render()`; centre pixel has `r - b` between 10 and 70, `g >= 0.78*r`, `r` between 70 and 235.
  - `the edges are darker`: with a flat mid-grey card filling the view, a corner pixel's brightness < 0.8 × the centre's.
  - `dust drifts, but not under reduced motion or on phone`: first dust position changes after `tick(100)` on full with `no-preference`; unchanged and `tick` returns false with `reducedMotion:'reduce'`, and on `'phone'`.
  - `slow phone drops bloom`: phone post, call `note(60)` five times → `bloom === false`; full stays true.
  - `dispose frees everything`: after 3 build/dispose rounds of lights and post, geometries and textures are back to the first round's count.
- [ ] **Step 2:** run, see them fail. **Step 3:** build. **Step 4:** pass.
- [ ] **Step 5: screenshots** `B-light-desk`, `B-light-phone` (`studioPage`, `stripes`, `openEnd`, `shot`). Check `studioDebug.cost` in the same test against the whole-scene budget.
- [ ] **Step 6:** `npm test`, commit "Studio v2: golden-hour light and finish".

**Done looks like:** mellow dark golden hour; beams from the left; the stripes' colours are still recognisably the chart's colours; dust stops under reduced motion.

---

### Task C: Mirror (port 8773)

**Files:** `js/studio/mirror.js`, `test/studio-mirror.test.js` (new).

**Interfaces:** Consumes `plan.mirror {centre,w,h}`, `studioGold`. Produces `buildMirror` as in Task 0.

**What to build:** Ornate oval gold frame (three tube rings, pearls, carved leaf instances, top crest and bottom scroll, side curls: prototype "ornate oval mirror"), a soft shadow on the wall behind it, merged into at most 4 meshes. The frame stays within 8 beyond the glass at the sides, 10 below, 12 above. Glass: the existing render-target reflection, **flipped left to right** like a real mirror, blurred (about 48 spiral taps), warm tint, darker rim, two faint sheen streaks. Keep the rate limit and `studioDebug.mirrorRefreshes`. Glass output goes through tone mapping and colour space like the rest of the scene (`#include`s as in any `ShaderMaterial` drawn to screen).

- [ ] **Step 1: failing tests** (own page: renderer, scene, `buildMirror(THREE, renderer, q, studioPlan({tableW:240, tableD:105, aspect:1.5}))`):
  - `frame stays inside its margins`: `Box3` of `mirrorFrame` within `w/2+8` in x, `h/2+12` above and `h/2+10` below the centre.
  - `frame is gold and ornate`: its materials have `metalness 1` and an `envMap`; it has at least 2000 vertices counting instances; at most 4 meshes.
  - `left stays left`: a red box at world `(-35,44,0)`, a green one at `(35,44,0)`; `refresh(scene,[0,44,0],true)`, then render the whole view from a camera at `(0,100,200)` looking at the glass: inside the glass, red is left of green.
  - `the picture is blurred`: a hard black/white edge in front of the mirror reads back with at least 4 intermediate pixels across it in the glass.
  - keep-alive: `refresh` 30 times over 1 s draws at most 11 times (phone at most 5); 3 build/dispose rounds leave no extra textures.
- [ ] **Step 2:** fail. **Step 3:** build. **Step 4:** pass.
- [ ] **Step 5: screenshots** `C-mirror-desk`, `C-mirror-phone` through the studio (`studioPage`, `stripes`, `openEnd`), plus `C-mirror-close` from your own camera.
- [ ] **Step 6:** `npm test`, commit "Studio v2: ornate gold mirror".

**Done looks like:** frame reads as carved gold, the glass shows a soft, recognisable sweater back.

---

### Task D: Sweater shape (port 8774)

**Files:** `js/studio/garment-shape.js`, `js/studio/assembly.js`, `js/studio/garment-trim.js`, `js/studio/seam-handles.js` (only if a handle lands badly), `test/studio-assembly.test.js`, `test/studio-handles.test.js`.

**Interfaces:** Keep `buildAssembly`'s whole API (see its header comment). Add `assembly.armLine('left'|'right') -> {underarm:[x,y,z], elbow:[x,y,z], cuff:[x,y,z]}` in world space at t = 1. `garment-trim.js`: `buildGarmentTrim(THREE, loops, colourAt) -> {meshes, update(loops), dispose()}`, loops = closed point lists for neckline, hem, each cuff; trim meshes are named `trim`, coloured from the edge stitches, and fade in with the join.

**What to build** (read `docs/explore/studio-v2/sweater/notes.md`; maths in its `proto.html`): an invisible form as lookup tables (half width, front depth, back depth by height), **scaled from the piece's own width and armhole height** because boards differ; shoulders on a 19° line from neck to shoulder point (shift whole flat columns so bands stay level); neck edge front forward, back edge back, inside drawn darker; front and back stay open at the armhole; sleeve centreline from the underarm 36° out easing to 25° below the elbow, slightly forward, cap rows as Hermite curves into the armhole, kept outside the form; small folds (elbow crook, above cuff, underarm, above hem) fading to zero at seams; ribbing pulls in about 5 %. Roundness handles: A/B width of the rounded shoulder zone, C/D cap bulge, E/F-body side profile, E/F-sleeve tube flattened or round. Keep the lift (t 0.35–0.6) and join (0.6–1). Only the front-face mesh of each tile casts a shadow. On `opts.quality === 'phone'` cap vertices at 90 × 120.

- [ ] **Step 1: failing tests** (existing helpers `sweater`, `build`, `verts`, `id`; all after `asm.setT(1)`, default roundness):
  - `shoulders slope about 19 degrees`: on the front, top y per 1 cm slice of |x − centre| from 11 to 21 cm, least-squares angle between 14° and 24°, both sides.
  - `sleeves in a soft A-pose`: for both arms, angle from straight down of `underarm→cuff` in the x-y plane is 27–40°, outward; angle between `underarm→elbow` and `elbow→cuff` is 5–22°; cuff vertices' centroid (those within 3 cm of the sleeve's lowest y) is within 8 cm of `armLine().cuff`.
  - `armholes are open`: at the underarm height + 40 % of the armhole, front and back vertices within 3 cm of the body's side differ in z by ≥ 6.
  - `you can see the inside of the back neck`: front neck edge's lowest point is ≥ 4 cm below the back neck's, and the back neck has z < −1.5.
  - `ribbing pulls in`: body width within 1 cm of the hem ≤ 0.97 × the width 8 cm up.
  - `rounded chest, no mannequin`: body depth (max z − min z) at chest height ≥ 14; `asm.group` holds only `piece-*` and `trim` meshes.
  - `sleeves stay outside the body`: no sleeve vertex below the underarm is more than 1 cm inside the body's |x| at its height.
  - `trim is light`: whole assembly ≤ 340000 triangles and ≤ 40 meshes drawn (shadow pass included: count shadow casters twice), also at `quality:'phone'`.
  - Update: the "inside out … castShadow" assertion (front faces and trim only). `seams close at t = 1` (≤ 0.3 at r = 0, 0.5, 1), no-tear (≤ 5 cm), setRound < 30 ms, big board < 4 s, non-sweater boards must all still pass unchanged.
- [ ] **Step 2:** fail. **Step 3:** build. **Step 4:** pass.
- [ ] **Step 5: screenshots** `D-sweater-desk`, `D-sweater-phone` (studio, `stripes`), and `D-sweater-pointed` / `D-sweater-round` (all handles 0 / 1), plus `D-mid-move` at `studioDebug.t` about 0.8. Compare with `opt2.png`.
- [ ] **Step 6:** `npm test`, commit "Studio v2: soft A-pose sweater".

**Done looks like:** looks worn, not a letter T; no holes or dark slivers at the underarm; chart colours level across body and sleeves.

---

### Task E: Framing (port 8775)

**Files:** `js/studio/camera-move.js`, `js/studio/studio.js`, `test/studio.test.js`, `test/studio-together.test.js`.

**Interfaces:** Consumes `studioPlan(layout)`. Produces `studioCameraAt(t, layout, aspect) -> {pos, target, up, fov, shift}`; the start (t = 0) is as today with `shift: 0`.

**What to build:** `P = studioPlan({...layout, aspect})`. At t = 1: `pos [0, 80, P.camera.dist]`, `target [0, 80, 0]`, `fov = 2·atan((top+bot)/2)` in degrees, `shift = (bot − top) / (2·(top+bot))`; all eased by the existing `u`. `studioApplyCamera` applies it with `camera.setViewOffset(w, h, 0, shift*h, w, h)` on the stage's size, `clearViewOffset()` when 0. In `studio.js` build the assembly **before** room and lights, set `layout.garmentW/H` from its box, then `layout.hoverY = studioPlan(layout).hoverY` (replaces `a.radius + 8`) so mirror and camera know the garment's size. When `studioResize` flips between upright and wide, rebuild room, lights, mirror and post for the new shape (keep `studio.t`, pieces and handles).

- [ ] **Step 1: failing tests**
  - in `studio.test.js`, replace the end-height assertions: `z.pos = [0, 80, dist]`, `z.shift > 0`, `a.shift === 0`.
  - in `studio-together.test.js`, for `DESK` and `PHONE`: every corner of the `Box3` of `mirrorFrame` and of `mirror` projects within |x|,|y| ≤ 0.98; the assembly box centre is at |x| < 1 and |z| < 6 in the world and |x| < 0.04 on screen; the assembly's highest screen point is below the frame's lowest; on `DESK` the assembly fills ≥ 0.33 of the height; on `PHONE` ≥ 0.75 of the width and ≤ 0.98. Seam handles: all visible handles lie inside the viewport.
  - `turning the phone rebuilds the room`: open at `PHONE`, set viewport 844×390, wait; mirror box still fully in view, `studio.room.mirror.w === 64`, one canvas, no errors.
  - `a hat opens in the room`: `preset ['Hat','Simple beanie']`; no errors, the hat's top is below the mirror frame on screen.
- [ ] **Step 2:** fail. **Step 3:** build. **Step 4:** pass.
- [ ] **Step 5: screenshots** `E-frame-desk`, `E-frame-phone`, `E-frame-mid` (t ≈ 0.35), `E-frame-landscape`.
- [ ] **Step 6:** `npm test`, commit "Studio v2: framing".

**Done looks like:** whole mirror above the sweater, sweater over the table centre, nothing cut off on either size.

---

### Task F (lead, after merging A, C, B, D, E one at a time with `npm test` after each)

**Files:** `test/studio-together.test.js`, `MAP.md`, `sw.js` if files changed.

- [ ] Add `studio v2 pictures`: for `DESK` and `PHONE`, open with `stripes`; screenshot `F-{desk,phone}-t0` (pause by sampling as soon as the studio is ready), `-mid` (`studioDebug.t` 0.55–0.7), `-end`; at the end assert `studioDebug.cost` within the Global Constraints budgets, `studioDebug.quality` is `'phone'` on phone, and `pg.errors` is empty.
- [ ] Add `still when nothing changes`: with `reducedMotion:'reduce'` and on phone, count `studio.post.render` calls over 1 s after the end: 0.
- [ ] Full `npm test` passes. Update MAP.md's studio lines. Commit "Studio v2 together".
- [ ] Show Alissa the desktop and phone pictures beside `opt2-desk.png`, `opt2-phone.png`, `sweater/opt2.png`. Ask before any push.
