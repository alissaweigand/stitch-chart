# Cat and yarn options (throwaway prototype)

Pictures: `cat-A/B/C.png` (front, three-quarter, side, back), `cat-A/B/C-room.png` (480x360 cut from the 1440x900 room, true size), `yarn-before-after.png`, `yarn-room.png` (full 1440x900, with cat B on the shelf).

Code, in the throwaway copy `/private/tmp/claude-501/s/820651149158/scratchpad/r4-cat` (scratch folder, may be cleared): `js/studio/room-cat.js`, `js/studio/room-yarn.js`.

## What makes each cat its own
- **A, the lopsided cap:** one dark cap slid over one eye and ear, a ginger ear and foot, amber glass eyes, stitched nose and whiskers, striped tail, mustard scarf, sewn-on patch on the back.
- **B, the loaf:** lying with paws tucked, closed smiling eyes, three forehead stripes, one dark side, tail wrapped round the front, a teal knitted blanket.
- **C, the floppy sitter:** mismatched button eyes, a seam across the brow, a smudged cheek, long legs hanging off the shelf, sage zigzag jumper.

None has a centred two-sided split, blue markings, small bead eyes or a bow. This is a design judgement, not legal advice.

## How they are built
**Cats:** reshaped spheres (wide cheeks, sagging base), turned ears, thinning tubes for limbs and tail. Patches, seams, blush, nose, mouth and whiskers are painted on a 1024x512 texture (half size on phones), so they cost no triangles. A pile bump map and pale sheen give the soft look. One mesh, one material, 1 draw call each; no shadow casting. Building cat A took 139 ms on this Mac (39 ms phone size).

| | triangles | phone |
|---|---|---|
| cat A | 5,860 | 2,246 |
| cat B | 4,196 | 1,556 |
| cat C | 5,976 | 2,258 |
| yarn ball | 2,448 | 720 |
| hank | 2,472 | 1,076 |

**Yarn:** a core sphere painted with 26 crossing bands of strands (colour and bump), nine real strand rings (four on phones) in one or two colours, a loose end on some. The hank is two twisted ropes, two end loops and a paper band. All balls and the hank share one mesh: 1 draw call, 512x320 texture.

## Tests that would prove it (none written or run)
- `cat` and `yarn` groups each hold exactly one mesh.
- Triangle counts stay under budget on `full` and `phone` (cat 6,000 / 2,500; ball 2,500 / 1,000).
- The cat's bounding box sits between the bay posts and no book overlaps it, at desktop and phone layouts.
- Yarn `userData.balls` still lists each ball, and none intersects a post or books.
- The room's total draw calls do not rise.
- Opening and closing 3D leaves renderer geometry and texture counts unchanged.

## Before building it for real
- The room blurs the shelves, so fine stitching shows only in close-ups.
- Close-ups use a brighter plain light than the room.
- Phone screens were not screenshotted.
- Do not name anything `YARN`: `js/home.js` already does, and the clash stops the app loading.
- C overhangs the shelf, so check it against whatever sits on the shelf below.

## Built (lane K)
Cat B with the mustard scarf from cat A, and the new yarn balls without the hank. Pictures: `../../built/cat/` (`close-cat.png`, `close-yarn.png`, `room-*.png`).

| triangles | computer | phone | budget |
|---|---|---|---|
| cat | 5,080 | 1,932 | 6,000 / 2,500 |
| all yarn | 20,516 | 7,752 | 22,000 / 8,000 |

Each is one draw call. The balls have fewer, simpler strand rings than the prototype so they fit the budget.
