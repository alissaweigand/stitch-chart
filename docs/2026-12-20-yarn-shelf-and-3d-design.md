# Stitch Chart: yarn shelf and 3D preview

*Design, December 20, 2026. Waiting for Alissa's approval.*

## Why

You design charts in high-contrast colours (black and white), but you knit them in real yarns (blue and cream for your double-knit scarf). You want to see the design in the yarns you actually bought while you're working on it, including the back of a double-knit piece, without imagining it.

## What gets built

### 1. A yarn shelf
One shelf for the whole library. It syncs to your other devices like your patterns do. There are two ways to add a yarn:

- **Add a colour.** Pick a colour and give it a name. Quick.
- **Add a yarn I bought.** Type the brand and colour name, for example "Lion Brand Pound of Love, Navy".
  - The app searches the web and shows results as cards, each with a photo, the shop's name and the page title.
  - You tap the one that's really your yarn. The app reads the yarn's colours from that photo: one colour for a solid yarn, or two to five for a multicolour yarn, with how much of each.
  - You can adjust the colours before saving. The shop link is kept with the yarn.
  - **Backup:** if search isn't set up or you're offline, the app opens the search in a new tab and you drop the photo back in. It works the same from there.

### 2. Yarns on your chart
- Any palette swatch can be linked to a yarn from the shelf.
- **The grid shows the real yarn colours** (your choice A).
- A multicolour yarn shows its mix inside each stitch square. Each stitch gets a small, steady speckle in the yarn's colours, the way a speckled yarn actually looks.
- **Fill from picture, black and white:** dark and light are still decided by the black-and-white contrast settings. The dark stitches are painted with your darker yarn and the light ones with your lighter yarn. Colour mode works as it does now.
- *My call:* a one-tap **High contrast** switch shows the plain design colours again, for when long charts get hard on the eyes. It's off by default.

### 3. A 3D view (scarves first)
- A **3D** button opens the piece as a strip you can spin: drag to turn it, pinch or scroll to zoom, and a button to flip it to the back.
- Each stitch looks like a knit V, in your yarn colours.
- **Double knit:** the back is the mirror image with the colours swapped, the way double knitting works.
- **Single layer:** the back shows purl bumps in the same colours, mirrored. The strands of yarn carried across the back in ordinary colourwork are not modelled yet.
- The 3D view updates as you paint or fill from a picture.
- Long scarves get a gentle wave so the strip doesn't become a thin line, and you can slide along their length.
- **Your scarf** is set to double knit.

### 4. Ready for separate pieces later
Each pattern will store what kind of piece it is (scarf, sweater front, sleeve and so on), and the data has room for seams ("this edge joins that edge"). Joining pieces in 3D, starting with sweaters, comes in a later round once you approve it. Nothing visible changes for this yet.

### 5. Cleaner code (my call)
The app gets split from one big file into a few files: styles, the editor, knitting mode, sync, yarns and 3D. There's still no build step: you upload a folder. Everything that works today must keep working, and all the existing tests must still pass.

## One-time setup you'd do (about 15 minutes, free, no card)
The website can't hold a secret key, since its code is public. So a tiny helper program sits between the app and the search service:

1. **Free Tavily account** (web search). The free plan gives 1,000 searches a month with no card, so it can never bill you. Copy the key it gives you.
2. **Free Cloudflare account.** Make a "Worker", paste in the helper I write, and save your Tavily key there as a secret.
3. **In the app:** open the yarn shelf settings and paste the helper's web address.

If the month's 1,000 searches ever run out, the app says so and uses the manual backup until the next month.

The helper does two jobs:
- It runs the search.
- It fetches a result's photo for the app. Browsers don't let a website read the colours in other sites' photos directly, so the helper hands the photo over.

To keep strangers from using up your credit, the helper only answers your Stitch Chart site.

## Not in this round
- 3D for hats, sweaters and other pieces, and joining pieces together.
- Modelling the strands carried across the back of ordinary colourwork.
- A guarantee of exact colours. Screens and shop photos vary.
- Sharing your yarn shelf with other people.

## What would make it a failure
- The editor gets slower on your phone. The 3D part only loads when you open it.
- You can't use the app without the search setup.
- Your search key ends up visible in the public code.

## Approaches considered

**Finding a bought yarn**
1. *Search inside the app through a small helper.* **Your pick.** It's the most direct, and it needs the one-time setup.
   - *Which search service:* Tavily's free plan (no card) was picked over Brave, which needs a card and a monthly credit you didn't want to pay. Ravelry's free yarn database was also considered, and could be added later as a second search.
2. *Claude looks it up in chat.* No setup, but you'd have to leave the app every time.
3. *Semi-manual: the app opens a search tab and you drop the photo in.* No setup, more steps. **Kept as the backup.**

**Drawing the 3D view** (my call)
1. *three.js, a widely used 3D library.* **Picked.** It handles bending the strip, lighting and spin controls with little code, and it loads only when needed.
2. *Hand-written WebGL.* The same result with far more code to maintain.
3. *CSS 3D.* It can flip a flat card, but it can't bend the strip or light the stitches.

## Decided by Alissa
- Two ways to add yarn: a plain colour, or a bought yarn found by search where you pick the right result.
- A multicolour yarn shows its mix within one stitch.
- The grid shows the yarn colours; fill-from-picture logic stays black and white.
- 3D is a strip you can spin. Scarves first, with sweaters and other pieces later, joined at their seams.
- Your current scarf is double knit.
- Search inside the app (option 1), using only free services, with no paid search.

## Left to the builder
- Exactly how the yarn colours are read from a photo, and how the yarn itself is told apart from the background.
- The helper's exact requests and answers.
- The layout of the yarn shelf, the yarn picker on swatches, and the 3D panel. Phone-first, few buttons.
- Lighting, stitch detail and how much wave the 3D strip gets.

## How it gets checked
- **Every existing test passes:** sync, conflicts, backup, snapshots, printing, presets, Shape tool, knitting in the round.
- **Yarn search:**
  - Against a stand-in search service, check results, picking a result, solid versus multicolour colour reading, and the backup flow.
  - Against the real one, once your helper is live.
- **The 3D view:** spun and flipped in a real browser on desktop and phone sizes, with screenshots, and with a 3000-row scarf to check speed.
