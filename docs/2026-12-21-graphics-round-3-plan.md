# Graphics round 3 implementation plan

> **For agentic workers:** one builder per lane, tasks in order, test-first, each task committed on the lane's own branch. The lead reviews and merges one lane at a time.

**Goal:** the design screen becomes one oak table with a calm set of glass controls, 3D opens from it with no loading screen, and the room gets warmer and cosier.

**Architecture:** the 2D chart stays a canvas. The 3D room is built ahead of time, hidden, and its first frame is lined up with the 2D mat on screen. Room objects live in one new file and are merged by material.

**Tech stack:** plain HTML/CSS, classic scripts sharing globals, three.js 0.160.0, `node:test` + Playwright on Node 22.

**Spec:** `docs/2026-12-21-graphics-round-3-design.md`. Pictures: `docs/explore/round3/screen/options-2.png`, `docs/explore/round3/room/after_desk_light.png`.

## Global constraints
- Follow `CLAUDE.md`. Tokens in `css/app.css` `:root`; 44 px touch targets; one filled button per screen; no motion under reduced motion; plain, specific wording.
- three.js 0.160.0 only. No paid services, no downloaded images, no copied characters.
- Keep every existing element id: tests, knit mode and other scripts use them. Move elements, don't recreate them.
- Print, PNG export, pattern import and stitch textures don't change.
- Fix a test's setup when a control has moved. Never loosen what a test checks; if a check contradicts the spec, replace it with the spec's check and name it in the report.
- Each lane adds its own script/link tags, `sw.js` `SHELL` lines and `MAP.md` lines, and bumps `CACHE`. The lead settles the overlaps when merging.
- Leave `docs/explore/studio/lane2-room*.png` and other test-rewritten pictures uncommitted.

## Contracts between lanes
- **The mat on screen is `#stage`'s inner box** (`getBoundingClientRect()` less borders), all sage, whatever the project's size. The board is `#cvWrap` inside it. Oak surrounds it on all four sides.
- **`body.to-studio`** is set by the 3D move lane from the start of the hand-off until the design screen is back. The screen lane fades its controls out under it (150 ms; instant under reduced motion).
- **`#view3dBtn`** gets `aria-busy="true"` from the 3D move lane while it waits; the screen lane styles that state.
- **`layout.tableW`/`tableD`/`matW`/`matD`** are set by the 3D move lane; the room lane only reads them.
- **`createPost(THREE, renderer, scene, camera, quality)`** and **`buildRoom(THREE, renderer, layout, quality)`** keep their signatures. `post.setSize(1, 1)` must work. The room lane reads `studio.layout` and `studio.t` when it draws.

## Review focus
1. Zoomed far in or scrolled, then 3D: the picture must not jump. (Task M1)
2. Editing, then pressing 3D at once: 3D shows the edit. (Task M2)
3. Offline or a blocked CDN: the design screen works with no error message until 3D is pressed, then it says 3D couldn't load. (Task M2)
4. Changing project or going Home while the room is being built: no stale room, no error. (Task M2)
5. A narrow, short screen (844 × 390): bar, drawer and Delete can all be reached. (Task S2)

---

## Lane S: the screen (port 8821, branch `round3-screen`)
**Owns:** `index.html`, `css/app.css`, `css/board-frame.css`, `css/files-glass.css`, `css/name-popup.css`, new `css/glass.css`, new `js/bottom-bar.js`, new `js/settings-drawer.js`, `js/files-panel.js`, `js/library.js`, `js/name-popup.js`, `js/topmenu.js`, `js/pieces-ui.js`, `js/editor.js`, `js/board-draw.js`, `js/home.js`, `css/pattern-import.css`, and every test not named by another lane.

### Task S1: all table, names in Files
**Produces:** the `#stage` contract; `fitBoard()` in `js/editor.js` (zooms and centres so every piece shows, clear of the bottom bar).
- [ ] Tests in new `test/screen.test.js`, at 1440 × 900 and 390 × 844, watched failing first:
  - no visible area over 40 × 40 px on the design screen has the cream `--bg`, `--panel` or `--panel2` as its background; the page behind `#stage` is oak
  - `#stage`'s inner box is the same (±1 px) for Scarf, Hat and Whole sweater, and at least 80 % of the window's width
  - a scarf's centre is within 2 px of `#stage`'s centre horizontally
  - the mat's 1 cm and 10 cm lines run across the whole of `#stage`, in step with the board's own lines (±1 px)
  - a new project opens with all its pieces inside `#stage` and above the bottom bar; reopening a project keeps its saved zoom
  - `#crumb`, `#patName` and the app name aren't visible on the design screen
  - in Files, the open project's row has Rename and Folder; renaming changes `cur.name`, the row, and survives a reload
  - `#nameHelp` reads "You can rename it any time in Files."
- [ ] Implement, run, commit.

