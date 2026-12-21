# Oat and wool: new look, stacked 3D, real stitch shape

Approved by Alissa on 2026-12-20.

## Why

Alissa doesn't like the current look and wants Stitch Chart to feel "alluring", the way well-loved craft apps do: soft palette, clean screens, gentle motion. The 3D view should feel like a product you can walk around, not a pop-up, and its stitches should look knitted, not tiled.

## Goals

1. **Look A, "Oat and wool", everywhere.** Home, pattern list, chart editor, knit mode, dialogs, yarn shelf, print stays plain.
   - Colours: background `#F6F0E6`, raised cards `#FFFDF8`, sunken areas `#EFE6D8`, ink `#3B2F26`, secondary text `#8A7A6A` (check 4.5:1; darken if needed), accent terracotta `#C4673F` with text `#FFF6EE`, hairlines `#E6DCCB`.
   - Type: Fraunces for headings and the app name, a clean sans for everything else.
   - Buttons: rounded (14 px), at least 8 px apart, one filled accent button per screen, the rest quiet. Touch targets at least 44 px on phones.
   - Pop-ups and menus rise and fade in over about 200 ms; with reduced motion they appear instantly.
2. **Stacked screen.** In the editor, the 3D view sits above the chart, with a drag handle between them.
   - Drag the handle to share the height any way you like.
   - Push it to the top or bottom edge to hide one view completely; a small tab stays at that edge to pull it back.
   - Tapping the handle toggles between the last split and chart only.
   - The split is remembered per device. The 3D view starts hidden (chart only) until the person opens it, so nothing heavy loads unasked.
   - The 3D view keeps everything it has now: flip, along-the-length, single/double knit, live refresh.
3. **Round platform.** The piece stands on a soft round platform with a gentle shadow, on a warm backdrop. Drag turns the view around it; letting go keeps it gliding and easing to a stop (no glide under reduced motion).
4. **Real stitch shape** in the 3D textures, matching `docs/reference/stitch-photo.png` and the sketch Alissa approved:
   - Each stitch is two plump, rounded legs leaning about 28° into a V that meets at the **bottom**, nearly touching, with only a thin soft shadow down the middle.
   - Each row tucks slightly into the row above.
   - The legs are drawn relative to the stitch's own box, so changing the gauge (stitch width vs height) changes the V's proportions.
   - A matching bump map lets the 3D light catch the top of each leg and shade its sides.
   - The back of single-layer knitting shows purl bumps (unchanged idea, redrawn to match).
5. **`MAP.md`** at the repo root: each feature → file and main functions, where data lives, which test covers it. Updated in the same commit as any change it describes.

## Non-goals

- No change to data, sync, backups, yarn search or the helper.
- No dark mode.
- No real 3D yarn geometry (approach 2) or zoom-in yarn (approach 3).
- Seamed pieces and sweaters in 3D stay for later.

## Anti-goals

- Generic "AI app" look: gradients everywhere, glassmorphism, identical cards.
- Slower charts: the 1000×5000 chart must still open its 3D view in under 3 s, and painting must not get slower.
- Losing any existing feature or shortcut in the restyle.

## Approaches considered

1. **Painted stitches with a bump map (chosen).** Stitch legs, the overlap shadow and a bump map are drawn into the textures. Looks raised as the light moves and stays fast on huge charts.
2. Real 3D yarn per stitch. Beautiful up close but millions of tubes on big charts; would freeze phones.
3. Painted everywhere plus real yarn when zoomed in. Roughly doubles the 3D work for a gain seen only at extreme zoom.

## Decided

- Look A; stacked split with a handle; round platform; approach 1; the V proportions follow the gauge.
- Fonts load from Google Fonts with a system fallback, so the app still works offline.

## Left to the builder

- Exact spacing scale, shadow values and the sans font, within look A.
- How the handle looks and its snap points.
- Wide screens: whether the stack becomes side by side above a width. Default: keep it stacked, so it behaves the same everywhere.
