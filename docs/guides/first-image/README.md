# Make your first image in Lab

*A walkthrough from an empty Lab to a starred piece you can post. Every image below is real engine output from the recipe and seed in this guide's `recipes/` folder, so the CLI steps reproduce it exactly.*

By the end you'll have a **minimum viable piece**: one saved recipe, four rolls, one starred keeper, and a 1080 × 1080 PNG ready for Instagram (plus a print-size version). It's "minimum" on purpose. Get one piece out the door, then iterate.

| Start | Finish |
| :---: | :----: |
| ![green-field preset](images/first-piece-step-1.png) | ![final pick](images/first-piece-pick-b.png) |

## The idea in one paragraph

A **recipe** is a small set of rules: canvas, colors, how many triangles, how big, which way they point. A **roll** draws one random piece inside those rules. Roll again and you get a sibling: same feel, all-new arrangement. Each roll has a **seed**; the same recipe + seed always gives the same image, so a keeper is never lost. You don't draw. You set ranges and choose.

## Before you start

Open [Lab](/lab) in the hosted app and sign in. You do not need to clone the repository or install anything.

The [CLI](/docs/glossary) and the [MCP server](/docs/mcp) are alternate ways to follow the same steps. They need a local clone and are useful when you want to edit the recipe as JSON or let an agent roll for you. Every step below keeps the Lab path first and shows that alternate in a short block.

The recipe for each step is in `recipes/`. Field reference: [Recipes](/docs/recipes).

## 1. Pick a preset

Don't start from a blank recipe. Start from something close and change it.

1. Open [Lab](/lab).
2. Choose **From a preset**, then select `green-field`.
3. The preview draws immediately. Use the dice button (**New seed**) if you want a different arrangement before editing.

![Step 1: the green-field preset](images/first-piece-step-1.png)

`recipes/01-start.json` is the `green-field` preset renamed `first-piece`: 2,500 triangles on green, mostly green with a little coral, white outlines, any rotation. The coral reads as sparse because the palette lists green three times and coral once. **Repeating a color is how you weight it** (on engine 2.13.0 you can also write `{ "color": "#2e7d32", "weight": 3 }` instead of repeating the hex).

> **Chat:** "Show me the triangle presets, then roll green-field."

```bash
npm run triangle -- roll docs/guides/first-image/recipes/01-start.json -s step-1 -f png -w 480
```

## 2. Make it yours: palette

Color carries most of a piece's mood, so change it first.

1. In Lab, find the **Palette** swatches in the layer controls.
2. Set swatch 1 and swatch 2 to navy `#1b2a4a`.
3. Set swatch 3 to pink `#f4a6c1` and swatch 4 to pale pink `#ffd6e0`.
4. Set **Background** to the same navy `#1b2a4a`.
5. Leave **Stroke** white.

![Step 2: navy and pink](images/first-piece-step-2.png)

Half the triangles are navy, the same as the background, so they only show as white outlines. That gives the piece depth for free.

> **Chat:** "Make it navy with two pinks, keep the white outlines."

```diff
-  "canvas": { "width": 1080, "height": 1080, "background": "#2e7d32" },
+  "canvas": { "width": 1080, "height": 1080, "background": "#1b2a4a" },
...
-  "palette": ["#2e7d32", "#2e7d32", "#2e7d32", "#e9877f"],
+  "palette": ["#1b2a4a", "#1b2a4a", "#f4a6c1", "#ffd6e0"],
```

```bash
npm run triangle -- roll docs/guides/first-image/recipes/02-palette.json -s step-2 -f png -w 480
```

## 3. Scale: fewer, bigger

At 2,500 tiny triangles it reads as texture. To make shapes the eye can follow, cut the count and raise the size range.

1. Set **Count** to `700`.
2. Set **Size min** to `4` and **Size max** to `11`.
3. Leave **Size format** at `percent` and **Size basis** at `canvas-width`.

![Step 3: fewer, bigger](images/first-piece-step-3.png)

Sizes are **percent of the canvas width**, so the same recipe looks the same at 1080 px or 4000 px. A range (`min` to `max`) instead of one size keeps it lively.

> **Chat:** "Fewer, bigger triangles. About 700, sized 4–11% of the width."

