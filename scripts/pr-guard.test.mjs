import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  evaluatePrGuard,
  isAllowedFrozenDiff,
  isInfraPath,
  parseNameStatus,
  readEngineVersion
} from './pr-guard.mjs';

const root = new URL('..', import.meta.url).pathname;

function diff(rev, filePath) {
  return execFileSync('git', ['diff', '-U0', `${rev}^`, rev, '--', filePath], {
    cwd: root,
    encoding: 'utf8'
  });
}

const guardThrow = '+    throw new Error(`engine $' + '{ENGINE_V1_0_0} does not support color basis range`);';
const guardPatch = ['@@ -1,0 +2,3 @@', "+  if (design.basis === 'range') {", guardThrow, '+  }'].join('\n');

describe('pr-guard', () => {
  it('reads the current engine version', () => {
    expect(readEngineVersion("export const ENGINE_VERSION = '2.0.0';\n")).toBe('2.0.0');
    expect(readEngineVersion('nope')).toBeNull();
  });

  it('allows additive does-not-support diffs from shipped engine PRs', () => {
    const allowed = [
      ['17c6b12', 'packages/triangle-core/src/engines/v1-0-0.ts'],
      ['17c6b12', 'packages/triangle-core/src/engines/v1-5-0.ts'],
      ['17c6b12', 'packages/triangle-core/src/engines/v1-6-0.ts'],
      ['22abbb8', 'packages/triangle-core/src/engines/v1-0-0.ts'],
      ['7476129', 'packages/triangle-core/src/engines/v1-0-0.ts'],
      ['7476129', 'packages/triangle-core/src/engines/v1-3-0.ts']
    ];
    for (const [rev, filePath] of allowed) {
      expect(isAllowedFrozenDiff(diff(rev, filePath)), `${rev} ${filePath}`).toBe(true);
    }
  });

  it('rejects the 1.6.0 line-width rewrite that edited existing return lines', () => {
    const rewrite = diff('4b70c9e', 'packages/triangle-core/src/engines/v1-0-0.ts');
    expect(isAllowedFrozenDiff(rewrite)).toBe(false);
    expect(isAllowedFrozenDiff(guardPatch)).toBe(true);
  });

  it('fails a math edit or a delete of an older engine and allows the current engine', () => {
    const math = '@@ -1 +1 @@\n-const n = 1;\n+const n = 2;';
    const older = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'M', path: 'packages/triangle-core/src/engines/v1-7-0.ts', patch: math }]
    });
    expect(older.ok).toBe(false);

    const current = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'M', path: 'packages/triangle-core/src/engines/v2-0-0.ts', patch: math }]
    });
    expect(current.ok).toBe(true);

    const guard = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'M', path: 'packages/triangle-core/src/engines/color-v1-7-0.ts', patch: guardPatch }]
    });
    expect(guard.ok).toBe(true);

    const removed = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'D', path: 'packages/triangle-core/src/engines/rng-v1-0-0.ts' }]
    });
    expect(removed.ok).toBe(false);

    const added = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'A', path: 'packages/triangle-core/src/engines/v2-1-0.ts' }]
    });
    expect(added.ok).toBe(true);
  });

  it('fails modified or deleted goldens and fixtures and allows new ones', () => {
    const modified = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [
        { status: 'M', path: 'packages/triangle-core/test/__goldens__/v1/green-field.svg', patch: '' },
        { status: 'A', path: 'packages/triangle-core/fixtures/recipes/v1/new-piece.json' }
      ]
    });
    expect(modified.ok).toBe(false);
    expect(modified.errors.some((error) => error.includes('green-field.svg'))).toBe(true);

    const addedOnly = evaluatePrGuard({
      engineVersion: '2.0.0',
      files: [{ status: 'A', path: 'packages/triangle-core/test/__goldens__/v1/new-piece.svg' }]
    });
    expect(addedOnly.ok).toBe(true);
  });

  it('warns on infra in CI and blocks merge-gate unless infra-reviewed', () => {
    const workflow = {
      engineVersion: '2.0.0',
      files: [{ status: 'M', path: '.github/workflows/deploy.yml', patch: '+# x' }]
    };
    const ci = evaluatePrGuard(workflow);
    expect(ci.ok).toBe(true);
    expect(ci.warnings).toHaveLength(1);

    const reviewed = evaluatePrGuard({ ...workflow, labels: ['infra-reviewed'] });
    expect(reviewed.ok).toBe(true);
    expect(reviewed.warnings).toHaveLength(0);

    const gate = evaluatePrGuard({ ...workflow, mode: 'merge-gate' });
    expect(gate.ok).toBe(false);

    const dependabot = evaluatePrGuard({
      engineVersion: '2.0.0',
      author: 'dependabot[bot]',
      files: [{ status: 'M', path: 'package-lock.json', patch: '' }]
    });
    expect(dependabot.ok).toBe(true);
    expect(dependabot.warnings).toHaveLength(0);

    expect(isInfraPath('reference/old/package-lock.json')).toBe(true);
    expect(isInfraPath('Dockerfile')).toBe(true);
    expect(isInfraPath('fly.toml')).toBe(true);
    expect(isInfraPath('src/app.ts')).toBe(false);
  });

  it('parses rename name-status lines', () => {
    const files = parseNameStatus(
      'M\tpackages/triangle-core/src/engines/v1-0-0.ts\nR100\told.ts\tpackages/triangle-core/src/engines/v1-1-0.ts\n'
    );
    expect(files).toEqual([
      { status: 'M', path: 'packages/triangle-core/src/engines/v1-0-0.ts' },
      { status: 'R', oldPath: 'old.ts', path: 'packages/triangle-core/src/engines/v1-1-0.ts' }
    ]);
    const renamed = evaluatePrGuard({ engineVersion: '2.0.0', files: [files[1]] });
    expect(renamed.ok).toBe(false);
  });

  it('fails closed when a frozen diff was omitted', () => {
    const result = evaluatePrGuard({
      engineVersion: '2.0.0',
      mode: 'merge-gate',
      files: [{ status: 'modified', path: 'packages/triangle-core/src/engines/image-v1-4-0.ts', patch: null }]
    });
    expect(result.ok).toBe(false);
  });
});