### Task S2: bottom bar, Settings drawer, liquid glass
**Produces:** `openDrawer(section)` / `closeDrawer()` in `js/settings-drawer.js`; `.glass` in `css/glass.css`.
- [ ] Tests, same file:
  - `#bottomBar` holds, in order, Paint, Fill, Erase, Pick, Shape, Move, Select, Add piece, colours, Undo, Redo; two rows under 600 px
  - the bar shows up to 4 colours, always including the chosen one; tapping the chosen one shows them all in a glass card
  - `#drawerTab` ("Settings") opens a drawer with folding sections Yarns, Size and grid, Picture, Pattern. ✕, Esc and a press on the mat close it, and that press doesn't paint. Focus goes in and comes back
  - Pattern holds Print / PDF, Export PNG, Duplicate, Clear stitches, Questions from the reader, stitch count and Saved; Delete has a full-width row of its own
  - every control id on the old screen still exists and can be reached. High contrast is in Yarns, the picture layer in Picture, zoom and stitch size in Size and grid
  - `#view3dBtn` is centred in the window (±2 px) on desktop and phone, and is no longer in the ⋯ menu
  - every visible button, tab, bar and drawer on the design screen has a `backdrop-filter` and a see-through background, except the one filled button
  - glass text has at least 4.5:1 contrast over the mat, over white stitches and over black stitches
  - all targets are at least 44 px; no sideways scroll at 390 and 320; at 844 × 390 Delete can be scrolled to
  - the selected piece's actions show in a glass bubble by the piece, inside `#stage`
  - in knit mode the drawer holds the knitting settings: open at first from 900 px up, closed on smaller screens; the knit bar works as before
  - opening the reader's questions closes the drawer
  - `body.to-studio` hides the bar, tabs and top buttons
- [ ] Implement with the smoky look of `--smoke*`; new glass tokens in `:root`. Remove the ⋯ menu if nothing is left in it, with its tests replaced by where its items went.
- [ ] Screenshots in `docs/explore/round3/built/`: `screen-{desktop,phone,sideways}.png`, `drawer-{desktop,phone}.png`, `scarf-desktop.png`, `knit-{desktop,phone}.png`. Look at each and fix what looks wrong.
- [ ] Full `npm test`, commit.

---

## Lane M: the move into 3D (port 8822, branch `round3-move`)
**Owns:** `js/studio/studio.js`, `camera-move.js`, `mat.js`, `seam-handles.js`, `assembly.js`, new `js/studio/warm.js`, new `js/studio/handoff.js`, `css/studio.css`, `css/studio-handles.css`, `test/studio.test.js`, `test/studio-handles.test.js`, `test/studio-assembly.test.js`, new `test/studio-handoff.test.js`, and one line in `test/helpers.js` `openApp`.

### Task M1: start exactly where the mat is
**Produces:** `studioStartPose()` in `handoff.js` → `{pxPerCm, matRect, boardCentre, screen}`; `studioCameraAt(t, layout, aspect, start?)`; `drawMatTexture(board, pxPerCm, sizeCm, origin)`.
- `pxPerCm = zoom * gsts / 10`; start height `(screenH / 2) / tan(fov / 2) / pxPerCm`, less the mat's own height; the board's place on screen is a view offset in x and y.
- The mat at t = 0 is `#stage`'s box in cm, and never smaller than the board. By t = 0.35 it is 88 % of the table's width and depth. Change its geometry and texture coordinates, not its scale, so 1 cm stays 1 cm and lines keep in step with the board.
- At t = 0 oak fills the rest of the screen; it draws back to the table's real edge by t = 0.35.
- [ ] Tests:
  - mat corners at t = 0 are within 2 px of `#stage`'s inner box; a piece's corner is within 2 px of `cellPoint`. At 1200 × 800 and 390 × 844, fitted, and for a scarf
  - zoomed in and scrolled: the piece corner check still holds
  - at t = 1 the mat is 88 % (±1 %) of the table for a hat and for a whole sweater
  - no background colour shows at any screen corner at t = 0
- [ ] Implement, run, commit.

### Task M2: built ahead, kept, no loading screen
**Produces:** `studioWarm()`, `studioWarmDrop()`, `studioDebug.warm` (true when the hidden room matches the board).
- Starts when the page is idle after a board opens, in short steps (load three, room, pieces, `compileAsync`, one drawing). `#studio` is `visibility: hidden` with its size kept, out of the tab order and hidden from screen readers. While hidden: no frames, renderer 1 × 1.
- An edit marks it stale (`touchHooks`); it catches up after 1.5 s without edits, or when 3D is pressed. Remake the room only if what `studioPlan` reads has changed.
- Drop it on Home, on changing project, on a lost graphics context, and when the page is hidden on a phone. Don't warm under data saver. `localStorage['stitchchart:warm'] = 'off'` turns it off; `openApp` sets that, and the new tests turn it back on.
- 3D pressed: if not ready, the design screen stays and the button is `aria-busy`. Then show the t = 0 picture, fade it in over 150 ms, then move. Back: ease zoom, turn and flip back to nothing while the move reverses, measure the mat again, fade out over 150 ms, keep the room.
- [ ] Tests:
  - from pressing 3D to t = 1 and back, no visible element ever says "Loading" (MutationObserver), warm, and pressed early with three.js delayed 1.5 s
  - pressed early: `#cv` stays visible and the button is busy
  - a second open uses the same renderer and room; opening when warm reaches its first frame within 500 ms
  - no `requestAnimationFrame` drawing while hidden (count `studioDraw` calls over 1 s)
  - paint a cell and press 3D at once: the piece's texture has the new colour
  - CDN blocked: no message or toast until 3D is pressed; then "Couldn't load the 3D view. Check your connection and try again." and the design screen still works
  - change project and go Home mid-build: no page errors, and 3D then shows the right pieces
  - turn and pinch in 3D, go back: the last picture lines up as in M1, `#studio` is hidden, painting works
  - reduced motion: a fade only
