# The board: every piece of a project on one cutting mat

## Why
Alissa wants to see a whole garment the way she'd lay fabric pieces out on a table: back, front and two sleeves side by side on one big pixel board that looks good, and to know which edge sews to which before she knits. Today each piece is its own chart, and a sweater is a folder of three separate charts. This replaces stage 2 of the joins plan (a sweater board with lettered seams); stage 3 (the sweater assembled in 3D) stays a later project.

## What knitters do (research, 2026-12-21)
- A flat sweater is four pieces: back, front, two sleeves. Printed patterns chart one sleeve and say "make 2".
- Sewing order: shoulders first, then each sleeve cap into its armhole, then each side seam and sleeve underarm seam in one go.
- Knitting charts don't mark seams. Lettered edges with notches come from sewing patterns, where matching notches line up the two edges.
- Seen from the front, the wearer's right is on the left of the chart. Seen from behind, the wearer's right is on the right of the back's chart.

## Goals
- **One board per project.** A board is what the library lists and what she opens. It holds all of a project's pieces on one large chart.
- **A sage cutting mat.** The board sits on a soft sage mat (around `#8FA88A`) with a fine grid every 1 cm and a bolder grid every 10 cm, with cm numbers along the top and left. The grid is in real centimetres from the gauge (stitches and rows per 10 cm), so the mat shows each piece's real size.
- **No-stitch is see-through.** No-stitch cells are no longer hatched: the mat shows through them, so armholes, necklines and hat-crown gaps look like the table showing between the fabric.
- **Pieces are islands.** Every group of stitch cells that touch each other side to side is a piece.
- **Add piece.** Dropping in a preset shape (Front, Back, Sleeve, Rectangle) lands a piece on free mat, ready to trim with Shape. Free carving is the second step: any new island she makes with Shape becomes its own piece, named "Piece 2", "Piece 3"…
- **Working with one piece.** Tapping a piece selects it. A selected piece can be dragged around the mat, and has Duplicate (a mirror-image copy), Rename, Remove, Knit this piece and 3D.
- **Seams on sweater pieces.** Sweater pieces show lettered seams with numbered ticks:
  - A and B: the shoulders.
  - C and D: each sleeve cap and its armhole.
  - E and F: each side seam together with that sleeve's underarm seam.
  - Each letter appears on both edges, each seam has its own soft colour, and seams follow the edges when she trims with Shape.
- **Knitting one piece at a time.** Knit mode works one piece at a time, showing only that piece with Row 1 at its bottom row. Each piece keeps its own rows done.
- **Two sleeves.** "Whole sweater" on Home makes one board with Back, Front, Left sleeve and Right sleeve, the right one a mirror copy of the left.
- **Old patterns and backups load unchanged.** Each one opens as a board holding one piece (or one per island).

## Non-goals
- Seams she draws herself (a later seam tool; `p.seams` stays reserved for it).
- Assembling the sweater in 3D, and drag handles on 3D joins (later projects).
- Preset sizes from her measurements: presets land at today's sizes and she trims.
- Merging an existing Sweater folder of separate charts into one board.
- Cardigans or other sets with two fronts: extra pieces simply get no seams.

## Anti-goals
- Breaking anything that works today on a single chart: painting, fill, select and move, undo, pictures, zoom, knit mode, yarns, print, 3D, sync, backup.
- A board so busy (mat lines, seams, numbers) that the colourwork is hard to read.
- Losing a piece's name or knitting progress because she painted or trimmed near it.

## Approaches
- **A. One big chart; pieces are islands (picked).** The board is one chart. Everything outside pieces is no-stitch, and pieces are worked out from the cells. Only names, kinds and knitting progress are stored. Every existing tool keeps working, carving comes almost for free, and old charts are already one-piece boards. Cost: pieces need at least one mat cell between them, or they become one island.
- B. Each piece its own small chart with a place on the mat. Moving is simple and identity is solid, but every tool, undo, zoom and print would have to work across several charts, and carving needs split and merge code. Most of the editor would be rewritten.
- C. Keep separate charts and show them arranged on a mat. Least work, but she couldn't paint on the board, so it isn't one board.

## Design

### Stored data (one pattern = one board)
- `p.cols`, `p.rows`, `p.cells` stay as they are and cover the whole board. Mat cells are `NS` (`'-'`).
- New `p.pieces`: one record per piece, `{id, name, kind, round, note, box: {q, r, w, h}, knit}`:
  - `kind` is `'front' | 'back' | 'sleeve' | 'rect' | 'other'`, or an old kind (`'hat'`, `'scarf'`…). For sleeves, `name` and an `arm: 'left' | 'right'` say which arm.
  - `box` is the piece's last known bounding box on the board, used only to find its island again when the board is loaded.
  - `knit` is that piece's progress, the same shape as today's `p.knit`.
