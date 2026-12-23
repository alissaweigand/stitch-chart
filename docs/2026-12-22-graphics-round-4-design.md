# Graphics round 4: design

**Why:** Alissa judged round 3 by looking at it. She wants the room, table and sweater to look real, and the room to feel spacious. Her picks: `docs/explore/round4/options/picks.md` (they win over any "my pick" in the lanes' notes). Pictures: `docs/explore/round4/options/`. Prototype code: `docs/explore/round4/prototypes/`. Measurements: each lane's `notes.md`.

## What gets built
1. **Sweater A.** Sleeve ring fix, slimmer upper arm in the preset, fewer broad folds, V columns, curved armhole with a thin seam cord. Colours stay as true to the chart's yarn colours as today's (the prototype went paler: fix that). Ribbing is drawn only where the design has it: the sweater presets mark their rib rows; nothing is added to saved or imported pieces that don't.
2. **Seam arrows B.** One brass arrow per seam, pointing outward. Out = more rounded, in = more cornered.
3. **Armchairs B.** Smooth back, slim piping, plump cushion, turned legs. Smooth the slight facets.
4. **Mirror B and the roomier room.** Gold rounded rectangle to three-quarters of the wall, centred. Window and painting on the back wall, decor on the side walls, simple ceiling. Wide screens use the roomy framing.
5. **Upright screens keep today's closeness:** sweater about 85-90 % of the width, as now, with the new mirror and room behind it. Mirror and cat in view; as much of the chairs as today.
6. **Cat B with a scarf.** Asleep, tail round the front, teal blanket, plus cat A's mustard knitted scarf round its neck. Our own design; never drawn from an existing character.
7. **Yarn balls** with real strands. No hank.
8. **Mat B**, a ruler all round, fixed at the mat's edge.
9. **Mahogany** on the design screen and the 3D table, same scale and grain.
10. **One table size** through the whole move; only the camera moves.
11. **Dragging and zoom.** Drag empty mat to move the view in x and y, within limits. Zoom keeps the point under the pointer or between the fingers, also when the board is smaller than the screen.
12. **Scarf and blanket lie on the table.** Scarf in a flat zigzag of three lengths side by side, flipping over at each turn: front, back, front, touching only near the folds (Alissa confirmed drawing 1 in `docs/explore/round4/options/scarf-sketch.png`). Blanket folded in a neat stack. True size, real knit texture. The camera looks down enough to see them. A switch stands them up as today.

## Not now
- Stepping back and holding a big piece up in the middle of the room: later, on its own.
- Real cloth physics; folding shaped pieces.

## Under the bonnet
Split `room-extras.js` and `room.js`; one texture loader that frees every map; three.js and wood kept offline; a sideways phone gets phone quality.
