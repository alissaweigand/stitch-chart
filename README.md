# Stitch Chart

Design pixel charts for knitting, then follow them row by row.

**Open it:** https://alissaweigand.github.io/stitch-chart/

![Stitch Chart icon](icons/icon-192.png)

## What it does

- **Design:** a grid you paint stitch by stitch, sized to your gauge (stitches and rows per 10 cm), up to 1000 stitches wide and 5000 rows tall. Paint, fill, erase, pick a colour, select and move, with undo.
- **Trace pictures:** put one or more pictures behind the chart, move, resize and crop them, and fill just the stitches under each one, in colour or black and white.
- **Knit:** a row-by-row view. Even rows are flipped so every row reads left to right, a badge shows whether the front or back is facing you, rows tick off as you go, and the app warns you about any row you skipped.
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

### Moving designs from the Claude version

1. Open the old Stitch Chart page in Claude on the device you knit from, and click **Back up**.
2. Open https://alissaweigand.github.io/stitch-chart/, click **Restore**, then **Choose a backup file**.
3. Turn on **Sync** so the designs reach your other devices.

## Making changes

The whole app is one file, `index.html`, with no build step. `sw.js` makes it work offline, and `manifest.webmanifest` and `icons/` let it be installed. Edit the files and push to `main`; GitHub Pages publishes the update in about a minute.