- `p.round` and `p.knit` move into the piece records. `p.kind` and `p.seams` stay on the pattern (seams stay `[]` until the seam tool).
- Packing, IndexedDB, backup and sync stay as they are; `p.pieces` rides along as plain JSON.
- The move is one-way. The top-level `p.knit` and `p.round` are left in place but no longer read once `p.pieces` exists. An old cached copy of the app (before the service worker updates) still keeps `p.pieces`, because it copies patterns whole. Progress ticked in such an old copy would be ignored. Bumping the service worker cache keeps that window short.

### Opening an old pattern
On open, if there's no `p.pieces`:
- Work out the islands and make one record per island.
- The biggest island takes the pattern's name, kind (`'sweater-front'` → `'front'`, `'sweater-back'` → `'back'`, `'sleeve'`), `round`, `note` and `knit`. Others become "Piece 2"…
- Then pad the board with a mat margin (below).
- A chart with no stitches at all (all no-stitch) is an empty board.

### Islands and piece identity
- Pieces are worked out from cells (4-neighbour connected non-NS cells) after every edit and on open, never trusted from storage.
- Each island is matched to a record:
  - After an edit, an island takes the record that owned most of its cells before the edit.
  - On open, it takes the record whose `box` overlaps it most.
- When an island splits, the bigger part keeps the record; the other part becomes a new piece named "Piece n" with kind `'other'` and the same `round`.
- When two islands merge, the bigger record survives and the other is dropped.
- A record with no island left is dropped. Undo brings it back, because undo snapshots include `p.pieces`.
- A blank (unpainted) cell is a stitch, as today; only `NS` is mat.

### The mat margin
- After a piece is added, moved, duplicated or removed, and on open, the board is resized so there's 12 cells of mat on every side of the pieces.
- Padding on the left or top moves pictures (`p.images` x/y) and selection with the board, so nothing shifts on screen relative to the stitches.
- Painting and Shape never resize the board.

### Drawing
- The mat (sage, with 1 cm and 10 cm grid lines from `p.gsts`/`p.grows`) is drawn under everything. NS cells draw nothing, so the mat shows.
- Stitch grid lines (minor and the major every `p.major`) are drawn only inside pieces, counted from each piece's own bottom-right, as stitches are counted today.
- Board-wide row and stitch numbers are replaced by cm numbers along the mat's top and left. The selected piece shows its own row numbers (1 at its bottom) up its right side and stitch numbers along its bottom.
- Each piece casts a soft shadow onto the mat, and the selected piece gets a highlight outline.
- Pictures behind the chart still draw over the whole board, as today.
- Print and PNG export keep a white background, with no mat, seams or shadows.

### Pieces tool
- A new "Pieces" tool (hand icon) joins Paint, Fill, Erase, Pick, Shape and Select. With it, tapping a piece selects it and dragging moves it.
- A move that would make it touch or overlap another piece is refused: it springs back with a short message ("Pieces need a gap of mat between them").
- Tapping the mat clears the selection.
- The selected piece's actions sit in the side panel: name field, Duplicate, Remove (asks first), Knit this piece, 3D.
- With other tools, tapping still paints. The last piece painted or tapped counts as selected for Knit, 3D and Print.

### Chart size on a board
- The "Stitches wide" and "Rows tall" fields show and change the selected piece, not the board. With no piece selected they're hidden, because the board sizes itself.
- Rows tall adds or removes rows at the piece's top (the cast-off end), as a scarf gets longer today. New rows are blank stitches over the same columns as the current top row.
- Stitches wide adds or removes columns at the piece's left edge. New columns are blank stitches over the same rows as the current leftmost column.
- If the piece would then touch another piece, the change is refused with the same message as a refused move.
- A pattern opened as a one-piece board selects its piece, so the fields work as before.

### Select on a board
- Select and Delete keep the mat as mat. Moving a selection lifts only stitch cells. NS cells in the box don't overwrite where it lands.
- A vacated cell becomes blank fabric if any of its four neighbours is still a stitch after the move, and mat otherwise.
- Islands are worked out again afterwards, as after any edit.

### Add piece
- An "Add piece" button opens a small sheet with Front, Back, Sleeve and Rectangle (asks stitches wide and rows tall; 40 × 50 by default). They use today's builders: `bodyPiece(false)`, `bodyPiece(true)`, `sleeve()`, `grid(w, h)`.
- The new piece lands on free mat to the right of the existing pieces, bottoms lined up, with a 6-cell gap, and becomes selected.
- Sleeves get an arm in board order: the first is "Left sleeve" (`arm: 'left'`) and the next "Right sleeve". A sleeve from an old pattern, or one with no arm, gets whichever arm is still free on the board, left first.

### Duplicate
Duplicate makes a left-to-right mirror copy (cells and colours mirrored) beside the original. A sleeve's copy swaps arm. Any other piece's copy is "<name> copy".

