# The Studio (3D library room) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The top-bar 3D button opens a full-screen studio. The camera steps back from the mat to a dark library room, and the board's pieces lift, join along their seams and float under a warm light, with a roundness handle per seam.

**Architecture:** New classic scripts in `js/studio/`, one job each, loaded after `js/view3d.js` and reusing its `loadThree`, `buildTextures`, `defaultKnitType`, `roundRings` and `boardSeams`. Task 0 (the lead, on `main`) adds stub files that already return the agreed shapes below. Tasks 1–5 run in parallel lanes, each filling only its own files, and test their module in isolation (their own small three.js scene in the page), so no lane waits for another.

**Tech Stack:** Plain JS classic scripts, three.js 0.160.0 (CDN; tests serve `THREE_LOCAL`), Node 22 `node:test` + Playwright.

**Spec:** `docs/2026-12-21-studio-3d-design.md`

## Global Constraints

- World units are **cm**, y up. Origin is the **centre of the table top** (table top at y = 0). The floor is at y = −76. The back wall faces +z. The camera ends on the +z side looking towards −z.
- The mat lies on the table at y = 0.1. Board cell (q, r) maps to x = (q + 0.5 − cols/2) · 10/gsts and z = (r + 0.5 − rows/2) · 10/grows. Row 0 is the far edge (−z), so straight-down at t = 0 with camera up = −z matches the 2D screen.
- t runs 0 → 1 in **2500 ms**, eased. 0–0.35 step back, 0.35–0.6 lift (flat), 0.6–1 join. Under `prefers-reduced-motion: reduce`, a **200 ms** opacity fade jumps straight to t = 1 (and back).
- Seam keys: `A`, `B`, `C`, `D`, `E-body`, `E-sleeve`, `F-body`, `F-sleeve`. Roundness r ∈ [0, 1], 0 = pointed, 1 = round, **default 0.7**. Saved as `board.seamRound[key]` (board = `cur.board || cur`), then `touch()`. A missing key means 0.7.
- Joined edges ≤ **0.3 cm** apart at every r. A longer edge is eased into a shorter one by matching fractions along their lengths.
- At t = 1 the **front faces +z** (the camera), and the mirror shows the back. Right sleeve / C / E = wearer's right = viewer's left (−x).
- Warm light only. Main light about **2700 K** (`0xFFC58A` region). Never pure white (`0xFFFFFF`) for any light.
- Quality: `studio.quality` is `'phone'` when `innerWidth < 600` or `renderer.capabilities.maxTextureSize < 8192`, else `'full'`. Phone: pixel ratio ≤ 1.25, shadow map 512 (full: 1024 desktop / 2048 cap), mirror refresh ≤ 4/s (full ≤ 10/s).
- Controls: oat and wool tokens from `css/app.css` `:root`, 44 px targets, one filled button on the studio screen (**Back to mat**). The cube 3D button in the top bar is a **tonal** button (`--accent-soft` fill, `--accent` ink), because Knit already holds the top bar's one filled button.
- Copy (exact): "3D" (button), "Back to mat", "Flip over" / "Turn inside out", "Single layer" / "Double knit", "Seam handles", "Loading 3D…", "Couldn't load the 3D view. Check your connection and try again.", "This device can't show 3D. The chart still works as usual.", "Add a piece to see it in 3D." (toast when the board has no piece).
- No paid services or assets. All textures drawn on canvases in code.
- Each lane edits only its own files (listed per task). `index.html`, `css/app.css`, `MAP.md` and `sw.js` belong to the lead (Task 0 and merges), except where a task lists them.
- Each lane: own worktree, `npm install` once, its own `TEST_PORT` (8771–8775). The full `npm test` must pass before reporting. Commit in the worktree branch; never push.
- `studioDebug` (global) is the test window. Every lane fills its fields: `ready`, `t`, `camera: {pos:[x,y,z], target:[x,y,z]}`, `quality`, `room`, `lights`, `pieces: [{id, kind}]`, `seamGap: {key: cm}`, `handles: {key: {x, y, visible}}`, `mirrorRefreshes`, `fps`.

## Review Focus

