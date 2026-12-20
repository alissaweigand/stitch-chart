# Yarn Shelf and 3D Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a yarn shelf with searchable bought yarns, show charts in real yarn colours (multicolour inside each stitch), and add a spinnable 3D scarf view with a correct double-knit back. Also split the app into tidy files.

**Architecture:**
- The app stays a static GitHub Pages site with no build step. The one big script is split into ordered classic `<script>` files that share top-level state; startup runs last.
- Cells that use a yarn store a token `y:<yarnId>`. One resolver turns any cell value into something to paint.
- A free Cloudflare Worker (origin-locked) calls Tavily search and fetches shop photos, so the app can read their pixels.
- three.js loads lazily, only when the 3D view opens.

**Tech Stack:** vanilla JS, Canvas 2D, three.js 0.160.0 (ESM from cdn.jsdelivr.net, pinned), Cloudflare Worker, Tavily Search API (free plan), Node 22 + Playwright (pre-installed Chromium) with `node:test` for tests.

**Spec:** `docs/2026-12-20-yarn-shelf-and-3d-design.md`

## Global Constraints

- **Hosting:** static files only, served from GitHub Pages at `https://alissaweigand.github.io/stitch-chart/`. No build step: Alissa uploads the folder by hand.
- **Secrets:** no key or token in any repo file. The Tavily key lives only as the Worker secret `TAVILY_KEY`.
- **Search cost:** Tavily free plan only (1,000 credits a month, no card). Use `search_depth: "basic"` (1 credit). Never call paid endpoints.
- **Helper origin lock:** the helper answers only `Origin: https://alissaweigand.github.io` (plus `http://localhost:8766` for tests). Anything else gets 403.
- **Look:**
  - Light mode only. Reuse the existing tokens (`--accent #3D52A0` etc.).
  - Phone-first, 44px touch targets, as few buttons as possible.
  - On-screen wording is plain and passes an unslop review.
- **three.js:** loaded only when the 3D view opens, from `https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js` via `import()`.
- **Everything that works today keeps working:**
  - Sync, conflicts, backup/restore, snapshots, print, presets, Shape tool, knitting flat and in the round, pictures and crop, select, splash/home.
  - The existing data loads unchanged (old patterns, old backups, old synced data).
- **Offline:** the service worker caches every new `css/`, `js/` and `helper`-free file. The cache name is bumped to `stitch-chart-v3`.

## Review Focus

1. **Deleting a yarn that charts still use:** those stitches keep showing the yarn's last colours (the pattern keeps its own copy in `p.yarns`), with no blank cells and no errors. Test: `yarn-deleted-still-renders` (Task 2).
2. **Two devices add or edit yarns before syncing:** both yarns survive, and an edited yarn takes its newest version. Test: `yarns-merge-across-devices` (Task 2).
3. **Search can't answer:** helper not set up, unreachable, Tavily quota used up (HTTP 432/429) or zero results. The dialog says which in plain words and offers the manual photo route in the same place. Test: `search-failure-falls-back` (Task 5).
4. **A photo with no clear yarn** (cream yarn on a white background, or a busy lifestyle photo): extraction still returns at least one colour, from the centre of the image, never an empty list. Test: `extract-low-contrast-returns-colour` (Task 3).
5. **Huge or shaped pieces in 3D** (1000 × 5000, triangle with no-stitch cells): the view opens in under 3 s on desktop, splits the texture into tiles of 4096 px or less, and shows no-stitch cells as see-through. Test: `three-big-and-shaped` (Task 8).

---

### Task 1: Make the site the source, split it into files, and turn the checks into real tests

**Files:**
- Create: `repo/` (git repo, contents = what Alissa uploads):
  - `index.html` (markup only)
  - `css/app.css`
  - `js/core.js`: `$`, `uid`, `NS`, store, load/save/idb, pack/unpack, `aspect`, palette constants
  - `js/library.js`: tree, folders, patterns, dialogs
  - `js/editor.js`: drawing, tools, select, shape, resize, undo
  - `js/pictures.js`: picture layers, crop, fill from picture
  - `js/knit.js`: knitting mode, preview, wake lock
  - `js/backup.js`: backup, restore, snapshots
  - `js/sync.js`
  - `js/print.js`
  - `js/home.js`: splash, home, presets
  - `js/main.js`: start-up only
  - `sw.js`, `manifest.webmanifest`, `icons/`, `README.md`
