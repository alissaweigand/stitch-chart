# Phone Top Bar "More" Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Under 600 px, put 3D view, Print / PDF, Export PNG and Settings in a ⋯ menu so the pattern name gets at least 120 px.

**Architecture:** A `#moreBtn` button and `#moreMenu` list in the top bar, shown only under 600 px. `js/topmenu.js` builds the menu from the desktop buttons each time it opens (skipping any with the `hidden` attribute) and clicks the real button when an item is chosen, so no action logic is duplicated.

**Tech Stack:** Plain HTML/CSS, classic script sharing globals; tests in Node 22 `node:test` + Playwright.

**Spec:** `docs/2026-12-21-phone-top-bar-design.md`

## Global Constraints

- Phone breakpoint: `max-width:600px`. Nothing changes above it.
- Name field ≥ 120 px wide at 390 px viewport with a pattern open.
- Touch targets ≥ 44 px; one filled button per screen; motion off under reduced motion.
- Menu copy: "3D view", "Print / PDF", "Export PNG", "Settings"; button `aria-label="More"`.
- `MAP.md` updated and `sw.js` `SHELL` gets `./js/topmenu.js` with `CACHE` bumped to `stitch-chart-v6`.

## Review Focus

- Knit mode on a phone: Knit and Export are hidden, so the menu must list only 3D view, Print / PDF, Settings.
- No pattern open: the menu lists only Settings.
- Tapping ⋯ twice closes the menu (toggle), not reopens it.
- Rotating or widening past 600 px with the menu open: menu hidden by CSS, no stray overlay.
- Escape returns focus to ⋯ so keyboard users aren't lost.

---

### Task 1: The ⋯ menu

**Files:**
- Create: `js/topmenu.js` (loaded after `js/split.js`, before `js/home.js`)
- Modify: `index.html` (button + menu in `.top`, script tag), `css/app.css`, `sw.js`, `MAP.md`
- Test: `test/topmenu.test.js` (new; add to `MAP.md` tests list)

**Interfaces:**
- Produces: `openMoreMenu()`, `closeMoreMenu(focusBtn: boolean)`; `MORE_ITEMS = [['view3dBtn','3D view'],['printBtn','Print / PDF'],['exportBtn','Export PNG'],['sideToggle','Settings']]`.

- [ ] **Step 1: Write failing tests** in `test/topmenu.test.js`, at 390×844 with the "Double-knit hearts" scarf open unless noted:
  - `phone name has room`: `#patName` width ≥ 120; `#moreBtn` visible; `#view3dBtn`, `#printBtn`, `#sideToggle` not visible.
  - `menu lists what is available`: open ⋯ → items text equals `['3D view','Print / PDF','Export PNG','Settings']`; after `startKnit` path (click Knit, start) → `['3D view','Print / PDF','Settings']`; with no pattern open (Home → back without pattern, or fresh app with `skipHome`) → `['Settings']`.
  - `items do their job`: "Settings" → `#side` has class `open`; "3D view" → `#pane3d` visible (three.js routed locally); menu closed after each.
  - `menu closes`: Escape closes and focuses `#moreBtn`; tapping outside closes; tapping ⋯ again closes; `aria-expanded` follows.
  - `menu rows are touch size`: every item height ≥ 44.
  - `desktop unchanged`: at 1280×800, `#moreBtn` not visible, `#view3dBtn` visible.
- [ ] **Step 2: Run** `node --test test/topmenu.test.js` — expected FAIL (`#moreBtn` missing).
- [ ] **Step 3: Implement** markup, `js/topmenu.js`, CSS (`#moreBtn,#moreMenu` hidden by default; under 600 px show `#moreBtn`, hide `#view3dBtn,#printBtn,#sideToggle`; menu absolutely placed under ⋯ on `--panel` with `--line` border, `--shadow-2`, `rise` animation), `sw.js`, `MAP.md`.
- [ ] **Step 4: Run** `node --test test/topmenu.test.js` — expected PASS; then `npm test` — expected all pass.
- [ ] **Step 5: Commit** `Phone top bar: a More menu so the pattern name fits`.
