import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  annotateBreakingBumps,
  askDeepSeekReview,
  type ClassifyResult,
  DEEPSEEK_API_URL,
  DEEPSEEK_MODEL,
  formatReviewComment,
  lineReferencesPackage,
  type PackageManifest,
  packageNameFromLockPath,
  parseReviewDecision,
  reviewCommentMarker,
  runDependabotBumpReview,
  shouldPostReviewComment
} from './review-dependabot-bump.js';

const rootManifest = (overrides: Partial<PackageManifest> = {}): PackageManifest => ({
  path: 'package.json',
  dependencies: { react: '^19.0.0' },
  devDependencies: { vitest: '^3.0.0' },
  ...overrides
});

const classifyBreaking = (breaking: ClassifyResult['breaking']): ClassifyResult => ({
  safe: false,
  changes: breaking,
  breaking
});

describe('packageNameFromLockPath', () => {
  it('parses scoped, unscoped, and nested lock paths', () => {
    expect(packageNameFromLockPath('node_modules/react')).toBe('react');
    expect(packageNameFromLockPath('node_modules/@scope/pkg')).toBe('@scope/pkg');
    expect(packageNameFromLockPath('node_modules/parent/node_modules/child')).toBe('parent');
    expect(packageNameFromLockPath('packages/triangle-core')).toBeNull();
  });
});

describe('annotateBreakingBumps', () => {
  it('marks direct dependencies vs transitive and prefers dependencies over later hits', () => {
    const annotated = annotateBreakingBumps(
      [
        { path: 'node_modules/react', from: '19.0.0', to: '20.0.0' },
        { path: 'node_modules/vitest', from: '3.0.0', to: '4.0.0' },
        { path: 'node_modules/left-pad', from: '1.0.0', to: '2.0.0' }
      ],
      [
        rootManifest(),
        {
          path: 'packages/triangle-core/package.json',
          dependencies: { zod: '^4.0.0' },
          devDependencies: {}
        }
      ]
    );
    expect(annotated).toEqual([
      {
        path: 'node_modules/react',
        name: 'react',
        from: '19.0.0',
        to: '20.0.0',
        direct: true,
        section: 'dependencies',
        manifests: ['package.json']
      },
      {
        path: 'node_modules/vitest',
        name: 'vitest',
        from: '3.0.0',
        to: '4.0.0',
        direct: true,
        section: 'devDependencies',
        manifests: ['package.json']
      },
      {
        path: 'node_modules/left-pad',
        name: 'left-pad',
        from: '1.0.0',
        to: '2.0.0',
        direct: false,
        section: null,
        manifests: []
      }
    ]);
  });

  it('records every workspace manifest that lists a direct package', () => {
    const annotated = annotateBreakingBumps(
      [{ path: 'node_modules/zod', from: '3.0.0', to: '4.0.0' }],
      [
        { path: 'package.json', dependencies: { zod: '^4.0.0' } },
        { path: 'packages/triangle-core/package.json', dependencies: { zod: '^4.0.0' } }
      ]
    );
    expect(annotated[0]?.direct).toBe(true);
    expect(annotated[0]?.section).toBe('dependencies');
    expect(annotated[0]?.manifests).toEqual(['package.json', 'packages/triangle-core/package.json']);
  });
});

describe('lineReferencesPackage', () => {
  it('matches import, require, and package.json dependency keys only', () => {
    expect(lineReferencesPackage("import x from 'react';", 'react')).toBe(true);
    expect(lineReferencesPackage('import x from "react/jsx-runtime";', 'react')).toBe(true);
    expect(lineReferencesPackage("const x = require('react');", 'react')).toBe(true);
    expect(lineReferencesPackage("const x = await import('react');", 'react')).toBe(true);
    expect(lineReferencesPackage('  "react": "^19.0.0",', 'react')).toBe(true);
    expect(lineReferencesPackage('// reactive helpers', 'react')).toBe(false);
    expect(lineReferencesPackage("import x from 'react-dom';", 'react')).toBe(false);
  });
});

