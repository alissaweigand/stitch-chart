# Import a written pattern: implementation plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use `- [ ]`. Each builder works in its own worktree and port (CLAUDE.md "Running many workers at once").

**Goal:** paste, PDF or photo of a bottom-up set-in-sleeve pullover pattern → a new board with Back, Front, Left and Right sleeve at the exact stitch/row shape for the chosen size, with seams and the 3D studio working as for the Whole sweater preset, and a "Questions from the reader" panel (option C).

**Architecture:** new folder `js/pattern/`. A pure reader (text → pattern object with steps per piece), a pure shaper (steps + gauge → grid), and a text extractor (PDF/photo → text). The UI turns the result into a board through the existing `boardFrom` (`js/home.js`). The reader and shaper are plain classic scripts that also `module.exports` when `module` exists, so `node:test` can `require` them directly.

**Tech stack:** plain JS, `node:test` + Playwright (Node 22 at `/opt/homebrew/opt/node@22/bin`), pdf.js and Tesseract.js from a CDN at runtime (served locally in tests, like `THREE_LOCAL`).

**Spec:** `docs/2026-12-21-pattern-import-design.md`. Mockup: `docs/explore/pattern-import/option-c.png`.

## Global constraints
- No paid services, no keys. Pattern text is never sent anywhere (no fetch with it).
- Do not edit `js/studio/` (another session owns it).
- Round one: set-in-sleeve pullovers (crew/scoop/V neck). Cardigan, drop shoulder, raglan and in-the-round are refused with a plain message and nothing is made.
- Never guess quietly: anything unread becomes a question; cm→rows rounding becomes an assumption.
- Board gauge: `p.gsts` / `p.grows` = stitches / rows per 10 cm (inches: per 4 in = 10 cm).
- Cells: `''` blank stitch, `NS` no stitch. Grids are row 0 at the top, so cast on is the last row.
- Plain on-screen wording, oat-and-wool tokens, 44 px targets, one filled button per screen, no motion under reduced motion.
- Update `MAP.md` in the same commit as a change it describes; new page files go in `sw.js` `SHELL` with `CACHE` bumped.

## Review focus
1. **Missing gauge:** the pattern has no gauge line → a question "What gauge does the pattern give?", with the board's default 20/28 used until it's answered (Task 1 test `no gauge asks`).
2. **PDF-style line breaks:** sentences broken across lines, hyphenated words, page headers and footers ("Page 2 of 5") → read as if joined (Task 1 test `joins broken lines`).
3. **Impossible numbers:** decreases that would take the width below 1, or a stated "(90 sts rem)" that disagrees with the count → a question, never a negative or empty row (Task 2 test `never below one stitch`, Task 1 test `stated count disagrees`).
4. **A size with "–":** "inc every 8th row 12 (14, –) times" → step skipped for that size, not an error (Task 1 test `dash skips`).
5. **Import then undo / offline:** one undo after import does not leave half a board; the new files work offline (Task 4 tests `undo after import`, `sw lists pattern files`).

---

## Interfaces shared by all tasks (the step format)

`readPattern(text, opts) → Pattern`, where `opts = {size?: number}` (index into sizes; default 0):

```
Pattern = {
  sizes: [{label: string}],           // ["S","M","L"], or ["98 sts","106 sts"] when unnamed; [] for one size
  size: number,
  gauge: {sts: number, rows: number} | null,  // per 10 cm
  units: 'cm' | 'in',
  construction: 'set-in' | 'cardigan' | 'drop-shoulder' | 'raglan' | 'round' | 'unknown',
  refusal: string | null,             // plain sentence when construction isn't 'set-in'
  lines: [{n, text, plain, piece}],   // every source line, n from 1; piece = name or null
  pieces: [{name: 'Back'|'Front'|'Sleeve', kind: 'back'|'front'|'sleeve', count: 1|2, steps: [Step]}],
  questions: [{id, piece, line, ask, suggest: number|null, kind: 'number'|'line'}],
  assumptions: [{id, piece, line, text}]
}
Step (all numbers already resolved to the chosen size; lengths in cm even if the pattern used inches):
  {op:'castOn', sts, line}
  {op:'rows', rows, note?, line}                       // work N rows even (note: 'rib' etc.)
  {op:'length', cm, from:'cast-on'|'armhole'|'neck', note?, line}  // work even until piece/armhole measures
  {op:'mark', at:'armhole'|'neck', line}
  {op:'edgeBindOff', sts, rows, line}                 // "bind off 4 sts at beg of next 2 rows"
  {op:'shape', delta, every, times, where:'ends'|'neck', line}
      // delta: stitches added (+) or taken (-) at EACH side, any whole number (-3 = "bind off 3 sts
      // at each neck edge"). every: 1 each row, 2 RS rows, N every Nth.
      // Shoulder cuts after a neck split are edgeBindOff with rows = 2 × the times per side.
  {op:'neck', centre, line}                           // bind off centre sts; both sides continue
  {op:'bindOffAll', line}
  {op:'gap', line, questionId}                        // unread; shaper works straight
```

