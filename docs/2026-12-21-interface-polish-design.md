# Interface polish, round 1: mat, files glass, name popup

Pictures: `docs/explore/interface/picked-desktop.png`, `picked-phone.png` (prototype `picked.html`), and the options Alissa chose from in `options.html`.

## Why
Alissa wants the board screen to feel like sitting at a cutting mat on a table: mostly mat, calm, with nothing in the way. Today the board sits between two fixed side columns with a lot of chrome around it.

## What she picked
1. **Straight to the board.** Picking a project type on the home screen opens the board. (`startPreset` already does this. Keep it, and test it.)
2. **Mat fills the screen** (option B, wider). The work area is the sage mat, framed by a dark-oak table edge about 24 px wide, in the same wood as the 3D room (`js/studio/room.js` table colour). The edge is drawn around the chart area in CSS, not on the canvas.
3. **Name popup first** (option H). A new project from a preset or a blank one opens the board with a centred card on top: "Name your project", one line of help ("You can change it any time at the top of the board."), a text field pre-filled with the preset's name and selected, Cancel (quiet) and Create (the only filled button). The board behind is dimmed. Create, or Enter, sets the pattern name. Cancel or Esc keeps the default name; the project is not deleted. Opening an existing pattern never shows it.
4. **Files panel starts closed and is dark glass** (option F with P2 "deeper smoke"). The library column no longer takes width. A small "Files" tab sits on the left edge of the mat. Opening it slides a panel over the mat: dark warm smoke about 65 % opaque, `backdrop-filter: blur(~20px)`, a thin light edge highlight, light text. Rows are 44 px, and the open pattern's row is in the accent. It closes on ✕, Esc, a click on the mat, or picking a pattern. There's no slide under reduced motion. On phones the same panel covers most of the width. The existing `#libToggle` opens the same panel.

## Not in this round
- The tools row and the right-hand settings panel (`#side`) stay as they are. Their redesign is round 2. The right column keeps its width for now.
- No change to the 3D studio (another session owns `js/studio/`).

## Constraints
- Oat-and-wool tokens. Add new colours (oak, smoke) as `:root` tokens.
- 44 px targets, one filled button per screen, no motion under reduced motion.
- New code in its own files: `js/name-popup.js`, `js/files-panel.js`, `css/board-frame.css`, `css/files-glass.css`. Small hooks in `index.html`, `js/home.js`, `css/app.css`. Register new files in `sw.js` and bump `CACHE`. Update `MAP.md`.
- Existing tests that assume the library column is visible must be updated to open the panel first. Don't loosen what they check.

## Approaches
- *Chosen:* an overlay files panel plus a CSS frame on the existing work area. It changes the layout grid to two columns (work and side) and keeps every control's id, so knit mode, the phone ⋯ menu and the tests keep working.
- *Not chosen:* a canvas-drawn table edge (it would also show in print/export, and it costs a redraw), or rebuilding the layout as a full-screen canvas with floating tools (that is round 2's question).

## Left to the builder
Exact pixel values, the tab's look within the picture, and where focus goes (into the panel on open, back to the tab on close; into the name field on the popup).
