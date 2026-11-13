# Your first MVP image: from preset to a piece you can post

*A walkthrough of the headless triangle engine. Every image below was made by the commands next to it, so you can reproduce each one exactly.*

By the end you'll have a **minimum viable piece**: one recipe of your own, a handful of rolls, one starred keeper, and a 1080 × 1080 PNG ready for Instagram (plus a print-size version). It's "minimum" on purpose. Get one piece out the door, then iterate.

| Start | Finish |
| :---: | :----: |
| ![green-field preset](images/first-piece-step-1.png) | ![final pick](images/first-piece-pick-b.png) |

## The idea in one paragraph

A **recipe** is a small JSON file that says *what's allowed*: canvas, colors, how many triangles, how big, which way they point. A **roll** draws one random piece inside those rules. Roll again and you get a sibling: same feel, all-new arrangement. Each roll has a **seed**; the same recipe + seed always gives the same image, so a keeper is never lost. You don't draw. You set ranges and choose.

## Before you start

```bash
nvm use        # Node 24
npm install
```

You can follow along two ways. Both use the same engine and the same database (`data/art.sqlite`).

- **Chat (Cursor):** enable the **triangle** MCP server under Customize → MCP (the repo's `.cursor/mcp.json` already configures it). Type the **Chat:** prompts; the agent edits the recipe and shows you the rolls.
- **Terminal:** run the commands from the repo root. Images land in `rolls/` (change with `-o`). Pass `-s <seed>` to get exactly the image shown; drop it to get fresh rolls.

The recipe for each step is in [`recipes/`](recipes/). Field reference: [`docs/recipes.md`](../../recipes.md).

## 1. Start from a preset

Don't start from a blank file. Start from something close and change it.

> **Chat:** "Show me the triangle presets, then roll green-field."

```bash
npm run triangle -- roll docs/guides/first-mvp-image/recipes/01-start.json -s step-1 -f png -w 480
```

![Step 1: the green-field preset](images/first-piece-step-1.png)

[`01-start.json`](recipes/01-start.json) is the `green-field` preset renamed `first-piece`: 2,500 triangles on green, mostly green with a little coral, white outlines, any rotation. The coral reads as sparse because the palette lists green three times and coral once. **Repeating a color is how you weight it.**

## 2. Make it yours: palette

Color carries most of a piece's mood, so change it first.

> **Chat:** "Make it navy with two pinks, keep the white outlines."

```diff
-  "canvas": { "width": 1080, "height": 1080, "background": "#2e7d32" },
+  "canvas": { "width": 1080, "height": 1080, "background": "#1b2a4a" },
...
-  "palette": ["#2e7d32", "#2e7d32", "#2e7d32", "#e9877f"],
+  "palette": ["#1b2a4a", "#1b2a4a", "#f4a6c1", "#ffd6e0"],
```

```bash
npm run triangle -- roll docs/guides/first-mvp-image/recipes/02-palette.json -s step-2 -f png -w 480
```

![Step 2: navy and pink](images/first-piece-step-2.png)

Half the triangles are navy, the same as the background, so they only show as white outlines. That gives the piece depth for free.

## 3. Scale: fewer, bigger

At 2,500 tiny triangles it reads as texture. To make shapes the eye can follow, cut the count and raise the size range.

> **Chat:** "Fewer, bigger triangles. About 700, sized 4–11% of the width."

```diff
-  "layout": { "style": "random", "count": 2500 },
-  "size": { "min": 1.5, "max": 5, "format": "percent", "basis": "canvas-width" },
+  "layout": { "style": "random", "count": 700 },
+  "size": { "min": 4, "max": 11, "format": "percent", "basis": "canvas-width" },
```

```bash
npm run triangle -- roll docs/guides/first-mvp-image/recipes/03-scale.json -s step-3 -f png -w 480
```

![Step 3: fewer, bigger](images/first-piece-step-3.png)

Sizes are **percent of the canvas width**, so the same recipe looks the same at 1080 px or 4000 px. A range (`min` to `max`) instead of one size keeps it lively.

## 4. Rotation: give it a rule

Random rotation is busy. Constrain it and a pattern starts to show.

> **Chat:** "Only let them point up or down."

```diff
-  "rotate": { "basis": "random" }
+  "rotate": { "basis": "values-random", "values": ["N", "S"] }
```

```bash
npm run triangle -- roll docs/guides/first-mvp-image/recipes/04-rotation.json -s step-4 -f png -w 480
```

![Step 4: up or down only](images/first-piece-step-4.png)

That's the recipe done: [`04-rotation.json`](recipes/04-rotation.json). Four small edits from the preset.

## 5. Roll, keep, star

Now let randomness do the work. Roll a batch, **save** them so they're kept, and star the one that sings.

> **Chat:** "Save this recipe and roll it 4 times, saving the rolls."

```bash
npm run triangle -- save docs/guides/first-mvp-image/recipes/04-rotation.json
npm run triangle -- roll first-piece --save -n 4 -f none
```

The guide's four, seeds `pick-a` to `pick-d` (yours will differ unless you pass `-s`):

| `pick-a` | `pick-b` |
| :------: | :------: |
| ![pick-a](images/first-piece-pick-a.png) | ![pick-b](images/first-piece-pick-b.png) |
| **`pick-c`** | **`pick-d`** |
| ![pick-c](images/first-piece-pick-c.png) | ![pick-d](images/first-piece-pick-d.png) |

Same recipe, four arrangements. Pick by eye. Here `pick-b` has the best balance of open navy and pink clusters.

> **Chat:** "Star the second one."

```bash
npm run triangle -- rolls first-piece          # each line has an id and a seed
npm run triangle -- star <rollId>
```

Saved rolls are stored at full canvas size (1080 px), with the seed and the engine version that made them.

## 6. Export

> **Chat:** "Give me my starred roll at 1080 for Instagram and at 4000 for print."

```bash
npm run triangle -- rolls --starred
npm run triangle -- export-roll <rollId> -o out              # the stored 1080 × 1080 PNG
npm run triangle -- export-roll <rollId> -w 4000 -o out      # re-rendered from the seed at print size
```

That PNG is your MVP image.

## What you have now

| Thing | Where | Why it matters |
| ----- | ----- | -------------- |
| Recipe, revision 1 | `data/art.sqlite` (`npm run triangle -- export first-piece`) | Edit and save again: revision 2. Old revisions never change. |
| Four saved rolls | `data/art.sqlite` | Recipe revision + seed + engine version means each one can be re-made at any size. |
| One star | `rolls --starred` | Your portfolio. |
| PNGs | `out/` | Post it. |

Back up or move everything by copying `data/art.sqlite`.

## Where to go next

- **Grid instead of random:** `"layout": { "style": "grid", "rows": 12, "columns": 12 }` plus `"rotate": { "basis": "values-loop", "values": ["N", "E", "S", "W"] }` gives a woven pattern (see the `grid-minimal` preset).
- **Color in order:** `"fill": { "basis": "palette-loop" }` cycles the palette, which reads as stripes on a grid.
- **No outlines:** `"stroke": { "basis": "none" }` for flat shapes.
- **Ask for a look, not a field:** "more contrast", "calmer", "like confetti". The `make-art` skill tells the agent how to translate that into recipe edits.

---

<sub>Images: `npm run guide:render -- first-mvp-image` (480 px, engine 1.6.0). A test fails if the engine version changes or a recipe, image, or reference here goes missing.</sub>
