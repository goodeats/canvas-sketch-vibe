import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { recipeV1 } from '../src/recipe/schema-v1.js';

// docs/glossary.md is how returning humans and new agents learn the nomenclature. Fail when the code grows a
// name the glossary doesn't define, so the two can't drift.
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const glossary = readFileSync(join(repoRoot, 'docs', 'glossary.md'), 'utf8');
const defined = (term: string) => glossary.includes(`\`${term}\``);
const missing = (terms: Iterable<string>) => [...new Set(terms)].filter((term) => !defined(term));

function schemaTerms(node: unknown, terms: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const child of node) schemaTerms(child, terms);
  } else if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (typeof record.const === 'string') terms.push(record.const);
    if (Array.isArray(record.enum)) terms.push(...record.enum.filter((value) => typeof value === 'string'));
    for (const child of Object.values(record)) schemaTerms(child, terms);
  }
  return terms;
}

const source = (path: string) => readFileSync(join(repoRoot, path), 'utf8');
const matches = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1] ?? '');

/** CLI entry plus per-command modules under packages/triangle-core/src/cli/. */
function cliSources(): string {
  const entry = source('packages/triangle-core/src/cli.ts');
  const dir = join(repoRoot, 'packages', 'triangle-core', 'src', 'cli');
  const modules = readdirSync(dir)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => readFileSync(join(dir, name), 'utf8'));
  return [entry, ...modules].join('\n');
}

describe('docs/glossary.md', () => {
  const recipeSchema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as {
    properties: { layers: { items: { properties: { designs: { properties: Record<string, unknown> } } } } };
  };

  it('defines every recipe design', () => {
    expect(missing(Object.keys(recipeSchema.properties.layers.items.properties.designs.properties))).toEqual(
      []
    );
  });

  it('defines every recipe basis, style, format, and enum value', () => {
    expect(missing(schemaTerms(recipeSchema))).toEqual([]);
  });

  it('lists every CLI command', () => {
    const cli = cliSources();
    expect(
      missing([...matches(cli, /\.command\('([\w-]+)'\)/g), ...matches(cli, /\['(\w+)', (?:true|false)\]/g)])
    ).toEqual([]);
  });

  it('lists every MCP tool', () => {
    // Tools live in packages/triangle-mcp/src/tools/{recipe,roll,sequence,palette}.ts;
    // create-server.ts is the thin assembler and no longer registers tools inline.
    const toolModules = [
      'packages/triangle-mcp/src/tools/recipe.ts',
      'packages/triangle-mcp/src/tools/roll.ts',
      'packages/triangle-mcp/src/tools/sequence.ts',
      'packages/triangle-mcp/src/tools/retile-gif.ts',
      'packages/triangle-mcp/src/tools/palette.ts'
    ];
    const tools = toolModules.flatMap((path) => matches(source(path), /registerTool\(\s*'(\w+)'/g));
    expect(tools.length).toBeGreaterThan(0);
    expect(missing(tools)).toEqual([]);
  });
});
