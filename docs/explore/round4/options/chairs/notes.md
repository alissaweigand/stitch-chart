# Wingback armchairs: prototype

**Pick: A** (button-tufted, rolled arms). The diamond dimples and scrolled arms read as real upholstery, even small and softly blurred in the room. B looks good close up but turns into a plain blue shape there.

Code (throwaway copy): `/private/tmp/claude-501/s/820651149158/scratchpad/r4-chairs/js/studio/armchair.js`. One entry point: `buildArmchair(THREE, {style, phone, leg})`. Needs `roomCanvas`, `roomTex`, `roomRand`. Close-up page: `lab/index.html?style=A` (`lab/shoot.js`, `lab/room.js` take the pictures). The copy is in a temporary folder, so copy the file out before a cleanup or reboot.

## How each part is built
- **Back:** front and rear sheets over one outline (waisted, arched crown), raked back. A: button positions push dimples in, folds run between neighbours and out to the edges, with slight darkening in them. B: fuller swell and lumbar pad.
- **Wings and arms:** `achPad`: a smooth 2D outline given thickness, rounded edges and domed faces, then bent (wings flare; B's arms dip to the front). Arms close onto an upright spine so the faces don't fold.
- **Seat and apron:** `achCushion`: rounded box, crowned on top, swelling sides and front.
- **Piping:** thin tubes along each part's own edge, so it always fits. A: nearly the velvet colour. B: one shade lighter.
- **Legs:** turned front legs (lathe), raked tapered back legs, clear-coated wood with drawn grain.
- **Shading:** short rays from every corner, baked into colours once; the second chair is a clone.
- **Fabric:** 256 px drawn velvet (pile strokes and patches) as colour and bump, plus sheen.
- **Floor:** drawn soft contact shadow.

## Cost
| | computer | phone |
|---|---|---|
| A triangles per chair | 10,392 | about 5,500 (target 5k, slightly over) |
| B triangles per chair | 8,472 | about 4,300 |
| Draw calls per chair | 3 (velvet, wood, shadow) | 3 |

Build time on this Mac: about 0.13 s for one chair, once.

## Fitting the room (changes in the copy's `room-extras.js`)
Scale 0.82, turned 0.2 rad (was 0.42), moved back, so the deeper chair clears table and shelves. Chairs no longer cast real shadows; they use the drawn floor shadow.
`studio-room`, `studio-extras` and `studio-together` pass (`together` was run before a last unused-code tidy).

## Open points
- **Legs are long in the room (39 instead of 18)** so at least half of each chair shows above the table. Hidden at the end view; check during the camera move, or lower the legs and relax that test.
- On an upright phone the chairs are mostly behind the sweater and frame edge.
- Close up, the piping and arm outline show slight facets.
- Full room is just under the 120k triangle limit, so other round 4 additions will need that limit raised or savings elsewhere.
- Not tried on a real phone.
- Delete the old `extrasChair`, `chairSlab` and `CHAIR_*` code; add `armchair.js` to `index.html`, `sw.js` `SHELL` (bump `CACHE`) and `MAP.md`. Replace the `window.ARMCHAIR_STYLE` switch with the chosen style.

## Tests that would prove it
- Each chair has exactly `velvet`, `wood`, `contact` meshes.
- Triangles per chair at most 11,000 full, 5,600 phone.
- Volume of each closed part is positive (faces point outward), and no invalid (NaN) positions.
- Both chairs share geometry; closing the studio frees everything.
- Existing armchair placement test: on the floor, clear of table, desk and shelves, at least half in view.
- A: the back has a dimple at each button (front surface lower there than 6 cm away).
