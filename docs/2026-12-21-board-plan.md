# The Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Workers follow `.claude/agents/builder.md`.

**Goal:** Every pattern becomes a board: one big chart on a sage cutting mat, holding one or more pieces (islands of stitches) that can be added, moved, duplicated and knitted one at a time, with lettered seams between sweater pieces.

**Architecture:**
- **The board is the chart.** The board is the existing pattern grid (`p.cells`), with mat cells as `NS`. Pieces are worked out from the cells (4-connected islands) in a new `js/board.js`. Only `p.pieces` records are stored: names, kinds, progress.
- **Piece views.** Knit mode, 3D, round joins and print work on a piece view: a cropped, pattern-shaped object whose writes go to the board and record. That lets `knit.js`, `view3d.js`, `joins.js` and `print.js` stay almost unchanged.
- **Seams.** Seams are worked out from piece kinds in a new `js/seams.js`.
- **Drawing and UI.** Mat drawing lives in `js/board-draw.js`; the Pieces tool and panel in `js/pieces-ui.js`.

**Tech Stack:** Plain JS classic scripts sharing globals, canvas 2D, three.js 0.160.0; Node 22 `node:test` + Playwright.

**Spec:** `docs/2026-12-21-board-design.md`

## Global Constraints

- **Script order.** New scripts load in this order, each added to `sw.js` `SHELL`:
  1. `js/board.js` after `js/core.js` and before `js/library.js`.
  2. `js/board-draw.js` and `js/seams.js` after `js/joins.js` and before `js/editor.js`.
  3. `js/pieces-ui.js` after `js/editor.js`.
- **Cache.** Bump `sw.js` `CACHE` once per task that changes files: v8, v9…
- **MAP.md.** Update it in the same task as the change it describes.
- **Mat cells.** Mat is `NS` (`'-'`). A blank `''` cell is a stitch. Pieces are 4-neighbour connected non-`NS` cells.
- **Constants.** `BOARD_MARGIN = 12` cells of mat on every side; `PIECE_GAP = 6` cells between a new piece and its neighbour. Moves and resizes need at least 1 mat cell between pieces.
- **Mat look.**
  - Base `#8FA88A`.
  - 1 cm lines `rgba(255,255,255,.16)` and 10 cm lines `rgba(255,255,255,.42)`, from gauge: 1 cm = `p.gsts/10` stitches wide and `p.grows/10` rows tall.
  - cm numbers in `rgba(255,255,255,.85)`, 11px Figtree.
- **Seam colours.** A/B `#B4592F` (terracotta), C/D `#5B3A6B` (plum), E/F `#1D9E75` (teal), at alpha .85. Line 3 px. Letter badge is a 9 px radius circle with a white 12px letter.
- **Print and export.** `draw(true)` and `printPages` draw no mat, seams, shadows or piece outline. NS stays hatched there, as today.
- **Copy.**
  - Refused move or resize: "Pieces need a gap of mat between them".
  - Remove asks: "Remove “<name>” from the board? Undo brings it back."
  - Knit with no piece chosen: "Tap a piece first, then Knit this piece."
- **Existing tests.** Tests whose pixel or cell positions move because of the 12-cell margin may be updated to aim at the same piece cell through the `cellPoint` helper (Task 1). Their assertions about behaviour are never weakened. Tests of behaviour the spec replaces (the Sweater folder, hatched NS on screen) are rewritten to the spec's new behaviour.

## Review Focus

- A board with no stitches at all (every cell NS) opens, shows the mat, and Knit, 3D and Print each say "Tap a piece first…" instead of throwing. (Task 1, Task 5)
- Undo after Move, Duplicate, Remove, Add piece or a size change restores cells, `p.pieces` and the board size together. Undo after a padding shift puts pictures back too. (Task 1, Task 3)
- An old backup (`test/fixtures/backup-v1.json`) restores and every pattern opens as a board with its knit progress on its piece. (Task 1)
- Big boards stay fast: a Whole sweater board (about 420 × 200) repaints a stroke in under 50 ms of script, and island matching runs once per edit, not once per cell. (Task 1, Task 8)
- Leaving knit mode (or closing the pattern while knitting) always puts `cur` back to the board, so a later edit never lands on a piece view. (Task 5)

---

### Task 1: Board model: islands, piece records, opening old patterns, margin, undo

