# Studio (three.js) code: what to change now

The base is sound. Change four things, keep the rest.

## Do this round (ranked)

**1. Split the shared files before builders start.** *Effort: small.*
Several round-4 jobs land in two files.
- `js/studio/room-extras.js` holds yarn (:57), cat (:109), painting (:178) and armchairs (:257). Move chairs, yarn and decor (painting, cat) into their own files, leaving the helpers and `buildRoomExtras`.
- `js/studio/room.js` holds the ceiling (:211) and table (:268). Move each out.
- One owner for `layout.js` (mirror size, framing) with `camera-move.js`; others only read it. The same owner takes table size, set at `studio.js:172` and used in `room.js:268` and `handoff.js:136-156`.
- Sleeves (`assembly.js`, `garment-shape.js`) and seam arrows (`seam-handles.js`) are already separate. `assembly.js` is long but has one owner.
- The lead adds the new files to `index.html:413-428`, `sw.js:6` and `MAP.md` first, so builders never touch them. These are classic scripts and the moved functions run only at build time, so moving them is low risk.

**2. One texture loader, with matching clean-up and offline rules.** *Effort: medium.* New file, e.g. `js/studio/textures.js`.
- **Wait for images.** Build steps are synchronous (`studio.js:165`) and an unloaded texture draws blank ([manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/manual/en/textures.html)). Await loading in `warm.js:56` before the steps; [`initTexture`](https://raw.githubusercontent.com/mrdoob/three.js/r160/docs/api/en/renderers/WebGLRenderer.html) can upload early.
- **Size.** GPU memory is width × height × 4 × 1.33, whatever the file size ([manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/manual/en/textures.html)): 1024² ≈ 5.6 MB, 2048² ≈ 22 MB. Suggested caps (my judgment): 1024 desktop, 512 phone.
- **Colour.** Colour and emissive images get `SRGBColorSpace`; normal and roughness maps don't ([manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/docs/manual/en/introduction/Color-management.html)).
- **Dispose.** Textures are freed only by their own `dispose()` ([manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/docs/manual/en/introduction/How-to-dispose-of-objects.html)). `room.js:329`, `room-extras.js:283` and `mirror.js:158` free only `.map`, so new normal or roughness maps would leak.
- **Offline.** Serve images from the repo and precache them. `addAll` fails the whole install if one file fails ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Cache/addAll)). Put them in a separately named cache, cache-first, so a `CACHE` bump doesn't download them all again; `sw.js:14` deletes other caches, so exempt it. Rename files when their content changes.

**3. Cache three.js in `sw.js`.** *Effort: small.*
`sw.js:29` sends jsDelivr straight to the network, so offline 3D relies on the browser's ordinary cache (jsDelivr marks the file immutable for a year, but the browser can evict it). Cache the pinned URL (`view3d.js:2`) cache-first. `warm.js:18` also skips building ahead when offline; that can then go.

**4. Fix the phone quality test.** *Effort: small.*
`studio.js:137` picks "phone" by `innerWidth < 600`, once, when the renderer is made. A phone held sideways gets full quality: 2× pixels, 4× antialiasing (`post.js:16`), 1024 shadows. Use the screen's short side or a coarse pointer. MDN advises [quality settings for limited devices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices). Check the sideways case in `studio-handoff.test.js`.

## Already good: leave alone
- **Disposing:** room, assembly, post and handoff free what they make; `studio-extras.test.js:133` checks counts stay flat across reopens. Extend it to the textured room.
- **Merging and instancing:** `books.js:33` and `:86`, `room-extras.js:6`, `mirror.js:62` already do what the [manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/manual/en/optimize-lots-of-objects.html) asks. Three hand-written mergers are fine. New chairs, yarn and decor should use them.
- **Render on demand:** `studio.js:328-350` matches the [manual](https://raw.githubusercontent.com/mrdoob/three.js/r160/manual/en/rendering-on-demand.html).
- **Shader warm-up:** `warm.js:59-66` uses [`compileAsync`](https://raw.githubusercontent.com/mrdoob/three.js/r160/docs/api/en/renderers/WebGLRenderer.html), then draws once.
- **Colour management** for today's canvas textures, and the draw-call budgets (`studio-together.test.js:112`).
- **three.js 0.160.0:** no upgrade mid-round.

## ES modules and an import map: not now
About forty classic scripts share globals, and tests reach into them; converting is a rewrite with no visible gain. An import map is only needed to resolve bare `three` imports, which [add-ons](https://raw.githubusercontent.com/mrdoob/three.js/r160/docs/manual/en/introduction/Installation.html) use. The app uses none. If one is wanted later (say a model loader), add a map for that, pinned to 0.160.0, and keep the scripts classic; tests and `sw.js` would need the add-on URLs.

## Not checked
Code was read, not run. The sideways-phone and leak findings come from reading. Compressed (KTX2) textures were not assessed in depth; they need an extra loader.
