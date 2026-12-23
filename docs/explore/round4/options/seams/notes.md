# Seam arrows and real sizes (prototype, not product code)

## Pictures
- `arrows-A.png`: smoky glass coin with a cream arrow (`arrows-A-phone.png` too).
- `arrows-B.png`, `arrows-phone.png`, `arrows-sideways.png`: brass arrow on a thin stem from the seam. **My pick**: covers much less knitting, reads well on oat wool, matches the mirror's gold.
- `arrow-drag.png`: the right sleeve seam pushed in, halfway, pulled out.
- `sizes-today.png`, `scarf-folded.png`, `blanket.png`.

## Which end is which
Checked in pictures: `seamRound` 1 is rounder, 0 more cornered. So pull out = value up.
**The old handles run the other way** (▲ and ArrowUp lower the value).
Honest limit: from straight ahead the change is mostly depth, so it is subtle on the body. The sleeve shows it clearly (flat and wide, then a slimmer full tube), so on screen the sleeve gets *narrower* as you pull out. Turn the sweater to see the body fill out.

## Arrows: what to change
`js/studio/seam-handles.js` (rewrite; `seamGarmentBox` and `seamSpot` go away), `css/app.css` (`.seam-handle`, `.seam-line` replaced), `MAP.md`, `sw.js` `CACHE`.
- Each frame: project `assembly.seamMid(key)`. Direction by seam kind: shoulders up, body sides straight out, armholes out and a bit up, underarm seams down and out.
- Arrow sits 14 + 30 x value px out from the seam dot, so it travels with the drag.
- Show a seam when `normal · view < 0.45`, so side seams on the outline count (today they are hidden from the front). All 8 show at once.
- Push arrows apart to 48 px (measured: at least 48 px at all three sizes). Hit area 48 px; the drawing is about 32 px.
- Drag along the arrow's direction, 120 px = the whole range. Freeze the direction at pointer down. Stop `pointerdown` reaching the stage so the sweater does not turn.
- While dragging or focused: dotted track and a chip ("Cornered", "Rounded 50%", "Very rounded").
- Still to build (prototype skips these): the dragged arrow must not be pushed by others; keep clear of the bottom bar and Back button; save every 300 ms during a drag as today; `pointercancel`; only write `seamRound` for a touched seam.
- Known weak spot: on a phone the body-side arrow ends right beside the underarm dot, and the two read as a chain. Fix in the build: shorter arrows under 600 px, or nudge the side seam dot lower than the seam middle. Hidden-until-"Seam handles" on phones stays.

## Keyboard and screen reader
- One visually hidden `<input type="range">` (0 to 100, step 10) per seam, in the layer. It is more dependable for VoiceOver swipes than `role="slider"` on a div. Focusing it draws the ring on the arrow.
- Right/Up = more rounded, Left/Down = more cornered, Home = cornered, End = very rounded.
- Name in words, not letters: "Left shoulder seam", "Right side seam", "Left underarm seam"... (letter to wording needs a small table; check left/right is the wearer's). `aria-valuetext`: "70 percent rounded".
- Seams facing away: hidden and out of the tab order. No motion added, so reduced motion needs nothing.

## Tests (test/studio seam-handle file)
- One control per visible seam, no up/down buttons.
- Dragging outward raises `board.seamRound[key]`; inward lowers it; clamps at 0 and 1; other seams unchanged.
- ArrowUp raises, ArrowDown lowers (update the old tests, which expect the reverse).
- At 1440x900, 390x844, 844x390: each target at least 44 px, no two overlap, none over the bar or Back.
- Arrow is farther from the seam point at 1 than at 0.
- Side seams have an arrow in the front view; drag does not rotate the sweater.
- Accessible name and `aria-valuetext`.

## Real sizes
Today sizes are already true (cm from gauge). The problem is pose: a scarf stands as a 1.8 m pole over the mirror, a blanket is a flat wall, the hat is true but small. "Seam handles" also shows on pieces with no seams.

**Folding and draping: medium job.** The mock-ups are bent thick strips with a painted stand-in texture, not the app's knit texture. To build:
- New `js/studio/pose.js`: a fold path for a flat rectangle (scarf: thirds; blanket: thirds then half, or thrown over the edge), chosen by piece shape.
- `assembly.js`: for a single `sheet` piece, place its vertices along that path (real chart texture, with thickness and edges) instead of standing it up; keep the lift from the mat into it.
- `layout.js`, `camera-move.js`: the level camera sees the tabletop almost edge-on, so lying pieces need a higher, looking-down end view. This is the part that could push it towards large.
- A "Hang it up / Fold it" switch, `sw.js`, `MAP.md`, tests (length along the path equals the real length, nothing below the table, layers do not cross).
Shaped pieces (triangle shawls) and soft cloth physics would be a large job; leave them flat on the table.
