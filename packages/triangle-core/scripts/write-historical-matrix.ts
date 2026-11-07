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
writeFileSync(
  file,
  `${JSON.stringify(
    {
      engineVersion: '1.0.0',
      provenance: {
        sourceCommit: 'a629d1abecdbcdee8e5700d803076ed145c45dcf',
        recordedBy: 'packages/triangle-core/scripts/write-historical-matrix.ts',
        runtime: {
          node: '24 (.nvmrc)',
          pureRand: '8.4.2',
          generator: 'xoroshiro128plus',
          hash: 'FNV-1a 32-bit',
          svg: 'src/engines/svg-v1-0-0.ts',
          pngRasterizer: '@resvg/resvg-js@2.6.2 (not part of scene/SVG identity)'
        }
      },
      cases
    },
    null,
    2
  )}\n`
);
console.log(`wrote ${cases.length} cases to ${dirname(file)}`);
