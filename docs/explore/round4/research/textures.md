# Textures and references

Checked 2026-12-22. No texture files downloaded. "API" sizes are Poly Haven's listed 1K JPG sizes; "est." sizes are my guesses after resizing or re-encoding.

## Licences
- [Poly Haven](https://polyhaven.com/license): "Our assets are all licensed as CC0"
- [ambientCG](https://docs.ambientcg.com/license/): "You can copy, modify, distribute and perform the assets"
- [3dtextures.me](https://3dtextures.me/about/): "All textures on this site are licensed as CC0."
- [Wikimedia CC0 files](https://creativecommons.org/publicdomain/zero/1.0/): "You can copy, modify, distribute and perform the work"
- [ShareTextures](https://www.sharetextures.com/p/license): "No asset redistribution on other websites". **Don't use.**

ambientCG and Poly Haven sets have colour, normal and roughness. I did not test any tile for seams; both libraries normally ship seamless ones.

## 1. Table wood
Use 1024 px colour (2D background and 3D) plus 512 px normal. About 200–350 KB + 100 KB (est.).
1. **[ambientCG Wood051](https://ambientcg.com/view?id=Wood051)**, CC0, 80 cm tile. Dark espresso with clear grain; closest to dark walnut. 1K zip of all maps is 6.6 MB.
2. [ambientCG Wood067](https://ambientcg.com/view?id=Wood067), CC0, 40 cm. Warm red-brown, more variation; repeats sooner. Zip 5.6 MB.
3. [Poly Haven wood_table_001](https://polyhaven.com/a/wood_table_001), CC0, 150 cm. Polished mahogany look; API: colour 210, normal 50, roughness 231 KB. Smallest and repeats least.

Poly Haven's walnut veneers ([smoked](https://polyhaven.com/a/smoked_walnut_veneer)) preview pale; they would need darkening.

## 2. Cutting mat: draw it in code
References:
- [Olfa 12×18 in rotary mat](https://signwarehouse.com/products/olfa-green-rotary-mat-12-in-x-18-in): 1.5 mm (from the search listing; the page blocked a full read). Heavier mats are 3 mm.
- [Dahle Vantage review](https://www.digitalcameraworld.com/au/cameras/camera-accessories/dahle-vantage-self-healing-cutting-mat-review): 5-layer PVC, rulers in cm on two edges and inches on two, 45° and 60° lines, smooth surface.
- [Fiskars review](https://www.digitalcameraworld.com/au/cameras/camera-accessories/fiskars-self-healing-cutting-mat-review): 30/45/60° lines, grippy surface.

Suggested drawing (my judgement, not a spec): 3 mm thick, corner radius 6–8 mm, 20–25 mm plain border holding ticks and numbers, matte (roughness about 0.85), very faint speckle noise. No file needed.

**Not found:** any published corner radius or border width.

## 3. Blue velvet armchair
1. **Draw in code:** three.js `MeshPhysicalMaterial` with `sheen`, plus a small generated noise bump. 0 KB. This will likely read as velvet better than a photo, because the soft edge glow does the work.
2. [Poly Haven velour_velvet](https://polyhaven.com/a/velour_velvet), CC0, 28 cm tile. Red, so turn grey and tint blue. API: colour 718, normal 679, roughness 921 KB; at 512 px about 80–200 KB each (est.). Best real weave.
3. [3dtextures Fabric Padded 004](https://3dtextures.me/2019/09/30/fabric-padded-004/), CC0, 1024 px, colour/normal/roughness. Tagged velvet but quilted; probably wrong for a smooth wingback.

ambientCG returned nothing for "velvet".

## 4. Yarn
1. **Draw in code:** wind tubes round a sphere, with a twisted-stripe normal drawn on a canvas. 0 KB, any colour.
2. Photo references, all CC0: [Yarn Ball](https://commons.wikimedia.org/wiki/File:Yarn_Ball.jpg) (1366×1417, 438 KB), [A ball of yarn](https://commons.wikimedia.org/wiki/File:A_ball_of_yarn.jpg) (3264×1472, 1.6 MB), [4ply yarn](https://commons.wikimedia.org/wiki/File:Multicoloured_Knitting_Yarn_4ply.jpg) (3654×2010, 2.4 MB). Single photos: no maps, no tiling. I did not view them.

[ambientCG Fabric019](https://ambientcg.com/view?id=Fabric019) is woven wool cloth, not wound yarn.

## 5. Walls, floor, rug
- **Wallpaper and panelling: draw.** ambientCG's [wallpaper](https://ambientcg.com/view?id=Wallpaper001A) is plain woodchip. Poly Haven [wooden_panels](https://polyhaven.com/a/wooden_panels) (210 cm) and [dark_paneled_wood](https://polyhaven.com/a/dark_paneled_wood) (140 cm, small coffered squares; API colour 620 KB) are less controllable than box geometry using the table wood.
- **Floor, if visible:** [Poly Haven herringbone_parquet](https://polyhaven.com/a/herringbone_parquet), CC0, 340 cm, API colour 809, normal 364 KB. Or [ambientCG WoodFloor040](https://ambientcg.com/view?id=WoodFloor040), 190 cm. Neither previewed. At 512–1024 px, 150–300 KB (est.).
- **Rug: draw** the pattern. [ambientCG Carpet016](https://ambientcg.com/view?id=Carpet016) (170 cm, plain beige wool) can supply pile grain.

## Phone budget
Aim for **under 1 MB** of textures, 1.5 MB at most: table colour and normal, optionally floor and one fabric normal. Load them after the app is usable, keep a flat colour as fallback, and stay at 1024 px or below (each uses roughly 5 MB of graphics memory). WebP should be about 25–35% smaller than JPG (est.). Host the converted files in the repo and note each source.
