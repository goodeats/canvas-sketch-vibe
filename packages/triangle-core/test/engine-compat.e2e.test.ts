import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLI_RERENDER_RECOVERY_HINT, ENGINE_VERSION, renderSvg } from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';
import type { Scene } from '../src/scene.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const gridMinimal = join(packageRoot, 'fixtures', 'recipes', 'v1', 'grid-minimal.json');
const goldenScene = JSON.parse(
  readFileSync(join(packageRoot, 'fixtures', 'engine-compat', '1.0.0', 'grid-minimal.scene.json'), 'utf8')
) as Scene;

describe('export-roll engine pinning (CLI)', () => {
  let dir: string;
  let dbPath: string;

  async function triangle(...args: string[]) {
    try {
      const { stdout, stderr } = await run(tsx, [cli, '--db', dbPath, ...args], { cwd: dir });
      const lines = stdout.trim()
        ? stdout
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line))
        : [];
      return { code: 0, stdout, stderr, lines };
    } catch (error) {
      const failed = error as { code: number; stdout: string; stderr: string };
      return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr, lines: [] };
    }
  }

  function setEngine(rollId: string, engineVersion: string) {
    const sqlite = new Database(dbPath);
    sqlite.prepare('UPDATE rolls SET engine_version = ? WHERE id = ?').run(engineVersion, rollId);
    sqlite.close();
  }

  function storedEngine(rollId: string): string {
    const sqlite = new Database(dbPath, { readonly: true });
    const row = sqlite.prepare('SELECT engine_version AS engine FROM rolls WHERE id = ?').get(rollId) as {
      engine: string;
    };
    sqlite.close();
    return row.engine;
  }

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'triangle-compat-'));
    dbPath = join(dir, 'art.sqlite');
  });

  it('re-renders a 1.0.0-pinned roll at a new width matching the frozen golden scene', async () => {
    const saved = await triangle('roll', gridMinimal, '--save', '-s', 'golden', '-f', 'none');
    expect(saved.code).toBe(0);
    const rollId = saved.lines[0].rollId as string;
    expect(saved.lines[0].engineVersion).toBe(ENGINE_VERSION);
    setEngine(rollId, '1.0.0');

    const exported = await triangle('export-roll', rollId, '-o', 'out', '-w', '800');
    expect(exported.code).toBe(0);
    expect(exported.stderr).toBe('');
    expect(exported.lines[0]).toMatchObject({
      engineVersion: '1.0.0',
      width: 800
    });
    const png = readFileSync(exported.lines[0].path as string);
    expect(png.readUInt32BE(16)).toBe(800);
    expect(png.readUInt32BE(20)).toBe(1000);
    const fromGolden = renderPng(renderSvg(goldenScene), { width: 800 });
    expect(png.equals(fromGolden)).toBe(true);
    expect(storedEngine(rollId)).toBe('1.0.0');
  });

  it('returns stored PNG bytes when width is omitted or matches, even for missing engines', async () => {
    const saved = await triangle('roll', gridMinimal, '--save', '-s', 'golden', '-f', 'none');
    const rollId = saved.lines[0].rollId as string;
    const original = await triangle('export-roll', rollId, '-o', 'original');
    const originalPng = readFileSync(original.lines[0].path as string);
    setEngine(rollId, '0.9.0');

    const omitted = await triangle('export-roll', rollId, '-o', 'omitted');
    expect(omitted.code).toBe(0);
    expect(readFileSync(omitted.lines[0].path as string).equals(originalPng)).toBe(true);
    expect(omitted.lines[0].engineVersion).toBe('0.9.0');

    const sameWidth = await triangle('export-roll', rollId, '-o', 'same', '-w', '400');
    expect(sameWidth.code).toBe(0);
    expect(readFileSync(sameWidth.lines[0].path as string).equals(originalPng)).toBe(true);
    expect(storedEngine(rollId)).toBe('0.9.0');
  });

  it('rejects a missing same-major engine without writing a PNG or substituting', async () => {
    const saved = await triangle('roll', gridMinimal, '--save', '-s', 'golden', '-f', 'none');
    const rollId = saved.lines[0].rollId as string;
    setEngine(rollId, '1.0.1');

    const failed = await triangle('export-roll', rollId, '-o', 'out', '-w', '800');
    expect(failed.code).toBe(1);
    expect(failed.stdout).toBe('');
    expect(failed.stderr).toContain(rollId);
    expect(failed.stderr).toContain('1.0.1');
    expect(failed.stderr).toContain(ENGINE_VERSION);
    expect(failed.stderr).toContain('800');
    expect(failed.stderr).toContain(CLI_RERENDER_RECOVERY_HINT);
    expect(storedEngine(rollId)).toBe('1.0.1');
  });

  it('opt-in upgrade creates a new revision and roll and leaves the original unchanged', async () => {
    const saved = await triangle('roll', gridMinimal, '--save', '-s', 'golden', '-f', 'none');
    expect(saved.code).toBe(0);
    const rollId = saved.lines[0].rollId as string;
    const originalPng = await triangle('export-roll', rollId, '-o', 'original');
    const originalBytes = readFileSync(originalPng.lines[0].path as string);

    const upgradedRecipe = await triangle('upgrade', 'grid-minimal', '--to', '1.0.0');
    expect(upgradedRecipe.code).toBe(0);
    expect(upgradedRecipe.lines[0]).toMatchObject({
      originalRevision: 1,
      originalEngineVersion: ENGINE_VERSION,
      revision: 2,
      engineVersion: '1.0.0',
      created: true
    });
    const originalExport = await triangle('export', 'grid-minimal', '-r', '1', '-o', 'r1.json');
    const newExport = await triangle('export', 'grid-minimal', '-r', '2', '-o', 'r2.json');
    expect(originalExport.code).toBe(0);
    expect(newExport.code).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'r1.json'), 'utf8'))).toEqual(
      JSON.parse(readFileSync(join(dir, 'r2.json'), 'utf8'))
    );

    const upgradedRoll = await triangle('upgrade-roll', rollId, '--to', '1.0.0');
    expect(upgradedRoll.code).toBe(0);
    expect(upgradedRoll.lines[0]).toMatchObject({
      originalRollId: rollId,
      originalRevision: 1,
      originalEngineVersion: ENGINE_VERSION,
      engineVersion: '1.0.0',
      createdRevision: false,
      revision: 2,
      seed: 'golden'
    });
    expect(upgradedRoll.lines[0].rollId).not.toBe(rollId);

    const stillOriginal = await triangle('export-roll', rollId, '-o', 'still');
    expect(readFileSync(stillOriginal.lines[0].path as string).equals(originalBytes)).toBe(true);
    expect(storedEngine(rollId)).toBe(ENGINE_VERSION);
    expect(storedEngine(upgradedRoll.lines[0].rollId as string)).toBe('1.0.0');

    const resized = await triangle(
      'export-roll',
      upgradedRoll.lines[0].rollId as string,
      '-o',
      'up',
      '-w',
      '800'
    );
    expect(resized.code).toBe(0);
    const png = readFileSync(resized.lines[0].path as string);
    expect(png.equals(renderPng(renderSvg(goldenScene), { width: 800 }))).toBe(true);
  });

  it('refuses to upgrade to a missing engine and does not create a revision', async () => {
    const saved = await triangle('save', gridMinimal);
    expect(saved.code).toBe(0);
    const failed = await triangle('upgrade', 'grid-minimal', '--to', '9.9.9');
    expect(failed.code).toBe(1);
    expect(failed.stderr).toContain('9.9.9');
    expect(failed.stderr).not.toContain('certified');
    expect((await triangle('recipes')).lines[0]).toMatchObject({ name: 'grid-minimal', revision: 1 });
  });
});
