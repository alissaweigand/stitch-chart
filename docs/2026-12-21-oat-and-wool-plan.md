# Oat and Wool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Stitch Chart the approved "Oat and wool" look, put the 3D view in a resizable pane above the chart on a round platform, and draw real V-shaped knit stitches in 3D.

**Architecture:** Static site, ordered classic scripts sharing globals (`core.js` first, `main.js` last), styles in `css/app.css` driven by `:root` variables. The restyle remaps variables and adds shared radius/space/motion tokens. The 3D view moves from `<dialog id="v3d">` into a `#pane3d` section inside `main.work`, above `#cvWrap`, with a `#splitHandle` between them. The stitch shape lives in `js/stitch-texture.js`, which gains a bump map per tile.

**Tech Stack:** Vanilla JS, CSS, three.js 0.160.0 (lazy ESM from jsdelivr), Node 22 `node:test` + Playwright Chromium.

**Spec:** `docs/2026-12-21-oat-and-wool-design.md` (reference photo `docs/reference/stitch-photo.png`)

## Global Constraints

- Colours: bg `#F6F0E6`, card `#FFFDF8`, sunken `#EFE6D8`, ink `#3B2F26`, secondary `#8A7A6A` (darken until ≥4.5:1 on bg and card), accent `#C4673F` with text `#FFF6EE`, hairline `#E6DCCB`.
- Headings and app name in Fraunces; everything else a clean sans; system fallbacks so it works offline.
- Buttons 14 px radius, ≥8 px apart, one filled accent button per screen, ≥44 px touch targets at ≤600 px wide.
- Pop-ups/menus rise and fade ~200 ms; instant under `prefers-reduced-motion: reduce`.
- No change to data shapes, sync, backups, yarn search or helper. No dark mode.
- 1000×5000 chart: 3D opens < 3 s; 500×3000: < 3 s (existing tests stay).
- Every new js/css file goes into `sw.js` SHELL and the `CACHE` name is bumped.
- `MAP.md` is updated in the same commit as any change it describes.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01NpkTAq4SGun2zjLDcMh86F`.

## Review Focus

1. Phone (390×844) with the 3D pane open: chart still paintable, handle reachable, nothing overflows sideways.
2. Handle pushed fully to an edge and the page reloaded: the hidden view's tab is visible and restores it.
3. Switching pattern or going Home while the 3D pane is open: pane shows the new pattern or closes; no stale piece, no errors.
4. Extreme gauges (aspect 0.2 and 3): V legs stay inside their stitch box and the centre shadow stays visible.
5. Reduced motion: no glide, no pop-up animation, flip instant.

---

### Task 1: Feature map

**Files:**
- Create: `MAP.md`
- Test: `test/map.test.js`

**Interfaces:** Produces `MAP.md` sections: "Files", "Features → where", "Data", "Tests". Later tasks edit it.

- [ ] **Step 1: Write the failing test** `test/map.test.js`, test `map-names-every-file`: reads `MAP.md`; for every file in `js/*.js`, `css/*.css`, `helper/*.js`, `sw.js`, `index.html`, asserts the path appears in it; asserts every `js/...` path mentioned in MAP.md exists.
- [ ] **Step 2: Run** `node --test test/map.test.js` — Expected: FAIL (MAP.md missing).
- [ ] **Step 3: Write `MAP.md`**: one line per file (job), then each feature (library/folders, grid/gauge, painting tools, palette, pictures, fill from picture, select/move, knit mode, yarn shelf, bought-yarn search, photo colours, multicolour, high contrast, 3D view, textures, backup/restore, snapshots, sync, print, home/presets, splash, PWA/offline) → file + main functions; data (IndexedDB `stitchchart`/`kv`/`library`, localStorage keys `stitchchart:ghtoken`, `stitchchart:helper`, `stitchchart:contrast`, cell value meanings); tests → what each covers. Under 200 lines.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** "Add MAP.md feature map".

### Task 2: Oat and wool tokens and base controls

**Files:**
- Modify: `css/app.css` (`:root`, base element rules, buttons, inputs, dialogs), `index.html` (font link)
- Test: `test/look.test.js`

**Interfaces:** Produces CSS variables (keep existing names so all rules follow): `--bg --panel --panel2 --ink --ink2 --line --accent --accent-ink --accent-soft --danger`, new `--sunken --radius:14px --radius-sm:10px --space-1:4px --space-2:8px --space-3:12px --space-4:16px --space-6:24px --shadow-1 --shadow-2 --ease-out:cubic-bezier(.2,.8,.2,1) --dur:200ms --font-head:"Fraunces",Georgia,serif --font-body`.

- [ ] **Step 1: Write failing tests** in `test/look.test.js`:
  - `palette-applied`: body background is `rgb(246, 240, 230)`; `.top h1`/app name font-family contains `Fraunces`.
  - `text-contrast`: computes WCAG contrast in-page for `--ink2` on `--bg` and `--panel`, and `--accent-ink` on `--accent`; each ≥ 4.5.
  - `buttons-spaced-and-sized`: in `.top` and the side toolbar, gaps between adjacent visible buttons ≥ 8 px; at 390×844 each visible button in `.top` is ≥ 44 px tall.
  - `dialogs-animate-unless-reduced`: opening `#ycdlg` has a non-`none` `animation-name`; with `reducedMotion:'reduce'` context it is `none`.
- [ ] **Step 2: Run** `node --test test/look.test.js` — Expected: 4 FAIL.
- [ ] **Step 3: Implement**: remap `:root` to the Global Constraints colours (ink2 darkened to pass), add tokens, Fraunces+sans font link, base `button` (radius, padding, hover lift, `transition` using tokens), `button.primary` terracotta, `button.quiet`, inputs, toolbar `gap: var(--space-2)`, phone min-height 44 px, `dialog[open]` + menus keyframes `rise` (opacity 0→1, translateY 8px→0, `--dur`), `@media (prefers-reduced-motion: reduce)` sets `animation:none; transition:none`.
- [ ] **Step 4: Run** look tests and `node --test test/regression.test.js` — Expected: PASS.
- [ ] **Step 5: Commit** "Oat and wool colours, type and controls"; update MAP.md (tokens line).

### Task 3: Restyle every screen

**Files:**
- Modify: `css/app.css` (home, splash, library, work area, side panel, yarn shelf, dialogs, knit mode, toasts), `index.html` (only class names where a screen needs a wrapper), `js/home.js` and `js/main.js` only if the splash draws colours in JS
- Test: `test/look.test.js` (add)

**Interfaces:** Consumes Task 2 tokens.

- [ ] **Step 1: Write failing tests** (add to `test/look.test.js`):
  - `no-sideways-scroll`: at 390×844 on home, editor, knit mode and the yarn-bought dialog, `document.documentElement.scrollWidth <= 390`.
  - `one-primary-per-screen`: on home, editor and each open dialog, at most one visible `button.primary`.
  - `splash-uses-palette`: splash background is `rgb(246, 240, 230)`.
- [ ] **Step 2: Run** — Expected: the new tests FAIL where screens still use old colours or have two primaries (if any pass already, ledger which).
- [ ] **Step 3: Restyle** each screen to look A: cards on `--panel` with `--shadow-1` and 16 px radius, sunken wells for the chart and previews, Fraunces headings, roomier spacing (`--space-*`), home tiles as soft cards, yarn shelf rows with round swatches, toasts rising from the bottom. Load `galascribe-visual-design:visual-polish` and `anthropic-skills:frontend-design` before styling.
- [ ] **Step 4: Run** look tests + full `npm test` — Expected: PASS.
- [ ] **Step 5: Screenshots** at 1280×800 and 390×844 of home, editor, knit mode, yarn dialog → `ui-design-review:ui-review`; fix Must/Should items; re-run tests.
- [ ] **Step 6: Commit** "Restyle all screens in oat and wool"; update MAP.md.

### Task 4: 3D pane above the chart with a drag handle

**Files:**
- Modify: `index.html` (replace `<dialog id="v3d">` with `<section id="pane3d">` + `<div id="splitHandle" role="separator" aria-orientation="horizontal" tabindex="0">` before `#cvWrap`; keep ids `v3dStage v3dWait v3dFlip v3dSingle v3dDouble v3dAlong v3dAlongWrap v3dClose v3dName`), `css/app.css`, `js/view3d.js`
- Create: `js/split.js` (after `view3d.js` in index.html and sw.js)
- Test: `test/split.test.js`; update `test/view3d.test.js` (`#v3d` dialog → `#pane3d`)

**Interfaces:**
- Produces `setSplit(frac: number)` (0 = 3D hidden, 1 = chart hidden, clamped; snaps to 0/1 within 6% of an edge), `getSplit() → number`, localStorage `stitchchart:split` (last open fraction, default 0.45).
- `open3D(p)` shows the pane (calls `setSplit(last || .45)` when hidden), `close3D()` sets split 0. `v3dDebug` unchanged.

- [ ] **Step 1: Write failing tests** `test/split.test.js`:
  - `3d-button-opens-pane`: click `#view3dBtn` → `#pane3d` visible above `#cvWrap` (its bottom ≤ cvWrap top), `v3dDebug.ready`.
  - `handle-drag-resizes`: drag `#splitHandle` down 120 px → pane height grows by 120±4 and chart shrinks.
  - `edge-hides-and-tab-restores`: drag handle to the very top → pane height 0, `#splitTab` visible at top; click tab → pane height back to previous.
  - `split-remembered`: set split 0.6, reload → reopening 3D gives 0.6±0.02.
  - `keyboard-handle`: focus handle, ArrowDown ×3 grows pane; Home key hides 3D.
  - `switch-pattern-refreshes`: with pane open, open another pattern → `v3dDebug.W` matches the new pattern; Home button → pane hidden, no page errors.
- [ ] **Step 2: Run** — Expected: all FAIL.
- [ ] **Step 3: Implement** `js/split.js` (pointer events on the handle with capture, rAF-throttled, `setSplit` writes a CSS variable `--split` on `.work`; tab buttons `#splitTab` appear at the hidden edge; tap without drag toggles last split ↔ 0) and adapt `view3d.js` (no `showModal`; render loop resizes via the existing ResizeObserver; pattern switch hook refreshes or hides).
- [ ] **Step 4: Run** split + view3d tests — Expected: PASS.
- [ ] **Step 5: Commit** "3D pane above the chart with a drag handle"; update MAP.md, sw.js.

### Task 5: Round platform and glide

**Files:**
- Modify: `js/view3d.js`, `css/app.css` (stage backdrop)
- Test: `test/view3d.test.js` (add)

**Interfaces:** `v3dDebug.platform` (the platform mesh), `v3dDebug.spin` (current angular velocity).

- [ ] **Step 1: Write failing tests**:
  - `piece-stands-on-platform`: `v3dDebug.platform` exists; its top is within 1 cm below the piece's lowest point; platform radius ≥ 0.6 × the visible span.
  - `glide-after-release`: drag fast and release → yaw keeps changing for ≥ 150 ms, then stops within 1.5 s.
  - `no-glide-reduced-motion`: same drag in a reduced-motion context → yaw constant right after release.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**: a low cylinder (warm `#E3D6C2` side, `#FFFDF8` top) with a soft contact shadow (radial-gradient canvas texture on a plane), backdrop `#EFE6D8`; long pieces stand upright with the visible stretch above the platform; release velocity → decaying spin (factor 0.92 per frame), render loop only while spinning.
- [ ] **Step 4: Run** view3d tests — Expected: PASS.
- [ ] **Step 5: Commit** "Round platform and glide"; update MAP.md.

### Task 6: V-shaped knit stitches with a bump map

**Files:**
- Modify: `js/stitch-texture.js` (`shadeStitch` → `drawKnitStitch`, `drawPurlStitch`; tiles gain `bump` canvas), `js/view3d.js` (material `bumpMap`, `bumpScale`)
- Test: `test/texture.test.js` (add)

**Interfaces:** `buildTextures(...) → [{canvas, bump, row0, rows}]` (`bump` grey canvas, same size). `drawKnitStitch(ctx, x, y, w, h, colour)` draws two plump legs (ellipses centred at x±0.235w, radii 0.27w × 0.7h, rotated ±28° scaled by h/w so they meet at the **bottom**), and a thin blurred shadow down the centre. Shapes are relative to w and h only.

- [ ] **Step 1: Write failing tests**:
  - `v-meets-at-bottom`: one stitch at ppr 32 → the pixel at (centre, 85% down) is leg colour (lightness close to the stitch colour) and (centre, 10% down) is darker than both leg centres.
  - `centre-shadow-thin`: along the row at 50% height, the dark gap is ≤ 15% of the stitch width and darker than the legs by ≥ 15 L*.
  - `v-follows-gauge`: legs' lean at aspect 0.5 vs 1.5 differ (measured as the x-offset of leg colour between 25% and 75% height) by ≥ 20%.
  - `bump-map-matches`: each tile has `bump` with the same size; leg centres brighter than the centre groove in the bump.
  - existing texture and view3d timing tests still pass.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `drawKnitStitch`/`drawPurlStitch` with canvas paths and radial gradients; draw the bump into its own canvas with the same shapes in grey; keep `fastTile` for ppr < 6 (flat colour plus a 1-px centre shade); view3d sets `bumpMap`, `bumpScale ≈ 0.6`.
- [ ] **Step 4: Run** texture + view3d tests — Expected: PASS.
- [ ] **Step 5: Screenshot** a close zoom on the hearts scarf next to `docs/reference/stitch-photo.png`; adjust until the V reads like the photo.
- [ ] **Step 6: Commit** "Real V-shaped knit stitches with a bump map"; update MAP.md.

### Task 7: Wrap up and publish

**Files:** `README.md`, `MAP.md`, `sw.js`

- [ ] **Step 1:** unslop all new on-screen text and README changes.
- [ ] **Step 2: Run** `npm test` — Expected: all pass.
- [ ] **Step 3:** fresh-profile check at 390×844 and 1280×800: restore fixture, open 3D, drag handle to each edge and back, flip, change gauge → stitches change shape; no page errors.
- [ ] **Step 4:** final whole-branch review, fix Critical/Important with TDD.
- [ ] **Step 5:** copy the tree into `/home/claude/stitch-chart`, commit, push to `main`, confirm the Pages build succeeds.
