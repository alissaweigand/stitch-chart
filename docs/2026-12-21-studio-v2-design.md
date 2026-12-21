# Studio v2: a richer library room and a real-looking sweater

Date: 2026-12-21. Option pictures: `docs/explore/studio-v2/room/opt2-*.png` (room, golden hour) and `docs/explore/studio-v2/sweater/opt2.png` (sweater, soft A-pose). Prototypes: `proto.html` in each folder.

## Why
The 3D studio shipped today, but the room looks flat, the gold mirror hides behind the sweater, and the joined sweater reads as a stiff letter T. Alissa wants the studio to feel close to a video game and the sweater to look like a real sweater.

## What Alissa chose
- **Mood: golden hour, mellow.** A dark-academia office in dark wood. Warm, low sun comes through the left window with soft beams and a little floating dust. It is mellower and darker than the bright prototype, not orange, and the wool colours stay true.
- **Layout, back wall in thirds:** bookshelves fill the left and right thirds. The middle third has the desk, with the large gold oval mirror hung on the wall above it, all of it visible and never cut off. The mirror shows a blurry reflection of the sweater's back.
- **Sweater placement:** it floats above the centre of the table, not near the back as before, at a height where it doesn't cover the mirror.
- **Sweater shape, the soft A-pose:** an invisible body form gives the sweater a worn shape, with no mannequin showing at the top or bottom. The shoulders slope down from the neck (about 19°). The sleeves angle about 30–40° out and down, with a soft elbow bend and small folds. The armholes stay open so the sleeve caps curve in. The torso is rounded, with depth at the chest. Neckband, hem and cuff ribbing pull in slightly, and the inside of the back neck shows.

## Goals
- The whole mirror shows on desktop and on an upright phone.
- The sweater is centred over the table at the end of the move.
- It looks rich: varied 3D books, panelling and moulding, wood grain, gold with reflections, soft shadows, gentle bloom and vignette.
- The real board's chart shows on the sweater, as it does today.
- The seam up/down handles (`board.seamRound`, keys A–D, E/F-body, E/F-sleeve) still work on the new shape.
- The lift-and-join move still plays, ending in the A-pose.

## Non-goals and anti-goals
- No downloaded models, paid assets or paid services; geometry and textures are made in code.
- No visible mannequin.
- It must not get choppy on a phone. The prototype was about 690 draw calls and 670k triangles. Merge the still meshes, use fewer and smaller shadow maps, draw only when something changes, and drop bloom and antialiasing on slow phones.
- No motion under reduced motion: no drifting dust, and the move jumps to its end, as today.

## Approaches considered
1. **Rebuild the room and sweater from the prototypes, inside the existing studio files (chosen).** It keeps the open/close, move, mirror refresh and handles that already work and are tested, and swaps out the looks and the shape.
2. Start a new studio from the prototype pages. It's faster to get looking right, but it throws away the tested move, handles and board link.
3. Only re-light and re-frame the current room. It's cheap, but it doesn't fix the stiff sweater or the plain room.

## Left to the builders
Exact sizes, the colour values within "mellow golden hour", how to merge meshes, and the phone quality fallbacks, all judged by screenshots against the option pictures.
