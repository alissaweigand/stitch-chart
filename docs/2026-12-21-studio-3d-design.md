# The studio: stepping back from the mat into a 3D library room

*Design, December 21, 2026. Waiting for Alissa's approval.*

## Why
Going from the chart to 3D should feel like stepping back from your work table to look at the finished thing, not like opening a panel. You press a 3D button, the camera rises off the mat, and you find the mat lying on a table in a dark library work room. The pieces lift off it, join along their seams, and float above the table as the real garment, under a warm light.

This is also stage 3 of the joins work: the sweater put together in 3D from the lettered seams A–F that stage 2 drew on the board.

## What Alissa chose (from the sketches, 2026-12-21)
- **Framing B:** eye level and close. The floating piece is large, and the gold mirror on the back desk sits behind it like a halo.
- **The move:** four steps. 1, your mat from above, as in 2D. 2, the camera steps back and the mat is lying on a table. 3, the pieces lift and the sleeves curl round. 4, the seams close and the piece floats in warm light.
- **The button:** a filled 3D button with a small cube that lifts when you press it (the "lifting sheet" idea, drawn as a cube).
- **Seam handles:** each seam gets a handle with up and down arrows. Up makes the join a crisp fold (pointed), down makes it a full round tube.

## The room (Alissa's brief)
- Dark library / work room. Dark wood throughout.
- **Back wall, facing us:** library shelves of dark wood on the left and right. In the middle a small desk with an antique gold-framed mirror that shows a blurry reflection of the piece.
- **Left wall:** a window letting in pretty, warm daylight. We see about half of the wall.
- **Right wall:** more library shelves. About half visible.
- **Light:** one central light above the piece, warm, not white. The window adds a soft second light from the left.

