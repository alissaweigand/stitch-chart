# Bigger mirror and a roomier library (prototype pictures)

Throwaway prototype in the scratch copy `r4-mirror`; none of it is product code. Seam handles hidden. Sweater: whole sweater preset, about 103 cm wide.

**Pick: three-quarters.** The reflection shows the sweater's shoulders and arms. At two-thirds the floating sweater hides most of it. There is still 57 cm of wall between frame and crown moulding.

## Layout numbers (old -> new, cm)
| | old | new |
|---|---|---|
| back wall `zBack` | -max(160, tableD/2+100) | -max(180, tableD/2+110) |
| side walls `wallHalf` | follows the screen | max(205, tableW/2+40), same on every screen |
| `zFront` | dist+60 | dist*1.6+90 (walls no longer run out on zoom-out) |
| camera `dist` | 260 upright, 220 wide | 215 (grows by 10 for very big pieces) |
| mirror shape | oval 48x80 / 64x88 glass | rounded rectangle, corner radius 16% of width |
| mirror glass, 3/4 (2/3) | | 104x118 (92x93); frame foot y=15, top y=152 (127); frame adds 7, crest 12 |
| mirror top as share of wall | | -76 + share*304 |
| desk width | 2*inner-6 | 152; lamps at x=±67 |
| back wall, from centre outwards | bookcases from `inner` | mirror 0-59, bookcase 66-114 (cat, yarn), window left / painting right at 140, bookcase 176-205 |
| window | left side wall, 64x140 | back wall, 44x128, centre (-140, 102) |
| painting | right side wall, 34x50, stretched 1.6 | back wall, 40x56, centre (140, 108), not stretched |
| armchairs | size .9, x follows screen, z=zBack+67 | size .86, x=±max(116, tableW/2+34), z=zBack+58 |
| side walls | dark panelling | damask paper, faint self-light 0.5, wood dado |
| side decor, back to front from z=zBack+31, every 68 | none | left: fern print, sconce, clock. Right: knitted sampler, sconce, fern print |
| ceiling | coffers + beam grid + gilt | boards + cross beams every 95, one material |
| window beams | | start moved 14 forward |

Sconces use a glow picture on the wall, not real lamps, so no extra lights.

## Framing for any screen shape
One rule replaces the upright/wide branches:
1. `top = max((216 - 80) / (dist - zBack), (sweaterTop + 6 - 80) / dist)`, `bot = 80 / max(100, dist - tableD/4)`. Screens wider than 1.9:1 use mirror top + 24 instead of 216, so a phone on its side skips the ceiling.
2. `halfH = max(aspect*(top+bot)/2, 170 / (dist - zBack))`. The second term keeps back-wall x=±170 (window, painting, chairs) on screen.
3. Height left over on narrow screens goes 35% above, 65% below.
4. If the piece would be wider than 90% of the screen, `dist += 10` and repeat.

Camera stays level at 80 with a lens shift, so upright lines stay upright.

## Sweater share of screen width
| screen | today | new |
|---|---|---|
| 1920x1080 | 35% | 35% |
| 1440x900 | 39% | 39% |
| 1024x768 | 46% | 47% |
| 1000x1000 | 62% | 55% |
| 820x1180 | 86% | 55% |
| 390x844 | 86% | 55% |
| 844x390 | 29% | 33% |

## Drawing cost (end of move; before -> after)
| | 1440x900 | 390x844 |
|---|---|---|
| whole frame, draw calls | 90 -> 105 | 87 -> 101 |
| whole frame, triangles | 329,821 -> 335,342 | 172,319 -> 180,774 |
| room, meshes | 49 -> 67 | 47 -> 67 |
| room, triangles | 116,316 -> 122,043 | 56,630 -> 64,915 |
| ceiling | 3 meshes, 3,458 tris -> 1, 74 | 3, 2,270 -> 1, 74 |
| mirror | 51,978 -> 58,333 | 19,698 -> 21,973 |
| side decor (new) | 8 meshes, 2,406 tris | same |

The simpler ceiling saves 2 draw calls and about 3,400 triangles and still looks right. The additions cost more than that.

## Existing tests
`studio-mirror`, `studio-room`, `studio-extras`, `studio-together`, `studio-layout` were run against the prototype; many fail.
- Old positions, expected: oval/outer-thirds/side-wall window and painting, whole mirror above the sweater, mirror between rail and crown.
- Budgets, real: room over 60 calls and (desktop) 120k triangles; phone frame 101 calls against 100. Fix in the build: merge the four bookcase groups into two or one, give the mirror tubes fewer segments.
- "the picture is blurred": the test's own walls now stand in front of the lower mirror; move them (my reading, not rechecked).

## Tests that would prove it
- For each of the 7 sizes, project window, painting, both chair backs and arms, cat and mirror: all inside the screen.
- Sweater width is 50-65% on 390x844, 430x932, 360x640, 820x1180.
- Mirror: top = -76 + 0.75*304 (±1), bottom just above desk y=14, centred on x=0, top at least 40 under the crown (209.5).
- At zoom 1.6 the camera is in front of `zFront`, and corner pixels are not the background colour.
- At most 3 decor items per side wall.
- Camera target and position share y (level).
- Draw-call and triangle budgets above.

## Open
- The sweater covers the lower half of the mirror (it floats in front of it).
- Sideways phone: the button column covers part of the right armchair.
- Normal view shows only the first side item fully (wide screens); a sconce can be cut by the screen edge at 1920x1080 and 844x390. All six show when zoomed out.
- Upright phones and tablets now show a lot of ceiling, floor and rug.
- Mirror reflection gained a soft window shape, so the tall glass isn't a dark slab.
- Not tried: hat, very big pieces, 430x932, 360x640, 667x375, 768x1024, 1024x1366, 1200x800, turning the phone, the move itself.

## Middle version (upright screens)
`phone-compare.png`, `tablet-compare.png`: today, roomy (55%), middle. Applies only when width/height < 0.9; wide screens are unchanged. The `room-phone` and `room-tablet` pictures above are the roomy version.

| upright only | roomy | middle |
|---|---|---|
| sweater share of width | 55% | 69% |
| framing | back wall x=±170 on screen | `halfH = sweaterWidth / (2 * 0.7 * dist)` |
| eye height (still level) | 80 | 135 - (aspect - 0.46)*85, kept within 110..135 (phone 135, tablet 115) |
| below eye | from the split | `(eye+8)/(dist - tableD/2) + 9% of the view`, so the button bar lies on the table's front |
| above eye | from the split | the rest, but at least mirror top + 45 |
| armchairs | x=±116, z=zBack+58 | x=±85, z=zBack+66 |

In view at 390x844 and 820x1180: mirror (whole, above the sweater), cat, yarn, both chairs (outer arms just cut by the edges); window and painting about 45%. Draw calls and triangles are the same as roomy.

Extra tests: sweater 68-72% at 390x844 and 820x1180; table front edge projects inside or below the button bar; camera and target share y.

Not tried: hat, very big pieces, other upright sizes, the move to the higher eye in motion, a screen near 0.9 (the change from one framing to the other is a jump).
