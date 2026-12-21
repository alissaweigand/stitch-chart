# Interface polish, round 1: plan

Design: `docs/2026-12-21-interface-polish-design.md`. Pictures: `docs/explore/interface/picked-*.png`.

There is one lane, because every task touches `index.html` / `css/app.css` / `sw.js` / `MAP.md`. One builder does the tasks in order, test-first, and commits after each. Port `TEST_PORT=8771`. New test file: `test/interface.test.js`.

Every task: write the failing test and watch it fail, then make it pass. Then run the touched existing test files and update `MAP.md` in the same commit. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: Files panel starts closed, as an overlay
Files: `js/files-panel.js` (new), `css/files-glass.css` (new), `index.html`, `css/app.css` (`.app` grid → work + side), `js/main.js` if wiring is needed, `sw.js`.
Tests:
- After opening a pattern on desktop (1440×900), `#library` is not visible and the chart area starts at the window's left edge (no 240 px column).
- A "Files" tab (`#filesTab`, ≥44 px, accessible name "Files") is visible on the left edge of the work area. Clicking it shows `#library` over the chart. The chart's width does not change.
- It closes on ✕ (`#filesClose`), Esc, a click outside it, and picking a pattern in the list. Focus moves into the panel on open and back to the tab on close.
- `#libToggle` (phone) opens the same panel. Existing phone tests still pass.
- Under `prefers-reduced-motion: reduce`, the panel has no transition.
Update existing tests that click library items (folders, New pattern, Back up/Restore/Sync) to open the panel first.

## Task 2: Dark-glass look
Files: `css/files-glass.css`, `:root` tokens in `css/app.css` (`--smoke`, `--smoke-edge`, `--on-smoke`).
Panel: background about rgba(warm dark brown, .65), `backdrop-filter: blur(20px)` (plus `-webkit-`), 1 px light inner edge, radius `--radius-lg` or the nearest token, light text (`--on-smoke`), library rows ≥44 px, selected row in `--accent` with white text. The buttons inside get a smoke variant: translucent light outline, not filled.
Test: computed `backdrop-filter` contains `blur`. The text colour against the smoke base has a contrast ≥4.5 (compute from the tokens). The rows' height is ≥44.

## Task 3: Mat fills the screen, dark-oak edge
Files: `css/board-frame.css` (new), `index.html` link, `sw.js`.
The chart's scroll area gets a dark-oak frame about 24 px wide (`--oak` token, taken from the table colour in `js/studio/room.js`; read it, don't edit it). The mat canvas fills the inside. The canvas drawing doesn't change, and there is no frame in print/export.
Tests: the frame is present (computed border or padding ≈24 px with the oak colour) on desktop and phone. Export PNG is unchanged (an existing test, or a pixel check that the corner isn't oak).

## Task 4: Name your project popup
Files: `js/name-popup.js` (new), `css/name-popup.css` (new) or `files-glass.css`, `js/home.js` (call `askProjectName(p)` after `openPattern(p)` in `startPreset` and the blank-pattern path only), `index.html` (a `<dialog id="nameDlg">`), `sw.js`.
Tests:
- A preset from home → the board shows, and `#nameDlg` is open with the field pre-filled with the preset name and selected. Create is the only filled button in the dialog.
- Typing "Mum's jumper" + Enter → the dialog closes, the top-bar name and the library entry say "Mum's jumper", and it's saved after a reload.
- Esc/Cancel → the dialog closes and the default name is kept. The pattern still exists.
- Opening an existing pattern (Continue, or the library) → no dialog.
- Phone 390×844: the dialog fits, the field is ≥44 px tall, and the board is dimmed behind it.

## Task 5: Straight to the board (guard)
Test only: clicking a preset leaves home hidden and the board visible (the chart canvas is drawn) with no step in between. If it already passes, commit the test.

## Finish
Run the full `npm test` (all passing). Bump `CACHE` in `sw.js` once for the new files. Save screenshots to `docs/explore/interface/built-*.png`: desktop and phone board, with the files panel open, and the name popup. Report back in under 200 words.
