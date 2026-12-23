# Graphics round 4 implementation plan

> One Sonnet builder per lane, in its own worktree and branch, test-first, committing often. The lead reviews and merges one lane at a time and runs the full suite after each.

**Goal:** build `docs/2026-12-22-graphics-round-4-design.md`.
**Stack:** plain HTML/CSS, classic scripts sharing globals, three.js 0.160.0, `node:test` + Playwright on Node 22.

## Global constraints
- Follow `CLAUDE.md` and the design. Alissa's picks are in `docs/explore/round4/options/picks.md`.
- Start from your lane's prototype and `notes.md`, but write clean code: no `window` switches, no unused options.
- No paid services, no new downloads, no copied characters. Print, PNG export and pattern import don't change.
- Edit only the files your lane owns. Need a change elsewhere? Say so in your report. Don't touch `index.html`, `sw.js` or `MAP.md`; put the lines you need in your report. P is the exception.
- Never loosen a check. If a check contradicts the design, replace it with the design's check and name it in the report.
- Run your own test files while working, and the full suite once before reporting, in 4 groups at most at a time, each on its own port in your range.
- Take pictures at 1440 x 900, 390 x 844 and 844 x 390, look at them, and fix what looks wrong. Save them in `docs/explore/round4/built/<lane>/`.
- Do not commit pictures that old tests rewrite. Commit messages end with the co-author line in `CLAUDE.md`. Never push.

## Drawing budget (end of move, computer / phone)
Whole room at most 60 draw calls and 120k / 60k triangles; whole frame at most 100 calls on a phone. Shares: mirror 30k / 15k; both chairs 17k / 9k; cat 6k / 2.5k; all yarn 22k / 8k; side decor 3k; ceiling 200.

## Contracts
- `buildRoom(THREE, renderer, layout, quality)`, `createPost(...)`, `studioPlan(layout)` keep their signatures.
- `layout.tableW, tableD, matW, matD` are set in `studio.js` by lane T and only read by others.
- `buildArmchair(THREE, {phone})`, `extrasCat(THREE, plan, phone, cuts)`, `extrasYarn(THREE, plan, phone, cuts)`, `roomCeiling`, `roomTable`: made by P with today's look, then filled in by their lanes.
- `loadStudioTextures(THREE, quality)` (P) returns a promise of named textures, kept until 3D is torn down; `disposeMaterial(m)` frees every map on a material.
- `piece.rib` (S): number of rib rows at the piece's bottom edge; missing means none.

## Review focus
1. Zoomed in or scrolled, then 3D: glides to fitted, and her zoom and scroll come back afterwards. (T)
2. Old saved sweaters: open, look right, no added rib, no changed stitch counts. (S)
3. Dragging empty mat never paints, never drops a selection on a mere drag, and a tap still behaves as today. (Z)
4. Wood picture missing or offline: the table falls back to a drawn wood, no error. (P, T)
5. Very long and very small pieces: table never over 320 cm or under 160 x 90, chairs clear of it. (T, R)

## Lane P: preparation (first, alone; ports 8821-8824)
- [ ] Move, with no visible change: armchairs to `js/studio/armchair.js`; cat to `room-cat.js`; yarn to `room-yarn.js`; painting and side decor to `room-decor.js`; ceiling to `room-ceiling.js`; table to `room-table.js`. Split `test/studio-extras.test.js` the same way: `studio-chairs`, `studio-cat`, `studio-yarn`, `studio-decor`.
- [ ] `js/studio/textures.js` as in Contracts, colour maps in sRGB, others not; counts stay flat over three reopens.
- [ ] Phone quality by the screen's short side (under 600), tested at 844 x 390.
- [ ] `sw.js`: three.js and `wood/` in their own long-lived cache that a `CACHE` bump keeps; a failed optional file doesn't fail the install.
- [ ] Shrink mahogany to `wood/mahogany-color.jpg` (1024) and `wood/mahogany-normal.jpg` (512), with `wood/LICENSE.txt` (source, CC0), from the folder named in your brief. Empty new files for later lanes: `js/mat-art.js`, `js/studio/pose.js`. All in `index.html`, `sw.js`, `MAP.md`.

## Then side by side
**S, sweater** (8831-8834): `js/home.js`, `js/stitch-texture.js`, `js/studio/assembly.js`, `garment-shape.js`, `garment-trim.js`, their tests.
- [ ] Tests from `options/sweater/notes.md`, plus: average colour of a plain tile within 3 % of today's for five yarn colours; rib only for `piece.rib`; print and PNG export unchanged; a sleeve with no cap still joins the body.

**A, arrows** (8841-8844): `js/studio/seam-handles.js`, `css/studio-handles.css`, the `.seam-*` rules in `css/app.css`, `test/studio-handles.test.js`.
- [ ] Tests from `options/seams/notes.md`; on a phone no two arrows look chained; the button is hidden for pieces without seams.

**C, armchairs** (8851-8854): `js/studio/armchair.js`, `test/studio-chairs.test.js`. Style B only.

**K, cat and yarn** (8861-8864): `room-cat.js`, `room-yarn.js`, their tests.

**R, room** (8871-8874): `layout.js`, `camera-move.js`, `mirror.js`, `room.js`, `room-ceiling.js`, `room-decor.js`, `lighting.js`, tests `studio-layout`, `studio-mirror`, `studio-room`, `studio-light`, `studio-decor`, `studio-together`.
- [ ] Tests from `options/mirror/notes.md` for wide screens. Upright (width/height under 0.9): sweater 84-90 % of the width; mirror and cat in view; no bare floor behind the button bar. No jump in framing between the two.

**T, table and mat** (8881-8884): `js/mat-art.js`, `js/board-draw.js`, `css/board-frame.css`, `css/glass.css`, `js/studio/handoff.js`, `studio.js`, `warm.js`, `mat.js`, `room-table.js`, tests `mat`, `screen`, `studio-handoff`, `studio`, `phone`.
- [ ] Tests from `options/mat/notes.md`, mahogany, mat capped at 260 cm wide on both screens. Glide to fitted before 3D (0.3 s, instant under reduced motion).

**Z, dragging and zoom** (8891-8894): `js/editor.js`, `js/pieces-ui.js`, `test/zoom.test.js`, new `test/pan.test.js`.
- [ ] Drag empty mat, any tool, mouse or one finger, moves the view; space + drag anywhere; at least a quarter of the board stays in view. The stitch under the pointer or pinch centre stays within 2 px at every zoom, including a board smaller than the screen; the slider keeps the centre.

## After those are merged
**F, scarf and blanket** (8821-8824): `js/studio/pose.js` and small hooks in `assembly.js`, `studio.js`, `camera-move.js`. Tests from `options/seams/notes.md`; length along the fold equals the real length; nothing below the table. Scarf shape: drawing 1 in `scarf-sketch.png` (confirmed); the middle length shows the back of the knitting.
**Review:** a fresh reviewer over the whole branch, fixes, full suite, pictures at the 13 sizes, then ask Alissa before publishing.

**Merge order:** P, C, K, A, S, Z, R, T, F.