Reader rules the steps rely on:
- A run of unread sentences makes one `gap` and one question.
- A Front whose last `gap` has no length after it gets the Back's last length (and anything after it), with an assumption saying so.
- Once the second side of a split neck starts, it isn't read: it mirrors the first (assumption).
- Blocks for other sizes, optional extras and short sleeves (when long ones follow) are left out.
- The reader runs `shapePiece` on its own steps, and each shaper problem becomes a `kind:'line'` question. In the browser, load `shape.js` as well as `glossary.js` and `read.js`.
- A `neck` may follow a `length` from the armhole that ends inside the armhole shaping; the shaper then finishes that shaping during the neck rows.

`shapePiece(steps, gauge) → Shape`:

```
Shape = {cols, rows, cells: string[],   // '' or NS, row 0 at the top
         rowsByLine: {[line]: [rFrom, rTo]},  // grid rows each source line produced (inclusive)
         assumptions: [{line, text}],    // e.g. "39 cm → 117 rows at your gauge"
         problems: [{line, text}]}       // e.g. width would go below 1
```

`readPatternText(file) → Promise<{text, warnings: string[]}>` (Task 3).

---

### Task 1: The reader (lane R)

**Files:** create `js/pattern/glossary.js`, `js/pattern/read.js`, `test/pattern-read.test.js`, `test/fixtures/patterns/crew.txt`, `vneck-uk-inches.txt`, `cardigan.txt`, `messy.txt` (all written by us, in the usual style; never copied from published patterns).
**Interfaces:** produces `GLOSSARY` (abbrev → {plain, delta}), `plainLine(text) → string`, `readPattern` as above.

`crew.txt` is the mockup's sample, complete: sizes S (M, L); gauge 22 sts and 30 rows = 10 cm; BACK cast on 98 (106, 114), k2 p2 rib 5 cm, stockinette until 38 (39, 40) cm, bind off 4 sts at beg of next 2 rows, dec 1 st each end every RS row 4 times, work even until armhole measures 20 cm, bind off. Also a FRONT (as Back until armhole measures 14 cm, then a centre neck bind-off and neck-edge decreases) and SLEEVES (make 2) with a cast on, increases and a cap. `messy.txt` has an unknown abbreviation, a line ending "…", hyphenated breaks and a "Page 2 of 3" footer.

- [ ] **Step 1: Write failing tests** in `test/pattern-read.test.js` (requires `../js/pattern/read.js` directly):
  - `sizes and brackets`: crew, size 1 → `sizes.map(s=>s.label)` deep-equals `['S','M','L']`; Back's first step `{op:'castOn', sts:106}`.
  - `gauge`: crew → `{sts:22, rows:30}`; vneck-uk-inches ("tension: 20 sts and 28 rows to 4 in") → `{sts:20, rows:28}`, `units:'in'`, lengths converted to cm (2.54).
  - `back steps`: crew size 1 Back ops in order `castOn, rows|length(rib), length(cast-on 39), mark(armhole), edgeBindOff(4,2), shape(-1,2,4,'ends'), length(armhole 20), bindOffAll`.
  - `work as for back`: Front copies Back's steps up to the armhole length, then `length(armhole 14)`, `neck`, …
  - `sleeves make two`: Sleeve has `count:2`, `kind:'sleeve'`.
  - `UK terms`: "cast off", "stocking stitch", "tension" read like their US twins.
  - `plain english`: `plainLine('k2tog')` contains "knit 2 together" and "lose 1 stitch"; every line in crew has a non-empty `plain`.
  - `refuses other kinds`: cardigan.txt → `construction:'cardigan'`, `refusal` mentions "cardigan" and "pullovers with set-in sleeves", `pieces` empty.
  - `unknown becomes a question`: messy → a `gap` step with a `questionId` that matches a `questions` entry of `kind:'line'` quoting the original words.
  - `no gauge asks`, `joins broken lines`, `dash skips`, `stated count disagrees` (Review focus 1, 2, 4, 3).
