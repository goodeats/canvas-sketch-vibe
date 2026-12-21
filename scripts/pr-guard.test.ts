import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  classifyReviewRisk,
  evaluatePrGuard,
  isAllowedFrozenDiff,
  isInfraPath,
  parseNameStatus,
  readEngineVersion,
  reviewBlocker,
  reviewHead
} from './pr-guard.js';

// CI checks out a shallow clone, so these are the real `git diff -U0 <rev>^ <rev>`
// patches for the engine commits the allow-list was written against.
function fixture(name) {
  return readFileSync(new URL(`./fixtures/pr-guard/${name}`, import.meta.url), 'utf8');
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
      '17c6b12-v1-0-0.diff',
      '17c6b12-v1-5-0.diff',
      '17c6b12-v1-6-0.diff',
      '22abbb8-v1-0-0.diff',
      '7476129-v1-0-0.diff',
      '7476129-v1-3-0.diff'
    ];
    for (const name of allowed) {
      expect(isAllowedFrozenDiff(fixture(name)), name).toBe(true);
    }
  });

  it('rejects the 1.6.0 line-width rewrite that edited existing return lines', () => {
    const rewrite = fixture('4b70c9e-v1-0-0.diff');
    expect(isAllowedFrozenDiff(rewrite)).toBe(false);
    expect(isAllowedFrozenDiff(guardPatch)).toBe(true);
  });

  it('allows a one-way PAT-118 PNG decoder import retarget on a frozen engine', () => {
    const freeze = [
      '@@ -1 +1 @@',
      "-import { decodePngDataUri, type RgbaBuffer } from '../image/png-data-uri.js';",
      "+import { decodePngDataUri, type RgbaBuffer } from './png-v1-4-0.js';"
    ].join('\n');
    expect(isAllowedFrozenDiff(freeze)).toBe(true);
    const withTone = [
      freeze,
      '@@ -10,0 +11,3 @@',
      '+  if (designs.tone !== undefined) {',
      guardThrow.replace('color basis range', 'tone'),
      '+  }'
    ].join('\n');
    expect(isAllowedFrozenDiff(withTone)).toBe(true);
  });

  it('rejects a reverse PNG decoder retarget back onto the live decoder', () => {
    const reverse = [
      '@@ -1 +1 @@',
      "-import { decodePngDataUri, type RgbaBuffer } from './png-v1-4-0.js';",
      "+import { decodePngDataUri, type RgbaBuffer } from '../image/png-data-uri.js';"
    ].join('\n');
    expect(isAllowedFrozenDiff(reverse)).toBe(false);

    // Adding the live import is never allowed, even next to a permitted throw.
    const addedLive = [
      '@@ -10,0 +11,4 @@',
      '+  if (designs.tone !== undefined) {',
      guardThrow.replace('color basis range', 'tone'),
      '+  }',
      "+import { decodePngDataUri, type RgbaBuffer } from '../image/png-data-uri.js';"
    ].join('\n');
    expect(isAllowedFrozenDiff(addedLive)).toBe(false);

    // Dropping the frozen import without adding the live one is not a retarget.
    const removedFrozen = [
      '@@ -1 +1 @@',
      "-import { decodePngDataUri, type RgbaBuffer } from './png-v1-4-0.js';"
    ].join('\n');
    expect(isAllowedFrozenDiff(removedFrozen)).toBe(false);

    const guarded = evaluatePrGuard({
      engineVersion: '2.3.0',
      files: [
        {
          status: 'M',
          path: 'packages/triangle-core/src/engines/image-v2-2-0.ts',
          patch: reverse
        }
      ]
    });
    expect(guarded.ok).toBe(false);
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
    expect(isInfraPath('fly.staging.toml')).toBe(true);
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

describe('advisory review routing', () => {
  const docs = { status: 'modified', path: 'docs/help.md' };
  it('only suggests routine for limited additions and edits', () => {
    expect(classifyReviewRisk([docs, { status: 'A', path: 'packages/core/test/a.test.ts' }])).toMatch(
      /^routine/
    );
    for (const path of [
      'shared/templates/path-point.test.ts',
      'src/features/rolls/components/roll-time.test.ts'
    ]) {
      expect(classifyReviewRisk([{ status: 'M', path }])).toMatch(/^routine/);
    }
    for (const files of [
      [],
      Array(4).fill(docs),
      [{ ...docs, status: 'D' }],
      [docs, { status: 'M', path: 'app/Button.tsx' }]
    ]) {
      expect(classifyReviewRisk(files)).toMatch(/^independent/);
    }
    expect(classifyReviewRisk([docs], 'automerge,needs-review')).toMatch(/^independent/);
    expect(classifyReviewRisk([docs], 'local-experiment')).toMatch(/^hold/);
  });
  it('keeps protected paths visible through renames and labels', () => {
    for (const path of [
      'fly.toml',
      'package-lock.json',
      '.github/workflows/ci.yml',
      'scripts/pr-guard.ts',
      'src/auth.ts',
      'AGENTS.md'
    ]) {
      expect(classifyReviewRisk(parseNameStatus(`R100\t${path}\tdocs/help.md`), 'automerge')).toMatch(
        /^protected/
      );
      expect(classifyReviewRisk([docs, { status: 'A', path }])).toMatch(/^protected/);
    }
  });
  it('reports only a validated PR head, never a synthetic merge SHA', () => {
    const sha = 'a'.repeat(40);
    expect(reviewHead({ pull_request: { head: { sha } } })).toBe(sha);
    expect(reviewHead({ sha })).toBe('unknown');
    expect(reviewHead({ pull_request: { head: { sha: `${sha}\n::error::` } } })).toBe('unknown');
  });
});

describe('trusted auto-merge reviews', () => {
  const sha = 'a'.repeat(40);
  const pr = { user: { id: 1, login: 'author' }, draft: false, head: { sha }, labels: [], changed_files: 1 };
  const code = [{ path: 'src/menu.tsx', status: 'M' }];
  const docs = [{ path: 'docs/help.md', status: 'M' }];
  const approval = { state: 'APPROVED', commit_id: sha, user: { id: 2, login: 'reviewer', type: 'User' } };
  const allowed = (login: string) => login === 'reviewer';
  const bot = { ...approval, user: { id: 3, login: 'solo-review[bot]', type: 'Bot' } };
  const pin = '3:solo-review[bot]';
  it('accepts a pinned independent reviewer without repository write access', () => {
    expect(reviewBlocker(pr, code, [bot], () => false, pin)).toBeNull();
    for (const config of ['', '3', '4:solo-review[bot]', '3:other[bot]']) {
      expect(reviewBlocker(pr, code, [bot], allowed, config)).toBeTruthy();
    }
    const actions = { ...bot, user: { ...bot.user, login: 'github-actions[bot]' } };
    expect(reviewBlocker(pr, code, [actions], allowed, '3:github-actions[bot]')).toBeTruthy();
  });
  it('rejects shared identity, stale or revoked App reviews and unresolved objections', () => {
    expect(reviewBlocker({ ...pr, user: bot.user }, code, [bot], allowed, pin)).toBeTruthy();
    for (const reviews of [
      [{ ...bot, commit_id: 'b'.repeat(40) }],
      [{ ...bot, state: 'COMMENTED' }],
      [bot, { ...bot, state: 'DISMISSED' }],
      [bot, { ...approval, state: 'CHANGES_REQUESTED' }]
    ]) {
      expect(reviewBlocker(pr, code, reviews, allowed, pin)).toBeTruthy();
    }
    expect(
      reviewBlocker({ ...pr, labels: [{ name: 'local-experiment' }] }, code, [bot], allowed, pin)
    ).toBeTruthy();
  });
  it('reserves protected paths for Pat even with both approvals', () => {
    for (const path of [
      'src/auth.ts',
      'scripts/pr-guard.ts',
      '.github/workflows/ci.yml',
      'package-lock.json'
    ]) {
      expect(
        reviewBlocker(
          { ...pr, labels: [{ name: 'infra-reviewed' }] },
          [{ path, status: 'M' }],
          [approval, bot],
          allowed,
          pin
        )
      ).toMatch(/Pat/);
    }
  });
  it('keeps the independent human approval path for application code', () => {
    expect(reviewBlocker(pr, code, [approval], allowed)).toBeNull();
    expect(
      reviewBlocker(
        { ...pr, labels: [{ name: 'infra-reviewed' }] },
        [{ path: 'fly.toml', status: 'M' }],
        [],
        allowed
      )
    ).toBeTruthy();
    for (const reviews of [
      [],
      [{ ...approval, commit_id: 'b'.repeat(40) }],
      [{ ...approval, user: { ...approval.user, id: 1 } }],
      [{ ...approval, user: { ...approval.user, type: 'Bot' } }],
      [{ ...approval, state: 'COMMENTED' }]
    ]) {
      expect(reviewBlocker(pr, code, reviews, allowed)).toBeTruthy();
    }
    expect(reviewBlocker(pr, code, [approval], () => false)).toBeTruthy();
  });
  it('respects later verdicts per reviewer and ignores comments', () => {
    const changes = { ...approval, state: 'CHANGES_REQUESTED' };
    expect(reviewBlocker(pr, code, [approval, changes], allowed)).toBeTruthy();
    expect(
      reviewBlocker(pr, code, [changes, approval, { ...approval, state: 'COMMENTED' }], allowed)
    ).toBeNull();
    expect(reviewBlocker(pr, code, [approval, { ...approval, state: 'DISMISSED' }], allowed)).toBeTruthy();
    expect(
      reviewBlocker(pr, code, [{ ...changes, user: { id: 3, login: 'other' } }, approval], allowed)
    ).toBeTruthy();
  });
  it('allows routine edits only with complete data and no holds', () => {
    expect(reviewBlocker(pr, docs, [], allowed)).toBeNull();
    expect(reviewBlocker({ ...pr, draft: true }, docs, [approval], allowed)).toBeTruthy();
    expect(reviewBlocker({ ...pr, changed_files: 2 }, docs, [], allowed)).toBeTruthy();
    expect(reviewBlocker(pr, [], [], allowed)).toBeTruthy();
    for (const name of ['self-heal', 'local-experiment', 'needs-review']) {
      expect(reviewBlocker({ ...pr, labels: [{ name }] }, docs, [], allowed)).toBeTruthy();
    }
  });
});
