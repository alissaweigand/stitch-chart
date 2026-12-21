# Joins, stage 1: pieces knit in the round close up

## Why
Alissa wants the flat chart to show which edges meet, and the 3D view to put the piece together from them, following how knitters actually work. This is stage 1 of 3 (2: a sweater board with lettered seams between flat panels; 3: the sweater assembled in 3D). Seams come from presets first; a tool to draw your own comes later (stage 2).

## What knitters do (research, 2026-12-21)
- A piece knit in the round (hat, mitten, sock, cowl) has no seams. Its left and right chart edges are the same place on the tube.
- Grey "no stitch" squares in a round chart are where decreases have taken stitches away. They are not sewn: the fabric pulls closed, so the stitches either side of a gap sit next to each other.
- Flat pieces (scarf, triangle shawl, sweater panels) keep their no-stitch areas as real gaps; their joins are seams, which is stage 2.

## Goals
- On a round piece's chart, every edge that closes up is drawn as a light dashed line in a teal tone: each boundary between a stitch and a no-stitch gap, and the chart's left and right edges.
- The 3D view shows round pieces as a tube with the gaps closed: a hat's crown gathers to the top, a mitten's tip closes.
- Works for every round preset and for round charts Alissa shapes herself with the Shape tool, with nothing extra to set up.

## Non-goals
- Flat pieces, seams between pieces, the sweater board, a seam-drawing tool (stage 2).
- Changes to knit mode or to how rows are counted.

## Anti-goals
- Lines so strong they hide the colourwork.
- A 3D tube where the closed gaps tear, twist or leave holes.

## Approaches
- **A. Work joins out from the no-stitch squares (picked).** Round + no-stitch already says everything; nothing is stored, nothing can fall out of date when she reshapes a chart.
- B. Store joins on each pattern (`p.seams`). Needed for stage 2's sewn seams, but for round pieces it duplicates what the cells already say and goes stale on every Shape edit.
- C. Only draw lines, keep 3D flat. Fails the goal of seeing it modelled.

## Design
- Chart: in `draw`, for patterns with `p.round`, a dashed line (`--join`, a soft teal around #1D9E75 at about 60% strength, 1.5 px, dash 4/3) along every cell edge between a stitch and a no-stitch cell, and along the chart's outer left and right edges. Drawn under the selection and picture layers, above the stitch colours. Hidden in print and PNG export unless a later change asks for it.
- 3D: for `p.round`, build a tube instead of a flat sheet. Each row's live stitches are spread evenly round a circle whose circumference is that row's live-stitch count × stitch width, so gaps take no room and the crown narrows naturally. Texture columns map to the live stitches, so colours stay on their own stitches. The outside shows the front, the inside the back. It stands on the platform cast-on end down. Flip turns it to look inside from above.
- Flat pieces look and behave exactly as now.

## Left to the builder
- How the tube mesh and its UVs are built (per-row vertex rings, one ring per row boundary).
- Exact teal and opacity, within the contrast rule that it reads on both a light and a dark stitch.
- The tests that pin each goal.

## Changed while building
- Flip on a round piece turns it inside out (button reads "Turn inside out") instead of looking inside from above: a hat is closed at the top, and turning a piece inside out is how knitters check their floats.
- Round pieces never get the "Along the length" slider: a tube is always shown whole.
