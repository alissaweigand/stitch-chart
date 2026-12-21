# Stitch Chart: how to work here

Alissa's knitting colourwork app: design pieces on a pixel board, knit them row by row on a phone, see them in 3D. Static site, no build step (plain HTML, `css/app.css`, classic scripts in `js/` sharing globals). Live at https://alissaweigand.github.io/stitch-chart/ from `main`.

Alissa is not a programmer. She judges by using and looking: explain in plain words, show screenshots of anything visual, and draw options when she has a choice to make.

## Find your way
- Read `MAP.md` first. It says which file and function each feature lives in. Open only what it points to; don't scan the repo.
- Designs and plans live in `docs/` (`YYYY-MM-DD-<topic>-design.md`, `-plan.md`).

## The team
The main session (Opus) leads. It is the only one that talks to Alissa, decides, and merges.

- **Lead (Opus, the main session):**
  - Brainstorms with Alissa and asks her every question. Workers can't reach her, so "a question agent" is the lead's job.
  - Writes designs and plans, splits the work into lanes, and starts workers.
  - Reviews every worker's diff and screenshots, and merges one lane at a time.
  - Runs the full suite on `main`, and asks Alissa before any push.
- **Builders (Sonnet, `.claude/agents/builder.md`):** each builds one planned task, test-first.
- **Designers (Sonnet, general-purpose):** explore look and feel and come back with options. Examples: background ideas, lighting moods, transition storyboards. Their output is sketches, notes and throwaway prototypes in `docs/explore/<lane>/`, not product code. The lead brings the options to Alissa.
- **Scouts (Haiku, `.claude/agents/scout.md`):** quick lookups (where is X, what calls Y), answered as `file:line`.

## Running many workers at once
1. **Lanes own files.** Before starting workers, the lead lists each lane's files in the plan. Two workers never edit the same file. Shared files (`index.html`, `css/app.css`, `MAP.md`, `sw.js`) belong to one lane per round, or the lead edits them at merge time. New features get their own files (for example `js/studio/lighting.js`) so lanes rarely overlap.
2. **Each builder gets its own worktree:** the Agent tool with `isolation: "worktree"`, or `git worktree add`. In it, run `npm install` once.
3. **Each builder gets its own port:** `TEST_PORT=8771`, `8772` and so on, given in its prompt. The default is 8766, for the lead.
4. **Lanes run in parallel; merging doesn't.** The lead reviews and merges one finished lane at a time, re-runs `npm test` on `main` after each, and sends any conflict back to that lane's worker.
5. **Keep workers to a sensible number:** about 3–5 builders at once, plus designers and scouts as needed. Each one starts from zero context, so give it a complete brief: the plan path and task, its files, its port, what done looks like.

Example lanes for the studio 3D work: lighting; background ideas (designer); background modelling; the camera move from looking down at the mat to stepping back as the piece rises into 3D; joining pieces along their seams in 3D; drag arrows on seam edges for roundness.

## Rules
- **Test-first:**
  - Write the failing test, watch it fail, make it pass.
  - Tests: Node 22 (`/opt/homebrew/opt/node@22/bin`) `node:test` + Playwright.
  - `npm test` runs everything. One file: `node --test test/<name>.test.js`.
- **Setup in a fresh copy:** `npm install`, then `npx playwright install chromium`.
- **3D:** three.js 0.160.0 loads from the CDN at runtime. Tests serve it locally (`THREE_LOCAL` in `test/helpers.js`).
- **Keep things current:**
  - Update `MAP.md` in the same commit as any change it describes.
  - New page files go in `sw.js` `SHELL`, with `CACHE` bumped.
- **Code style:** small files with one job, comments that explain why, plain specific on-screen wording.
- **Look ("Oat and wool"):** keep the tokens in `css/app.css` `:root`, 44 px touch targets, one filled button per screen, and no motion under reduced motion. Avoid the generic AI look.
- **Keys and money:**
  - No keys or tokens in the repo.
  - No paid APIs: Alissa refused paid services.
- **Commits:**
  - Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Never push without Alissa's yes. Pushing `main` publishes the site.
