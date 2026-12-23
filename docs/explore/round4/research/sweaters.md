# Making the 3D sweater read as real

## The sleeve fault (found, and tried in a browser-only copy)
`js/studio/assembly.js:382` builds the ring where the upper sleeve starts using `wU`, the sleeve's **widest** row (line 358: 84 stitches, 42 cm). The plain tube just below (line 400) uses that row's real width (72 stitches, 36 cm). The ring jumps from about 33 to 38 cm, 77.5 % of the way up (`H0`, line 358). The wider part above looks like a T-shirt sleeve.

**So the build should** pass the row's own width at `H0` and `H0 - 1` into both `gsTube` calls on line 382. In my trial the step disappeared (38.3 to 33.6 cm at that ring). No file changed.

## Recommendations, ranked by visible gain
1. **Fix line 382** (above).

2. **Slim the sweater preset's upper arm** (`js/home.js:107`). It is 42 cm round; a woman's Medium upper arm is 28 cm ([CYC sizes](https://www.craftyarncouncil.com/standards/woman-size)), and one designer adds only 2.5 cm in a worked set-in example ([Sister Mountain](https://clare-mountain-lphc.squarespace.com/blog/design-knit-set-in-sleeve)). **So the build should** try about 34–36 cm (my judgement), reshaping the cap to match.

3. **Make stockinette read as columns of Vs.** It is smooth, with each column a stack of Vs ([Wikipedia](https://en.wikipedia.org/wiki/Basic_knitted_fabrics)); our screenshot reads as horizontal ridges, like corduroy. **So the build should** try a lower `bumpScale` (`assembly.js:516`) or a bump picture with vertical V channels, running down the sleeve.

4. **Fewer, clearer folds.** Folds gather where the body bends and where gravity pulls ([Dummies](https://www.dummies.com/article/academics-the-arts/art-architecture/drawing/fashion-drawing/follow-folds-to-show-how-clothes-move-in-fashion-drawing-171431/)); fitted clothes have few ([Clip Studio](https://www.clipstudio.net/how-to-draw/archives/157926)). **So the build should** replace the evenly repeating sleeve ripples (`garment-shape.js:141-143`) with two or three broad folds at underarm and elbow, plus a soft bunch above the cuff.

5. **Stronger rib pull-in.** Ribbing contracts sideways and is used for cuffs and hems ([Wikipedia](https://en.wikipedia.org/wiki/Ribbing_(knitting))). Now it is 10 % at cuffs (`garment-shape.js:138`), 5 % at the hem (`assembly.js:294`). **So the build should** compare 20–25 % by eye, with visible vertical ribs.

6. **A little wool sheen.** three.js `MeshPhysicalMaterial` has `sheen` for cloth; `sheenColor` defaults to black, so set it, and it costs more per pixel ([docs](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)). **So the build should** try it on desktop and time it on a phone.

## Each construction needs its own shape
| Construction | Pieces | So the build should |
|---|---|---|
| Set-in | Curved armhole; cap edge about equals armhole edge, extra eased in ([Knitty](https://knitty.com/ISSUEfall04/FEATfall04TBP.html)) | Keep today's matching by fraction of edge length |
| Drop shoulder | Boxy body, no real cap; sleeve top is twice the armhole depth ([Knitty](https://knitty.com/ISSUEfall04/FEATfall04TBP.html)) | Attach the straight top along the side. Today no cap means the sleeve stands loose (`seams.js:39`, `assembly.js:357`; read, not run) |
| Raglan | Diagonal seams, underarm to neck; sleeve top is part of the neckline ([Knitty](https://knitty.com/ISSUEfall04/FEATfall04TBP.html)) | Need a new seam type |
| Round yoke | One circular piece shaped by increases or decreases ([Tin Can Knits](https://blog.tincanknits.com/2021/07/29/sweater-construction-the-many-ways-to-knit-a-sweater/)) | Model as a cone over the shoulders |

## How tools do it, without simulation
- Garment tools sew matching edges of flat patterns around an avatar, then simulate; bands and collar are separate sewn strips ([Epic's Marvelous Designer sweater](https://dev.epicgames.com/documentation/en-us/uefn/making-a-sweater-with-marvelous-designer-in-unreal-editor-for-fortnite)). Knit research first lays stitches on the target surface, then relaxes the yarn ([Cornell Stitch Meshes](https://www.cs.cornell.edu/projects/stitchmeshes/)). **So the build should** keep placing on a hidden form and fake relaxation: arms lowered, soft shoulder slope, underarm closed, slight droop.
- Game clothing guidance folds cuffs, necklines and hems inward for thickness ([Reallusion](https://wiki.reallusion.com/Content_Dev:CC_Clothing_Modeling_Guidelines)). **So the build should** keep the trim bands and could turn the openings in.

## Real sizes
[CYC yarn weights](https://www.craftyarncouncil.com/standards/yarn-weight-system), stitches per 10 cm / needle mm: 0: 33–40 / 1.5–2.25; 1: 27–32 / 2.25–3.25; 2: 23–26 / 3.25–3.75; 3: 21–24 / 3.75–4.5; 4: 16–20 / 4.5–5.5; 5: 12–15 / 5.5–8; 6: 7–11 / 8–12.75; 7: 5–6 / 12–15.

Classic chest ease is 5–10 cm ([CYC fit](https://www.craftyarncouncil.com/standards/body-sizing)). Medium: chest 91.5–96.5 cm, armhole depth 17.5–19 cm, arm to underarm 43 cm ([CYC](https://www.craftyarncouncil.com/standards/woman-size)). Our armhole is about 24 cm. **So the build should** size pieces as stitches ÷ gauge and use these as sanity checks.

## Scarves and blankets on a table
- Scarf: folded lengthwise into a loose curve, one end tucked under and one hanging lower ([Profoto](https://www.profoto.com/at/en/studio-solutions/tips-tricks/how-to-photograph-a-scarf-flat-lay-in-3-styles)). **So the build should** show that S-curve, with rounded folds.
- Blanket: folded in thirds (then half), rolled, or loosely draped ([Interweave Textiles](https://www.interweavetextiles.com/how-to-fold-a-blanket/)). **So the build should** show a thirds-then-half stack with thick rounded edges.

## Not confirmed
- No percentage for rib pull-in, and no source for how much knit sags.
- CLO, Marvelous Designer help and Blender manual pages refused fetching (403), so their arrangement points and sewing springs are not cited.
- Shima Seiki and Stoll: nothing useful confirmed.
- Whether line 405 (`t < 0.7`) leaves a small crease is untested.