**Files:** Create `js/board.js`, `test/board.test.js`; modify `js/core.js` (`touch`), `js/library.js` (`migrateImages`/`openPattern`), `js/editor.js` (`snap`, `restore`, `commitSel`, `deleteSel`, `resizeGrid` guard), `test/helpers.js` (`cellPoint`), `index.html`, `sw.js`, `MAP.md`, and existing tests whose positions move.

**Interfaces:**
- Produces, in `js/board.js`:
  - `BOARD_MARGIN`, `PIECE_GAP`.
  - `findIslands(p) -> {owner: Int32Array, islands: Array<{n, q0, r0, q1, r1}>}`. `owner[i]` is the island index or -1 for NS.
  - `ensurePieces(p)` runs on open:
    - It migrates old patterns (records from islands; the biggest gets `p.name`, `p.kind` mapped `'sweater-front'→'front'`, `'sweater-back'→'back'`, `p.round`, `p.note`, `p.knit`; others are "Piece 2"…).
    - It matches records by largest `box` overlap.
    - Then it calls `padBoard(p)`.
  - `refreshPieces(p)` runs after edits. It matches by the previous owner map, kept in a module `WeakMap`:
    - On a split, the bigger part keeps the record; the other part becomes `{name:'Piece n', kind:'other', round: same}`.
    - On a merge, the bigger record survives.
    - Records with no island are dropped.
    - Every `box` is updated.
  - `pieceAt(p, q, r) -> record|null`. `pieceIsland(p, rec) -> island|null`.
  - `padBoard(p) -> {dq, dr}`: resizes to `BOARD_MARGIN` on every side and shifts `p.images` x/y (`x += dq`, `y += dr*aspect(p)`) and record boxes.
  - Record shape: `{id, name, kind, arm?, round, note, box:{q,r,w,h}, knit?}`.
- Produces, in `test/helpers.js`: `cellPoint(pg, q, r) -> {x, y}`, the page coordinates of the centre of board cell `(q, r)`. It scrolls that cell into view first.

- [ ] **Step 1: Write the failing tests in `test/board.test.js`**
  - `an old pattern opens as a one-piece board`: seed IndexedDB with a 20×10 pattern (no `pieces`, `round:true`, `knit:{row:3, done:{1:1,2:1}}`) through `opts.init`, then open it. Assert:
    - `cur.pieces.length === 1` and the piece has the pattern name, `round === true`, `knit.row === 3`;
    - `cur.cols === 20 + 24` and `cur.rows === 10 + 24`;
    - the stitch at the old `(0, 0)` is now at `(12, 12)`;
    - `pg.errors` is empty.
  - `two islands become two pieces`: a pattern with two blocks separated by an NS column. Assert two records, the bigger named after the pattern and the other "Piece 2".
  - `painting keeps names; carving splits; bridging merges`:
    - Paint inside the piece; the record id is unchanged.
    - Shape a full NS column through it; there are 2 records, the bigger keeps id, name and `knit`.
    - Undo; there is 1 record with the original id again.
  - `padding moves pictures with the stitches`: add a picture at `x:3, y:4`, migrate. Assert `x === 15` and `y === 4 + 12*aspect(cur)`.
  - `select never turns mat into fabric`: on a one-piece board, select a box half on mat and half on the piece, move it 2 cells right, commit. Assert that cells left of the piece that were NS are still NS, and that no new island appeared outside the original piece's box ∪ the moved box.
  - `old backup restores as boards`: restore `test/fixtures/backup-v1.json` as `regression.test.js` does. Every pattern opened has `pieces.length >= 1`, and the knit row is kept on a piece where the fixture had one.
- [ ] **Step 2:** Run `PATH=/opt/homebrew/opt/node@22/bin:$PATH node --test test/board.test.js` → FAIL (`ensurePieces` not defined).
- [ ] **Step 3: Implement `js/board.js`.**
  - `migrateImages` (or `openPattern`) calls `ensurePieces(p)`.
  - `touch()` calls `refreshPieces(cur)` first, when `cur && !cur.board` (piece views have `board`; see Task 5).
  - `snap()` adds `pieces: JSON.parse(JSON.stringify(cur.pieces||[]))` and the images' positions (already there). `restore()` puts them back, then `refreshPieces`.
  - `commitSel`/`deleteSel`: lifted NS cells don't overwrite where they land. A vacated cell becomes `''` if any 4-neighbour is a stitch after the move, else `NS`.
  - `resizeGrid` is not called on boards by the size fields (Task 3 replaces those). Keep the function for now.
