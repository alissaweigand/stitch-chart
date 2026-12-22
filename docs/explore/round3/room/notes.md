# Studio room, round 3: prototype notes

Prototype lives in the scratch worktree `/private/tmp/claude-501/s/027351735022/scratchpad/room-explore` (not committed). New code is in `js/studio/room-extras.js` there.

| Change | File / function | How |
|---|---|---|
| Mirror in ceiling | `layout.js` `studioPlan` | Crown moulding starts at y 209.5. Keep `mirror.top` <= 207: shrink glass (h min 56, w in proportion), then lower it. Happens with big garments (test: gauge x0.52). Test: top <= 207 for large `garmentH`. |
| Dust motes | `lighting.js` `buildLighting` | Delete motes, `dust` points, `placeDust`; `tick` returns false. Window beams stay. Room is now fully still (no redraw loop); update studio-light tests. |
| Brighter | `lighting.js`, `post.js` finish | exposure 1.1 -> 1.32; hemisphere 1.2 -> 1.75, ground #4A3426; wallWash 1.25 -> 1.75, angle 0.9; vignette 0.55 -> 0.42. |
| Candles | `room.js` `roomDesk` | Remove the holder/wax/flame loop (ink pot and quill stay). `mats.flame` then unused. |
| Background blur | `post.js` `createPost` | `sceneRT.depthTexture`; half-size pass stores colour x blur-amount (alpha = amount), 2x separable blur, mix in the finish shader. Amount = smoothstep(focus+40, focus+150, depth), focus = camera to (0, hoverY, 0), faded in for t 0.35..1. Radius as share of picture height: light 0.0012, medium 0.0028, times min(1, 1.4*w/h). Sharp pixels never bleed (weighted blur). Mat and table stay sharp. |
| Yarn balls | `yarnBall`, `yarnCanvas`; `bookWall(..., cuts)` | Spheres with a wound-strand canvas texture (also bump), some with a tail tube. `bookWall` takes `cuts` and leaves gaps in the books. 5 groups. |
| Plush cat | `plushCat`, `catFur` | Spheres, cones, tube tail, collar; face split painted per pixel from the sphere direction (white inverted V). about 29 cm tall. Generic, no character. |
| Painting | `paintingCanvas`, `framedPainting` | Canvas-painted (`water` or `old`), gold box frame. On a panel over the right bookcase (outer bay; inner bay on narrow screens), or on the side wall. |
| Armchairs | `armchair(shape)` | `roomBox` cushions and cylinders, turned legs (`legGeometry`), at z = zBack+72, x = min(wallHalf-38, visible half-width - 30), turned 0.5 rad inward; 0.9 size on narrow screens. |

Builder to-do beyond the prototype: merge the yarn, cat and chair meshes by material (`roomMerge`), free their textures on dispose, simpler cat on phones, add the new file to `index.html`, `sw.js` `SHELL` (bump `CACHE`) and `MAP.md`.

## Phone cost
- Draw calls: about 77 -> 161 (mostly the unmerged extras; merging should bring it near 100). Blur itself adds 5 small passes.
- Triangles on a phone: 159k -> 201k.
- Blur: half-size target plus one depth texture; at 390x844 that is about 130k pixels per pass. It only runs on redraws, and the room is still once the move ends.
- Not measured on a real phone. If slow, drop the blur together with the bloom (`post.note`).

## Depth of field: what games do
- Item viewers keep the object sharp by separating it from the scene (depth mask or a separate layer) and blur and often dim what is behind.
- Engines offer depth of field for exactly this (a shop item in focus); cost grows with blur size, so keep it small.
- For us: subtle, depth-based, background only, faded in as the camera settles.
- Weak evidence: developer forums and engine docs only, no usability studies found. Sources: [Unreal item viewer thread](https://forums.unrealengine.com/t/making-item-viewer-help-with-post-process/55628), [Unreal inspection system](https://forums.unrealengine.com/t/blur-or-dark-background-inspection-system/136466), [Roblox DepthOfFieldEffect](https://create.roblox.com/docs/reference/engine/classes/DepthOfFieldEffect.md), [Unity depth of field](https://docs.unity3d.com/Packages/com.unity.postprocessing@3.0/manual/Depth-of-Field.html).

## Limits seen
- With a very big garment the sweater still hides most of the mirror.
- On an upright phone the armchairs only peek out behind the table.
