import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { CURRENT_SCHEMA_VERSION } from './version.js';

export interface Preset {
  name: string;
  description: string | null;
  recipe: unknown;
}

const presetDir = resolve(import.meta.dirname, '..', 'fixtures', 'recipes', `v${CURRENT_SCHEMA_VERSION}`);

/** Starting-point recipes: the current schema version's fixtures (Node-only). */
export function listPresets(): Preset[] {
  return readdirSync(presetDir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const recipe = JSON.parse(readFileSync(join(presetDir, file), 'utf8')) as { description?: string };
      return { name: basename(file, '.json'), description: recipe.description ?? null, recipe };
    });
}
