import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { recipeV1 } from '../src/recipe/schema-v1.js';

// Compass rotation on equilateral triangles is easy to misread (PAT-120): only mod 120°
// is visible. Keep docs + MCP-visible JSON Schema saying that plainly.
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const recipes = readFileSync(join(repoRoot, 'docs', 'recipes.md'), 'utf8');
const webRecipes = readFileSync(join(repoRoot, 'docs', 'web', 'recipes.md'), 'utf8');
const makeArt = readFileSync(join(repoRoot, '.cursor', 'skills', 'make-art', 'SKILL.md'), 'utf8');
const mcpServer = readFileSync(
  join(repoRoot, 'packages', 'triangle-mcp', 'src', 'server-helpers.ts'),
  'utf8'
);

const requiredWording = [
  'clockwise from',
  'mod 120',
  'largest apparent tilt is 30',
  'inverted triangle tilted',
  '15',
  '30',
  '90',
  'non-symmetric cue'
];

interface JsonSchemaNode {
  description?: string;
  anyOf?: JsonSchemaNode[];
  oneOf?: JsonSchemaNode[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
}

const schema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as JsonSchemaNode;

function property(node: JsonSchemaNode, key: string): JsonSchemaNode {
  const found = node.properties?.[key];
  if (!found) throw new Error(`schema is missing ${key}`);
  return found;
}

function collectDescriptions(node: JsonSchemaNode | undefined, out: string[] = []): string[] {
  if (!node) return out;
  if (node.description) out.push(node.description);
  for (const child of node.anyOf ?? []) collectDescriptions(child, out);
  for (const child of node.oneOf ?? []) collectDescriptions(child, out);
  if (node.items) collectDescriptions(node.items, out);
  if (node.properties) {
    for (const child of Object.values(node.properties)) collectDescriptions(child, out);
  }
  return out;
}

const layer = property(schema, 'layers').items;
if (!layer) throw new Error('schema is missing layers items');
const rotate = property(property(layer, 'designs'), 'rotate');
const rotateDescriptions = collectDescriptions(rotate).join('\n');

describe('rotation docs and MCP field descriptions', () => {
  it('explains equilateral 3-fold symmetry and when tilt reads clearly', () => {
    const texts = [
      ['docs/recipes.md', recipes],
      ['docs/web/recipes.md', webRecipes],
      ['make-art skill', makeArt],
      ['MCP recipeDescription', mcpServer],
      ['rotate JSON Schema descriptions', rotateDescriptions]
    ] as const;
    for (const [where, text] of texts) {
      expect(text, `${where} is missing`).not.toBe('');
      for (const phrase of requiredWording) {
        expect(text, `${where} must say "${phrase}"`).toContain(phrase);
      }
    }
  });
});