- [ ] Implement, run, commit.

### Task M3: the 3D controls on phones
- [ ] Tests at 390 × 844, 844 × 390 and 1200 × 800, on a whole sweater at t = 1:
  - no seam handle or bar overlaps the sweater's box on screen by more than 5 % of its area, and no handle is off screen
  - no button's `scrollWidth` is more than its `clientWidth`; all are at least 44 px; no two controls overlap
  - `#studioBar`, its buttons and `#studioBack` have a `backdrop-filter`
- [ ] Implement: handles sit at the garment's outer edges with a short line to their seam; the bar goes where the garment isn't. Smoky glass, matching `css/files-glass.css`.
- [ ] Screenshots in `docs/explore/round3/built/`: `move-{0,02,05,1}.png`, `3d-{phone,sideways}.png`. Look at each and fix what looks wrong.
- [ ] Full `npm test`, commit.

---

## Lane R: the room (port 8823, branch `round3-room`)
**Owns:** `js/studio/room.js`, `lighting.js`, `post.js`, `mirror.js`, `layout.js`, `books.js`, new `js/studio/room-extras.js`, `test/studio-room.test.js`, `studio-light.test.js`, `studio-mirror.test.js`, `studio-layout.test.js`, `studio-together.test.js`, new `test/studio-extras.test.js`.
**Start from:** `docs/explore/round3/room/notes.md` and the prototype in the `room-explore` copy (reference only: write it again, test-first).

### Task R1: mirror, light, dust, candles, blur
- [ ] Tests:
  - the mirror's centre is x = 0 and, within 2 cm, halfway between the wainscot's top and the crown moulding's bottom. Its frame ends at least 8 cm below the moulding, for a hat, a whole sweater and a sweater at gauge × 0.5, upright and wide
  - no object named for dust or motes; `lights.tick()` returns false; window beams remain
  - no candle, wax or flame; ink pot and quill remain
  - the picture's average brightness at t = 1 is 10–35 % above the same view before the change (record the old number in the test), and white stitches don't clip
  - blur: shelf edges at t = 1 are softer than with blur off; the garment, mat and table are the same with it on or off; none at t = 0; it goes when `post.note` drops the bloom
- [ ] Implement. Values from the notes, except the blur radius: 0.0007 of the picture's height, about half the prototype's "light".
- [ ] Run, commit.

### Task R2: yarn, cat, painting, armchairs
**Produces:** `buildRoomExtras(THREE, renderer, plan, quality)` → `{group, dispose()}`, added by `buildRoom`; named parts `yarn`, `cat`, `painting`, `armchair-left`, `armchair-right`.
- [ ] Tests:
  - at least 4 groups of yarn balls on shelves, none passing through a book or a shelf (box checks)
  - the cat is on the right bookcase, wholly in view at 1440 × 900 and not behind the garment; black and white, no words or logo
  - the watercolour is on the right side wall (x > 0, facing −x) and in view at 1440 × 900. It isn't on the back wall
  - a deep-blue wingback in each back corner, clear of table, desk and bookcases; at least half of each in view at 1440 × 900
  - phone budget: at most 100 draw calls at 390 × 844 at t = 1; `dispose()` frees every geometry and texture (`renderer.info.memory` returns to where it was after two opens)
- [ ] Implement, merging by material with `roomMerge`; a simpler cat on phones. The painting must read as flowers although the wall is seen at an angle: move it along the wall, or make it larger, until it does.
- [ ] Screenshots in `docs/explore/round3/built/`: `room-{desktop,phone,sideways}.png`, `room-big-sweater.png`, `room-cat.png`, `room-painting.png`. Look at each and fix what looks wrong.
- [ ] Full `npm test`, commit.

---

## Merge (lead)
1. Room, then the 3D move, then the screen: review the diff and pictures, merge, `npm test`, send conflicts back to that lane.
2. With all three in: check the hand-off against the new `#stage`, the shared glass, and phones. Fresh reviewer on the whole branch.
3. Screenshots to Alissa. Push only on her yes.