- [ ] **Step 2: Run** `node --test test/pattern-read.test.js` → FAIL (module missing).
- [ ] **Step 3: Implement** `glossary.js` (abbreviations from the design, US + UK) and `read.js`: normalise text (join hyphenated and broken lines, drop page footers), find sections by heading synonyms, sizes/gauge from the header, resolve brackets per size, match each sentence against a list of patterns (one small function per step kind, so new rules are easy to add), anything unmatched → `gap` + question. Detect construction from headings and words (two fronts / "left front", "button band" → cardigan; no armhole shaping and no cap → drop-shoulder; "raglan" → raglan; "in the round" / "circular" for the body → round).
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `Pattern reader: steps, sizes, gauge, plain English`.

### Task 2: The shaper (lane S), parallel with Task 1

**Files:** create `js/pattern/shape.js`, `test/pattern-shape.test.js`. Tests build step lists by hand (no dependency on Task 1).
**Interfaces:** consumes the Step format; produces `shapePiece`.

- [ ] **Step 1: Failing tests:**
  - `crew back M`: steps for crew Back size M, gauge 22/30 → `rows` 177, bottom row (row 176) has 106 stitches, the bottom 117 rows all have 106, top row 90, no row above the bottom 117 is wider than 102; assumptions include "39 cm → 117 rows".
  - `centred decreases`: every row's stitches are one run (no neck) and left/right margins differ by at most 1.
  - `neck splits`: a `neck` step with centre 20 → rows above it have two runs with 20+ NS between, and `shape where:'neck'` widens that gap on both sides.
  - `rowsByLine`: the line of the `edgeBindOff` step maps to exactly 2 rows.
  - `gap works straight`: a `gap` between length and bindOffAll keeps the width unchanged and its `rowsByLine` covers rows to the next known length.
  - `never below one stitch`: 10 sts with 8 decreases each end → a `problems` entry, and no row narrower than 1.
- [ ] **Step 2–4:** run (FAIL), implement (track left/right edge offsets from the centre per row, build bottom-up then flip to row 0 at the top; cm→rows `Math.round(cm * gauge.rows / 10)`), run (PASS).
- [ ] **Step 5: Commit** `Pattern shaper: steps to piece grids`.

### Task 3: Text from PDF and photo (lane T), parallel

**Files:** create `js/pattern/extract.js`, `test/pattern-extract.test.js`, `test/fixtures/patterns/crew.pdf` (made from crew.txt by the test setup or committed), modify `package.json` (devDependencies `pdfjs-dist`, `tesseract.js` at pinned versions), `test/helpers.js` (serve them locally like `THREE_LOCAL`; keep the change small and additive).
**Interfaces:** produces `readPatternText(file: File) → Promise<{text, warnings}>`. It loads pdf.js / Tesseract from jsDelivr on first use only (pinned versions; `PDFJS_URL`, `TESS_URL` constants that tests override), and joins PDF text items by line. A photo gives a warning "Photos can be misread. Check the text before reading it." A failed load gives a plain message ("Couldn't open the PDF reader. Check you're online and try again.").

- [ ] **Step 1: Failing tests:** `pdf gives text` (crew.pdf → text contains "Cast on 98 (106, 114) sts"); `photo path` (with a stub `Tesseract` global returning fixed text → that text plus the photo warning); `offline message` (loader URL unreachable → rejects with the plain message); `nothing leaves` (page network log shows no request carrying the text).
- [ ] **Steps 2–4:** run, implement, run. **Step 5: Commit** `Pattern text from PDF and photo`.

### Task 4: Import dialog → board (lane U, after Tasks 1–3 are merged)

