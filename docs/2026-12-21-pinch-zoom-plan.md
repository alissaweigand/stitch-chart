# Pinch to Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zoom the chart the way people expect: trackpad pinch, Ctrl/⌘ + scroll, and two-finger pinch on a phone, centred on the fingers or pointer.

**Architecture:** One function `zoomChartAt(factor, clientX, clientY)` in `js/editor.js` changes `cur.zoom` and scrolls `#stage` so the stitch under the point stays under it. The wheel handler, a two-finger pointer pinch, and Safari's `gesturechange` all call it.

**Tech Stack:** Plain JS classic scripts; Node 22 `node:test` + Playwright.

**Spec (short design, approved by Alissa 2026-12-21 as step 1 of "pinch zoom, then the board, then curve handles"):**
- Trackpad pinch (browsers send it as `wheel` with `ctrlKey`), Ctrl/⌘ + scroll wheel, and Safari's `gesturestart`/`gesturechange` zoom the chart around the pointer. Plain scrolling still scrolls.
- On touch screens two fingers on the chart pinch-zoom around their midpoint and never leave paint behind: if the first finger already started a stroke, that stroke is undone when the second finger lands.
- The browser's own page zoom never fires over the chart.
- The picture layer keeps its current behaviour: over a tracing picture with that layer selected, pinch and wheel resize the picture, not the chart.
- The zoom slider and the "Stitch size on screen" field follow the new zoom. Zoom range 2–80 px per stitch for all controls (slider `min="2" max="80"`).

## Global Constraints

- `cur.zoom` stays in 2–80, rounded to 0.1. Save through `touch()` as today.
- No new files; all in `js/editor.js` (plus `index.html` slider range, `MAP.md`).
- Motion: no animated zoom (nothing to switch off under reduced motion).

## Review Focus

- A pinch that starts while painting: no stray stitches, and undo history doesn't gain an empty step.
- Zoom at the clamp (2 or 80): further pinching does nothing and doesn't scroll.
- Knit mode: pinch zoom still works; tapping rows still works.
- Picture layer selected but pointer not over a picture: the chart zooms.
- `setPointerCapture` must not throw for pointers it can't capture (tests dispatch synthetic pointer events).

---

### Task 1: Pinch and Ctrl-scroll zoom

**Files:** Modify `js/editor.js` (wheel handler near "scroll wheel (or trackpad pinch)", pointer handlers on `cv`), `index.html` (`#zoom` range), `MAP.md` (Features table: "Zoom (pinch, Ctrl/⌘-scroll)" → `js/editor.js` `zoomChartAt`); Test: new `test/zoom.test.js`, add to `MAP.md` tests list.

**Interfaces:** Produces `zoomChartAt(factor: number, clientX: number, clientY: number) -> void`.

- [ ] Step 1: Write tests in `test/zoom.test.js` (use `openApp`, open a "Scarf" → "Simple scarf" preset as `test/topmenu.test.js` does):
  - `ctrl-scroll zooms around the pointer`: record the stitch under a point near the chart centre (`cellClamp`-style maths from `M()`, `cellW`, `cellH`, `#cvWrap` rect), `page.mouse.move` there, `page.keyboard.down('Control')`, `page.mouse.wheel(0, -200)`, up; assert `cur.zoom` grew, `#zoom` value equals `cur.zoom` (rounded), and the stitch under the same point is within 1 stitch of before.
  - `plain scroll does not zoom`: wheel without Control → `cur.zoom` unchanged.
  - `zoom stays between 2 and 80`: many large ctrl-wheels each way → `cur.zoom` is 80 then 2.
  - `two fingers pinch on a phone without painting`: 390×844 viewport; dispatch `PointerEvent`s with `pointerType:'touch'` on `cv`: down id 1, down id 2 30 px apart, move id 2 to 120 px apart, up both; assert `cur.zoom` grew and every cell equals its value before.
  - `safari trackpad gesture zooms`: dispatch `gesturestart` then `gesturechange` (an `Event` with `scale: 1.5`, `clientX`, `clientY` assigned) on `cv` → `cur.zoom` grew.
  - `picture layer still resizes the picture`: with a picture set and the picture layer on, ctrl-wheel over it changes the picture width and not `cur.zoom` (see existing picture tests in `test/regression.test.js` for setup).
- [ ] Step 2: Run `node --test test/zoom.test.js` → expected FAIL (zoom unchanged / `zoomChartAt` missing).
- [ ] Step 3: Implement `zoomChartAt`; route `wheel` with `ctrlKey || metaKey` to it (after the picture-layer check), `preventDefault` so the page doesn't zoom; add a second-pointer pinch path for touch on `cv` that cancels an active stroke (restore with the stroke's undo snapshot and drop that undo entry); handle `gesturestart`/`gesturechange`/`gestureend` with `preventDefault`; widen `#zoom` to 2–80; guard `setPointerCapture` with try/catch.
- [ ] Step 4: Run `node --test test/zoom.test.js` → PASS; then `npm test` → all pass.
