/** Regenerates sketches/examples/default-new-sketch.json from buildSketchDraft('triangleField'). Run after editing defaults.ts. */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSketchDraft } from '../shared/sketch/defaults.js';
import { DEFAULT_NEW_SKETCH_LAYER_ID } from '../shared/sketch/layers.js';

const REF_DATE = new Date('2026-05-30T12:00:00.000Z');
const OUTPUT_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../sketches/examples/default-new-sketch.json'
);

const draft = buildSketchDraft('triangleField', { sketchCount: 1, date: REF_DATE });
const layer = draft.layers[0];
if (!layer) {
  throw new Error('buildSketchDraft did not create a default layer');
}
if (layer.id !== DEFAULT_NEW_SKETCH_LAYER_ID || draft.activeLayerId !== DEFAULT_NEW_SKETCH_LAYER_ID) {
  throw new Error(
    `buildSketchDraft must use stable layer id ${DEFAULT_NEW_SKETCH_LAYER_ID} for /new hydration`
  );
}

const document = {
  id: 'default-new-sketch',
  name: 'Default New Sketch',
  description:
    'Golden reference for /new — mirrors createEmptyDraft() / buildSketchDraft("triangleField"). Regenerate with npm run sync:default-new-sketch.',
  type: draft.type,
  editorMode: draft.editorMode,
  script: draft.script,
  params: draft.params,
  designRows: draft.designRows,
  layers: draft.layers,
  activeLayerId: DEFAULT_NEW_SKETCH_LAYER_ID,
  export: draft.export,
  createdAt: REF_DATE.toISOString(),
  updatedAt: REF_DATE.toISOString()
};

writeFileSync(OUTPUT_PATH, `${JSON.stringify(document, null, 2)}\n`);
console.log(`Wrote ${OUTPUT_PATH}`);