- Create: `repo/test/helpers.js`, `repo/test/regression.test.js`, `repo/test/server.js` (static server on 8766)
- Source to split: `work/site/index.html` (current built output). The patch scripts are retired after this task.

**Interfaces:**
- Produces: global functions keep their current names (`openPattern`, `draw`, `touch`, `save`, `renderTree`, `startKnit`, `syncNow`, `showHome`, …). Later tasks call them directly.
- Produces: `test/helpers.js` exports `openApp(browser, {viewport, skipHome=true}) -> page` and `startServer() -> {url, close}`.

- [ ] **Step 1:** Write `test/regression.test.js` as assertion versions of the existing scripts (`sync-test.js`, `migrate-test.js`, `flow.js`). It must cover:
  - sync between two pages with the stand-in GitHub (knit row ticks propagate; delete propagates; conflict yields `"(other device)"` on both)
  - backup download and restore
  - snapshot restore adds `"(Dec 20)"`-style copy
  - 1500-row print gives 19 pages
  - Snowflake beanie opens round, crown round has `gap of 5`
  - Shape tool toggles a stitch (count −1 then +1)
  - Whole sweater makes a folder of 3
  - zero `pageerror` events
- [ ] **Step 2:** Run `node --test repo/test/` against the current single-file `index.html` copied into `repo/`. Expected: all pass. This is the baseline.
- [ ] **Step 3:** Split.
  - Move `<style>` to `css/app.css`.
  - Cut the IIFE body into the files above, in that order, removing the IIFE wrapper. Top-level `let/const` in classic scripts share one global scope across files.
  - Any load-time statement that calls a function from a later file moves to `main.js`.
  - Add the `<script src>` tags in order.
- [ ] **Step 4:** Update `sw.js`: `CACHE = 'stitch-chart-v3'`, and `SHELL` lists every `css/` and `js/` file.
- [ ] **Step 5:** Run `node --test repo/test/`. Expected: all pass, unchanged from Step 2.
- [ ] **Step 6:** `git init`, then commit: "Split app into files; add regression tests".

### Task 2: Yarn model, shelf, and yarns on the chart

**Files:**
- Create: `js/yarns.js` (loaded after `core.js`, before `editor.js`)
- Modify:
  - `js/editor.js`: cell painting goes through `paintCell`
  - `js/core.js`: migration
  - `js/sync.js`: yarns in `index.json`
  - `js/home.js`: presets set `kind`
  - `index.html`: shelf panel section, swatch "Link yarn" menu
- Test: `test/yarns.test.js`

**Interfaces:**
- Produces:
  - **Data:** `store.yarns: Yarn[]`, where `Yarn = {id, name, brand, colours: [{hex, share}], url?, photo?, updated}`. A one-entry `colours` list means solid.
  - **Data:** `p.yarns: {[yarnId]: {name, colours, design}}`, a per-pattern snapshot. `design` is the swatch colour it replaced (used by High contrast).
  - **Data:** `p.kind: 'scarf'|'triangle'|'hat'|'sweater-front'|'sweater-back'|'sleeve'|'mittens'|'socks'|'blanket'|'band'|'other'` and `p.seams: []`. Defaults: `'other'`, `[]`.
  - `yarnToken(id) -> 'y:'+id`; `isYarn(v) -> boolean`; `yarnOf(p, v) -> {name, colours, design} | null`
  - `displayColour(p, v, {contrast=false}) -> string`. Returns a hex string: the yarn's first colour for a solid yarn, the share-weighted average for a multicolour one, and `design` when `contrast`.
  - `linkSwatch(p, slot, yarnId)`: replaces every cell equal to the swatch's colour with the token, stores the snapshot, and sets `p.palette[slot] = token`
  - `unlinkSwatch(p, slot)`: the reverse, using `design`
  - `mergeYarns(local, remote) -> Yarn[]`: newest `updated` wins per id, and the union of ids is kept
