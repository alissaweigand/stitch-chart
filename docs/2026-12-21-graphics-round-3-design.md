# Graphics round 3: all table, glass controls, no loading screen, a warmer room

Pictures Alissa picked from: `docs/explore/round3/screen/options-2.png` (controls), `docs/explore/round3/room/after_desk_light.png` (room, with her changes below). Notes for builders: `docs/explore/round3/room/notes.md` (room prototype, how each change was made) and the shared approach for the 3D move (section C).

## Why
Alissa wants to feel she is always sitting at one table in one room. The design screen is that table seen from above; 3D is the same room with the piece lifted up. Today the screen has cream around the mat, too many buttons, and a loading screen between 2D and 3D.

## What she picked

### A. The design screen is all table
1. No cream anywhere on the design screen. The whole screen is the dark-oak table (`--oak`, same wood as the 3D table) with the sage mat on it.
2. The mat covers most of the table, the same share for every project. The pieces are centred on the mat; a thin piece like a scarf sits in the middle, and the mat still stretches left and right.
3. The project name, folder name and "Stitch Chart" app name are not shown on this screen.
4. **Renaming and choosing a folder happen in the Files panel** (the left panel with the projects list), not on the board. Each project row can be renamed there; the open project's folder can be changed there. The "Name your project" card stays, but its help line changes to say you can rename it in Files.

### B. Calm controls in liquid glass (option 2)
1. **One bar along the bottom** of the mat: Paint, Fill, Erase, Pick, Shape, Move (was Pieces), Select, Add piece, the colours (tap the chosen one to see all), Undo, Redo. On phones it wraps into two rows (tools, then colours + Undo/Redo), as in the picture.
2. **One "Settings" drawer** that pulls out from the right edge (a glass tab "Settings"), with fold-away sections: Yarns, Size and grid, Picture, Pattern. Pattern holds Print / PDF, Export PNG, Duplicate, Clear stitches and Delete (Delete gets a full-width row of its own). Reader questions and stitch count also live in Pattern. Nothing that exists today is lost; the builder lists each control's new home.
3. **Top of the screen:** Home and Files (phones) on the left, **3D at the top centre**, Knit this design on the right (the one filled button).
4. Every button, bar, tab and the drawer is **liquid glass**: frosted, see-through, in the same smoky family as the Files panel (the smokier of the two strengths shown).
5. The selected piece's own actions (name, duplicate, knit, 3D, remove) stay with the piece.
6. Phone fixes in the 3D room: the seam handles and the bottom bar no longer cover the sweater, upright or sideways; "Seam handles" and "Turn inside out" fit their buttons on an upright phone. The 3D bar becomes the same glass.

### C. 2D to 3D with no loading screen
1. Pressing 3D shows no loading screen. The room is already built, hidden behind the design screen, and kept.
2. The first 3D picture is the room seen from straight above, lined up with the mat as it was on screen; after a short fade, the piece floats up and back. Back to 2D runs the same move in reverse.
3. In 3D the mat covers most of the table, the same share as in 2D, for every project.
4. Edits made in 2D show in 3D: the hidden room catches up after a short pause, or when 3D is pressed.
5. If 3D is pressed before the room is ready, the design screen stays, the 3D button shows it is busy, and the move starts when ready. No loading words.
6. Under reduced motion: a plain fade, no move.

### D. The room
1. The gold mirror hangs centred on the wall between the wainscot and the ceiling moulding, and never touches the ceiling, whatever the garment size or screen shape (it gets smaller if it must).
2. No dust motes. The window beams stay.
3. A little brighter inside (as in the prototype: exposure, fill, wall wash, softer vignette).
4. No candles.
5. **Very light** background blur: lighter than the prototype's "light". Only the room behind the piece; the piece, mat and table stay sharp. Fades in as the camera settles. Dropped on slow phones with the bloom.
6. Balls of yarn on some shelves.
7. A small black-and-white "hachiware" plush cat on the **right** bookcase. A generic plush cat, no character.
8. A **soft watercolour** flower painting in a frame on the **right-hand side wall**. It is fine that it can't be seen on an upright phone.
9. A small **deep-blue wingback** armchair in the left and right corners.
10. Checked on phones (upright and sideways), with the new objects merged so drawing stays cheap.

## Goals, non-goals, anti-goals
- Goals: one calm table; two places to look for controls; no waiting between 2D and 3D; a brighter, cosier room.
- Non-goals: no change to knit mode's own layout, print/export output, pattern import, the stitch textures.
- Anti-goals: glass that makes text hard to read over the chart; a 3D move that jumps or shows a black frame; a phone that gets hot because the hidden room keeps drawing; anything that looks like a known character.

## Constraints
Oat-and-wool tokens in `css/app.css` `:root` (new glass tokens there); 44 px targets; one filled button; no motion under reduced motion; no paid services; three.js 0.160.0; new features in their own files; `MAP.md`, `sw.js` (`SHELL`, `CACHE`) kept current; test-first.

## Approaches (for C, the 3D move)
- *Chosen:* build the room ahead of time, hidden, and keep it. On 3D, show its top view lined up with the 2D mat, fade, then move. Instant, costs some graphics memory; the hidden room draws nothing.
- *Not chosen:* drawing the 3D room live behind the 2D chart all the time (battery, and the light would tint the chart). A still photo of the room behind 2D (still waits for the real room).
For B she picked option 2 over a two-strip layout (1) and a "More" button (3).

## Lanes (files each owns)
- **Screen lane (A + B1–5):** `index.html`, `css/app.css`, `css/board-frame.css`, `css/files-glass.css`, new `css/glass.css`, new `js/bottom-bar.js`, new `js/settings-drawer.js`, `js/files-panel.js`, `js/library.js`, `js/name-popup.js`, `js/topmenu.js`, `js/pieces-ui.js`, board fit in `js/editor.js`, and the non-studio tests. Contract for the 3D lane: `#stage`'s inner box is the visible mat.
- **3D move lane (C + B6):** `js/studio/studio.js`, `camera-move.js`, `mat.js`, new `warm.js`, new `handoff.js`, `css/studio.css`, `css/studio-handles.css`, `js/studio/seam-handles.js`, `test/studio.test.js`, `test/studio-handles*.test.js`, new `test/studio-handoff.test.js`. Toggles `body.to-studio` during the move; the screen lane styles the 2D controls fading out.
- **Room lane (D):** `js/studio/room.js`, `lighting.js`, `post.js`, `mirror.js`, `layout.js`, `books.js`, new `js/studio/room-extras.js`, the room and light tests.
- **Lead at merge:** `sw.js`, `MAP.md`, script tags for new studio files.

## Left to the builders
Exact pixel values, glass blur and tint within the picture, icon drawing, drawer width, how sections fold, timings within "short".
