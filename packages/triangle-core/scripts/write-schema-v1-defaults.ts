import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRecipe } from '../src/recipe/parse-recipe.js';

const here = dirname(fileURLToPath(import.meta.url));
const omitted = JSON.parse(
  readFileSync(join(here, '..', 'fixtures', 'schemas', 'v1', 'omitted-fields.json'), 'utf8')
) as unknown;
const path = join(here, '..', 'fixtures', 'schemas', 'v1', 'applied-defaults.json');
writeFileSync(path, `${JSON.stringify(parseRecipe(omitted), null, 2)}\n`);
console.log(`wrote ${path}`);