**Files:** create `js/pattern/import-ui.js`, `css/pattern-import.css`, `test/pattern-import.test.js`; modify `index.html` (Home button `#importPatternBtn` beside the presets, dialog `#importDlg`, script/style tags after `js/home.js`), `js/home.js` (only to show the button), `sw.js`, `MAP.md`.
**Interfaces:** produces `importPattern(text, size) → pattern` (builds parts from `readPattern` + `shapePiece`, sleeves count 2 → `Left sleeve` arm left, `Right sleeve` arm right `mirror:true`, calls `boardFrom(name, parts)`, then sets `p.gsts`, `p.grows`, `p.importSource = {text, size, answers:{}, version:1}`, piece notes such as "Rows 1–15 are k2 p2 rib", and opens it). `p.importSource` is kept by backup and sync like any pattern field.

Dialog: tabs *Paste text* / *Add a PDF* / *Take or choose a photo*, one text box that all three fill (editable), size buttons from `sizes`, one filled button **Make the pieces**. A refusal shows its sentence in the dialog and makes nothing.

- [ ] **Step 1: Failing Playwright tests:** `home has import`; `paste crew makes four pieces` (names Back, Front, Left sleeve, Right sleeve; Back's island is 106 wide at the bottom and 177 tall for size M; `p.gsts===22`, `p.grows===30`); `seams appear` (`boardSeams(cur)` gives A–F pairs as for the Whole sweater preset); `studio opens` (`#view3dBtn` → `studioDebug` reports four pieces); `cardigan refused` (no new pattern, refusal text visible); `undo after import`; `sw lists pattern files`; `phone` (390 px: dialog fits, no sideways scroll).
- [ ] **Steps 2–4:** run, implement, run, plus `npm test` all green.
- [ ] **Step 5:** save screenshots to `docs/explore/pattern-import/built/` (dialog, board, studio after the move). **Commit** `Import a written pattern: dialog to board`.

### Task 5: Questions from the reader (lane U again, after Task 4)

**Files:** create `js/pattern/questions-panel.js`, `js/pattern/rebuild.js`, `test/pattern-questions.test.js`; modify `css/pattern-import.css`, `index.html` (panel `#readerPanel`), `js/board-draw.js` (draw the dashed amber band from `readerBand` when set), `js/knit.js` (banner), `js/print.js` (one line), `sw.js`, `MAP.md`.
**Interfaces:** `carryPaint(oldGrid, newGrid) → cells` (match by row from the bottom and column from the centre); `rebuildPiece(p, rec)` (re-reads `p.importSource` with its answers, reshapes that piece, carries paint, one undo step); `readerBand = {pieceId, r0, r1} | null`.

Panel as in option-c.png: "Questions from the reader" cards (original words, plain question, suggested answer as the filled button, "Type a number", "Edit this line"), then "What I assumed" (tappable to change), then "Show the pattern in plain English" (lines with `plain` under each). Tapping a card sets `readerBand` from `rowsByLine` and selects the piece. The panel reopens from the side panel while `p.importSource` exists.

- [ ] **Step 1: Failing tests:** `questions list` (messy → one card per question, quoting the line); `tap highlights` (`readerBand` matches that line's rows); `answer rebuilds` (answering a length changes the piece height; one undo puts it back); `paint survives` (paint a stitch on row 3 from the bottom, rebuild → still painted); `edit line` (rewrite a gap line to "Work even for 10 rows" → question gone, piece reshaped); `knit banner` (knitting a piece with an open question shows "The reader wasn't sure about rows …"); `print line`; `plain english view`.
- [ ] **Steps 2–4:** run, implement, run, `npm test` green.
- [ ] **Step 5:** screenshots (panel with a question highlighted, phone), **commit** `Questions from the reader: answer, edit, keep paint`.

## Lanes and ports
| Lane | Tasks | Port | Owns |
|---|---|---|---|
| R | 1 | 8771 | `js/pattern/glossary.js`, `read.js`, its test and txt fixtures |
| S | 2 | 8772 | `js/pattern/shape.js`, its test |
| T | 3 | 8773 | `js/pattern/extract.js`, `package.json`, `test/helpers.js`, pdf fixture |
| U | 4 then 5 | 8774 | everything else listed in 4 and 5, incl. `index.html`, `sw.js`, `MAP.md` |

The lead merges R, S, T one at a time (`npm test` on `main` after each), then starts U. The lead's private real-pattern check (scratch folder, never committed) runs after Task 1 merges, and its findings go back to lane R as new rules with our own test lines.
