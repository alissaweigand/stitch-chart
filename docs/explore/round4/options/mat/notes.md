# Cutting mat, one table size, wood

Prototype only, in the throwaway copy `scratchpad/r4-mat` (`js/proto-mat.js`, patched `js/studio/handoff.js` and `studio.js`). The test suite was not run.

## Pictures
- `mat-A.png` quiet, `mat-B.png` ruler, `mat-phone.png` (B), `mat-corner.png`
- `wood-walnut.png`, `wood-mahogany.png`, `wood-drawn.png`: design screen beside the room at the end (mat B)
- `move-strip.png`, `move-strip-phone.png`: mat B, walnut

## Picks
**Mat B.** Its border numbers *are* the chart's cm (0 at the board's corner, sliding along the fixed border as the board scrolls), so there is one set of numbers, not two. **Wood: walnut** (Wood051): calm, dark, the glass buttons read well. Mahogany is redder and busier. Drawn oak is good but looks drawn.

## Mat: numbers
- Ruler band 26 px (phone 19); A's band 16 (11). Corner radius 11 px.
- 1 px printed line inside the band. Ticks: 1 cm (from 4 px/cm), 5 cm, 10 cm. Numbers 11 px (phone 8.5) every 10 or 20 cm.
- Edge: 3 px bevel, light top-left to dark bottom-right; 3 px side face `#4D6249`; soft shadow (blur 16, down 7).
- Band `#748F6F`, mat stays `#8FA88A`. Speckle 256 px tile, anchored to the mat. Angle lines 30/45/60°, white 13 %.
- Chart's own top/left cm numbers go (B) or move in by the band (A). The piece's row and stitch numbers stay.
- The bottom bar moves up 30 px so the bottom ruler shows (not on a sideways or small phone: check).

## One table size
The table never changes; only the camera moves.
- The mat in cm = the design screen's mat box at the **fitted** zoom. The mat in 3D is one picture of exactly that.
- The table = the whole screen in cm + 10 cm all round, never under 160 × 90. Its wood is the very picture the design screen shows, so the first 3D frame matches. No "oak surround", nothing shrinks, no 88 % rule.
- The table is centred on the screen, about 8 cm toward the viewer from the board's centre.
- Measured, sweater, first frame against design screen (average difference out of 255): wood 2, mat 3, ruler 5, bottom edge 11 (the toolbar is there on one of them).

| Screen, piece | Mat cm | Table cm |
|---|---|---|
| 1440×900, sweater | 208 × 121 | 238 × 156 |
| 1440×900, hat or mittens | 66–69 × 38–40 | 160 × 90 (small mat on it) |
| 1440×900, blanket | 119–164 × 69–95 | 144–191 × 98–127 |
| 1440×900, **scarf** | **362–430 × 211–250** | **399–470 × 257–301** |
| Phone, sweater or scarf | 114–131 × 239–274 | 160 × 284–321 |
| Phone, mittens | 24 × 51 | 160 × 90 |

The table above was measured with a 6 cm rim; add 8 cm for the 10 cm rim.

### Cases
- **Zoomed in or scrolled** (not prototyped): the screen shows only part of the mat, so it can't match as it is. Before the move, glide the chart to the fitted view (about 0.3 s), then start 3D; give her zoom and scroll back on return. Cut instead of glide under reduced motion. The same after a window resize: remake the wood and the table.
- **Scarf on a wide screen:** one size only works as a 4–4.7 m table, which is too big. Suggested fix (not prototyped): cap the mat at about 260 × 200 cm *on the design screen too*, with more wood showing at its sides, so it is still one size. The catch: her design screen mat is narrower for scarves.
- **Upright phone, sweater:** works, but the table is long (1.6 × 3.2 m) and runs toward the viewer. Chairs are clear.
- **Different screens** give different table sizes for the same design. It never changes within one move.
- **Tiny pieces:** at the end the small mat sits low, partly behind the controls bar. The 160 × 90 floor itself was only checked with mittens.
- At the end, golden light turns the mat khaki, as the current room does.

## Wood
Same cm on both: walnut tile 80 cm, mahogany 150 cm, grain left to right on screen and along the table. The mahogany photo runs up and down, so it is turned 90° (and its normal map's x/y with it). The tile is cut into boards 15–21 cm wide (walnut 48–78 cm long, mahogany 90–140) with random offsets, so no board holds a repeat. Checked at 2560 × 1200: no seam and no obvious repeat; a similar knot figure can turn up twice if you look for it.

Shipped files (JPG q80, from CC0 sources):
| | colour 1024 | normal 512 | total |
|---|---|---|---|
| walnut (ambientCG Wood051) | 245 KB | 67 KB | 312 KB |
| mahogany (Poly Haven wood_table_001) | 292 KB | 20 KB | 312 KB |

Roughness maps unused (one value, 0.5). Normal strength 0.6.

## Files to change
- New `js/mat-art.js` (load after `board-draw.js`): `matSurface`, `matBorder`, `matLift`, `tableWood` (boards from the tile), and the fixed overlay canvas redrawn after `draw`. Add it and `wood/` to `sw.js` `SHELL`, bump `CACHE`.
- `js/board-draw.js`: `drawMat` adds speckle and angle lines; `drawBoardNumbers` drops the margin cm.
- `css/board-frame.css`: the stripe gradient becomes the wood image (set from JS, size and offset in cm × px/cm); `.stage` background transparent; `css/glass.css`: toolbar lift.
- `js/studio/studio.js` `studioBuildSteps`: table and mat from the fitted screen; delete `HANDOFF_SHARE`. Glide to fit in `openStudio`. The warm room's key must include the table size and mat rectangle.
- `js/studio/handoff.js`: delete the oak surround, stripes and corner mixing; one non-repeating mat texture; mat, side and shadow painted over the table with `depthTest:false` (without this the layers flicker on phones; `polygonOffset` was worse). The shadow needs `CustomBlending`, not `transparent`, or it draws over the pieces.
- `js/studio/room.js` `roomTable`: planar UVs on the top, the shared wood and normal map; position the table at the screen's centre.
- `js/studio/mat.js`: goes. `MAP.md`: update.
- `js/files-panel` and `settings-drawer` tabs cover two or three side numbers on desktop; fine, or nudge the tabs.

## Tests that would prove it
1. Table width, depth and position, and mat corners in cm, are identical at t = 0, 0.1, 0.2, 0.35, 1.
2. Screenshot of the design screen against t = 0 at the mat's four edges and in the wood: under 12 average difference, desktop and phone.
3. Scroll and zoom the board: the border's pixels do not move; a ruler number stays over its 10 cm line.
4. Zoomed in, press 3D: mat cm equal the fitted case; on return zoom and scroll are restored.
5. Every preset at 1440 and 390: table ≤ 320 × 320 (fails today's scarf, on purpose) and ≥ 160 × 90; chairs' boxes don't meet the table's.
6. Phone at t = 0.1: a patch of mat matches the mat colour (no flicker stripes).
7. Existing `test/studio*.test.js` and `screen.test.js` expectations about the 88 % mat, oak surround and stripes need rewriting.
