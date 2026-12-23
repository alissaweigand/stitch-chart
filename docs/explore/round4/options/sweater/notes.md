# Sweater prototype (throwaway)

Pictures: `before.png`, `after-fix.png` (ring fix only), `A.png` (natural drape), `B.png` (neater), `phone-A.png`, `closeup-before-after.png` (today vs A).
Every picture uses a test chart: heart, a patterned band and a thin stripe. Colours stay where the chart puts them.

The prototype is behind a `window.SW` switch in a scratch copy. With it off, the app is as today.

| Change | File, function | How | Triangles |
|---|---|---|---|
| 1. Ring fix (the "T-shirt sleeve") | `js/studio/assembly.js`, `computeSleeve` / `capEnds` (line 382) | The ring at `H0` and `H0 - 1` uses the flat row's own width (interpolated between rows), not the widest row `wU`. | 0 |
| 2. Slim upper arm | `js/home.js`, `sleeve()` | Widest 72 sts (36 cm) instead of 84; one stitch each side every 6 rows; cap re-drawn (`7 + 29·…`). New sweaters only: saved boards keep theirs. | Slightly fewer (72 columns, not 84) |
| 3. Fewer, broader folds | `js/studio/garment-shape.js`, `gsTube`; `assembly.js`, `computeBody` | Sleeve: two broad waves at elbow, one under the arm, one soft bunch above the cuff. Body: blouse over the hem and one drag from each underarm. B uses 0.35 of the depth, arms 29°/21° (A 36°/25°). | 0 |
| 4. V columns | `js/stitch-texture.js`, `drawKnitStitch` (new column sprite) | Shade and bump vary across the stitch only, so rows join into upright columns. `bumpScale` (`assembly.js`, `mat`) 3 → 1.6 (A), 1.0 (B). | 0 |
| 5. Rib | `stitch-texture.js`, `buildTextures` (`ribRows`); `assembly.js` `computeBody` pull; `gsTube` cuff | 2×2 rib drawn as shading on the bottom 5.5 cm of body and sleeves. Pull-in: hem 11 % (B 9 %), cuff about 20 % (B 16 %). | 0 |
| Extra: curved armhole | `assembly.js`, `computeBody` | The body side scoops in up to 3 cm between underarm and shoulder. The sleeve cap follows it. | 0 |
| Extra: armhole seam | `assembly.js`, `trimLoops` | A thin cord (radius 0.42 × form scale) along each cap, in the body colour a shade darker. | About 2 to 4k per arm, 2 to 4 more draw calls |

Whole scene, desktop: 329.8k triangles today, 329.6k with A or B. Phone A: 175k. Frame time not measured.

## Tests that would prove it (none written or run)
- Ring: on the whole sweater, the sleeve's girth never grows going from the cap seam down to the cuff (no step over about 1 cm between neighbouring rows). Run it with the old 84-stitch sleeve too.
- Preset: widest sleeve row is 72 stitches; seam gaps C, D, E-sleeve, F-sleeve stay under the current limits (measured here: 0.07 cm desktop, 0.14 cm phone).
- Columns (`test/texture.test.js`): in a plain tile the edge columns are darker than the leg columns on every pixel row. The existing V-shape tests will need rewriting, because the groove changes.
- Rib: rib shading only in the bottom 5.5 cm; the colours are otherwise untouched.
- Pull-in: hem and cuff girth are smaller than 6 cm above them.
- Armhole: the seam's x at mid height is inside its x at the shoulder; drawing budget test still passes.

## Open points for the build
- The column sprite replaces the V for every 3D view (also `js/view3d.js`, round pieces), not just the studio. Decide if that is wanted. Stitches under 6 px (`fastTile`) are unchanged.
- The rib is decided by piece kind, not by what was charted or written in the pattern, so a sweater without ribbing would show it anyway.
- The cuff's old geometric ripple and hem ripple were dropped (too few vertices to draw them cleanly).
- Not tried: seam handles at other roundness values, imported patterns, drop-shoulder shapes, inside out, double knit.