describe('parseReviewDecision', () => {
  it('accepts strict merge/hold JSON and strips reason whitespace', () => {
    expect(parseReviewDecision('{"decision":"merge","reason":"  transitive  ok  "}')).toEqual({
      decision: 'merge',
      reason: 'transitive ok',
      source: 'model'
    });
    expect(parseReviewDecision('{"decision":"hold","reason":"direct major"}')).toEqual({
      decision: 'hold',
      reason: 'direct major',
      source: 'model'
    });
  });

  it('fail-closes on empty, non-JSON, non-object, and unknown decisions', () => {
    expect(parseReviewDecision('').decision).toBe('hold');
    expect(parseReviewDecision('not json').decision).toBe('hold');
    expect(parseReviewDecision('[]').decision).toBe('hold');
    expect(parseReviewDecision('{"decision":"ship-it","reason":"nope"}')).toEqual({
      decision: 'hold',
      reason: 'DeepSeek decision was "ship-it"; holding for the owner.',
      source: 'fail-closed'
    });
  });

  it('recovers JSON embedded in prose but still fail-closes bad decisions', () => {
    const recovered = parseReviewDecision(
      'Here you go:\n{"decision":"merge","reason":"tooling only"}\nThanks'
    );
    expect(recovered).toEqual({
      decision: 'merge',
      reason: 'tooling only',
      source: 'model'
    });
  });
});

describe('askDeepSeekReview', () => {
  it('fail-closes when the API key is missing without calling fetch', async () => {
    const fetchFn = vi.fn();
    const result = await askDeepSeekReview({
      apiKey: '',
      prompt: { system: 's', user: 'u' },
      fetchFn: fetchFn as unknown as typeof fetch
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      decision: 'hold',
      reason: 'DEEPSEEK_API_KEY is not set; holding for the owner.',
      source: 'fail-closed'
    });
  });

  it('posts to the DeepSeek chat completions endpoint with json_object format', async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: '{"decision":"merge","reason":"transitive 0.x"}' } }]
      })
    );
    const result = await askDeepSeekReview({
      apiKey: 'sk-test',
      prompt: { system: 'system', user: 'user' },
      fetchFn: fetchFn as unknown as typeof fetch
    });
    expect(result.decision).toBe('merge');
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(DEEPSEEK_API_URL);
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe(DEEPSEEK_MODEL);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages).toEqual([
      { role: 'system', content: 'system' },
      { role: 'user', content: 'user' }
    ]);
  });

  it('fail-closes on HTTP errors, invalid payloads, and network failures', async () => {
    const http = await askDeepSeekReview({
      apiKey: 'sk-test',
      prompt: { system: 's', user: 'u' },
      fetchFn: (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch
    });
    expect(http.decision).toBe('hold');
    expect(http.reason).toContain('HTTP 500');

    const badJson = await askDeepSeekReview({
      apiKey: 'sk-test',
      prompt: { system: 's', user: 'u' },
      fetchFn: (async () =>
        new Response('not-json', {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })) as unknown as typeof fetch
    });
    expect(badJson.decision).toBe('hold');

    const network = await askDeepSeekReview({
      apiKey: 'sk-test',
      prompt: { system: 's', user: 'u' },
      fetchFn: (async () => {
        throw new Error('ECONNRESET');
      }) as unknown as typeof fetch
    });
    expect(network).toEqual({
      decision: 'hold',
      reason: 'DeepSeek request failed (ECONNRESET); holding for the owner.',
      source: 'fail-closed'
    });
  });

  it('fail-closes on abort/timeout', async () => {
    const fetchFn = vi.fn(async (_url, init) => {
      const signal = (init as RequestInit).signal;
      return await new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });
    const result = await askDeepSeekReview({
      apiKey: 'sk-test',
      prompt: { system: 's', user: 'u' },
      fetchFn: fetchFn as unknown as typeof fetch,
      timeoutMs: 5
    });
    expect(result.decision).toBe('hold');
    expect(result.reason).toContain('timed out');
  });
});

describe('review comments', () => {
  it('dedupes by head SHA marker and formats a concise verdict', () => {
    const sha = 'abcdef0123456789';
    const marker = reviewCommentMarker(sha);
    expect(shouldPostReviewComment([{ body: 'unrelated' }], sha)).toBe(true);
    expect(shouldPostReviewComment([{ body: `note ${marker}` }], sha)).toBe(false);

    const body = formatReviewComment({
      decision: 'hold',
      reason: 'Direct runtime major.',
      annotated: [
        {
          path: 'node_modules/react',
          name: 'react',
          from: '19.0.0',
          to: '20.0.0',
          direct: true,
          section: 'dependencies',
          manifests: ['package.json']
        }
      ],
      headSha: sha
    });
    expect(body).toContain(marker);
    expect(body).toContain('**hold**');
    expect(body).toContain('`react` `19.0.0` → `20.0.0` (direct dependencies in package.json)');
  });
});

