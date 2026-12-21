import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/dev-automerge.yml', import.meta.url), 'utf8');
const script = readFileSync(new URL('./dev-automerge.sh', import.meta.url), 'utf8');

describe('dev-automerge workflow', () => {
  it('grants issues: write so close-linked-issue.ts can run after a GITHUB_TOKEN merge', () => {
    const mergeBlock = workflow.slice(workflow.indexOf('jobs:'), workflow.indexOf('steps:'));
    expect(mergeBlock).toMatch(/issues:\s*write/);
  });
});

describe('dev-automerge.sh post-merge', () => {
  it('invokes close-linked-issue.ts with PR_MERGED=true without failing the job on cleanup errors', () => {
    expect(script).toContain('PR_MERGED=true node --experimental-strip-types "$here/close-linked-issue.ts"');
    expect(script).toMatch(/::warning::PR #\$\{PR_NUMBER\} merged but closing linked issues failed/);
    const mergeLine = script.indexOf('gh pr merge "$PR_NUMBER"');
    const closeBlock = script.indexOf('close-linked-issue.ts');
    expect(mergeLine).toBeGreaterThan(-1);
    expect(closeBlock).toBeGreaterThan(mergeLine);
  });
});