- **A board whose pieces are not a sweater** (scarf, hat, a lone rectangle, `other` kinds beside a front): no seam keys, nothing throws, pieces float (round ones as tubes). *Test in Task 4.*
- **Huge boards** (whole sweater at fine gauge, 4 pieces of 200 × 300 stitches): opening stays under 4 s in tests and the texture budget (`v3dPpr`/`v3dRowPx`) is respected per piece. *Test in Task 4.*
- **Back to mat in the middle of the opening move, or opening twice quickly:** it reverses from where it is, and a stale open does nothing (same counter idea as `v3Open`). *Test in Task 1.*
- **Old patterns with no `seamRound`, and backups from before this change:** handles start at 0.7 and saving adds only the keys touched. *Test in Task 5.*
- **Lost graphics context while the studio is open:** the 3D view's message appears and Back to mat still works. *Test in Task 1.*

---

### Task 0 (lead, on `main` before the lanes): scaffold

**Files:** Create `js/studio/studio.js`, `js/studio/camera-move.js`, `js/studio/mat.js`, `js/studio/room.js`, `js/studio/mirror.js`, `js/studio/lighting.js`, `js/studio/garment-shape.js`, `js/studio/assembly.js`, `js/studio/seam-handles.js`, `css/studio.css`, `css/studio-handles.css`. Modify `index.html` (studio markup, stylesheet links, script tags after `js/split.js`), `sw.js` (`SHELL` + `CACHE` → `stitch-chart-v18`), `MAP.md`, `test/map.test.js` (also list `js/studio/` and `css/` files), `test/split.test.js` and `test/view3d.test.js` (open the split pane with `pg.evaluate(() => show3D())` instead of clicking `#view3dBtn`), `js/view3d.js` (drop the `#view3dBtn` handler).

- [ ] Stubs return exactly the shapes in each task's **Interfaces** block (empty groups, no-ops). `npm test` passes. Commit "Studio scaffold".

Studio markup (Task 1 owns it after this):
```html
<section class="studio" id="studio" aria-label="3D studio" hidden>
  <div class="studio-stage" id="studioStage" tabindex="0" aria-label="3D view of your pieces in a room. Drag or use the arrow keys to turn them."></div>
  <p class="studio-wait" id="studioWait" hidden>Loading 3D…</p>
  <button class="primary studio-back" id="studioBack">Back to mat</button>
  <div class="studio-bar" id="studioBar">
    <button id="studioFlip">Flip over</button>
    <span class="seg" role="group" aria-label="How it's knitted"><button id="studioSingle" aria-pressed="false">Single layer</button><button id="studioDouble" aria-pressed="false">Double knit</button></span>
    <button id="studioHandles" aria-pressed="true">Seam handles</button>
  </div>
  <div class="studio-handles" id="studioHandleLayer"></div>
</section>
```

### Task 1 (lane 1, port 8771): studio shell, mat on the table, the move, the cube button

**Files:** `js/studio/studio.js`, `js/studio/camera-move.js`, `js/studio/mat.js`, `css/studio.css`, `index.html` (studio section and the `#view3dBtn` contents only). Test: `test/studio.test.js`.

**Interfaces:**
- Produces: `openStudio() -> Promise<void>`, `closeStudio() -> Promise<void>` (plays reverse, then hides). `#view3dBtn.onclick = openStudio`. `#studioBack.onclick = closeStudio`. `Escape` closes.
- Produces: `window.studio = {open, quality, THREE, renderer, scene, camera, layout, room, lights, assembly, handles, t, frameHooks: [], requestRender()}`. `frameHooks` holds `fn(dtMs)` called every rendered frame (the mirror and handles use it).
- Produces: `layout = {matW, matD, tableW, tableD, hoverY, board}`, where `matW = cols·10/gsts + 2`, `matD = rows·10/grows + 2`, `tableW = max(160, matW + 30)`, `tableD = max(90, matD + 30)`, and `hoverY` = garment centre height. Order: build the assembly, then set `layout.hoverY = max(30, assembly.radius + 8)` and call `assembly.setHover(layout.hoverY)` and `lights.setTarget([0, hoverY, 0])`.
- Produces: `studioCameraAt(t, layout, aspect) -> {pos:[x,y,z], target:[x,y,z], up:[x,y,z], fov}`, a pure function. At t = 0: straight down over the mat centre, `up = [0,0,-1]`, distance fitting `matW × matD` to the aspect. At t ≥ 0.35: framing B, eye level `pos ≈ [0, hoverY, d]` with d so the garment (radius from `layout`) fills about 55 % of the height, target `[0, hoverY, 0]`.
- Produces: `drawMatTexture(board, pxPerCm) -> HTMLCanvasElement`: sage mat with 1 cm and 10 cm lines, no stitches, no seams. Reuse `drawMat`'s colours (`MAT`).
- Consumes: `buildRoom`, `buildLighting`, `buildAssembly`, `mountSeamHandles` (Tasks 2–5) exactly as their Interfaces say. Drag to turn sets `studio.assembly.group.rotation.y` (any amount) and `.x` (clamped ±0.35). Pinch or scroll zooms the camera distance (0.6–1.6×).
- Controls: Flip toggles `assembly.setInsideOut` (label "Turn inside out" when any piece is round or a garment is joined, else "Flip over"). Single/Double write `board.knitType`, `touch()`, rebuild the assembly. "Seam handles" toggles `studio.handles.setVisible` and `aria-pressed`.

