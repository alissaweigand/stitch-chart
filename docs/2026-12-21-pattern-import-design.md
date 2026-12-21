# Import a written pattern: design

Date: 2026-12-21 · Status: draft for Alissa's approval · Mockups: `docs/explore/pattern-import/` (she picked option C)

## Why
Alissa can't read pattern language ("dec 1 st each end every RS row 4 times"). Many knitters can. She wants anyone using Stitch Chart to bring in a pattern written the usual way and get each piece at its exact size and shape in stitches and rows, with the seams worked out, then see it in 3D. It isn't tied to one pattern; it's a general feature for whoever uses the app.

## Goals
- Read a bottom-up, knit-flat, sewn sweater pattern (Back, Front, Sleeves) and build a board with one piece per part, every row the right width, in the size she picks.
- Seam letters and the 3D studio work with no extra steps, because the pieces are the same kind the "Whole sweater" preset makes.
- Anything the reader can't follow becomes a plain question. It never guesses quietly.
- Every line can be shown in plain English.

## Non-goals (this round)
- Top-down raglan / knit in the round (option B). **Alissa definitely wants it: it is round two**, with its own design. It needs new board, seam and studio work.
- Colourwork charts inside patterns. Pieces arrive blank, and she paints them.
- Stitch textures (rib, cables) in the chart. Rib rows are plain stitches, noted in the piece's note.
- Machine learning, paid APIs, and sending pattern text anywhere.

## Anti-goals (a failure even if it "works")
- A piece that looks right but is quietly wrong because the reader guessed.
- Pattern text going anywhere beyond her own device, backups and private sync. Patterns belong to their designers.
- A screen full of jargon. The reader exists to remove jargon.

## Constraints
Static site, no build step, classic scripts with globals. No paid services, no keys. Free libraries load from a CDN at runtime, the way three.js does (pdf.js for PDFs, Tesseract.js for photos), and tests serve them locally. Test-first. Builders don't edit `js/studio/`, which another session owns.

## Approaches considered
1. **Rule-based reader on the device (chosen).** Recognises the standard vocabulary and sentence shapes, and asks about the rest. Free and private, and its rules can be tested. It improves by adding rules each time it meets a pattern it can't read.
2. **Machine learning trained on patterns and photos of worn sweaters.** Needs paid servers and lots of data. Ruled out.
3. **Send text to an AI service.** Costs money, needs keys, and sends the pattern off the device. Ruled out.

"Training", in Alissa's words, becomes: a growing set of reader rules, each with a test pattern, plus the built-in garment proportions the 3D studio already uses.

## What she sees (option C)
1. **Way in:** Home gets an **Import a written pattern** button next to the presets. A dialog offers *Paste text*, *Add a PDF* or *Take / choose a photo*. Text from a PDF or photo appears in the same text box, so she can fix misread words before going on.
2. **Size:** if the pattern lists sizes ("S (M, L)", "98 (106, 114)"), she picks one from buttons named as the pattern names them. If there are no names, they're labelled by the first count ("98 sts", "106 sts"…).
3. **Read:** one filled button, **Make the pieces**. A new pattern opens on the board with Back, Front, Left sleeve and Right sleeve (the right sleeve mirrors the left), named and placed the way the Whole sweater preset places them. The board's gauge is set from the pattern's gauge, so the cm lines are true.
4. **Questions from the reader:** a side panel lists what it couldn't follow, each with the original words, a plain question and a suggested answer where one exists ("Use 117 rows" / "Type a number"). Tapping a question highlights the rows it affects on that piece with a dashed amber band (see option-c.png). Until it's answered, the piece is drawn with the suggested or best-guess value and the band shows. Answering rebuilds that piece's rows as one undo step.
5. **What I assumed:** below the questions, a short list of things the reader worked out itself, each tappable to change. For example: "39 cm → 117 rows at your gauge", "Sleeves: knit two, right one mirrored".
6. **Plain English:** a **Show the pattern in plain English** button at the bottom of the panel opens the pattern line by line, with a plain sentence under each line (e.g. "k2tog: knit 2 together, so you lose 1 stitch").
7. The panel can be closed and reopened from the pattern while questions or the source exist. Once it's closed with nothing left to answer, the board is an ordinary board.

