import { describe, expect, it } from 'vitest';
import { decideReuse, findSuccessfulVerify, VERIFY_CHECK_NAME } from './deploy-reuse-verify.mjs';

function successRun(extra = {}) {
  return {
    name: VERIFY_CHECK_NAME,
    status: 'completed',
    conclusion: 'success',
    html_url: 'https://example.test/check/1',
    id: 1,
    ...extra
  };
}

describe('findSuccessfulVerify', () => {
  it('accepts a completed successful verify + build', () => {
    expect(findSuccessfulVerify([successRun()]).ok).toBe(true);
  });

  it('rejects failed, pending, or differently named checks', () => {
    expect(
      findSuccessfulVerify([
        { name: VERIFY_CHECK_NAME, status: 'completed', conclusion: 'failure' },
        { name: VERIFY_CHECK_NAME, status: 'in_progress', conclusion: null },
        { name: 'branch flow', status: 'completed', conclusion: 'success' }
      ]).ok
    ).toBe(false);
  });
});

describe('decideReuse', () => {
  it('reuses when this SHA already has a green verify + build', () => {
    const result = decideReuse({
      commitSha: 'aaa',
      commitTree: 'tree1',
      checkRunsForCommit: [successRun()],
      pulls: [],
      headTrees: {},
      checkRunsByHead: {}
    });
    expect(result.reused).toBe(true);
    expect(result.reason).toMatch(/this SHA already has a green/);
  });

  it('reuses when an associated PR head shares the tree and passed CI', () => {
    const result = decideReuse({
      commitSha: 'squash',
      commitTree: 'same-tree',
      checkRunsForCommit: [],
      pulls: [{ number: 42, head: { sha: 'pr-head' } }],
      headTrees: { 'pr-head': 'same-tree' },
      checkRunsByHead: { 'pr-head': [successRun({ html_url: 'https://example.test/pr' })] }
    });
    expect(result.reused).toBe(true);
    expect(result.reason).toMatch(/PR #42/);
    expect(result.reason).toMatch(/same-tree|shares this tree/);
  });

  it('does not reuse when the PR head tree differs', () => {
    const result = decideReuse({
      commitSha: 'squash',
      commitTree: 'new-tree',
      checkRunsForCommit: [],
      pulls: [{ number: 42, head: { sha: 'pr-head' } }],
      headTrees: { 'pr-head': 'old-tree' },
      checkRunsByHead: { 'pr-head': [successRun()] }
    });
    expect(result.reused).toBe(false);
  });

  it('does not reuse when the same-tree PR head failed CI', () => {
    const result = decideReuse({
      commitSha: 'squash',
      commitTree: 'same-tree',
      checkRunsForCommit: [],
      pulls: [{ number: 7, head: { sha: 'pr-head' } }],
      headTrees: { 'pr-head': 'same-tree' },
      checkRunsByHead: {
        'pr-head': [{ name: VERIFY_CHECK_NAME, status: 'completed', conclusion: 'failure' }]
      }
    });
    expect(result.reused).toBe(false);
  });
});