- Consumes: `packCells`/`unpackCells` (tokens are plain strings, so no change needed).

- [ ] **Step 1:** Write failing tests:
  - `link-swatch-recolours-cells`: B/W pattern, link slot 0 (`#000000`) to a navy yarn. Every former `#000000` cell is now `y:<id>`, and `displayColour` gives the navy hex.
  - `unlink-restores-design`
  - `yarn-deleted-still-renders`: delete from `store.yarns`, redraw. No `pageerror`, and the cell pixel is still navy.
  - `yarns-merge-across-devices`: two pages, A adds yarn X, B adds yarn Y, both sync. Both have X and Y. Then edit X on B, sync, and A's X matches.
  - `old-data-loads`: the pre-change backup in `test/fixtures/backup-v1.json` restores with `kind:'other'`.
- [ ] **Step 2:** Run `node --test test/yarns.test.js`. Expected: FAIL (`yarnToken is not defined`).
- [ ] **Step 3:** Implement `js/yarns.js` with the interfaces above. Change every place that turns a cell value into a colour to go through `displayColour`:
  - editor `draw`, selection overlay
  - `drawThumb`, `drawMini`, knit preview, print
  - run chips (swatch background, and the yarn name shown on the chip)
  - pick tool (copies the token)
  - `patternFrom` sets `kind` from the preset's project id (`'sweater-front'` etc. for the sweater set)
- [ ] **Step 4:** Shelf UI.
  - A "Yarns" section at the top of the side panel lists yarn chips (colours and name).
  - **Add a colour** opens a colour picker plus a name field.
  - **Add a yarn I bought** opens the Task 5 dialog.
  - Long-press or right-click on a palette swatch, or the swatch's ✎ menu, offers **Link yarn…**, which lists the shelf.
- [ ] **Step 5:** Sync: `index.json` gains `yarns`, merged with `mergeYarns`. Deleted yarn ids go in the existing `deleted` marks.
- [ ] **Step 6:** Run `node --test test/`. Expected: all pass, including regression.
- [ ] **Step 7:** Commit: "Yarn shelf, yarn-linked swatches, yarn sync".

### Task 3: Read yarn colours from a photo

**Files:**
- Create: `js/yarn-colours.js` (pure functions, no DOM other than ImageData)
- Test: `test/yarn-colours.test.js`, run in a Playwright page so canvas works

**Interfaces:**
- Produces: `extractYarnColours(imageData: ImageData) -> {colours: [{hex, share}], multi: boolean}`
  - `colours` is sorted by share, descending, has at least 1 and at most 5 entries, and the shares sum to 1.

- [ ] **Step 1:** Write failing tests, using synthetic 200×200 images drawn on canvas:
  - `extract-solid-on-white`: navy `#2B3A6B` disc on white. Expect 1 colour within ΔE₀₀ 6 of navy, and `multi:false`.
  - `extract-multicolour`: disc of red, yellow and blue stripes on white. Expect 3 colours, each within ΔE₀₀ 8 of its source, `multi:true`.
  - `extract-low-contrast-returns-colour`: cream `#F3EBDD` disc on white. Expect at least 1 colour within ΔE₀₀ 8 of cream.
  - `extract-ignores-background`: navy disc on a grey wood-like noise background. Navy share > 0.8.