```diff
-  "layout": { "style": "random", "count": 2500 },
-  "size": { "min": 1.5, "max": 5, "format": "percent", "basis": "canvas-width" },
+  "layout": { "style": "random", "count": 700 },
+  "size": { "min": 4, "max": 11, "format": "percent", "basis": "canvas-width" },
```

```bash
npm run triangle -- roll docs/guides/first-image/recipes/03-scale.json -s step-3 -f png -w 480
```

## 4. Rotation: give it a rule

Random rotation is busy. Constrain it and a pattern starts to show. Lab has no **rotation** control yet, so this step is optional in the app: the piece from Step 3 is already complete.

If you want the up/down look, use the CLI or MCP alternate:

> **Chat:** "Only let them point up or down."

```diff
-  "rotate": { "basis": "random" }
+  "rotate": { "basis": "values-random", "values": ["N", "S"] }
```

```bash
npm run triangle -- roll docs/guides/first-image/recipes/04-rotation.json -s step-4 -f png -w 480
```

![Step 4: up or down only](images/first-piece-step-4.png)

That's the recipe done: `recipes/04-rotation.json`. Four small edits from the preset.

## 5. Roll, keep, star

Now let randomness do the work. Roll a batch, save the ones you like, and star the one that sings.

1. In Lab, choose **Save as roll**.
2. Choose **New seed**, then **Save as roll** again. Repeat until you have four rolls.
3. Open [Rolls](/rolls). Each save is at the top of the feed.
4. **Star** the one that works best for you.

The guide's four, seeds `pick-a` to `pick-d` (yours will differ unless you pass `-s`):

| `pick-a` | `pick-b` |
| :------: | :------: |
| ![pick-a](images/first-piece-pick-a.png) | ![pick-b](images/first-piece-pick-b.png) |
| **`pick-c`** | **`pick-d`** |
| ![pick-c](images/first-piece-pick-c.png) | ![pick-d](images/first-piece-pick-d.png) |

Same recipe, four arrangements. Pick by eye. Here `pick-b` has the best balance of open navy and pink clusters.

> **Chat:** "Save this recipe and roll it 4 times, saving the rolls. Star the second one."

```bash
npm run triangle -- save docs/guides/first-image/recipes/04-rotation.json
npm run triangle -- roll first-piece --save -n 4 -f none
npm run triangle -- rolls first-piece          # each line has an id and a seed
npm run triangle -- star <rollId>
```

Saved rolls are stored at full canvas size (1080 px), with the seed and the engine version that made them.

## 6. Export

Open your starred roll and choose **Download PNG**. That is the stored 1080 × 1080 image.

For a print-size copy, open the same roll, choose **Custom width…**, and enter `4000`. The app re-renders from the saved seed with the roll's pinned engine. [Export and print](/guides/export-and-print) covers sizes and SVG.

> **Chat:** "Give me my starred roll at 1080 for Instagram and at 4000 for print."

```bash
npm run triangle -- rolls --starred
npm run triangle -- export-roll <rollId> -o out              # the stored 1080 × 1080 PNG
npm run triangle -- export-roll <rollId> -w 4000 -o out      # re-rendered from the seed at print size
```

That PNG is your finished piece.

## What you have now

| Thing | Where | Why it matters |
| ----- | ----- | -------------- |
| Saved recipe | [Lab](/lab) under **Open a saved recipe** | Edit and save again for a new revision. Old revisions never change. |
| Four saved rolls | [Rolls](/rolls) | Recipe + seed + engine version means each one can be re-made at any size. |
| One star | [Starred](/rolls/starred) | Your portfolio. |
| PNGs | Your downloads folder | Post it. |

## Where to go next

- **Grid instead of random:** start from the `grid-minimal` preset and change its palette.
- **Color in order:** `"fill": { "basis": "palette-loop" }` cycles the palette, which reads as stripes on a grid.
- **No outlines:** `"stroke": { "basis": "none" }` for flat shapes.
- **Ask for a look, not a field:** "more contrast", "calmer", "like confetti". The [glossary](/docs/glossary) and [recipe reference](/docs/recipes) translate that into recipe edits.
- **Connect an agent:** [Connect the MCP server](/guides/connect-mcp) so you can ask for changes in Cursor.

---

<sub>`npm run guide:render -- first-image` renders the images at 480 px with the current engine. A test fails if the engine version changes or a recipe, image, or reference here goes missing.</sub>