- [ ] **Step 4:** Run the file → PASS. Then run `npm test`, and fix tests broken only by the margin by aiming them through `cellPoint`.
- [ ] **Step 5:** Commit.

### Task 2: The mat look

**Files:** Create `js/board-draw.js`, `test/mat.test.js`; modify `js/editor.js` (`draw`), `css/app.css` (if `#stage` needs the mat colour behind the canvas), `index.html`, `sw.js`, `MAP.md`.

**Interfaces:**
- Consumes `findIslands`, `pieceAt`, `cur.pieces`.
- Produces:
  - `drawMat(x, p, cw, ch, q0, q1, r0, r1)`.
  - `drawPieceDecor(x, p, cw, ch, selId)`: shadows, and the outline of the selected piece.
  - `drawBoardNumbers(x, p, cw, ch, m, selId)`: cm numbers on the top and left margins, and the selected piece's own row numbers (1 at its bottom) on its right and stitch numbers below it.
  - Global `selPiece`: a record id or `null`, declared in `board-draw.js`.

- [ ] **Step 1: Write the failing tests in `test/mat.test.js`**
  - `the board sits on a sage mat`: New pattern. The pixel at board cell `(2, 2)` (mat) is within ±12 of `#8FA88A` per channel, ignoring line pixels: sample the cell centre. A stitch cell is not sage.
  - `no-stitch inside a piece shows the mat`: Simple beanie. A crown NS cell's centre is sage.
  - `mat lines follow the gauge`: with `gsts:20`, the vertical 10 cm lines are `20 * cellW` px apart. Find two bright-line columns along a mat row and assert the spacing ±1 px. With `gsts:10` the spacing halves.
  - `grid lines only on pieces`: no minor grid-line colour on mat pixels.
  - `print and export have no mat`: `draw(true)` has no sage pixels, and still has the hatch on NS cells.
  - `numbers`: with a piece selected, `drawBoardNumbers` writes the piece's row 1 beside its bottom row. Assert through a spy on `CanvasRenderingContext2D.prototype.fillText` collecting `(text, y)`: the label `1` sits at the y of the piece's bottom row.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** In `draw`, when `!forExport && !p.board`:
  - Paint the mat over the whole board area first.
  - Skip NS cells in the cell loop.
  - Stroke minor and major grid lines only along edges touching a stitch cell. Major lines count from each piece's bottom-right, using `p.major`.
  - Call `drawPieceDecor` before the cells.
  - Replace the old numbers block with `drawBoardNumbers` (knit mode keeps the old numbers block unchanged).
- [ ] **Step 4:** Run → PASS. Then `npm test` and update `render.test.js` / `look.test.js` only where they assert the hatch on screen.
- [ ] **Step 5:** Commit.

### Task 3: Pieces tool: select, move, rename, remove, size fields

