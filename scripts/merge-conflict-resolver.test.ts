import { describe, expect, it } from 'vitest';
import {
  buildConflictResolutionPrompt,
  buildOpencodeRunArgs,
  DEFAULT_CONFLICT_MAX_ITERATIONS,
  DEFAULT_CONFLICT_MAX_USD,
  findRefusedConflictPaths,
  isMergeConflictRefusedPath,
  resolveMergeConflictsBounded,
  startMergeOriginDev
} from './merge-conflict-resolver.js';

describe('isMergeConflictRefusedPath', () => {
  it.each([
    ['package-lock.json', true],
    ['pnpm-lock.yaml', true],
    ['yarn.lock', true],
    ['package.json', true],
    ['fly.toml', true],
    ['Dockerfile', true],
    ['.github/workflows/agent-build.yml', true],
    ['scripts/agent-loop.ts', false],
    ['docs/agent-build.md', false]
  ])('%s → refused=%s', (path, refused) => {
    expect(isMergeConflictRefusedPath(path)).toBe(refused);
  });
});

describe('findRefusedConflictPaths', () => {
  it('returns only protected paths', () => {
    expect(findRefusedConflictPaths(['src/a.ts', 'package.json', 'scripts/b.ts', 'yarn.lock'])).toEqual([
      'package.json',
      'yarn.lock'
    ]);
  });
});

describe('buildConflictResolutionPrompt', () => {
  it('names conflicted files and forbids workflow edits', () => {
    const prompt = buildConflictResolutionPrompt({
      iteration: 1,
      maxIterations: DEFAULT_CONFLICT_MAX_ITERATIONS,
      conflictedFiles: ['shared/foo.ts']
    });
    expect(prompt).toContain('`shared/foo.ts`');
    expect(prompt).toContain('.github/workflows/');
    expect(prompt).toContain('package-lock.json');
  });

  it('includes prior failure excerpt when provided', () => {
    const prompt = buildConflictResolutionPrompt({
      iteration: 2,
      maxIterations: 2,
      conflictedFiles: ['a.ts'],
      priorFailure: 'error TS9999: fail'
    });
    expect(prompt).toContain('Previous attempt failed');
    expect(prompt).toContain('TS9999');
  });
});

describe('buildOpencodeRunArgs', () => {
  it('passes the model and json format flags', () => {
    const args = buildOpencodeRunArgs('resolve conflicts');
    expect(args).toContain('deepseek/deepseek-flash');
    expect(args).toContain('--format');
    expect(args.at(-1)).toBe('resolve conflicts');
  });
});

describe('startMergeOriginDev', () => {
  it('refuses protected conflicts without aborting before caller handles', () => {
    const runGit = (_cmd: string, args: string[]) => {
      const key = args.join(' ');
      if (key === 'fetch origin dev') return { status: 0, stdout: '', stderr: '' };
      if (key === 'rev-parse origin/dev') {
        return { status: 0, stdout: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n', stderr: '' };
      }
      if (key === 'merge-base HEAD origin/dev') {
        return { status: 0, stdout: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n', stderr: '' };
      }
      if (key === 'merge --no-edit origin/dev') {
        return { status: 1, stdout: 'CONFLICT in package.json\n', stderr: 'Automatic merge failed\n' };
      }
      if (key === 'diff --name-only --diff-filter=U') {
        return { status: 0, stdout: 'package.json\n', stderr: '' };
      }
      throw new Error(`unexpected ${key}`);
    };
    const result = startMergeOriginDev({ repoRoot: '/tmp', runGit });
    expect(result.conflict).toBe(true);
    expect(result.refusedPaths).toEqual(['package.json']);
  });
});

describe('resolveMergeConflictsBounded cap enforcement', () => {
  it('stops before opencode when dry-run is set', async () => {
    /** @type {string[][]} */
    const calls: string[][] = [];
    const runGit = (_cmd: string, args: string[]) => {
      calls.push(args);
      const key = args.join(' ');
      if (key === 'fetch origin dev') return { status: 0, stdout: '', stderr: '' };
      if (key === 'rev-parse origin/dev') {
        return { status: 0, stdout: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n', stderr: '' };
      }
      if (key === 'merge-base HEAD origin/dev') {
        return { status: 0, stdout: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n', stderr: '' };
      }
      if (key === 'merge --no-edit origin/dev') {
        return { status: 1, stdout: 'CONFLICT\n', stderr: 'Automatic merge failed\n' };
      }
      if (key === 'diff --name-only --diff-filter=U') {
        return { status: 0, stdout: 'docs/readme.md\n', stderr: '' };
      }
      if (key === 'merge --abort') return { status: 0, stdout: '', stderr: '' };
      throw new Error(`unexpected ${key}`);
    };
    let opencodeCalls = 0;
    const runOpencode = () => {
      opencodeCalls += 1;
      return { status: 0, stdout: '', stderr: '' };
    };
    const result = await resolveMergeConflictsBounded({
      repoRoot: '/tmp',
      runGit,
      runOpencode,
      maxIterations: DEFAULT_CONFLICT_MAX_ITERATIONS,
      maxUsd: DEFAULT_CONFLICT_MAX_USD,
      dryRun: true
    });
    expect(result.ok).toBe(false);
    expect(opencodeCalls).toBe(0);
    expect(calls.some((c) => c.join(' ') === 'merge --abort')).toBe(true);
  });
});