- [ ] Step 1: tests in `test/studio.test.js`:
  - `cube button opens the studio`: Whole sweater preset; click `#view3dBtn`; `#studio` visible; `studioDebug.ready`; `studioDebug.t` reaches 1 within 4 s; `#studioBack` is the only `.primary` visible inside `#studio`; no page errors.
  - `the move starts from above and ends at eye level`: `studioCameraAt(0, L, 1.5).up` is `[0,0,-1]` and `pos[1] > 3 × L.matD`; `studioCameraAt(1, L, 1.5).pos[1]` within 5 cm of `L.hoverY`.
  - `back to mat reverses and returns to the chart`: after t = 1, click `#studioBack`; `t` falls to 0; `#studio` hidden; the chart canvas is visible.
  - `back to mat mid-move reverses from where it is`: click Back at t ≈ 0.3; `t` never exceeds 0.4 afterwards.
  - `opening twice quickly opens once`: two clicks 50 ms apart give one renderer canvas in `#studioStage`.
  - `reduce motion fades straight to the end`: `reducedMotion: 'reduce'`; `t` reads 1 within 400 ms of the click.
  - `empty board says what to do`: a board with no piece; click; toast text "Add a piece to see it in 3D."; `#studio` hidden.
  - `lost graphics context shows the message`: dispatch `webglcontextlost` on the canvas; `#studioWait` shows "3D view stopped" text; Back still closes.
  - `phone`: 390 × 844; `studio.quality === 'phone'`; every studio button is at least 44 px tall.
  - `cube button`: `#view3dBtn` holds an `svg` and the text "3D"; its computed background is `--accent-soft`.
- [ ] Step 2: run `TEST_PORT=8771 node --test test/studio.test.js` and expect FAIL (stubs).
- [ ] Step 3: implement. The renderer is separate from `v3`'s: `antialias`, `preserveDrawingBuffer: true`. The animation loop runs only while the move plays, a drag or glide is live, or a frame hook asks (`requestRender`). The cube icon lifts and tilts on `:active` with a CSS transform, and stays still under reduced motion.
- [ ] Step 4: run and expect PASS. Then the full `TEST_PORT=8771 npm test` passes. Save screenshots at t = 0, 0.35, 0.6 and 1 (stubbed room) to `docs/explore/studio/lane1-*.png`. Commit.

### Task 2 (lane 2, port 8772): the room and the mirror

**Files:** `js/studio/room.js`, `js/studio/mirror.js`. Test: `test/studio-room.test.js`.