describe('runDependabotBumpReview', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('holds without calling DeepSeek when classify has no breaking changes', async () => {
    const fetchFn = vi.fn();
    const result = await runDependabotBumpReview({
      classify: { safe: true, changes: [], breaking: [] },
      manifests: [rootManifest()],
      repoRoot: process.cwd(),
      prNumber: 1,
      headSha: 'abc',
      apiKey: 'sk-test',
      fetchFn: fetchFn as unknown as typeof fetch
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.decision).toBe('hold');
  });

  it('annotates direct vs transitive, posts one comment, and returns merge', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dependabot-review-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'app.ts'), "import React from 'react';\n");

    const createIssueComment = vi.fn(async () => {});
    const listIssueComments = vi.fn(async () => [] as { body?: string }[]);
    const fetchFn = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: '{"decision":"merge","reason":"transitive bump with green CI"}'
            }
          }
        ]
      })
    );

    const result = await runDependabotBumpReview({
      classify: classifyBreaking([
        { path: 'node_modules/left-pad', from: '1.0.0', to: '2.0.0' },
        { path: 'node_modules/react', from: '19.0.0', to: '19.1.0' }
      ]),
      manifests: [rootManifest({ dependencies: { react: '^19.0.0' } })],
      repoRoot: dir,
      prNumber: 42,
      headSha: 'deadbeefcafebabe',
      apiKey: 'sk-test',
      fetchFn: fetchFn as unknown as typeof fetch,
      github: { listIssueComments, createIssueComment },
      findReferences: (repoRoot, name) => {
        expect(repoRoot).toBe(dir);
        expect(name).toBe('react');
        return [{ file: 'src/app.ts', line: 1, text: "import React from 'react';" }];
      }
    });

    expect(result.decision).toBe('merge');
    expect(result.annotated.map((b) => [b.name, b.direct])).toEqual([
      ['left-pad', false],
      ['react', true]
    ]);
    expect(createIssueComment).toHaveBeenCalledOnce();
    const posted = createIssueComment.mock.calls[0]?.[1] as string;
    expect(posted).toContain(reviewCommentMarker('deadbeefcafebabe'));
    expect(posted).toContain('**merge**');

    const body = JSON.parse(String((fetchFn.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body.messages[1].content).toContain('left-pad');
    expect(body.messages[1].content).toContain('direct dependencies');
    expect(body.messages[1].content).toContain('src/app.ts:1');
    expect(body.messages[1].content).toContain(
      'verify + build, unit tests (via verify), and pr-guard all passed'
    );
  });

  it('does not post a comment or merge side effects on DRY_RUN, and skips duplicate comments', async () => {
    const createIssueComment = vi.fn(async () => {});
    const fetchFn = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: '{"decision":"hold","reason":"ambiguous"}' } }]
      })
    );

    const dry = await runDependabotBumpReview({
      classify: classifyBreaking([{ path: 'node_modules/x', from: '1.0.0', to: '2.0.0' }]),
      manifests: [],
      repoRoot: process.cwd(),
      prNumber: 7,
      headSha: 'sha-dry',
      apiKey: 'sk-test',
      dryRun: true,
      fetchFn: fetchFn as unknown as typeof fetch,
      github: {
        listIssueComments: async () => [],
        createIssueComment
      }
    });
    expect(dry.decision).toBe('hold');
    expect(createIssueComment).not.toHaveBeenCalled();

    const deduped = await runDependabotBumpReview({
      classify: classifyBreaking([{ path: 'node_modules/x', from: '1.0.0', to: '2.0.0' }]),
      manifests: [],
      repoRoot: process.cwd(),
      prNumber: 7,
      headSha: 'sha-dup',
      apiKey: 'sk-test',
      fetchFn: fetchFn as unknown as typeof fetch,
      github: {
        listIssueComments: async () => [{ body: `already ${reviewCommentMarker('sha-dup')}` }],
        createIssueComment
      }
    });
    expect(deduped.commentPosted).toBe(false);
    expect(createIssueComment).not.toHaveBeenCalled();
  });

  it('fail-closes to hold when DeepSeek returns a non-merge decision payload', async () => {
    const result = await runDependabotBumpReview({
      classify: classifyBreaking([{ path: 'node_modules/x', from: '0.1.0', to: '0.2.0' }]),
      manifests: [],
      repoRoot: process.cwd(),
      prNumber: 9,
      headSha: 'sha-bad',
      apiKey: 'sk-test',
      dryRun: true,
      fetchFn: (async () =>
        Response.json({
          choices: [{ message: { content: '{"decision":"maybe","reason":"nope"}' } }]
        })) as unknown as typeof fetch
    });
    expect(result.decision).toBe('hold');
    expect(result.reason).toContain('"maybe"');
  });
});
