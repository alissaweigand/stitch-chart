# Stitch Chart map

Where everything lives. Read this first; update it in the same commit as any change it describes.

## Files

Page and shell
- `index.html` — all markup: top bar, library, work area (mat, bottom bar, piece bubble), Settings drawer (`#side`), dialogs, home, splash. Scripts load in the order below.
- `css/app.css` — every style. `:root` holds the oat and wool tokens: colours (`--bg --panel --panel2 --sunken --ink --ink2 --line --accent --accent-bright`), `--radius*`, `--space-*`, `--shadow-1/2`, `--dur`/`--ease-out`, `--font-head` (Fraunces) / `--font-body` (Figtree). Motion is off under reduced motion.
- `sw.js` — offline cache. `SHELL` lists every file; bump `CACHE` when files change. three.js and the wood pictures (`EXTRAS`) sit in their own cache (`KEEP`), used cached-first and kept across bumps, so give a changed picture a new name; one that can't be fetched doesn't stop the install.
- `wood/` — `mahogany-color.jpg` (1024) and `mahogany-normal.jpg` (512), from Poly Haven, CC0 (`wood/LICENSE.txt`).
- `manifest.webmanifest`, `icons/` — install as an app.

Scripts, in load order (classic scripts sharing globals)
- `js/core.js` — `$`, `uid`, `NS` (no-stitch), `hatch`, store, `load`/`save` (IndexedDB), `touch` + `touchHooks`, `patternHooks` (pattern opened/closed), `swallowPress` (a press that only closes a card or panel: every touch is then ignored until all fingers lift), `packCells`/`unpackCells`, `dailySnapshot`, `newPattern` (a board with one 40 × 50 `rect` piece), `aspect`/`cellW`/`cellH`.
- `js/yarns.js` — yarn shelf and yarn colours: `addYarn`/`updateYarn`/`deleteYarn`, `mergeYarns`, `linkSwatch`/`unlinkSwatch`, `displayColour`, `paintCell` (solid, multicolour speckle, high contrast), `renderYarns`, "Add a yarn I bought" flow (`byQuery`, `readYarnPhoto`), helper address (`stitchchart:helper`).
- `js/yarn-colours.js` — colour maths and photo reading: `srgbToLab`, `deltaE00`, `extractYarnColours`.
- `js/stitch-texture.js` — 3D stitch textures: `buildTextures` (front/back tiles ≤4096 px, each with a `bump` map), `defaultKnitType`, `stitchSprites` (one shading stencil per stitch size), `drawKnitStitch` (upright columns: shadow between stitches, only a hint of the V; `KNIT_SHADE` keeps the average colour; drawn in a 1×1 box stretched to the gauge), 2 x 2 rib on a piece's bottom `piece.rib` rows, `drawPurlStitch`, `fastTile` (stitches < 6 px, no bump).
- `js/joins.js` — joins on pieces knit in the round, worked out from the cells (never stored): `joinEdges` (stitch edges beside a no-stitch gap, plus the left and right edges of the chart it is given; on a piece view that is the piece's own box), `drawJoins` (dashed teal `JOIN_COLOR`, called from `draw`, not in print/export; on a board it loops over round pieces, `joinEdges(pieceView(...))` shifted by the view's `q0`/`r0`).
- `js/board.js` — the board model: every pattern is a board, pieces are the 4-connected islands of non-NS cells. `BOARD_MARGIN` (12), `PIECE_GAP` (6), `findIslands`, `ensurePieces` (on open: old patterns → one record per island, records matched by `box`, then `padBoard`), `refreshPieces` (after edits, from `touch`: does nothing while no cell has changed between stitch and mat, checked against the cached owners; otherwise records follow the cells they owned; bigger part keeps a split, bigger record wins a merge), `forgetIslands` (after undo), `pieceAt`, `pieceIsland`, `pieceView` (a piece as a pattern-shaped object: `Object.create(board)` with its own cropped `cells`/`cols`/`rows`, `images: []`, and `knit`/`round`/`note` writing to the record, `updated`/`zoom` to the board), `padBoard` (12 cells of mat all round; pictures and boxes shift with the stitches), `gridShift` (how far the grid has slid, for undo), `movePiece`/`removePiece`/`resizePiece` (work on a copy, refuse with false if the piece would touch another; resize adds/removes rows at the top and columns at the left); `stackSleeves` (sleeves under Back and Front).
- `js/mat-art.js` — the mat's art and ruler (`#matFrame`), the mahogany table (`tableWood`, the `#tableWood` canvas), `matApply` (260 cm cap through `--mat-side`) and `matFit()` (the fitted view in numbers, shared by screen and 3D); `floorArt`: the floor past the table's edge (`#tableFloor` on the design screen, `beyondTable` in `handoff.js`).
- `js/board-draw.js` — how the board looks on screen (never in print/export/piece views): `selPiece` (selected record id), `drawMat` (sage `MAT`, 1 cm and 10 cm lines from gauge, visible range only), `drawPieceDecor` (soft shadows + blank-stitch fill from the live cells, so Shape strokes show while dragging; stitches no cached island owns yet get minor grid lines, outline of the selected piece), `drawPieceGrid` (grid lines only on edges touching a stitch, major counted from each piece's bottom-right), `drawBoardNumbers` (selected piece's own rows and stitches). `drawMat` also calls `matSurface` and `matEdge`. Called from `draw` when `!forExport && !p.board`.
- `js/seams.js` — lettered seams A–F between sweater pieces, worked out from piece kinds, arms and shapes (never stored): `pieceEdges(view, kind)` (side/arm/shoulder or cap/under, view coords, hem/cuff or outer corner first), `boardSeams(p)` (pairing table, ticks via `seamTicks`; cached per island cache, `ticks` holds two lists per pair), `drawSeams` (terracotta A/B, plum C/D, teal E/F; board only, called from `draw` when `mat`, hidden while a piece is dragged).
- `js/pieces-ui.js` — the Pieces tool and `#pieceBox`: `selectPiece`, `placePieceBox` (the bubble above or below the piece, always inside `openArea`, the mat nothing covers; scrolls inside itself when that is too small), `syncPieceFields` (size fields `#cols`/`#rows` show the selected piece and hide with none), `piecesDown/Move/Up` (drag preview is `pieceDrag`, drawn by `draw`/`board-draw.js`), `pieceEdit` (one undo step, refusal toast), rename, Remove, `fieldResize`. `#pieceKnit` calls `knitSelected`. `#pieceDup` is wired; `#piece3d` opens the 3D pane for the selected piece.
- `js/library.js` — folders and patterns list: `renderTree` (rename ✎ on every row; meta text: "n pieces" or the one piece's size), `openPattern`/`closePattern`, `deletePattern`, `drawThumb`, gauge/ratio controls, picture list.
- `js/editor.js` — the chart: `draw` (on the design board the canvas covers the whole visible mat), fitting (`fitZoom`, `fitBoard`, `zoomFloor`: the furthest out she can zoom is 2 px stitches, or whatever shows the whole board if less, never under 0.5; `syncZoomRange` gives the slider and size field the same floor; `centreBoard`, `matRoom`, `piecesBox`; new projects carry `p.fit` until first opened), tools (`setTool`, `flood`, `setCell`), palette (`renderPalette`), select/move, undo (`snap`/`restore`/`pushUndo`/`doUndo`; `restore` takes cells, boxes and which records exist from the snapshot; `doUndo`/`doRedo` then move the view by how far the grid slid (`gridShift` in `js/board.js`) so unchanged pieces stay put but keeps the live `name`/`knit`/`round`/`note`/`arm` of records that still exist: `keepLiveFields`), pointer gestures; `announceCarve` (end of a Shape stroke that changed cells: board padded back to the margin, and a new piece record is selected with toast "New piece: <name>"). space presses a focused button only when the keyboard reached it (`keyFocus`). Where the board sits on the mat: `viewPos`/`placeView`/`viewLimits` (`#cvWrap` margins make the scroll range; half the pieces' box each way always shows), `panTo`, `shiftView`, `setZoom`/`zoomToValue` (the held stitch stays put), mat drag and space + drag (`onMat`, `toolDown`). Board-level fields (name, folder, gauge, major, numbers) are written to `cur.board || cur`, so they survive while knitting.
- `js/pictures.js` — tracing pictures: `setImage`, crop (`openCrop`), fill from picture (`pixelate`, B/W uses darkest/lightest swatch).
- `js/knit.js` — knit mode, on one piece: `knitPiece(rec)` sets `cur` to the piece's view and `lastKnit`, `knitSelected` (`#knitBtn`; toasts `PICK_MSG` with no piece), `stopKnit` puts `cur` back to the board; `startKnit`, row flipping (`isMirrored`), front/back badge, done rows, skipped-row warning, wake lock, preview.
- `js/backup.js` — backup file and restore (`mergeBackup`), daily snapshots (`restoreSnapshot`).
- `js/sync.js` — GitHub sync to the private data repo: `syncNow`, `putFile`, token in `stitchchart:ghtoken`.
- `js/print.js` — print / PDF pages: `printPages` (the knitted or selected piece; with none, every piece in turn) and `printPiecePages` (one view).
- `js/view3d.js` — 3D view in `#pane3d` above the chart: `open3D`/`close3D` (shows one piece view: `view3dTarget` picks the given view, the selected piece or the only piece, else toasts `PICK_MSG`; `show3D` serves `#piece3d` (the top-bar `#view3dBtn` opens the studio); `v3.pieceId` remembers the piece; `v3Open` counter: an open overtaken by a close or newer open while loading does nothing), round pieces as a closing tube (`roundRings`: radius per round from its live stitches; `buildTube`; `applyInsideOut`, Flip = "Turn inside out"), pixel budget `v3dPpr`/`v3dRowPx` (rows squash down to 1 px on the biggest charts), lost graphics context message and redraw (`webglcontextlost`/`restored` in `make3D`), `buildPiece`, `buildPlatform` (oak turntable + soft shadows), `placeCamera`, `flip3D`, `startGlide` (eases to a stop; off under reduced motion), knit type switch (writes `knitType` on the board), live refresh via `touchHooks` (rebuilds the view from the board; closes the pane if the piece is gone), follows the open pattern via `patternHooks`, `v3dDebug` for tests.
- `js/split.js` — the handle between 3D and chart: `setSplit`/`getSplit` (snaps shut below `MIN_3D_PX` = 96 px), `aria-valuetext` in `layoutSplit`, `showPane3d`, edge tab `#splitTab`, keyboard, remembered in `stitchchart:split`.
- `js/studio/` — the studio: the top-bar 3D button (`#view3dBtn`) opens a full-screen library room (`#studio`); plan `docs/2026-12-21-studio-3d-plan.md`. World in cm, origin at the table top's centre.
  - `js/studio/studio.js` — `openStudio`/`closeStudio`, the `studio` object (renderer, scene, camera, layout, `frameHooks`, `post`), `studioSmallScreen` (short side under 600: phone quality), `studioDraw` (the one screen draw; `studioDebug.cost`), `studioDebug` for tests, controls bar, the show / move / hide (150 ms fade, `body.to-studio`, `aria-busy` on the button while waiting). While still, it redraws only when `lights.tick` asks. Closes even if sync has deleted the project meanwhile; a waiting open is cancelled by Knit (`knitPiece`). Her zoom and view are put aside while 3D is open (`studioView`, `studioGlide`, `studioViewBack`); the chart takes no press while it glides.
  - `js/studio/warm.js` — `studioWarm` / `studioWarmDrop`: the room built hidden when the page is idle after a board opens, kept and brought up to date after edits; dropped on Home, another project, a lost graphics context, a hidden phone. No building step runs while a stroke or drag is held. `localStorage['stitchchart:warm']='off'` stops building ahead (tests set it). Waits for `loadStudioTextures` before the building steps.
  - `js/studio/layout.js` — `studioPlan(layout)`: where the room, mirror, chairs and camera stand. Roomy framing on wide screens, close framing with width/height under 0.9, blended between 0.9 and 1. `studioGold`: the gold material with its own small reflection. Design `docs/2026-12-22-graphics-round-4-design.md`.
  - `js/studio/camera-move.js` — `studioCameraAt(t, layout, aspect, start)`: from straight above the mat (with `start`, exactly as the design screen showed it) to a level view at 80 cm, lens-shifted (not tilted) per `studioPlan`, with the whole mirror above the floating sweater.
  - `js/studio/mat.js` — `drawMatTexture(board, fit, matCm, res)`: the whole mat with its ruler, no stitches; `drawMatShadow(w, d)`.
  - `js/studio/handoff.js` — `studioStartPose` (where `#stage` and the board are on screen) and `studioMakeHandoff`: the mat on the table at its real size; `studioPlaceTable(layout, fit)` (sets `mat`, `matW`, `matD`, `tableW`, `tableD`, `tableX`, `tableZ`); also the flat look at t = 0 (`studioFlat`: design-screen colours, even light, pieces as charted) that turns golden by t = 0.6, using `assembly.setFlat`.
  - `js/studio/books.js` — `buildBooks` (instanced books for the shelves) and room geometry helpers: `roomRand`, `roomBox` (rounded box), `roomMerge` (one mesh per material).
  - `js/studio/textures.js` — `loadStudioTextures(THREE, quality)` (promise of `{mahogany, mahoganyNormal}`, also in `studioTextures`; a picture that can't load is null; freed by `dropStudioTextures` when 3D is torn down) and `disposeMaterial(m)` (every picture on a material except the shared `envMap`). `room-table.js` puts it on the table.
  - `js/studio/room.js` — `buildRoom`: desk under the gold mirror, a bookcase each side, window left and painting right, outer bookcases, wainscot, side walls, floor, rug; adds `buildMirror`, `roomDecor` and `buildRoomExtras`. `roomBays`/`roomShelfY`: the open shelves. No lights here.
  - `js/studio/room-ceiling.js` — `roomCeiling(THREE, plan, mats, ts)`: boards and cross beams, one mesh (hidden while the camera is above it).
  - `js/studio/room-table.js` — `roomTable(THREE, tableW, tableD, mats)`: the work table.
  - `js/studio/room-extras.js` — `buildRoomExtras` places the things below (named `yarn`, `cat`, `painting`, `armchair-left`/`-right`, one or two meshes each) and holds what they share: `extrasMesh`, `extrasPlace`, `extrasTube`.
  - `js/studio/room-yarn.js` — `extrasYarn(THREE, plan, phone, cuts)`: wound yarn balls (painted core, raised strands, some loose ends) on five shelves, one mesh.
  - `js/studio/room-cat.js` — `extrasCat(THREE, plan, phone, cuts)`: the sleeping plush cat with mustard scarf and teal blanket (right bookcase), one mesh, patches and face painted on one sheet. Its shapes and sheets are kept between rooms (`catKept`); each room gets copies.
  - `js/studio/room-decor.js` — `extrasPainting` (watercolour on the back wall, not on phones) and `roomDecor` (three things on each side wall).
  - `js/studio/armchair.js` — `buildArmchair(THREE, {phone, leg})` (one blue velvet wingback: `velvet`, `wood`, `contact`; padded panels `achPad`, cushions `achCushion`, piping `achPipe`, baked shading `achBake`; shapes and pictures kept between rooms in `achKept`) and `extrasChairs` (one in each back corner, at `plan.chair`).
  - `js/studio/mirror.js` — `buildMirror`: gold rounded-rectangle frame to three-quarters of the wall (one mesh), its shadow, and the flipped, softly blurred, warm reflection; `studioRenderNow` refreshes it once the pieces leave the mat (rate-limited, forced at the end of the move).
  - `js/studio/lighting.js` — `buildLighting`: golden-hour sun, soft key on the sweater (`mainLight`, the only shadow caster), warm fill and wall wash, lamp lights, window beams; tone mapping. The light is still (`tick` returns false).
  - `js/studio/post.js` — `createPost`: draws the frame with bloom, a very light blur of the room behind the piece (end of the move), a warm grade and vignette; slow phones drop the bloom and the blur.
  - `js/studio/garment-shape.js` — `seamParts` (seam keys A–D, E/F-body, E/F-sleeve), `crossSection` (lens to ellipse), the invisible form a sweater is worn on (`gsForm`), sleeve line and tube (`gsArmLine`, `gsTube`), `flatTopSeams` (seams C and D for a flat-topped sleeve).
  - `js/studio/garment-trim.js` — `buildGarmentTrim`: rib bands at neck, hem and cuffs, and a cord on each armhole seam, shown once joined.
  - `js/studio/pose.js` — a scarf or blanket lies folded on the mat: `poseKind` (which pieces), `posePlan`/`poseAt` (the creases and where each point of the cloth is at k), `posePiece` (thickness, edge strips, soft shadow). `assembly.lying` is set then; `studioLyingView` in `camera-move.js` looks down on it, and `studio.js` aims light and mirror at it and only lets it turn round. A Stand up / Lay flat button (`#studioStand`, `studioToggleStand` in `studio.js`, `assembly.setStand`, `studioMixCamera`) moves a folded piece between lying and the flat sheet hanging as before.
  - `js/studio/assembly.js` — `buildAssembly`: piece meshes that lift off the mat and join into a soft A-pose; `setT`, `setRound`, `armLine`. At most 120 × 160 vertices a piece, 90 × 120 on phones (the texture keeps every stitch).
  - `js/studio/seam-handles.js` — `mountSeamHandles`: one brass arrow per joined seam (out = rounder), saved in `board.seamRound`, with a hidden range input each for keys and VoiceOver; keeps arrows clear of each other, the Back button and the bar by sliding side and underarm dots along their seams; hides the Seam handles button when there are no seams. On an upright phone the arrows start hidden (`studio.js`).
- `css/studio.css`, `css/studio-handles.css` — studio and seam-handle styles.
- `js/pattern/` — Import a written pattern (sweaters with set-in sleeves); design and plan `docs/2026-12-21-pattern-import-*.md`. Read on the device; the text is never sent.
  - `js/pattern/read.js` — `readPattern(text, {size})`: sizes, gauge, steps per piece, questions, assumptions, plain-English lines, or a `refusal` for other sweater kinds. Needs `shape.js` loaded: what the shaper can't carry out becomes a question.
  - `js/pattern/glossary.js` — `GLOSSARY` of knitting shorthand and `plainLine`.
  - `js/pattern/shape.js` — `shapePiece(steps, gauge)`: one piece's grid (row 0 at the top), `rowsByLine`, `assumptions`, `problems`.
  - `js/pattern/extract.js` — `readPatternText(file)`: the words from a PDF (pdf.js) or photo (Tesseract.js), loaded from the CDN on first use.
  - `js/pattern/import-ui.js` — the `#importDlg` dialog (opened by Home's `#importPatternBtn`) and `importPattern(text, size)`: a board through `boardFrom` with Back, Front, Left and Right sleeve, the pattern's gauge, rib notes and `p.importSource`; opens the reader panel if there are questions; `showWholeImport` zooms (down to 2) so every piece is in view, and calls `stackSleeves` (`js/board.js`) when one row can't fit; toasts the number of questions. Styles `css/pattern-import.css`.
  - `js/pattern/rebuild.js` — `readImported(importSource)` (reads again with her answers: edited words, gauge, rows for an unread line or a length, kept questions), `readerWarning(p, rec)` (the sentence knit mode's `#readerBanner` and printed pages carry), `answerReader` (one undo step; only changed pieces are rebuilt), `rebuildPiece`, `carryPaint`.
  - `js/pattern/questions-panel.js` — `#readerPanel` in place of the side panel (a sheet on phones, with the bottom bar above it; on a sideways phone the bar ends where the panel begins): `openReader`/`closeReader`, question cards, "What I assumed", plain English view, `showBand` (sets `readerBand`, drawn by `drawReaderBand` in `js/board-draw.js`); reopened by `#readerOpen`.
- `css/board-frame.css` — the table's edge on screen: the wood is its own canvas (`#tableWood`) behind the app and `--mat-side` caps the mat (`#stage`'s inner box is the visible mat); the board is centred on it, clear of the bottom bar. Knit mode keeps its paper inside an oak edge. CSS only, so never in print/export.
- `js/files-panel.js` — the files panel (the open project's Name `#patName` and Folder `#moveTo` sit in `#openProject` under its row; `renderTree` moves it there) over the mat: `#filesTab` (left edge; phones use `#libToggle`), ✕ `#filesClose`, Esc, outside press (a press on the chart does not paint), focus in and back. Opening and closing is just `.open` on `#library`.
- `js/name-popup.js`, `css/name-popup.css` — `askProjectName(p)` and `#nameDlg`: asked over a new board made from a preset or the blank tile (`js/home.js`); Cancel/Esc keep the default name.
- `css/files-glass.css` — the files panel and its tab: dark glass (`--smoke*` tokens in `css/app.css`), outlined buttons, 44 px rows, open pattern in the accent.
- `css/glass.css` — the design screen's layout and liquid glass: tokens `--top-h --edge --bar-space` (keeps the bottom ruler clear), top buttons (3D centred, `aria-busy` style), `#bottomBar`, the `#side` drawer, `#pieceBox` bubble, `body.to-studio` fade. `--glass*` tokens in `css/app.css`.
- `js/bottom-bar.js` — the bar's colours: which four show (`isExtraSwatch`, used by `renderPalette`), the all-colours card (`#palette.open`) closing on Esc or a press elsewhere.
- `js/settings-drawer.js` — `openDrawer('yarns'|'size'|'picture'|'pattern')`/`closeDrawer`, `#drawerTab`, ✕ `#sideToggle`, Esc and mat press (never paints), section summaries, knitting (drawer holds `#knitSide` and Print, open from 900 px), redraws when the mat changes size.
- `js/home.js` — splash (`runSplash`), home screen, 29 presets (`startPreset`, `boardFrom` (parts laid left to right through `addPiece`; "Whole sweater" is one board: Back, Front, Left sleeve, mirrored Right sleeve; `fitSleeves` stacks a new one's sleeves on an upright chart area when that shows it bigger), `patternFrom` (a one-part `boardFrom`), shape builders `grid`/`bodyPiece`; sweater presets set `piece.rib` (`RIB_ROWS`)).
- `js/main.js` — startup, runs last.

Yarn search helper (runs on Cloudflare, not on the site)
- `helper/yarn-helper.js` — Worker: `/search` (Tavily), `/photo`, `/image`; answers only the site's origin.
- `helper/SETUP.md` — setup steps for Alissa.

## Features → where

| Feature | Where |
|---|---|
| Drag the mat, space + drag | `js/editor.js` `onMat`, `panTo`, `placeView` |
| Zoom (pinch, Ctrl/⌘-scroll) | `js/editor.js` `zoomChartAt` (wheel, two-finger pointers, Safari gestures) |
| Folders, patterns, thumbnails, rename, choose folder | `js/library.js` `renderTree`, `drawThumb`; panel `js/files-panel.js` |
| Bottom bar, Settings drawer, glass | `js/bottom-bar.js`, `js/settings-drawer.js`, `css/glass.css` |
| Grid size, gauge, stitch ratio | `js/library.js` ratio controls; `js/core.js` `aspect` |
| Paint, fill, erase, pick, no-stitch | `js/editor.js` `setTool`, `setCell`, `flood` |
| Palette and swatches | `js/editor.js` `renderPalette`; yarn swatch menu `js/yarns.js` `openSwatchYarns` |
| Select and move (mat stays mat; `vacate`) | `js/editor.js` `liftSel`, `commitSel`, `deleteSel`, `nudgeSel` |
| Free carving (Shape makes/cuts/joins pieces) | `js/editor.js` `carveIds`, `announceCarve`; names from `js/board.js` `refreshPieces` |
| Pieces tool (select, drag, rename, remove, size fields) | `js/pieces-ui.js`; moves in `js/board.js` |
| Add piece (Front/Back/Sleeve/Rectangle) and Duplicate (mirror copy) | `js/pieces-ui.js` `addPieceOfKind` (a sweater part takes its neighbours' rib), `#addPieceDlg`, `#pieceDup`; `js/board.js` `placeFree`, `addPiece`, `duplicatePiece`, `nextArm` |
| Pieces, islands, mat margin | `js/board.js`; records in `p.pieces`; opened by `js/library.js` `openPattern`; kept in step by `js/core.js` `touch` |
| Undo / redo | `js/editor.js` `snap`, `restore`, `doUndo`, `doRedo` |
| Pictures behind the chart | `js/pictures.js`; list in `js/library.js` `renderImgList` |
| Knit mode (one piece at a time) | `js/knit.js` `knitPiece`; view from `js/board.js` `pieceView` |
| Yarn shelf, linking yarns | `js/yarns.js` `renderYarns`, `linkSwatch` |
| Add a yarn I bought (search, photo) | `js/yarns.js` `byQuery`, `readYarnPhoto`; `js/yarn-colours.js`; `helper/yarn-helper.js` |
| Multicolour stitches, high contrast | `js/yarns.js` `paintCell`, `speckleHash`, `view.contrast` |
| Mat, shadows, piece grid, cm numbers, reader band | `js/board-draw.js`; called from `js/editor.js` `draw`; oak table edge `css/board-frame.css` |
| Seams (letters, ticks) | `js/seams.js`; drawn in `js/editor.js` `draw` |
| Joins on round pieces (chart lines) | `js/joins.js`; drawn in `js/editor.js` `draw` |
| 3D view | `js/view3d.js` (round pieces: `roundRings`, `buildTube`); textures `js/stitch-texture.js`; split handle `js/split.js` |
| Backup, restore, snapshots | `js/backup.js` |
| GitHub sync | `js/sync.js` |
| Print / PDF | `js/print.js` |
| Home, presets, splash | `js/home.js` |
| Name your project popup | `js/name-popup.js`, called from `js/home.js` |
| Import a written pattern (paste, PDF, photo) | `js/pattern/`; Home button `#importPatternBtn` |
| Questions from the reader | `js/pattern/questions-panel.js`, `rebuild.js`; banner `js/knit.js`, print line `js/print.js` |
| Studio (3D room, pieces join, seam handles) | `js/studio/`; button `#view3dBtn` |
| Offline / install | `sw.js`, `manifest.webmanifest` |

## Data

- IndexedDB `stitchchart`, store `kv`, key `library` = the whole store (folders, patterns, yarns, deleted tombstones). Old localStorage `stitchchart:v1` is migrated once.
- Snapshots: keys `snap:YYYY-MM-DD`, newest 14 kept.
- `p.pieces`: one record per piece `{id, name, kind, round, note, box, knit?}`; `box` only finds the island again on open. Undo snapshots (`snap`) carry `pieces`. `p.lastKnit` is the id of the piece knitted last (Home's Continue resumes it). Old top-level `p.knit`/`p.round` stay in the saved data but nothing reads them once a pattern has been opened.
- `p.importSource = {text, size, answers, version}`: kept on an imported pattern so it can be read again (`answers`: `gauge`, `rows`, `len`, `kept`, `edits`; the text itself is never rewritten); undo snapshots carry it with the gauge; travels with backups and sync like any pattern field.
- Pattern cells (packed runs): hex colour, `''` blank, `-` no stitch, `y:<yarnId>` a linked yarn. `p.yarns` keeps each pattern's own copy of its yarns.
- localStorage: `stitchchart:ghtoken` (sync key, never backed up), `stitchchart:helper` (search helper address), `stitchchart:contrast`, `stitchchart:split` (last 3D share of the height).

## Tests (`npm test`)

- `test/helpers.js` — local server on port `TEST_PORT` (default 8766), `THREE_LOCAL` (three.js for 3D tests), `openApp`, fake GitHub, `cellPoint(pg, q, r)` (page point of a board cell).
- `test/board.test.js` — islands → pieces, old patterns open as boards with the margin, split/merge keep records, undo, padding moves pictures, Select keeps mat as mat, old backup.
- `test/board-knit.test.js` — knit one piece, progress saves, round per piece, no piece chosen, print a piece, Continue, closing while knitting.
- `test/pieces.test.js` — Pieces tool: select, drag, refused move, rename, remove, size fields, undo, phone.
- `test/interface.test.js` — files panel, dark glass, oak edge, name popup, straight to the board. `helpers.js` `openFiles(pg)` opens the panel, `openSettings(pg, section)`/`closeSettings(pg)` the drawer, `closeName(pg)` dismisses the name popup.
- `test/regression.test.js` — core editing, restore old backup, sync, phone layout.
- `test/yarns.test.js` — shelf, linking, undo, deleting used yarns.
- `test/yarn-colours.test.js` — reading colours from photos.
- `test/helper.test.js` — the Worker's routes and refusals.
- `test/yarn-search.test.js` — the bought-yarn dialog and its messages.
- `test/render.test.js` — multicolour, high contrast, B/W fill.
- `test/texture.test.js` — 3D textures front/back, tiling, no-stitch, the V shape (meets at bottom, thin groove, stretches with the gauge), bump maps.
- `test/view3d.test.js` — 3D opens, flips, big and shaped pieces, live refresh, speed, closing mid-load, the biggest charts' pixel budget, lost graphics context, round pieces as a closing tube (hat crown, inside out, mitten without slider).
- `test/split.test.js` — 3D pane above the chart, handle drag, edges and tab, keyboard, remembered split, pattern switching, phone, tiny pane snaps shut, handle screen-reader label, 3D focus ring.
- `test/look.test.js` — palette, contrast (incl. High contrast button), button spacing and size, motion (incl. dialog backdrop), no sideways scroll.
- `test/screen.test.js` — the all-table design screen: no cream, one mat size, fit, mat lines, bottom bar, Settings drawer, rename in Files, glass, contrast, touch sizes, piece bubble, knit drawer, 3D hand-off styles.
- `test/joins.test.js` — round pieces' closing edges, dashed lines on round charts only, none in print/export.
- `test/studio-pose.test.js` — folding: which pieces, lengths kept, nothing under the table or through itself, front/back/front, framing at three sizes, the move and back.
- `test/pan.test.js` — dragging the mat, its limits, taps, space + drag, one finger, resize, piece drop, knit and back.
- `test/zoom.test.js` — Ctrl-scroll, pinch, Safari gestures, clamp from the zoom floor to 80, no paint on a two-finger pinch, picture layer, knit mode.
- `test/phone.test.js` — phone manners: seam handles start hidden upright, a new whole sweater stacks its sleeves, the piece bubble is never covered.
- `test/studio*.test.js` — the studio: shell and move, room and mirror, the cosy things (`studio-yarn`, `studio-cat`, `studio-decor` with the room's phone budget, `studio-chairs`), pictures and phone quality (`studio-textures`), light, assembly, seam handles, and `studio-together` (the whole sweater joined in the room, framing per screen size, turned phone, hat, drawing budgets, still when nothing changes); `studio-layout` is the plan's numbers.
- `test/pattern-read.test.js`, `test/pattern-shape.test.js`, `test/pattern-extract.test.js` — the reader, the shaper, and text from PDF and photo.
- `test/pattern-import.test.js` — the import dialog to a board: pieces, seams, studio, refusals, PDF and photo, phone, offline list.
- `test/pattern-questions.test.js` — the reader panel, answering and undo, paint kept, knit banner, print line, board fit after import, phone.
- `test/sw.test.js` — the offline list and the kept cache.
- `test/studio-helpers.js` — `studioPage`, `stripes`, `openEnd`, `shot`, `onScreen`, `box`, `inFrame`, `overlap` for studio tests and screenshots.
- `test/map.test.js` — this file stays complete.
- `test/fixtures/backup-v1.json` — an old backup for restore tests.