**Interfaces:**
- Produces: `buildRoom(THREE, renderer, layout, quality) -> {group, table: {w, d, topY: 0}, mirror: {centre:[x,y,z], w, h, mesh, refresh(scene, target:[x,y,z])}, window: {centre:[x,y,z], w, h}, pendant:[x,y,z], bounds: {xMin, xMax, zBack, ceilingY}, dispose()}`.
- Room: width `max(500, layout.tableW + 160)`, ceiling y = 224, back wall z = `−max(300, layout.tableD/2 + 220)`. Side walls at ±width/2, each showing about half its depth at framing B. Back wall: two tall bookcases left and right, filled with books (drawn spines in muted `#7A3B2E`, `#3F4F3A`, `#8A6A3A`, `#2F3B4F`, `#6B4A5A`, varied heights), and a dark wood desk centred at x = 0 against the wall (top at y = 0) holding an oval mirror (about 50 × 70 cm) in an ornate gold frame (`#C9A24A`, with a torus rim plus beads or scrolls) facing +z. Left wall (−x): a tall barred window, emissive warm glass. Right wall: bookcases. Floor: dark wood boards. The table: dark oak `tableW × tableD`, top at y = 0, four legs to the floor.
- All materials `MeshStandardMaterial` (lighting is Task 3's). Wood colours from `#2A1D15` to `#5A3A26`. Cast and receive shadows: table, desk, floor receive. Books and shelves do neither on `'phone'`.
- Mirror: `refresh` renders `scene` from a camera at the mirror's centre reflected through the mirror plane, looking at `target`, into a `WebGLRenderTarget` of 256 px (128 on phone). It shows blurred (sample from a small mip level, or a 2-pass box blur), tinted warm (`0xE8D2B0` multiply), and slightly dark. It throttles itself to the quality's rate and counts `studioDebug.mirrorRefreshes`.
- Consumes: nothing from other lanes.

- [ ] Step 1: tests in `test/studio-room.test.js` (the page builds its own renderer and scene: `const THREE = await loadThree()`):
  - `room has the brief's parts`: `group` contains named objects `backShelvesLeft`, `backShelvesRight`, `desk`, `mirror`, `mirrorFrame`, `window`, `rightShelves`, `floor`, `table`.
  - `table holds the mat`: `layout.tableW = 300` gives `table.w === 300`, and the room width is ≥ 460.
  - `mirror sits behind the table and faces us`: `mirror.centre[2] < -250`, and its world normal z > 0.9.
  - `window is on the left wall`: `window.centre[0] < -200`.
  - `mirror refresh is throttled`: 30 calls in 1 s with `quality: 'full'` give `mirrorRefreshes` ≤ 11.
  - `mirror shows the piece`: a red box at `[0, 40, 0]`; after `refresh`, the mirror render target's average pixel has red > green + 20.
  - `dispose frees everything`: `renderer.info.memory.geometries` returns to its starting count.
- [ ] Step 2: run on port 8772 and expect FAIL.
- [ ] Step 3: implement (one helper per part: `bookcase(w, h, depth)`, `bookTexture(seed)`, `woodTexture(tone)`, `goldFrame(w, h)`, `windowPane(w, h)`).
- [ ] Step 4: PASS, then full suite. Screenshot the room from framing B (`[0, 40, 160]` looking at `[0, 40, 0]`) with a plain warm light to `docs/explore/studio/lane2-room.png`, full and phone size. Commit.

### Task 3 (lane 3, port 8773): light

**Files:** `js/studio/lighting.js`. Test: `test/studio-light.test.js`.

**Interfaces:**
- Produces: `buildLighting(THREE, renderer, scene, room, layout, quality) -> {group, setTarget(pos:[x,y,z]), dispose()}`. `room` has the Task 2 shape (`pendant`, `window`, `bounds`).
- Sets `renderer.toneMapping = THREE.ACESFilmicToneMapping`, exposure about 1.0, `outputColorSpace = SRGBColorSpace`, `shadowMap.enabled = true`, `PCFSoftShadowMap`.
- Main: a `SpotLight` above the target (from `room.pendant`, aimed at `setTarget`), colour about 2700 K, soft penumbra, the only shadow caster (map size per quality). A visible pendant lamp shade (brass, warm emissive inner) at `room.pendant`.
- Window: a `DirectionalLight` from the window side (−x, high), warm daylight `0xFFE3B0`-ish, weaker than the main light, no shadow. A faint light shaft: an additive transparent plane from the window down across the floor and table, opacity ≤ 0.12.
- Fill: `HemisphereLight` warm brown, low.
- Fills `studioDebug.lights = [{type, color}]`.

- [ ] Step 1: tests in `test/studio-light.test.js` (own scene with a stub room object of the Task 2 shape and a grey sphere at `[0, 40, 0]`):
  - `no white light`: every light's colour has `b < r` and `b < 0.95`.
  - `main light is warmest and strongest`: the spotlight's intensity is the highest and its colour's r − b is the largest.
  - `only the main light casts shadows`.
  - `the piece is lit warm`: the rendered sphere's centre pixel has r > b + 25.
  - `phone uses a small shadow map`: `quality: 'phone'` gives a spotlight `shadow.mapSize.x === 512`.
  - `setTarget moves the light's aim`.
- [ ] Step 2: FAIL on port 8773.
- [ ] Step 3: implement.
- [ ] Step 4: PASS, then full suite. Screenshot a sphere on a dark wood plane under the rig to `docs/explore/studio/lane3-light.png`. Commit.

### Task 4 (lane 4, port 8774): assembly, pieces joining

**Files:** `js/studio/garment-shape.js`, `js/studio/assembly.js`. Test: `test/studio-assembly.test.js`.

**Interfaces:**
- Produces: `seamParts(board) -> [{key, letter, pairs: [[edgeA, edgeB], …], pieces: [idA, idB]}]`, built from `boardSeams(board)`. A pair whose two edges both belong to one sleeve is `<letter>-sleeve`; a front/back side pair is `<letter>-body`; A–D keep their letter.
- Produces: `crossSection(perimeter, r) -> (s) -> {x, z}`: a closed curve, s ∈ [0, 1) by arc length, perimeter preserved within 1 %. r = 0 is a lens (depth ≈ 15 % of width, crisp corners at s = 0 and s = 0.5), r = 1 is an ellipse (depth ≈ 60 % of width). The two seams sit at s = 0 and s = 0.5.
- Produces: `buildAssembly(THREE, board, layout, opts) -> assembly`, with `opts = {seamRound, knitType, insideOut, quality}` and `assembly = {group, setT(t), setHover(y), setRound(key, r), setInsideOut(on), seamKeys: string[], seamMid(key) -> THREE.Vector3 (world), seamNormal(key) -> THREE.Vector3 (world, outward), seamGap(key) -> cm, pieces: [{id, kind, mesh}], centre: [x, y, z], radius, dispose()}`. `radius` is the bounding radius (cm) of the t = 1 shape. At t = 1 the shape's centre sits at `[0, hover, 0]` (hover defaults to 40 until `setHover`). `group.rotation` (set by Task 1's drag) turns the joined shape about that centre.
- Each piece is a grid mesh (one vertex per stitch corner, capped by the `v3dPpr`/`v3dRowPx` budget as in `view3d.js`) textured with `buildTextures` front/back. `MeshStandardMaterial`, roughness 0.9, `castShadow`. Each vertex has a flat position (on the mat, from the Global Constraints mapping) and a garment position; `setT` blends lift (0.35–0.6, flat pieces rise to `layout.hoverY` and travel to the garment's spot) and join (0.6–1, flat → garment).
- Garment rules are the design's (body cross-section by side seam r, shoulders by A/B r, sleeves as tubes by `X-sleeve` r, hanging about 35° from the body, caps meeting armholes by C/D r). Round pieces use `roundRings`, the same as `buildTube`. Unjoined pieces float flat beside the joined group. `setRound` rebuilds only the affected pieces' positions (no texture rebuild).
- Consumes: `buildTextures`, `defaultKnitType`, `roundRings`, `v3dPpr`, `v3dRowPx`, `boardSeams`, `pieceView`.

- [ ] Step 1: tests in `test/studio-assembly.test.js` (own renderer and scene):
  - `sweater seam parts`: on the Whole sweater preset, `seamParts(cur).map(s => s.key)` deep-equals `['A','B','C','D','E-body','E-sleeve','F-body','F-sleeve']`.
  - `cross-section keeps its length`: for r of 0, 0.5 and 1, the polyline length of 200 samples is within 1 % of the perimeter; at r = 0 the depth/width is < 0.2; at r = 1 it's > 0.5.
  - `seams close at t = 1`: for r of 0, 0.5 and 1 on every key, `seamGap(key) <= 0.3`.
  - `pieces lie on the mat at t = 0`: every vertex y ∈ [0, 0.5]; a front piece's flat centre x and z match the board mapping within 0.5 cm.
  - `front faces the camera`: at t = 1, `seamNormal('E-body').x < 0` (wearer's right is −x) and the front mesh's average normal z > 0.5.
  - `roundness changes only its seam`: `setRound('E-sleeve', 0)` changes right-sleeve vertices and leaves the front's unchanged.
  - `boards that aren't sweaters`: a scarf has `seamKeys` `[]`, a beanie gives one piece with a tube radius matching `roundRings`, and a front plus an `other` rectangle throws nothing.
  - `big boards open in time`: Whole sweater at gauge 40 × 56 builds in < 4000 ms.
- [ ] Step 2: FAIL on port 8774.
- [ ] Step 3: implement `garment-shape.js` (pure maths: `crossSection`, sleeve and body placement, edge fraction matching) and `assembly.js` (meshes, textures, blending).
- [ ] Step 4: PASS, then full suite. Screenshots of the Whole sweater at t = 0.6, 0.8 and 1 and at r = 0 and r = 1 to `docs/explore/studio/lane4-*.png`. Commit.

### Task 5 (lane 5, port 8775): seam handles

**Files:** `js/studio/seam-handles.js`, `css/studio-handles.css`. Test: `test/studio-handles.test.js`.

**Interfaces:**
- Produces: `mountSeamHandles(layer, assembly, camera, board, onChange) -> {update(), setVisible(on), dispose()}`. `layer` is `#studioHandleLayer`. `onChange(key, r)` is called after saving.
- One `<div class="seam-handle" data-key>` per `assembly.seamKeys` entry: an up button, the label, a down button. Each arrow is ≥ 44 × 44 px. The label is the letter plus " body" or " sleeve" where the key has one. Colours: A/B terracotta `#B4592F`, C/D plum `#5B3A6B`, E/F teal `#1D9E75`. `aria-label` "Seam E, sleeve: rounder or more pointed" on a `role="slider"` with `aria-valuenow` 0–100.
- Up arrow, `ArrowUp`, or dragging up → more pointed (r − 0.1 per tap or key, continuous on drag: 200 px = full range). Down → rounder. Clamped [0, 1]. Each change calls `assembly.setRound(key, r)`, writes `board.seamRound[key] = r` (creating `seamRound` if missing), calls `touch()` at most every 300 ms while dragging and once on release, then `onChange`.
- `update()` projects `assembly.seamMid(key)` with `camera` into the layer and hides a handle when `seamNormal · (camera → seam) > 0` (facing away). Called from `studio.frameHooks`. Fills `studioDebug.handles`.
- Consumes: the assembly object shape from Task 4. Tests use a fake assembly with that shape.

- [ ] Step 1: tests in `test/studio-handles.test.js` (fake assembly: three keys, `seamMid` fixed vectors, a `setRound` spy):
  - `one handle per seam key`, with labels "A", "E body" and "E sleeve".
  - `up makes it pointier`: from 0.7, a tap on up gives the spy `('E-sleeve', 0.6)` and `board.seamRound['E-sleeve'] === 0.6`.
  - `keys work`: focus, `ArrowDown` ×5 clamps at 1.
  - `drag is smooth and saves once at the end`: a 100 px drag up moves r by 0.5 and calls `touch` ≤ 3 times during the drag plus once on release.
  - `old boards start at 0.7`: a board without `seamRound` shows `aria-valuenow` 70, and after one tap `Object.keys(board.seamRound)` is just that key.
  - `handles hide when facing away`, using a normal pointing away from the camera.
  - `setVisible(false) hides them all`.
  - `touch size`: every arrow's box is ≥ 44 × 44.
- [ ] Step 2: FAIL on port 8775.
- [ ] Step 3: implement.
- [ ] Step 4: PASS, then full suite. Screenshot the handles over a plain scene to `docs/explore/studio/lane5-handles.png`. Commit.

### Task 6 (lead, after merging lanes 1–5): put it together and check the look

- [ ] Merge one lane at a time (1, 2, 3, 4, 5), running `npm test` on `main` after each.
- [ ] Add `test/studio-together.test.js` with `whole sweater assembles in the room`: open the studio on Whole sweater; at t = 1 every `studioDebug.seamGap` ≤ 0.3; there are 8 handles visible or hidden by facing; `mirrorRefreshes` ≥ 1; and `studioDebug.lights` has a spot.
- [ ] Record screenshots at t = 0, 0.35, 0.6 and 1 (desktop and phone) plus a short screen recording. Review them against the design's room brief and anti-goals before showing Alissa.