## How the reader works
- **Pattern text** → sections by heading (BACK, FRONT, SLEEVES / SLEEVE (make 2), and common variants).
- **Header:** sizes; gauge ("22 sts and 30 rows = 10 cm / 4 in", in stockinette); inches or cm.
- **Size brackets:** "98 (106, 114)" resolves to the chosen size everywhere. A single number applies to all sizes. A "–" or "0" for a size means "skip".
- **Steps it understands first:** cast on N; work rib / stockinette / even for N rows or X cm, or until the piece (or armhole) measures X cm; bind off N sts at beg of next K rows; dec/inc 1 st each end every [RS | Nth] row K times; "then every Nth row K times"; bind off all / remaining sts; "work as for Back until…"; place markers / change needles (ignored as shape-neutral); neck shaping (bind off centre N sts, work each side separately, dec at neck edge…); shoulder shaping (bind off N sts at beg of next K rows).
- **Plain-English glossary** for common abbreviations (k, p, k2tog, ssk, p2tog, m1, m1l/m1r, kfb, yo, sl, psso, RS, WS, beg, rem, rep, st/sts, tbl, pm, sm, BO, CO), each with its stitch-count effect.
- **Each step** keeps its source line, its plain sentence, and a status: *read*, *assumed* (with the assumption), or *question* (with the question and suggestion).
- **Shape:** the steps become a list of rows. Each row has a left edge and a right edge, plus a gap for neck shaping, measured from the piece centre so decreases at "each end" stay balanced. Row 1 (cast on) is the bottom of the piece on the chart, as when knitting. That list becomes the `{cols, rows, cells}` that `boardFrom` already takes. cm become rows with the pattern gauge, rounded to the nearest whole row. That rounding is listed under "What I assumed".
- **When to ask:** an unknown abbreviation or sentence; numbers missing or "…"; "as established" or "work in pattern" where it affects the shape; a size with no count; totals that don't add up (for example "90 sts rem" when the steps give 92). In those cases it asks and does not guess.

## Data
`p.importSource = {text, size, answers, version}` is kept on the imported pattern so the panel can reopen and re-read. It lives only in the user's own store, backups and private sync. Piece records are the usual `{id, name, kind, arm, note, box}`.

## Settled after the builder check
- **Which sweaters in round one:** pullovers with set-in sleeves (shaped armholes and sleeve caps), with a crew, scoop or V neck. These match what the seam code and studio already pair. When the reader spots another construction (drop shoulder: no armhole or cap; cardigan: two fronts; flat raglan; in the round), it says so plainly before making anything: "This looks like a cardigan. Stitch Chart can read pullovers with set-in sleeves so far." It makes nothing rather than wrong seams. Round two (top-down raglan) and later rounds widen this list.
- **Answering what isn't one number:** every question card has **Edit this line**. She can fix or rewrite the original words, and that piece is read again. With no sensible guess, the piece is drawn up to the stuck line and continues straight (no shaping) to the length the pattern gives. Those rows carry the amber band.
- **Rebuilding keeps painting:** when an answer, a changed assumption or an edited line rebuilds a piece, colours stay on every stitch that still exists. Stitches are matched by row from the bottom and by column from the piece's centre. Stitches that disappear lose their colour. The whole rebuild is one undo step.
- **Open questions while knitting or printing:** allowed, but knit mode shows a banner on that piece ("The reader wasn't sure about rows 16–117 of this piece"), and printed pages carry the same line. A guessed shape is never knitted unnoticed.
- **Saved text:** the pattern text is stored with the pattern, like the rest of her data: on the device, in backups, and in her own private sync if she uses it. It is never sent anywhere else.
- **Wording variety:** US and UK terms both ("bind off"/"cast off", "gauge"/"tension", "stockinette"/"stocking stitch"), cm and inches. English only for now.
- **Checking against real patterns:** builders write the committed test patterns in the usual style. The lead also checks the reader against a few freely published patterns, kept only in a scratch folder and never committed, and turns what fails into new rules and our own test lines.

## Left to the builder
Exact module split, the step format's field names, the heading synonyms list, the panel's CSS within the oat-and-wool tokens, and PDF/photo error messages (plain words).

## Calls I made (Alissa can overrule)
- Lengths given in cm are worked out from the gauge, not asked about. They're listed under "What I assumed" instead, so she isn't asked dozens of trivial questions.
- The pattern text is saved with the imported pattern, like the rest of her data, and never sent anywhere else.
- Round one reads set-in-sleeve pullovers only, and says plainly when a pattern is another kind.
- Rib rows are plain stitches on the chart, with a note on the piece.
- Photo reading is in the first version but may misread. The text box lets her fix it before reading.
- Test patterns are written by us in the standard style, not copied from published patterns.
