# Stitch Chart

Design pixel charts for knitting, then follow them row by row.

**Open it:** https://alissaweigand.github.io/stitch-chart/

![Stitch Chart icon](icons/icon-192.png)

## What it does

- **Start fast:** pick what you're making (scarf, triangle scarf, hat, sweater, mittens, socks, blanket, headband or cowl) and start from a ready-made design. Shaped pieces, like triangle shawls, hat crowns and sweater necklines, already have their blank space marked, so the chart shows exactly where there are no stitches.
- **Design:** a grid you paint stitch by stitch, sized to your gauge (stitches and rows per 10 cm), up to 1000 stitches wide and 5000 rows tall. Paint, fill, erase, pick a colour, select and move, and mark stitches that aren't knitted with Shape, with undo.
- **Yarns:** keep a shelf of the yarns you own. Add one by its colour, or search for a yarn you bought by brand and colour name, pick the right shop page, and the app reads the colours from the shop's photo. Multicolour yarns show their colours speckled inside each stitch. Link a yarn to a palette swatch and the chart shows it in that yarn's real colours. **High contrast** switches back to plain bold colours while you paint.
- **3D view:** tap **3D** and the piece appears above the chart, standing on a round oak platform at its real size from your gauge. Each stitch is drawn as a knitted V that catches the light, and its shape follows your stitch width and height. Drag to walk around it; let go and it glides to a stop. **Flip over** shows the back: for double knitting, the same design in reversed colours. Long pieces get a slider to travel along them, and the view updates as you paint.
- **Sharing the screen:** drag the handle between the 3D view and the chart to give either more room. Push it to the top or bottom to hide one; a **Show 3D** or **Show chart** tab brings it back. Tapping the handle hides the 3D view. Your split is remembered on each device.
- **Trace pictures:** put one or more pictures behind the chart, move, resize and crop them, and fill just the stitches under each one, in colour or black and white. Black and white fill uses your darkest swatch for dark stitches and your lightest for light ones.
- **Knit:** a row-by-row view that keeps your screen on. Knitting flat, even rows are flipped so every row reads left to right, and a badge shows whether the front or back is facing you. Knitting in the round, every round reads right to left. Rows tick off as you go, and the app warns you about any row you skipped.
- **Print or save as PDF:** the whole chart or just a range of rows, as designed or in the knitting view, with row numbers and front/back marks.
- **Library:** folders and patterns, like a drive.

## Install it like an app

- **iPhone or iPad:** open the link in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the link in Chrome, then choose **Install app** from the ⋮ menu.
- **Mac or Windows:** open the link in Chrome or Edge, then click the install icon in the address bar.

Once it's installed, it works offline.

## Where your designs are kept

Designs are saved in the browser on each device, not in this repository. This repository holds only the app's code.

To keep them safe and use them on more than one device, either or both:

- **Back up** (bottom of the library) saves everything into one `.json` file. **Restore** loads a backup file. It adds what's missing and never overwrites anything newer.
- **Sync** keeps your library in a **private** GitHub repository (for example `stitch-chart-data`). Every device you connect gets the same folders, patterns, pictures and knitting progress, and GitHub keeps every saved version as history.

The app also takes a **daily snapshot** on each device and keeps the last 14. Use **Restore** to bring back a pattern from an earlier day; it comes back as a copy.

### Turning on sync

1. Have a private repository for your designs (`stitch-chart-data` already exists).
2. Make an access key at https://github.com/settings/personal-access-tokens/new:
   - **Repository access:** Only select repositories, then choose `stitch-chart-data`.
   - **Permissions:** Repository permissions, then **Contents: Read and write**.
   - Choose an expiration date. When the key expires, the app tells you, and you paste in a new one.
3. In the app, click **Sync**, then enter your GitHub username, the repository name and the key.
4. Repeat step 3 on each device. You can use the same key.

The key is stored only in that browser. It can reach that one repository and nothing else in your account.

If a pattern is changed on two devices before they sync, both versions are kept. The other device's version shows up as "(other device)".

### Turning on yarn search

Searching for a yarn you bought needs a small free helper that you set up once: a Tavily search key and a Cloudflare Worker, both on free plans with no card. The steps are in [helper/SETUP.md](helper/SETUP.md). Without it, you can still add a bought yarn from a photo of the ball or label.

### Moving designs from the Claude version

1. Open the old Stitch Chart page in Claude on the device you knit from, and click **Back up**.
2. Open https://alissaweigand.github.io/stitch-chart/, click **Restore**, then **Choose a backup file**.
3. Turn on **Sync** so the designs reach your other devices.

## Making changes

Start with [MAP.md](MAP.md): it says which file and function each feature lives in. There is no build step. `index.html` holds the page, `css/app.css` the styles, and `js/` the scripts, loaded in order (`core.js` first, `main.js` last). `sw.js` makes the app work offline; bump its `CACHE` name whenever you add or rename a file. `manifest.webmanifest` and `icons/` let it be installed. `helper/` is the search helper, which runs on Cloudflare, not on GitHub Pages.

To publish an update, upload the changed files to `main` on GitHub. GitHub Pages publishes it in about a minute.

Tests (for whoever edits the code): `npm test` runs them with Node 22 and Playwright.
