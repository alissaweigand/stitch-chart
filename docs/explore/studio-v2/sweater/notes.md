# Sweater shape: how the real studio could get there

Prototype: `proto.html?opt=1|2|3` (serve the repo root). Four flat pieces, sized like the Sweater preset
(body 50 × 60 cm, sleeve 53.6 cm long, 40 cm to the underarm). Throwaway: it uses its own piece outlines and
colours, not the board.

## What the real pattern implies
Underarm length of the sleeve (40 cm) is a little more than the body's side seam (about 36 cm), so hanging
sleeves end right at the hem ribbing. No need to fake lengths.

## Changes to `assembly.js` / `garment-shape.js`
1. **Invisible form** (never drawn): small tables of half width, front depth, back depth by height
   (`formA/F/B`). It replaces the one flat-width cross-section, so the body has chest, waist and hem.
2. **Shoulders:** `topY(x)` is a 19° line from neck to shoulder point. Each column is shifted up or down to
   land on it, fading out below the chest. Shift by the flat column, or colour bands kink.
3. **Neck opening:** the ridge depth is not zero near the neck: front edge comes forward, back edge goes back,
   so you see inside. Draw the inside darker.
4. **Armhole:** front and back stay open there (up to about 5.6 cm each way, `armZ`). Today they pinch shut,
   which is much of the flat T. The sleeve cap runs into this oval.
5. **Sleeve:** centreline from the underarm, 4–6° out (relaxed) or 30–36° (A-pose), 14–20° forward with a soft
   elbow bend. Cap rows are smooth curves (Hermite) from the lower tube to the armhole, arriving along the
   shoulder slope. Keep the sleeve outside the form (`clearBody`).
6. **Cloth:** folds are small offsets (elbow crook, above cuff, underarm, above hem rib), faded to zero at
   seams so pieces do not split. Rib pulls in about 5 %.
7. **Thickness:** tubes along neckline (ribbed band), hem and cuffs.

## Seam handles (`board.seamRound`)
- A, B: width of the rounded zone under the shoulder line (pointed = sharp ridge).
- C, D: how far the cap bulges at the shoulder (the strength of the arriving tangent).
- E/F-body: side profile of the form (flatter or rounder). E/F-sleeve: tube flattened or round.
Not wired in the prototype.

## Vertex budget
120 × 160 per piece is enough: the prototype uses 150 × 170 (body) and 128 × 170 (sleeve), and the smallest
fold is about 3 cm (6+ rows of vertices). Extra cost is the trim tubes (about 6k vertices each), which can be
coarser. The form is only lookup maths. Recompute on a handle drag is similar to today.

## Still rough / not solved
- Faint dark slivers at the underarm where sleeve meets body.
- The flat-to-joined animation and `seamGap` are untested with this shape. The real code still needs its
  seam snapping: armhole stitches from the board will not be as smooth as these outlines.
- Real boards have other sizes, so the form tables must scale from piece width and armhole height.
