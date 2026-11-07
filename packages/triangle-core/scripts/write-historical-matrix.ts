import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generate } from '../src/generate.js';
import { parseRecipe } from '../src/recipe/parse-recipe.js';
import { renderSvg } from '../src/render/render-svg.js';
import { historicalMatrixCases, seedsFor } from '../test/historical-matrix-cases.js';

const outDir = join(import.meta.dirname, '..', 'fixtures', 'engines', '1.0.0');
mkdirSync(outDir, { recursive: true });

const cases = historicalMatrixCases.flatMap(({ id, recipe }) =>
  seedsFor(id).map((seed) => {
    const scene = generate(parseRecipe(recipe), seed, '1.0.0');
    return { id, seed, recipe, scene, svg: renderSvg(scene) };
  })
);

const file = join(outDir, 'historical-matrix.json');
writeFileSync(file, `${JSON.stringify({ engineVersion: '1.0.0', cases }, null, 2)}\n`);
console.log(`wrote ${cases.length} cases to ${dirname(file)}`);