### Seams (worked out, never stored)
Like round-piece joins, preset seams are worked out from the pieces' kinds every time they're drawn, so they can't go stale.
- **Edges are read from the shape, never from fixed row numbers.** A left/right edge is the outermost stitch of each row in a row range, counted from the piece's bottom. A top edge is the topmost stitch of each column in a column range, counted from the piece's left. Because every edge is found from the current cells, it follows trimming, shortening and old pieces of other heights.
  - **Front and back.**
    - The armhole starts at the first row, going up from the bottom, that is narrower than the row below it. Below that is the side; from there up to the shoulder is the armhole.
    - The shoulder is the top edge from the outer corner inward, to where the top drops more than 3 rows into the neck.
    - With no narrowing (a plain rectangle kind of front), the whole side is the side seam and there's no armhole.
  - **Sleeve.**
    - The cap starts at the first row, going up, that is narrower than the row below. The cap is the top edge across the whole width from there up.
    - The two underarm sides run from row 1 to the cap.
- **Pairing** (first piece of each kind; sleeves by arm). Seen from the front, the wearer's right is the left of the front's chart and the right of the back's chart.

  | Seam | Joins |
  |---|---|
  | A | right shoulders (front chart-left ↔ back chart-right) |
  | B | left shoulders |
  | C | right sleeve cap ↔ right armholes of front and back. The cap's top middle meets the shoulder. On the right sleeve, the chart-right half of the cap faces the front and meets the front armhole; on the left sleeve, the chart-left half. (Worked out for a sleeve knit flat with its right side facing and cuff at the bottom, set into the armhole right side out.) |
  | D | the same on the left |
  | E | right side seam (front ↔ back) and right sleeve underarm (its two sides, ticked from the cuff up) |
  | F | the same on the left |

  A seam shows only when both of its sides exist. A lone Front shows none. A single sleeve on a board with a front and back still shows its own cap and underarm seams.
- **Drawing.** A seam is a 3 px line in its own colour along the edge, just outside the stitches, with its letter in a small round badge at the edge's start. The colours come from the oat and wool set (terracotta, teal, plum), each pair of letters sharing one, kept soft enough to read colourwork through.
- **Ticks.** Two edges that sew together get the same number of ticks: one per 10 rows (or columns) of the shorter edge, at least 2, spread evenly along each edge. Each tick has its number beside it, so tick 2 meets tick 2.
- Seams are drawn on the board only; knit mode, print and export leave them out.

### Knit mode, one piece
- "Knit this piece" (and Home's "Keep knitting") opens knit mode on the selected piece.
- Knit mode works on a **piece view**: a plain object shaped like a pattern, `{name, cols, rows, cells, round, note, knit, gsts, grows, major, numbers, palette, yarns, zoom…}`.
  - Its cells are the piece's bounding box cut from the board, with cells of other islands turned to NS.
  - Its `knit` is the piece record's own `knit` object, so progress saves with the board.
- `knit.js`, `print.js` and `drawPreview` use the piece view in place of the board. Knit mode doesn't edit cells, so nothing needs writing back.
- Leaving knit mode returns to the board.
- The knit dialog's flat/round choice sets the piece's `round`.

### 3D, joins, print
- **3D.** `open3D` gets the selected piece's view, so a round piece is a tube and a flat piece a sheet, exactly as today. Live refresh rebuilds the view after edits.
- **Round joins.** On the board, `drawJoins` runs per round piece on its view and offsets it to the piece's place, so a hat's dashed joins look exactly as they do today.
- **Print / PDF.** Prints the selected piece. With none selected, it prints every piece in turn, each with its name on its pages. Export PNG exports the whole board.

### Home and library
- Every Home preset makes a new board: a single-piece preset is a board with that one piece. "Whole sweater" makes one board named "Sweater" with Back, Front, Left sleeve and Right sleeve (mirror) laid out left to right in that order.
- "New pattern" and Home's "Something else" make a board with one 40 × 50 Rectangle.
- The library shows one entry per board, with "4 pieces" in place of the size when there's more than one.
- Home's "Continue" card resumes the most recently knitted piece.

### Order of building
1. Board model: islands, piece records, opening old patterns, mat margin, undo.
2. The mat look: mat drawing, see-through no-stitch, piece grid and numbers, shadows.
3. Pieces tool: select, move, Duplicate, Rename, Remove; Add piece with the four shapes.
4. Knit mode, 3D, round joins and print per piece.
5. Seams with letters and ticks.
6. Home and library: presets as boards, Whole sweater with two sleeves.
7. Free carving: new islands made with Shape become named pieces, and splits and merges keep names and progress.

## Calls made while writing this up (from the builder check)
- The size fields resize the selected piece.
- Seam edges are read from the shape.
- Which cap half faces the front, as in the table.
- Sleeves get arms in board order.
- Migration is one-way.
- Select keeps the mat as mat.

## Left to the builder
- How islands are computed and matched (keep it fast on a 400 × 200 board: a single flood pass per edit is fine).
- Exact mat colours, line strengths, shadow and seam colours, within the anti-goal on busy boards.
- Where the Pieces tool's actions sit on a phone (the ⋯ menu or a bottom sheet).
- How the piece view hooks into `cur` for knit mode and 3D (a swap of `cur`, or passing the view explicitly), as long as edits can't reach the view.
- The tests that pin each goal.