- [ ] **Step 2:** Run. Expected: FAIL (not defined).
- [ ] **Step 3:** Implement. The algorithm (decided here):
  1. Downsample to at most 160 px on the long side.
  2. Estimate the background as the median Lab colour of a 6%-wide border ring.
  3. Drop pixels within ΔE₀₀ 10 of the background. If fewer than 15% of pixels remain, use the centre 40% box instead (Review Focus 4).
  4. Weight each pixel by `1 - dist_to_centre/maxDist`, so the centre counts more.
  5. Run weighted k-means in Lab with k = 5, 12 iterations, seeded by L-sorted quantiles.
  6. Merge clusters closer than ΔE₀₀ 12.
  7. Drop clusters with share < 0.06 and renormalise.
  8. `multi = colours.filter(c => c.share >= 0.12).length >= 2`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: "Read yarn colours from a photo".

### Task 4: The free search helper (Cloudflare Worker)

**Files:**
- Create: `helper/yarn-helper.js` (an ES module Worker, `export default { fetch(req, env) }`)
- Create: `helper/SETUP.md`, plain steps for Alissa: Tavily key, Cloudflare Worker, paste code, add secret `TAVILY_KEY`, copy URL
- Test: `test/helper.test.js` (Node: import the module, call `fetch` with `Request` objects, stub `globalThis.fetch`)

**Interfaces:**
- Produces HTTP endpoints. Every response carries `Access-Control-Allow-Origin: <allowed origin>`. A disallowed Origin gets 403.
  - `GET /search?q=<text>` returns `200 {results: [{title, url, site}]}`, at most 8.
    - Calls Tavily: `POST https://api.tavily.com/search`, header `Authorization: Bearer ${env.TAVILY_KEY}`, body `{query: q + " yarn", search_depth: "basic", max_results: 8}`.
    - Upstream 429/432 becomes `{error: "quota"}` with status 429. Any other failure becomes `{error: "upstream"}` with status 502.
  - `GET /photo?page=<url>` returns the main product image bytes, with `Content-Type` as served.
    - It fetches the page, picks `og:image`, then `twitter:image`, then the first `<img>` whose `src` contains `product`, and fetches that image.
    - Accepts only `http(s)` URLs and images under 8 MB. Anything else returns `404 {error: "no-photo"}`.
  - `GET /image?u=<url>` proxies a direct image URL with the same limits (used by the manual route when a pasted link is an image).
- **Build-time check:** before writing Step 3, read Tavily's current API reference. If the request or response shape differs from the above, follow Tavily's docs and update this interface in the plan.

- [ ] **Step 1:** Write failing tests:
  - `rejects-other-origin` (403)
  - `search-maps-results` (stubbed Tavily JSON becomes `{results:[{title,url,site}]}` with `site` = hostname)
  - `search-quota` (stub 432 gives 429 `{error:"quota"}`)
  - `photo-picks-og-image` (HTML stub with `og:image` is fetched and its bytes returned)
  - `photo-rejects-non-http` (`file:` URL gives 404)
- [ ] **Step 2:** Run `node --test test/helper.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `helper/yarn-helper.js`. The allowed origins are a constant array at the top of the file. No key appears in the file.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Write `helper/SETUP.md`: numbered steps, each one action, with screenshots described in words. Run unslop on it.
- [ ] **Step 6:** Commit: "Free yarn search helper".

### Task 5: "Add a yarn I bought" flow

**Files:**
- Modify: `js/yarns.js` (dialog logic), `index.html` (dialog markup), `css/app.css`
- Test: `test/yarn-search.test.js` (Playwright, with `page.route` standing in for the helper)

**Interfaces:**
- Consumes:
  - `extractYarnColours` (Task 3)
  - helper endpoints (Task 4)
  - `store.yarns`, `save()`, `scheduleSync()`
- Produces: `store.helperUrl: string | null`, kept per device (not synced: it's set once per device, like the sync key).
- **Dialog states:**
  1. **Name:** fields for brand and colour name.
  2. **Results:** a list of cards (title, site; a thumbnail is loaded lazily from `/photo?page=`).
  3. **Colours:** the extracted swatches, editable, with share bars.
  4. **Saved.**
- **Manual route:** always visible as "Or use a photo". It opens `https://www.google.com/search?tbm=isch&q=<brand colour yarn>` in a new tab, plus a drop zone or file picker that leads into state 3.

