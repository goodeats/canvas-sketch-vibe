import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { recipeV1 } from '../src/recipe/schema-v1.js';

// Placement `when` is easy to misread: it names the pixels to avoid, and `invert` flips that.
// Keep docs/recipes.md and the MCP-visible JSON Schema saying both points plainly.
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const recipes = readFileSync(join(repoRoot, 'docs', 'recipes.md'), 'utf8');
const requiredWording = ['pixels to avoid', 'invert: true flips it'];

interface JsonSchemaObject {
  description?: string;
  properties: Record<string, JsonSchemaObject>;
  items?: JsonSchemaObject;
}

const schema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as JsonSchemaObject;

function property(node: JsonSchemaObject, key: string): JsonSchemaObject {
  const found = node.properties[key];
  if (!found) throw new Error(`schema is missing ${key}`);
  return found;
}

const layer = property(schema, 'layers').items;
if (!layer) throw new Error('schema is missing layers items');
const placement = property(property(layer, 'designs'), 'placement');
const when = property(placement, 'when');
const invert = property(when, 'invert');

describe('placement docs and MCP field descriptions', () => {
  it('says when describes the pixels to avoid and invert: true flips it', () => {
    const texts = [
      ['docs/recipes.md', recipes],
      ['placement.when description', when.description ?? ''],
      ['placement.when.invert description', invert.description ?? '']
    ] as const;
    for (const [where, text] of texts) {
      expect(text, `${where} is missing`).not.toBe('');
      for (const phrase of requiredWording) {
        expect(text, `${where} must say "${phrase}"`).toContain(phrase);
      }
    }
  });
});
