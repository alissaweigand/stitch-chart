# Round Joins (Stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Round pieces show dashed joins on the chart and close up into a tube in 3D.

**Architecture:** Joins are derived, never stored: `joinEdges(p, q0, q1, r0, r1)` in a new `js/joins.js` lists cell edges between a stitch and a no-stitch cell, plus the outer left/right edges, for `p.round` patterns. `draw` strokes them. `js/view3d.js` builds a tube for round pieces from `roundRings(p)` (per-row radius from live-stitch count, ring heights so each row's slanted length equals its row height).

**Tech Stack:** Plain JS classic scripts, canvas 2D, three.js 0.160.0; Node 22 `node:test` + Playwright.

**Spec:** `docs/2026-12-21-round-joins-design.md`

## Global Constraints

- Only `p.round` patterns change; flat pieces render exactly as before.
- Join line: teal `#1D9E75` at 60% alpha, 1.5 px, dash `[4, 3]`; not drawn when `draw(true)` (print/export).
- Stitch width in cm = `10 / p.gsts`; row height in cm = `10 / p.grows`.
- New file `js/joins.js` loads after `js/core.js` and before `js/editor.js`; add to `sw.js` `SHELL`, bump `CACHE` to `stitch-chart-v7`; update `MAP.md`.

## Review Focus

- Rows with no live stitches at all (fully grey): skipped in 3D, no NaN radius or angle.
- A round chart with no grey cells (sock leg, cowl): a plain cylinder; joins are only the two outer edges.
- Huge round charts: join drawing stays limited to the visible range.
- Live refresh: reshaping a round chart with the Shape tool rebuilds the tube.
- Flip on a round piece: shows it inside out (the wrong side outward), which is what knitters do to check floats. (Changed from "look inside from above" in the design: a hat is closed at the top, so there is nothing to see from above.)

---

### Task 1: Dashed joins on the chart

**Files:** Create `js/joins.js`; modify `js/editor.js` (`draw`), `index.html`, `sw.js`, `MAP.md`; test `test/joins.test.js`.

**Interfaces:** Produces `joinEdges(p, q0 = 0, q1 = p.cols - 1, r0 = 0, r1 = p.rows - 1) -> Array<{q, r, side: 'left'|'right'|'top'|'bottom'}>` (the edge of stitch cell `(q, r)` that closes up); `JOIN_COLOR = 'rgba(29,158,117,.6)'`.

- [ ] Step 1: tests — `round pieces list their closing edges` (Simple beanie: every edge's cell is live; includes `{q:0, side:'left'}` for every row; includes a `top`/`right` edge in the crown; Simple scarf: `[]`); `joins are drawn dashed on a round chart` (a pixel with `g - r > 40` within the left edge strip of a body row on the hat; none on the Simple scarf); `joins stay out of print and export` (`draw(true)` canvas has no such pixel).
- [ ] Step 2: run `node --test test/joins.test.js` → FAIL (`joinEdges` not defined).
- [ ] Step 3: implement; in `draw`, after grid lines, `if(p.round && !forExport)` stroke `joinEdges(p, q0, q1, r0, r1)`.
- [ ] Step 4: run → PASS.

### Task 2: Round pieces close up in 3D

**Files:** Modify `js/view3d.js`; test `test/view3d.test.js`.

**Interfaces:** Consumes nothing from Task 1. Produces `roundRings(p) -> {R: number[] (per row, cm), y: number[] (per row boundary 0..rows, cm, boundary rows = cast-on at 0), H: number, maxR: number}`; `v3dDebug.round`, `v3dDebug.ringR` (= `R`), `v3dDebug.insideOut`.

- [ ] Step 1: tests — `a hat in 3D closes into a tube` (beanie: `v3dDebug.round === true`; cast-on radius ≈ `96 * 10/20 / (2π)` within 0.05; for each row, `ringR[r] ≈ live(r) * 0.5 / (2π)`; top-row radius < 30% of cast-on radius; canvas coverage > 0.02; no errors); `flat pieces stay flat in 3D` (scarf `v3dDebug.round === false`); `flip turns a round piece inside out` (hash changes, `insideOut` toggles, back again on second flip).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement `roundRings`; `buildPiece` branches to a tube (per tile, per live stitch a quad between boundary rings `r+1` and `r`, angles from that row's live-stitch order, radii `R[r]` at the bottom boundary and `R[r-1]` at the top, front texture outward / mirrored back texture inward); camera and platform use `v3.dims = {W: 2*maxR, L: H}`; no wave for round pieces; `flip3D` on a round piece swaps the two materials' sides.
- [ ] Step 4: run → PASS; then `npm test` → all pass. Commit.