- [ ] **Step 1:** Write failing tests:
  - `search-pick-saves-yarn`: the stub helper returns 3 results, the first photo is a navy disc. Picking it saves a yarn with one navy colour and `url` set.
  - `multicolour-yarn-saves-shares`
  - `search-failure-falls-back`: cover helper unset, helper 502, helper 429, and zero results. Each shows its message and the photo route:
    - helper unset: "Yarn search isn't set up on this device. Use a photo, or set it up in Settings."
    - helper 502: "Couldn't reach yarn search. Try again, or use a photo."
    - helper 429: "This month's free searches are used up. Use a photo until next month."
    - zero results: "No shops found for that name. Check the spelling, or use a photo."
  - `manual-photo-route`: drop a navy image file. Colours appear and the yarn saves.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the dialog and a "Yarn search" field in the shelf settings (a helper URL, with a **Test** button that calls `/search?q=test` and reports OK or the error).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: "Find a bought yarn by search or photo".

### Task 6: Multicolour stitches, High contrast, and black-and-white fill with yarns

**Files:**
- Modify:
  - `js/yarns.js`: `paintCell`
  - `js/editor.js`: draw uses `paintCell`, plus the High contrast toggle
  - `js/pictures.js`: B/W fill
  - `js/print.js`, `js/knit.js`, `js/home.js` (`drawMini`)
- Test: `test/render.test.js`

**Interfaces:**
- Produces: `paintCell(ctx, p, v, x, y, w, h, q, r, {contrast=false})`. It paints a cell:
  - no-stitch: hatch, as today
  - solid: fill
  - multicolour: base fill with the largest share, then a deterministic speckle of the other colours, with the dot count set by share and seeded by `(q, r)`.
- Produces: `view.contrast: boolean` (per device, `localStorage` key `stitchchart:contrast`, wrapped in try/catch). The toolbar button reads "High contrast".
- **B/W fill:** dark stitches get the darkest palette slot (by `displayColour` luminance) among slots 1–5, and light stitches get the lightest. The threshold logic is unchanged.

- [ ] **Step 1:** Write failing tests:
  - `multicolour-cell-has-speckle`: a 3-colour yarn cell at zoom 16 contains at least 3 distinct colours within ΔE₀₀ 8 of the yarn's colours.
  - `speckle-is-stable`: redrawing gives identical pixels.
  - `contrast-shows-design`: with linked navy yarn, the toggle on shows `#000000` pixels, and off shows navy.
  - `bw-fill-uses-yarns`: palette slots with a navy yarn and a cream yarn, B/W fill on a gradient picture. Only navy and cream tokens appear under the picture.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `paintCell`. Route every cell-painting site through it. Add the toggle and the B/W change.
- [ ] **Step 4:** Run all tests. Expected: PASS.
- [ ] **Step 5:** Commit: "Multicolour stitches, High contrast, B/W fill with yarns".

### Task 7: Stitch textures for 3D (front and back)

**Files:**
- Create: `js/stitch-texture.js` (Canvas 2D only, no three.js)
- Test: `test/texture.test.js`

**Interfaces:**
- Produces: `buildTextures(p, {side: 'front'|'back', knitType: 'double'|'single', ppr = 8}) -> [{canvas, row0, rows}]`
  - Tiles run along the length, each canvas at most 4096 px per side.
  - Pixels per stitch `ppr` shrink (minimum 3) if the width would exceed 4096.
  - Each stitch is drawn as a knit V (two leaning ellipses, like the splash) in `paintCell`-resolved colours. No-stitch cells are transparent.
  - **Back, double knit:** columns mirrored and colours swapped between the two most-used yarns. With more than two, mirror only.
  - **Back, single:** columns mirrored, purl-bump shape (a horizontal oval) in the same colours.
- Produces: `p.knitType: 'double'|'single'`. Defaults:
  - `'double'` for the "Double-knit hearts" and "Checkerboard" presets and for any pattern whose resolved colours number exactly 2 and whose name contains "double". Otherwise `'single'`.
  - Alissa sets her scarf in the 3D panel (Task 8); the value is saved.