**Files:** Create `js/pieces-ui.js`, `test/pieces.test.js`; modify `index.html` (tool button `data-tool="pieces"`, side-panel section `#pieceBox`), `js/editor.js` (pointer handlers branch on `tool==='pieces'`; Paint and other tools set `selPiece` to the piece under the stroke's first cell), `css/app.css`, `sw.js`, `MAP.md`.

**Interfaces:**
- Consumes Task 1's functions and `selPiece`.
- Produces in `js/board.js`:
  - `movePiece(p, rec, dq, dr) -> boolean`: false if the moved island would touch or overlap another, or leave the board's top/left after padding is applied. Then `padBoard`.
  - `removePiece(p, rec)`: its cells become NS, then `padBoard`.
  - `resizePiece(p, rec, w, h) -> boolean`: rows are added or removed at the top, over the current top row's columns; columns at the left edge, over the current leftmost column's rows. False on touching.
- Produces in `js/pieces-ui.js`:
  - `selectPiece(id|null)`, which shows `#pieceBox` and fills the `#cols`/`#rows` fields with the piece's `box.w`/`box.h`.
  - Markup ids: `#pieceBox`, `#pieceName`, `#pieceDup`, `#pieceRemove`, `#pieceKnit`, `#piece3d`.

- [ ] **Step 1: Write the failing tests in `test/pieces.test.js`**
  - `tap selects, mat clears`: Pieces tool; click a piece → `selPiece` is its id and `#pieceBox` is visible with its name. Click the mat → `null`, box hidden.
  - `drag moves a piece`: on a two-piece board, drag piece 2 by 5 cells right. Its cells moved, its record id is kept, and the board is re-padded so the right margin is 12.
  - `a move that touches is refused`: drag piece 2 onto piece 1. The cells are unchanged and a toast says "Pieces need a gap of mat between them".
  - `rename and remove`: typing in `#pieceName` renames it. Remove asks with the exact copy; confirming removes the record and its cells become NS; undo restores both.
  - `size fields change the selected piece`: a 40×50 rect, Rows tall 60 → the record `box.h === 60`, with 10 new rows on top and the bottom row unchanged. Stitches wide 30 → `box.w === 30`. The fields are hidden with nothing selected.
  - `undo after move`: cells, pieces and `cols`/`rows` are all back.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Show the dragged piece at its offset while dragging (draw its cells shifted, the original spot as mat); commit on pointer up.
- [ ] **Step 4:** Run → PASS. Then `npm test` (the phone layout tests in `look.test.js` must still have no sideways scroll).
- [ ] **Step 5:** Commit.

### Task 4: Add piece and Duplicate

**Files:** Modify `js/board.js`, `js/pieces-ui.js`, `js/home.js` (export the builders for reuse; no behaviour change), `index.html` (`#addPieceBtn` in the toolbar, `<dialog id="addPieceDlg">` with buttons `data-kind="front|back|sleeve|rect"` and inputs `#rectW` = 40, `#rectH` = 50), `test/pieces.test.js`, `sw.js`, `MAP.md`.

**Interfaces:**
- Consumes `bodyPiece(back)`, `sleeve()` and `grid(w, h)` from `js/home.js`. They are defined later in load order, which is fine because they're only called on click.
- Produces in `js/board.js`:
  - `placeFree(p, w, h) -> {q, r}`: to the right of the rightmost piece, `PIECE_GAP` away, bottoms lined up; on an empty board, at the margin.
  - `addPiece(p, {name, kind, arm, round, note, cells, cols, rows}) -> rec`: stamps the cells, then refresh, then pad.
  - `duplicatePiece(p, rec) -> rec`: a left-right mirror. A sleeve's copy gets the other arm and that arm's name ("Right sleeve"/"Left sleeve"); others get "<name> copy".
  - `nextArm(p) -> 'left'|'right'`: the first free arm in board order, left first.

- [ ] **Step 1: Write the failing tests** (in `test/pieces.test.js`):
  - `add a front, back, sleeve, rectangle`: each lands without touching anything, `PIECE_GAP` right of the last piece with its bottom row aligned, and becomes selected. Kinds are `front`/`back`/`sleeve`/`rect`.
  - `sleeves get arms in order`: Sleeve twice gives "Left sleeve" `arm:'left'`, then "Right sleeve" `arm:'right'`.
  - `rectangle asks its size`: 30 × 20 → `box.w === 30`, `box.h === 20`.
  - `duplicate mirrors`: paint one stitch red at the piece's left column, Duplicate. The copy has red at its right column, sits beside the original, and its name is "<name> copy". For a sleeve the copy's arm is swapped.
  - `undo after add and duplicate` restores the board size and pieces.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.

### Task 5: Knit mode, print and Continue, one piece at a time

**Files:** Modify `js/board.js` (`pieceView`), `js/knit.js`, `js/print.js`, `js/home.js` (`renderContinue`), `js/library.js` (`closePattern`, tree highlight), `js/pieces-ui.js` (`#pieceKnit`), `test/board-knit.test.js` (new), `regression.test.js` where knit setup changes, `sw.js`, `MAP.md`.

**Interfaces:**
- Produces `pieceView(p, rec) -> view`, made with `Object.create(p)` so yarns, palette, gauge and zoom fall through to the board. Its own properties:
  - `board: p`, `piece: rec`, `q0`, `r0` (the box origin on the board), `cols`, `rows`, `images: []`, `name: rec.name`.
  - `cells`: the box cut out of the board, with other islands' cells turned to NS.
  - Accessors: `knit` and `round` read and write `rec`; `note` reads and writes `rec.note`; `updated` reads and writes `p.updated`.
- Produces `knitPiece(rec)`:
  1. Sets `cur = pieceView(board, rec)` and `p.lastKnit = rec.id`.
  2. Opens the knit dialog, or resumes if `rec.knit.opts` exists.
- `stopKnit()` and `closePattern()` restore `cur = cur.board` when `cur.board` exists.
- `#knitBtn` ("Knit this design") knits the selected piece. With exactly one piece, it knits that piece. Otherwise it toasts "Tap a piece first, then Knit this piece."
- `printPages`: with a piece selected, prints that piece's view. With none, prints every piece in turn, each page headed by the piece name.

- [ ] **Step 1: Write the failing tests in `test/board-knit.test.js`**
  - `knit one piece`: a two-piece board; select piece 2, Knit this piece. `cur.board` is the board; `cur.rows === piece 2's box.h`; the row label says "Row 1 of <h>". Mark 3 rows done. Leave: `cur` is the board again, piece 2's `knit.row === 4`, and piece 1 has no `knit`.
  - `progress saves and syncs`: after marking a row, the board's `updated` changed and a reload keeps `knit.row`.
  - `round choice belongs to the piece`: choose "In the round" in the dialog. `rec.round === true`, and the other piece is unchanged.
  - `no piece chosen`: a two-piece board, nothing selected, `#knitBtn` shows the toast with the exact copy; an empty board does the same.
  - `print a piece`: piece 2 selected; the print pages' header names piece 2 and the rows count is its `box.h`. With nothing selected, pages exist for both pieces.
  - `continue resumes the last knitted piece`: Home's Continue card says "Row 4 of <h>" for piece 2, and Keep knitting opens knit mode on piece 2.
  - `closing while knitting`: open another pattern mid-knit. `cur` is that pattern, and no error.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.

### Task 6: 3D and round joins per piece

**Files:** Modify `js/view3d.js` (open, live refresh), `js/joins.js` (`drawJoins` on boards), `js/pieces-ui.js` (`#piece3d`, and the top-bar 3D button using the selected or only piece), `test/view3d.test.js`, `test/joins.test.js`, `sw.js`, `MAP.md`.

**Interfaces:**
- Consumes `pieceView`.
- `v3.pieceId` remembers the piece shown. The live refresh hook rebuilds the view from `cur.pieces` and is a no-op when that piece is gone (close the pane).
- `joinEdges(p, …)` is unchanged and works on a view. `drawJoins` on a board loops over round pieces, with joins from `joinEdges(pieceView(p, rec))` offset by `(view.q0, view.r0)`.

- [ ] **Step 1: Update and add tests.**
  - `joins.test.js`: `joinEdges(pieceView(cur, cur.pieces[0]))` keeps every current assertion. The teal-pixel helper aims at the piece's left edge through `cellPoint`.
  - `view3d.test.js` new `3D shows the selected piece`: on a board with a hat and a rectangle, select the rectangle. `v3dDebug.round === false`; select the hat and press 3D, and it's `true`. All existing 3D tests pass with the margin.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.

### Task 7: Seams with letters and ticks

**Files:** Create `js/seams.js`, `test/seams.test.js`; modify `js/editor.js` (`draw` calls `drawSeams` on boards, not in export or knit mode), `index.html`, `sw.js`, `MAP.md`.

**Interfaces:**
- Consumes `pieceView`, `cur.pieces` (`kind`, `arm`).
- Produces:
  - `pieceEdges(view, kind) -> {side:[L,R], arm:[L,R], shoulder:[L,R]}` for `front`/`back`, and `{cap, under:[L,R]}` for `sleeve`. Index 0 is chart-left. Each edge is `Array<{q, r}>` in view coordinates, ordered so the first point is the end nearest the hem or cuff, or for shoulders the outer corner.
  - `boardSeams(p) -> Array<{letter, color, pairs: Array<[Array<{q,r}>, Array<{q,r}>]>, ticks: Array<Array<{q,r,n}>>}>` in board coordinates.
  - `drawSeams(x, p, cw, ch)`.
- **Edges from the shape:**
  - Armhole start per side: the first row going up whose outermost stitch on that side is further in than the row below's.
  - Shoulder: walk inward from the outer corner (the armhole's top row) along the topmost stitch of each column. Include columns until you have reached the piece's top row and the next column's top falls below it.
  - Cap start: the first row going up, above the widest row, that is narrower than the row below.
  - No narrowing: the whole side is `side`, and `arm` is `[]`.
- **Pairing**, using the first front, first back and sleeves by `arm`:

  | Letter | Pairs |
  |---|---|
  | A | front.shoulder[0] ↔ back.shoulder[1] |
  | B | front.shoulder[1] ↔ back.shoulder[0] |
  | C | right sleeve: cap's chart-right half (reversed, so it starts at the underarm) ↔ front.arm[0]; cap's chart-left half ↔ back.arm[1] |
  | D | left sleeve: cap's chart-left half ↔ front.arm[1]; cap's chart-right half ↔ back.arm[0] |
  | E | front.side[0] ↔ back.side[1]; right sleeve under[0] ↔ under[1] |
  | F | front.side[1] ↔ back.side[0]; left sleeve under[0] ↔ under[1] |

  A pair shows only when both sides exist.
- **Ticks:** `n = max(2, floor(min(lenA, lenB) / 10))`. Tick `i` (1..n) sits at index `round((i/(n+1)) * (len-1))` along each edge.

- [ ] **Step 1: Write the failing tests in `test/seams.test.js`.** Each builds a board with Add piece: Back, Front, Sleeve, Sleeve.
  - `six letters`: `boardSeams(cur).map(s => s.letter)` is `['A','B','C','D','E','F']`.
  - `shoulders pair the wearer's right`: A's front edge lies in the front's left half and its back edge in the back's right half.
  - `edges follow the shape`: the front's left armhole starts at its row 101 counted from the bottom (preset `armAt = 100`, zero-based). After Shape removes the bottom 20 rows of the front, it starts at row 81. The side seam then has 80 rows.
  - `ticks match`: in every pair both edges have the same number of ticks; side seams of 100 rows have 10.
  - `the right sleeve's front half goes to the front`: C's pair with the front armhole uses points with `q` greater than the cap's middle column on the right sleeve.
  - `seams need both sides`: a lone Front gives `[]`; Front + Back gives A, B, E, F with E/F having one pair each.
  - `drawn on the board only`: terracotta pixels near the front's shoulder on screen; none in `draw(true)` and none in knit mode.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Lines sit along the outside of the edge cells. Each pair gets one badge at its first point, plus tick marks (6 px across the edge) with their number beside them in 11px Figtree.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.

### Task 8: Home and library make boards

**Files:** Modify `js/home.js` (`patternFrom`, `startPreset`, the Whole sweater card), `js/core.js` (`newPattern`), `js/library.js` (tree size text), `regression.test.js` (Whole sweater test), `test/board.test.js`, `sw.js`, `MAP.md`.

**Interfaces:**
- Produces `boardFrom(name, parts: Array<{name, kind, arm?, round?, note?, g: {cols, rows, cells}, mirror?}>, folderId) -> p`. It lays the parts out left to right with `PIECE_GAP` between them, bottoms aligned, inside `BOARD_MARGIN`, and pushes `p` into the store.
- `patternFrom(...)` becomes a one-part `boardFrom`.
- Whole sweater is `boardFrom('Sweater', [Back, Front, Left sleeve, Right sleeve (mirror of sleeve(), arm right)])` at the top level (no folder). Its toast: "Back, front and both sleeves are on your Sweater board."
- `newPattern` makes a board with one 40 × 50 `rect` piece named "Untitled pattern".
- The tree shows "n pieces" when `pieces.length > 1`, else the piece's `box.w × box.h`.

- [ ] **Step 1: Write the failing tests.**
  - `whole sweater is one board`: the tree has one entry "Sweater" with "4 pieces", and the pieces in order are Back, Front, Left sleeve, Right sleeve, with sleeve arms left and right. `boardSeams` gives 6 letters.
  - `a single preset is a one-piece board`: Simple beanie has one piece with `round === true` and `kind === 'hat'`.
  - `new pattern`: one `rect` piece, 40 × 50.
  - `speed`: on the sweater board, a 30-cell paint stroke spends less than 50 ms in script, measured with `performance.now()` around `draw(); touch()` in page.
  - Rewrite `regression.test.js` line 120's test to expect one "Sweater" board with "4 pieces".
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.

### Task 9: Free carving

**Files:** Modify `js/pieces-ui.js`, `js/editor.js` (end of a Shape stroke), `test/pieces.test.js`, `MAP.md`.

**Interfaces:** Consumes `refreshPieces`. When a Shape stroke ends with more records than it started with, the new piece is selected and a toast says "New piece: <name>".

- [ ] **Step 1: Write the failing tests:**
  - `shape on the mat makes a new piece`: Shape-drag a 5×5 block on empty mat. The new record is named "Piece 2" with `kind 'other'`, it's selected, and the toast shows.
  - `cutting a piece in two`: Shape a full NS column through a rectangle with knit progress. The bigger half keeps name, id and `knit`; the smaller is "Piece 2", selected.
  - `joining two pieces`: Shape fills the mat gap between two pieces. One record is left, the bigger one's.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Commit.