## Goals
1. A 3D button in the top bar (the cube) opens the **studio**: a full-screen 3D room in place of the chart. It shows **the whole board**, every piece.
2. The opening move plays the four steps in about 2.5 s. Frame 1 looks like the board seen from straight above (the whole board fitted on screen). **Back to mat** plays the move in reverse and returns to the chart.
3. Pieces join along their seams: on a sweater board, front and back meet at the side seams (E, F) and shoulders (A, B), the sleeves close into tubes along their underarm seams (E, F) and their caps meet the armholes (C, D). The joined stitches meet with no visible gap.
4. Each seam that is present has its own handle (at most eight: shoulders A, B; armholes C, D; body sides E, F; sleeve underarms E, F, handled apart from the body sides, Alissa's choice). Dragging or tapping its arrows changes how pointed or round that seam is, live. The setting is saved with the board.
5. Round pieces (hats, mittens, socks) curl into tubes as they do in today's 3D view. Pieces with no seams (a scarf, a rectangle) lift and float flat.
6. The room matches the brief and stays smooth on Alissa's phone.

## Non-goals
- Real cloth physics, drape or gravity. The shapes follow rules, not a simulation.
- A seam-drawing tool, or seams on anything other than the sweater kinds (front, back, sleeve).
- Moving or decorating the room, choosing other rooms, day/night.
- Changing the chart, knit mode, print, or how seams are drawn in 2D.

## Anti-goals (fails even if it technically works)
- A generic, grey "3D demo" look, or cold white light.
- Seams that leave gaps, tear, twist, or show stitches running the wrong way across a join.
- Stuttering on a phone, or an opening move that blocks the app for long on a big board.
- Motion under the system's reduce-motion setting: then the move is replaced by a quick fade straight to step 4.

## Constraints
- Static site, classic scripts sharing globals, no build step. three.js 0.160.0 from the CDN, served locally in tests.
- No paid services or paid assets. The room is built from simple shapes and textures drawn in code (wood grain, book spines, window glow).
- Sizes in centimetres, as in today's 3D view (`pieceSize`, gauge from the board).
- Oat and wool tokens for every on-screen control. 44 px touch targets. One filled button per screen.
- Reuse what exists: stitch textures (`buildTextures`), the tube for round pieces (`roundRings`), the seam pairs (`boardSeams`), the knit type switch.

## Approaches
**How the pieces join**
- **A. Shapes by rule (picked).** Each piece is a flat grid of points with its stitch texture. The 3D shape is worked out from its kind and the seam pairs: front and back wrap round a body cross-section, sleeves wrap round a tube, and each point eases from its spot on the mat to its spot on the garment. Predictable, fast on a phone, and the seam handle has an obvious meaning (the shape of the cross-section at that seam).
- B. Cloth simulation (pieces pulled together at the seams). Looks loose and real when it works, but it's slow on phones, can tangle, and gives a different result each time.
- C. A ready-made sweater model with the chart painted on. Ignores the shapes she draws, so it breaks as soon as she changes an armhole.

**Where the studio lives**
- **A. A new full-screen studio in its own files (picked),** in `js/studio/`, reusing the textures and tube code from `js/view3d.js`. The split pane stays as it is for a quick look at one piece while painting.
- B. Grow the split pane into the room. It is a strip above the chart, which can't hold a room, and its tests assume that.

**The mirror**
- **A. A small, blurry picture of the piece, refreshed now and then (picked).** About 256 px, re-taken when the piece turns or changes, softened and tinted warm. Cheap.
- B. A true live reflection. Costs a full second drawing of the scene every frame. Too heavy for the phone, and she said blurry is fine.

## The design

### Opening and closing
- `#view3dBtn` becomes the cube button (label "3D", the cube icon lifts and tilts on press; still under reduce motion). It shows whenever the open board has at least one piece. `#piece3d` keeps opening the split pane for the selected piece.
- The studio covers the whole window. Controls float over it: **Back to mat** (top left, the one filled button), and a bottom bar with Flip over / Turn inside out, Single layer / Double knit, and **Seam handles** on/off.
- Drag on the piece to turn it (left and right; a little up and down). Pinch or scroll to zoom within limits. The room never moves on its own.
- The chart under the studio is untouched. Edits can't happen while the studio is open, so the studio is built once per open.
- If three.js can't load or the device can't draw 3D, the same messages as today's 3D view appear, with Back to mat.

### The move (t runs 0 → 1 over about 2.5 s, eased)
- 0–0.35, **step back:** camera starts straight above the mat, fitted to the whole board, and travels back and down to eye level (framing B), revealing the table and the room. Pieces still lie flat on the mat.
- 0.35–0.6, **lift:** pieces rise off the mat and travel, still flat, to their places around the garment's centre, above the table.
- 0.6–1, **join:** every point blends from flat to its garment position; sleeves curl, seams close.
- Back to mat runs the same timeline backwards. Under reduce motion: a 200 ms fade to t = 1 (and back).

### The mat on the table
- The mat in 3D is a plane on the table showing the board's mat (sage, cm lines) with the pieces' stitches left out, since the pieces are separate 3D meshes lying exactly on their spots. Drawn once per open from the board, using the existing mat drawing.

### Garment shapes (the rules)
- **Roundness** r per seam, 0 = pointed, 1 = round. Default 0.7. Stored on the board as `seamRound`, keyed `A`, `B`, `C`, `D`, `E-body`, `E-sleeve`, `F-body`, `F-sleeve`, saved like other board fields. A missing key means 0.7.
- **Body (front + back):** for each row, front and back together wrap a closed cross-section whose perimeter is their combined width. The side seams (`E-body` right, `F-body` left) sit at its two sides. The cross-section family runs from a lens (r = 0: front and back nearly flat, meeting at a crisp edge) to a full ellipse (r = 1, depth about 60 % of the width). The seam's r sets the shape near that seam.
- **Shoulders (A, B):** the top edges of front and back bend towards each other and meet. r sets the bend: a crisp ridge (0) to a smooth curve over the shoulder (1).
- **Sleeves:** each row's width wraps round a tube cross-section of the same lens-to-circle family, controlled by that sleeve's underarm key (`E-sleeve` right, `F-sleeve` left), separate from the body's side seam. The cap's middle sits at the shoulder point and the sleeve hangs down and outwards, about 35° from the body. The cap edge meets the armhole (C right, D left), with r softening that join.
- **Edges of different lengths** (a sleeve cap is usually longer than its armhole, and reshaping can make front and back sides differ): the longer edge is eased evenly into the shorter one, the way knitters ease a cap into an armhole. Both edges are measured along their length and matched by fraction (0–1), so they always meet end to end. *(Lead's call.)*
- **Facing and sides:** the front faces the camera at t = 1, so the mirror shows the back. "Right sleeve" and the right-hand seams (C, E) are the wearer's right, which is on the viewer's left while the front faces us, matching how `boardSeams` already pairs edges. *(Lead's call.)*
- **Turn inside out** on a garment shows the back of the stitches outwards, as it does for round pieces today. *(Lead's call.)*
- **Incomplete boards:** every seam pair that `boardSeams` finds is joined, and anything else floats flat beside the joined group. Front and back without sleeves make a sleeveless body. A lone sleeve still closes into a tube along its underarm. A sleeve with no cap shaping has no armhole join and hangs beside the body. The "garment centre" is the centre of the joined group. Extra fronts or backs float flat, since `boardSeams` uses the first of each. *(Lead's call.)*
- Joined edges must land within 0.3 cm of each other on every seam, at any r. Stitches keep their texture; no stretching beyond what the wrap needs.
- Other kinds: round pieces use the existing tube. Flat pieces with no seams float flat, side by side.
- The handles move points live. Only the affected pieces are rebuilt, and dragging stays smooth (at least 30 frames a second on a phone).

### Seam handles
- One handle per seam key present, placed in 3D at the middle of that seam (for `E-body` the middle of the side seam, for `E-sleeve` the middle of the underarm), drawn as an on-screen control that follows the seam as the piece turns. Hidden when that spot faces away from the camera.
- An up and a down arrow, 44 px, with the seam's letter in its colour (terracotta A/B, plum C/D, teal E/F). Drag vertically, tap an arrow (±0.1), or use the arrow keys when focused. The label reads its letter plus "body" or "sleeve" where needed (E body, E sleeve). Screen-reader label: "Seam E, sleeve: rounder or more pointed".
- Shown only at t = 1. The **Seam handles** toggle hides them all.

### The room
- About 5 m wide, 3 m high. The camera at framing B looks at the back wall with the table in front. Both side walls visible about halfway.
- **Back wall:** two tall dark wood bookcases (left and right) full of books with drawn spines in muted reds, greens, ochres and navy. Between them a small dark wood desk with an oval antique gold mirror (ornate frame).
- **Left wall:** a tall window with wooden bars, glowing warm. A soft beam of light falls across the floor and table.
- **Right wall:** bookcases continue.
- Floor of dark wood boards. The work table: dark oak, sized to hold the board's mat with a margin.
- **Mirror:** shows the piece, blurry and warm, refreshed when the piece turns or changes (not every frame).

### Light
- **Main light:** a warm light (about 2700 K, amber-cream, never white) above the piece. It lights the piece and casts a soft shadow onto the mat.
- **Window:** a softer warm daylight from the left, plus a faint visible beam.
- **Fill:** low warm ambient, so the shelves fall into warm shadow but stay readable.
- Filmic tone mapping. Shadows only from the main light.
- **Phones** (narrow screens or weak graphics): lower drawing resolution, smaller shadow map, mirror refreshed less often.

## Lanes for building (detail goes in the plan)
Before the workers start, the lead adds a scaffold on `main`: `js/studio/` with stub files for every lane's agreed functions, their script tags, `sw.js` entries, `css/studio.css`, and `MAP.md` lines. After that each lane edits only its own files.
1. **Studio shell and the move:** opening, closing, renderer, the mat on the table, the timeline and camera path, the controls bar and the cube button.
2. **Room and mirror:** walls, shelves, books, desk, mirror frame and reflection, window, floor, table.
3. **Light:** main light, window light and beam, fill, tone mapping, phone settings.
4. **Assembly:** piece meshes, flat-to-garment shapes, seam closing, roundness.
5. **Seam handles:** the on-screen handles, drag/tap/keys, saving `seamRound`.

## How it's checked *(lead's call)*
- **Automatic tests** (Playwright, software graphics) cover behaviour: the studio opens and closes, t runs and reverses, reduce motion skips to the end, the distance between joined edges is at most 0.3 cm at r = 0, 0.5 and 1, `seamRound` is saved and reloaded, handles respond to drag, taps and keys, and the controls show and hide.
- **Look and smoothness** (room, warmth of the light, mirror, phone frame rate) are checked by screenshots and a short screen recording. The lead reviews them first, then Alissa.
- The scaffold defines a `studioDebug` object every lane fills in: `ready`, `t`, camera pose, piece list, seam point lists in world space, handle positions, and `fps`.

## Left to the builder
- Exact sizes, colours and positions within what's above, tuned against screenshots the lead reviews.
- The maths of the cross-section family, as long as it runs from lens to ellipse, keeps the perimeter, and seams meet.
- Easing curves, exact timings within about ±0.5 s.
- How the wood and book textures are drawn.
