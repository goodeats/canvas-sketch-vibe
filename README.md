# Canvas Sketch Vibe

This repo is now a personal Three.js sketch workspace at the root, with the original `canvas-sketch` clone preserved in `reference/canvas-sketch/` for examples and documentation.

The current app renders scattered triangle meshes across the canvas and is set up for versioned iteration, so you can keep older sketches around as separate files.

## Stack

- `vite` for local development and builds
- `three` for rendering
- `src/sketches/` for versioned sketch files
- `reference/canvas-sketch/` as an upstream reference repo

## Getting Started

```sh
npm install
npm run dev
```

Then open the local Vite URL in your browser.

## Project Layout

```text
.
├── index.html
├── package.json
├── src
│   ├── main.js
│   ├── styles.css
│   └── sketches
│       ├── index.js
│       ├── triangle-field-v1.js
│       └── triangle-field-v2.js
└── reference
    └── canvas-sketch
```

## Sketch CRUD

### Create

Add a new file in `src/sketches/`, usually by copying the closest previous version.

Example:

```sh
cp src/sketches/triangle-field-v2.js src/sketches/triangle-field-v3.js
```

Then import it in `src/sketches/index.js`, add it to the registry, and switch `activeSketchId` to the new version when you want it to be the one that loads.

### Read

Read your active sketch through:

- `src/sketches/index.js` to see which version is live
- `src/sketches/*.js` to compare older iterations
- `reference/canvas-sketch/examples/` when you want upstream ideas or patterns

### Update

Edit the active sketch file directly, or branch from an older version into a new file if the changes are substantial.

Use these commands during iteration:

```sh
npm run dev
npm run build
```

### Delete

If you truly no longer want a sketch version:

1. Remove its import and registry entry from `src/sketches/index.js`
2. Delete the corresponding file from `src/sketches/`

If you think you may want to revisit it later, keep the file and just stop making it active.

## How To Switch Versions

Open `src/sketches/index.js` and change `activeSketchId` to the version you want to preview.

## Notes

- The HUD in the top-left shows the active sketch id and available versions.
- `triangle-field-v1` is a simpler baseline.
- `triangle-field-v2` is the current default and adds more density and depth.
- The upstream library repo was moved instead of deleted so you still have all of its docs and examples locally.
