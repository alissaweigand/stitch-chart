# Making the library room look real

"(mine)" = my judgement or arithmetic, not from a source. 1 scene unit ≈ 1 cm (assumed).

## 1. Armchairs
- Proportions: 81 W × 81 D × 112 H, seat 56, arms 67 ([Tennyson spec](https://shop.ninacampbell.com/cdn/shop/files/NINA_CAMPBELL_TENNYSON_WING_CHAIR.pdf), worth looking at). A lower seat, 45, also occurs ([Chairish](https://www.chairish.com/product/17432500/brown-leather-wing-chair)). Aim for 80 × 82 × 110, seat 46, arms 64 (mine).
- Curves: arched crown; wings with rounded "ear" tops, a pinched waist, then flowing into scrolled arms; thick overhanging seat cushion; apron; slim tapered legs (same spec photo). Rake the back about 8° (mine).
- Why it looks toy-like (mine): flat slab arms, bright thick piping, even colour. Make piping half as thick, one shade lighter than the velvet.
- Softness (mine): [extrude](https://threejs.org/docs/pages/ExtrudeGeometry.html) wings from curves; push vertices of subdivided boxes to crown cushions 3 cm and dimple 6–9 buttons 2 cm deep in diamonds 13 cm apart; recompute normals. [Lathe](https://threejs.org/docs/pages/LatheGeometry.html) legs, 10 profile points × 12 sides.
- Keep [sheen](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) 1, raise sheenRoughness 0.4 → 0.5, lower emissive. Darken creases 30–45% in vertex colours (mine).
- Shadows: a static blurred shadow can be baked once; the [r160 contact-shadow example](https://raw.githubusercontent.com/mrdoob/three.js/r160/examples/webgl_shadow_contact.html) uses 512 px and two blur passes. Budget per chair: 8k triangles desktop, 3.5k phone, within the test's 120k room limit (mine).

## 2. Mirror
- Width about two-thirds of the furniture below ([Castlery](https://www.castlery.com/uk/blog/how-to-decide-mirror-size)), and clear of both lamps (mine).
- Desktop surface is y=14, crown y=209.5. "2/3 to 3/4 of that wall" puts the mirror top at y=144–161 (mine). Bottom at y≈18.
- But today's framed mirror already reaches about y=179. So "larger" mainly means wider and down to the desk: try outer 105 W × 140 H, top y≈158 (mine). Check this reading with Alissa using a picture.
- Corner radius 14% of width; frame 6–7 wide; bevel the glass edge 1.5 (mine).
- On phones: width = min(2/3 desk, visible width × 0.6) (mine).

## 3. Yarn
No source found for a technique; all mine.
- Real raised strands: 3 groups of 3–4 thin rings in different planes, tube radius 0.06 × ball radius, using [tubes](https://threejs.org/docs/pages/TubeGeometry.html) or tori (32 × 4 segments).
- Ring radius 1.01 × ball; offset parallel rings by 0.15 × ball radius and shrink to fit the sphere.
- Alternate strand shade ±8%; darken the core under them 15%.
- About 2.5k triangles a ball desktop, half the rings on phones. Merge as now (one draw call).
- One loose tail over the shelf edge.

## 4. Spaciousness
- Interiors: 24–35 mm equivalent (about 55–75°), level camera, lens shift rather than tilt ([Maverick Frame](https://maverickframe.com/blog/field-of-view-interior-rendering/)). The app already shifts.
- Games usually hold vertical view and widen sideways on wide screens ("Hor+") ([Wikipedia](https://en.wikipedia.org/wiki/Field_of_view_in_video_games)).
- The phone problem (mine, from `layout.js`, 390×844, 105-wide garment): sideways view is only about 26°. Set a floor of 36° (`halfH ≥ 0.325`); the garment then fills about 62% of width instead of 88%.
- Give the walls a minimum half-width of about 180, independent of the screen (today `wallHalf` follows the view), and check side walls don't block anything (mine).
- Always show some floor and ceiling; keep the outer 15% quieter and dimmer than the mirror (mine).
- Camera height 1.2–1.5 m is typical ([same guide](https://maverickframe.com/blog/field-of-view-interior-rendering/)); ours is 1.56 m, fine.

## 5. Side-wall decor
- Picture centres about 145 cm from floor (y≈69) ([Bob Vila](https://www.bobvila.com/articles/how-high-to-hang-pictures)); the current painting sits higher (176). Raise only if the table hides it.
- Botanical prints in a muted palette suit book walls ([Fab-Art](https://www.fab-art.co/blogs/news/how-to-decorate-a-home-library)): two or three, 30 × 40 (size mine).
- Mine: brass sconces (12 × 35, centre 165); round clock (Ø40, centre 175); framed knitting sampler (40 × 50); wall rack of yarn cones (60 × 80); folded blanket on a ladder (45 × 180).
- Pick three per wall at most. Tall screens show little of the side walls, so nothing essential goes there.

## 6. Plush cat
**Warning:** white + dark split cap + small ears + blush + chibi is very close to Chiikawa's **Hachiware**, named for the 八-shaped head marking, which is blue ([Wikipedia](https://en.wikipedia.org/wiki/Chiikawa)). Avoiding blue alone is not enough (mine; not legal advice).
- Keep it distinct (mine): lopsided cap (one patch covering an eye and ear, a smaller one on the other side, no centred 八); chocolate, not black or blue.
- Add own features: ringed tail, one ginger paw, tiny knitted scarf, visible centre seam.
- Eyes: large amber with a white catchlight, not black beads; small stitched mouth, never open and wide. A visible mouth (Hello Kitty has none), no bow, also separates it from Hello Kitty.
- Cute proportions: big head, big low eyes, round cheeks, short thick limbs ([baby-schema study](https://www.cceb.upenn.edu/csa/assets/user-content/documents/BabySchemainInfantFacesInducesCutenessPerceptionandMotivationforCaretakinginAdults.pdf)). Head ≈ 55% of height (mine).
- Soft (mine): no hard joins, flattened sagging base, roughness 1 plus pale sheen, shaded creases, slight light rim. Skip fur shells: costly in texture memory and seams ([Lengyel](https://people.csail.mit.edu/ericchan/bib/pdf/p227-lengyel.pdf)).
- Show Alissa 3 drawn faces before modelling.

## Unconfirmed
Mirror-over-desk height rule; yarn technique; sconce, clock and decor sizes; plush softness research; Hachiware's full colouring (from my own knowledge: white, blue split, blush lines).
