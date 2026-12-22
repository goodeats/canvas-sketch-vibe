import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const repoRoot = join(packageRoot, '..', '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(repoRoot, 'node_modules', '.bin', 'tsx');
const examples = join(repoRoot, 'sketches', 'examples');
const v1 = join(examples, 'triangle-field-v1.json');

async function triangle(...args: string[]) {
  try {
    const { stdout, stderr } = await run(tsx, [cli, ...args], { cwd: packageRoot });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

describe('triangle import CLI', () => {
  let out: string;

  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-import-'));
  });

  it('prints one recipe for a single sketch file', async () => {
    const result = await triangle('import', v1);
    expect(result.code).toBe(0);
    const printed = JSON.parse(result.stdout);
    expect(printed).toMatchObject({ ok: true, name: 'Triangle Field V1' });
    expect(printed.recipe.schemaVersion).toBe(1);
    expect(printed.warnings.length).toBeGreaterThan(0);
  });

  it('prints a directory report with a warningSummary', async () => {
    const result = await triangle('import', examples);
    expect(result.code).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({ total: 9, imported: 9, skipped: 0, failed: 0 });
    expect(report.sketches).toHaveLength(9);
    expect(report.sketches.every((sketch: { status: string }) => sketch.status === 'imported')).toBe(true);
    expect(report.warningSummary).toMatchObject({
      'dropped-script': expect.any(Number),
      'image-layer-not-embedded': expect.any(Number),
      'gradient-background-flattened': expect.any(Number)
    });
  });

  it('writes recipes with --out-dir that pass triangle validate', async () => {
    const result = await triangle('import', v1, '--out-dir', out);
    expect(result.code).toBe(0);
    const printed = JSON.parse(result.stdout);
    expect(printed.recipe).toBeUndefined();

    const recipeFile = join(out, 'triangle-field-v1.recipe.json');
    expect(existsSync(recipeFile)).toBe(true);
    expect(JSON.parse(readFileSync(recipeFile, 'utf8')).schemaVersion).toBe(1);

    const validated = await triangle('validate', recipeFile);
    expect(validated.code).toBe(0);
    expect(JSON.parse(validated.stdout)).toMatchObject({ ok: true, schemaVersion: 1 });
  });

  it('saves only with --save', async () => {
    const dbPath = join(out, 'data', 'art.sqlite');
    const withoutSave = await triangle('--db', dbPath, 'import', v1);
    expect(withoutSave.code).toBe(0);
    expect(existsSync(dbPath)).toBe(false);

    const saved = await triangle('--db', dbPath, 'import', v1, '--save');
    expect(saved.code).toBe(0);
    expect(existsSync(dbPath)).toBe(true);

    const recipes = await triangle('--db', dbPath, 'recipes');
    expect(recipes.code).toBe(0);
    const stored = recipes.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(stored).toContainEqual(expect.objectContaining({ name: 'Triangle Field V1', revision: 1 }));
  });

  it('exits non-zero when the path is unreadable', async () => {
    const result = await triangle('import', join(out, 'missing.json'));
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('cannot read');
  });

  it('exits non-zero when a directory has no JSON files', async () => {
    const result = await triangle('import', out);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('no JSON files found');
  });
});
