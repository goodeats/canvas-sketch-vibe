import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  rewriteVersionStamps,
  ScaffoldEngineError,
  scaffoldEngine,
  toIdent,
  toSlug
} from '../scripts/scaffold-engine.js';

const packageRoot = join(import.meta.dirname, '..');
const repoRoot = join(packageRoot, '..', '..');
const enginesDir = join(packageRoot, 'src', 'engines');

const FROZEN_VERSIONS = [
  '1.0.0',
  '1.1.0',
  '1.2.0',
  '1.3.0',
  '1.4.0',
  '1.5.0',
  '1.6.0',
  '1.7.0',
  '2.0.0',
  '2.1.0',
  '2.2.0',
  '2.3.0',
  '2.4.0',
  '2.5.0',
  '2.6.0',
  '2.7.0',
  '2.8.0',
  '2.9.0',
  '2.10.0',
  '2.11.0',
  '2.12.0',
  '2.13.0',
  '2.14.0',
  '2.15.0',
  '2.16.0',
  '2.17.0',
  '2.18.0',
  '2.19.0',
  '2.20.0',
  '2.21.0',
  '2.22.0'
] as const;

function hashFile(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function frozenEnginePaths(): string[] {
  return readdirSync(enginesDir)
    .filter((name) =>
      FROZEN_VERSIONS.some((version) => {
        const slug = toSlug(version);
        return name === `v${slug}.ts` || name.endsWith(`-v${slug}.ts`);
      })
    )
    .map((name) => join(enginesDir, name))
    .sort();
}

function stripVersionFromEnginesTs(source: string, version: string, previous: string): string {
  const slug = toSlug(version);
  const ident = toIdent(version);
  return source
    .split('\n')
    .filter(
      (line) =>
        !line.includes(`svg-v${slug}.js`) &&
        !line.includes(`v${slug}.js`) &&
        !line.includes(`'${version}': generate${ident}`) &&
        !line.includes(`'${version}': renderSvg${ident}`)
    )
    .join('\n')
    .replace(`'${previous}': generate${toIdent(previous)},`, `'${previous}': generate${toIdent(previous)}`)
    .replace(`'${previous}': renderSvg${toIdent(previous)},`, `'${previous}': renderSvg${toIdent(previous)}`);
}

function stripVersionFromEngineInfo(source: string, version: string): string {
  const start = source.indexOf(`,\n  {\n    version: '${version}',`);
  if (start < 0) throw new Error(`Cannot remove engine metadata for ${version}`);
  const end = source.indexOf('\n  }', start) + '\n  }'.length;
  return source.slice(0, start) + source.slice(end);
}

function stripVersionFromReleases(source: string, version: string, previous: string): string {
  const heading = `### ${version}\n`;
  const start = source.indexOf(heading);
  if (start < 0) return source;
  const rest = source.slice(start + heading.length);
  const nextHeading = rest.search(/\n### /);
  const end = nextHeading < 0 ? source.length : start + heading.length + nextHeading;
  const next = `${source.slice(0, start)}${source.slice(end)}`;
  // The current-engine pointer is the line to move back; production-release
  // history may legitimately mention the newer version.
  return next.replace(/(Current engine:\s*\*\*)\d+\.\d+\.\d+(\*\*)/, `$1${previous}$2`);
}

describe('scaffold-engine', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validates SemVer and refuses to overwrite an existing version', () => {
    expect(() => scaffoldEngine({ to: '2.10', dryRun: true, packageRoot })).toThrow(ScaffoldEngineError);
    expect(() =>
      scaffoldEngine({ to: '2.10.0', from: '2.9.0', dryRun: true, packageRoot, releases: false })
    ).toThrow(/Refusing to overwrite/);
  });

  it('dry-run for a future minor does not modify frozen 1.0.0–2.22.0 files', () => {
    const before = Object.fromEntries(frozenEnginePaths().map((path) => [path, hashFile(path)]));

    const result = scaffoldEngine({
      to: '2.23.0',
      from: '2.22.0',
      dryRun: true,
      packageRoot,
      repoRoot,
      releases: true
    });

    expect(result.dryRun).toBe(true);
    expect(result.copiedFiles).toEqual([
      'field-v2-23-0.ts',
      'rng-v2-23-0.ts',
      'shapes-v2-23-0.ts',
      'surface-v2-23-0.ts',
      'svg-v2-23-0.ts',
      'v2-23-0.ts'
    ]);
    expect(result.writes.some((write) => write.path.endsWith('releases.md'))).toBe(true);
    expect(existsSync(join(enginesDir, 'v2-23-0.ts'))).toBe(false);

    const after = Object.fromEntries(frozenEnginePaths().map((path) => [path, hashFile(path)]));
    expect(after).toEqual(before);
  });

  it('reproduces the 2.22.0 registration from 2.21.0 in a temp package without touching real frozen files', () => {
    const before = Object.fromEntries(frozenEnginePaths().map((path) => [path, hashFile(path)]));

    const tempRoot = mkdtempSync(join(tmpdir(), 'scaffold-engine-'));
    tempDirs.push(tempRoot);
    const tempPackage = join(tempRoot, 'packages', 'triangle-core');
    const tempEngines = join(tempPackage, 'src', 'engines');
    const tempDocs = join(tempRoot, 'docs', 'web');

    cpSync(join(packageRoot, 'src'), join(tempPackage, 'src'), { recursive: true });
    cpSync(join(repoRoot, 'docs', 'web', 'releases.md'), join(tempDocs, 'releases.md'));

    // Remove real 2.22.0 frozen files and strip registries back to a 2.21.0 tip.
    for (const name of [
      'v2-22-0.ts',
      'rng-v2-22-0.ts',
      'svg-v2-22-0.ts',
      'field-v2-22-0.ts',
      'shapes-v2-22-0.ts',
      'surface-v2-22-0.ts'
    ]) {
      rmSync(join(tempEngines, name), { force: true });
    }
    writeFileSync(
      join(tempPackage, 'src', 'engines.ts'),
      stripVersionFromEnginesTs(
        readFileSync(join(tempPackage, 'src', 'engines.ts'), 'utf8'),
        '2.22.0',
        '2.21.0'
      )
    );
    writeFileSync(
      join(tempPackage, 'src', 'engine-info.ts'),
      stripVersionFromEngineInfo(readFileSync(join(tempPackage, 'src', 'engine-info.ts'), 'utf8'), '2.22.0')
    );
    writeFileSync(
      join(tempPackage, 'src', 'version.ts'),
      readFileSync(join(tempPackage, 'src', 'version.ts'), 'utf8').replace(
        "export const ENGINE_VERSION = '2.22.0'",
        "export const ENGINE_VERSION = '2.21.0'"
      )
    );
    writeFileSync(
      join(tempDocs, 'releases.md'),
      stripVersionFromReleases(readFileSync(join(tempDocs, 'releases.md'), 'utf8'), '2.22.0', '2.21.0')
    );

    const result = scaffoldEngine({
      to: '2.22.0',
      from: '2.21.0',
      packageRoot: tempPackage,
      repoRoot: tempRoot,
      releases: true
    });

    expect(result.copiedFiles).toEqual([
      'field-v2-22-0.ts',
      'rng-v2-22-0.ts',
      'shapes-v2-22-0.ts',
      'svg-v2-22-0.ts',
      'v2-22-0.ts'
    ]);

    for (const name of result.copiedFiles) {
      const actual = readFileSync(join(tempEngines, name), 'utf8');
      const fromName = name.replace('2-22-0', '2-21-0');
      const expected = rewriteVersionStamps(
        readFileSync(join(enginesDir, fromName), 'utf8'),
        '2.21.0',
        '2.22.0'
      );
      // The scaffolded field is a copy of the prior evaluator; feature edits land after scaffold.
      if (name === 'field-v2-22-0.ts') {
        expect(actual).toBe(expected);
      }
      expect(actual).not.toContain('../random.js');
      expect(actual).not.toContain('../render/');
      expect(actual).not.toContain("from '../version.js'");
    }

    expect(readFileSync(join(tempPackage, 'src', 'engines.ts'), 'utf8')).toBe(
      readFileSync(join(packageRoot, 'src', 'engines.ts'), 'utf8')
    );
    const engineInfoAfter = readFileSync(join(tempPackage, 'src', 'engine-info.ts'), 'utf8');
    expect(engineInfoAfter).toMatch(
      /version: '2\.22\.0',\n {4}title: 'TODO',[\s\S]*?date: '\d{4}-\d{2}-\d{2}'/
    );
    expect(stripVersionFromEngineInfo(engineInfoAfter, '2.22.0')).toBe(
      stripVersionFromEngineInfo(readFileSync(join(packageRoot, 'src', 'engine-info.ts'), 'utf8'), '2.22.0')
    );
    expect(readFileSync(join(tempPackage, 'src', 'version.ts'), 'utf8')).toContain(
      "export const ENGINE_VERSION = '2.22.0'"
    );
    const releasesAfter = readFileSync(join(tempDocs, 'releases.md'), 'utf8');
    expect(releasesAfter).toMatch(/### 2\.22\.0\n\n\*\*TODO\*\* · \d{4}-\d{2}-\d{2}/);
    // The current-engine pointer moves; historical production-release notes stay put.
    expect(releasesAfter).toMatch(/Current engine:\s*\*\*2\.22\.0\*\*/);
    expect(releasesAfter).toContain('engine **2.1.0** pixel-conditional placement');

    // Source 2.21.0 files in the temp tree stay bit-identical to the repo copies.
    for (const name of ['v2-21-0.ts', 'rng-v2-21-0.ts', 'svg-v2-21-0.ts', 'field-v2-21-0.ts']) {
      expect(hashFile(join(tempEngines, name))).toBe(hashFile(join(enginesDir, name)));
    }

    const after = Object.fromEntries(frozenEnginePaths().map((path) => [path, hashFile(path)]));
    expect(after).toEqual(before);
  });
});