- [ ] **Step 1:** Write failing tests:
  - `back-double-mirrors-and-swaps`: on a 10×10 chart with navy at (q=2, r=3) and cream elsewhere, the back tile pixel at the centre of stitch (q=7, r=3) is cream, and every other stitch's centre is navy.
  - `tiles-under-4096`: 80×3000 at ppr 8 gives every canvas.height ≤ 4096 and the sum of `rows` = 3000.
  - `nostitch-transparent`: the alpha at the centre of a no-stitch cell is 0.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: "Front and back stitch textures".

### Task 8: The 3D view

**Files:**
- Create: `js/view3d.js`
- Modify:
  - `index.html`: a "3D" button in the top bar (next to Print / PDF), and a full-screen 3D panel
  - `css/app.css`, `sw.js` (add `js/view3d.js`, `js/stitch-texture.js`)
- Test: `test/view3d.test.js`. Locally install `three@0.160.0` with npm and `page.route` the jsdelivr URL to it, because the test machine may not reach the CDN.

**Interfaces:**
- Consumes: `buildTextures` (Task 7), `touch()` (calls the debounced refresh when the panel is open)
- Produces:
  - `open3D(p)` and `close3D()`. `open3D` lazy-imports three.js, builds one mesh per tile with two faces (front texture `FrontSide`, back texture `BackSide`, `alphaTest: 0.5`), and lays the tiles end to end.
  - Real proportions: width `cols/gsts*10` cm and length `rows/grows*10` cm.
  - When length/width > 4, the strip bends in a gentle wave: `z = 0.06*L*sin(2πy/L * 1.5)`.
  - Lighting: one hemisphere light plus one soft directional light.
- **Controls:**
  - drag to rotate, pinch or wheel to zoom
  - a **Flip** button that turns 180° in 400 ms (instant under reduced motion)
  - for long pieces, a slider ("Along the scarf") that moves the camera target along the length
  - a **Double knit / Single layer** switch that sets `p.knitType` and calls `touch()`
  - Close
- **Live refresh:** when open, cell edits rebuild the affected tile(s) 400 ms after the last change. Rebuilding everything is acceptable if it takes < 300 ms for 80×450.

- [ ] **Step 1:** Write failing tests:
  - `3d-opens-and-draws`: on a 44×400 double-knit hearts pattern, the WebGL canvas has more than 5% non-background pixels within 3 s.
  - `3d-flip-changes-view`: the pixel hash differs after Flip.
  - `three-big-and-shaped`: a 1000×5000 blank and a 119×120 bordered triangle both open without `pageerror` in under 3 s, and a corner of the triangle chart renders see-through (the background pixel colour).
  - `3d-live-refresh`: paint a stitch with the panel open. The view's pixel hash changes within 1 s.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all tests. Expected: PASS.
- [ ] **Step 5:** Screenshot the panel at 1280×800 and 390×844, front and back. Run the UI Design Review `ui-review` skill on the screenshots and fix anything rated important.
- [ ] **Step 6:** Commit: "3D scarf view".

### Task 9: Wording, README, package, and hand-over

**Files:**
- Modify: `README.md` (yarn shelf, 3D, the search setup pointer), `helper/SETUP.md`
- Create: `stitch-chart-update.zip` (the whole `repo/` minus `test/` and `node_modules/`)

- [ ] **Step 1:** Run unslop on all new on-screen text and on the README and SETUP. Apply fixes.
- [ ] **Step 2:** Run `node --test repo/test/`. Expected: all pass, with zero `pageerror`.
- [ ] **Step 3:** Run the verification-before-completion check:
  - open the zip in a fresh browser profile served from the unzipped folder
  - restore `test/fixtures/backup-v1.json`
  - link two yarns, open 3D, flip
  - confirm no console errors
- [ ] **Step 4:** Commit: "Docs and package". Send the zip and the upload steps. The upload is now a folder: Alissa drags the whole unzipped folder.
