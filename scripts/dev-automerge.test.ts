import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluateAutomergeEligibility } from './dev-automerge-eligibility.js';

const workflow = readFileSync(new URL('../.github/workflows/dev-automerge.yml', import.meta.url), 'utf8');
const script = readFileSync(new URL('./dev-automerge.sh', import.meta.url), 'utf8');

describe('dev-automerge workflow', () => {
  it('grants issues: write so close-linked-issue.ts can run after a GITHUB_TOKEN merge', () => {
    const mergeBlock = workflow.slice(workflow.indexOf('jobs:'), workflow.indexOf('steps:'));
    expect(mergeBlock).toMatch(/issues:\s*write/);
  });

  it('skips checkout when the pre-checkout gate finds no eligible PR', () => {
    expect(workflow).toContain('Gate — open automerge PR into `dev`?');
    expect(workflow).toContain("if: steps.gate.outputs.eligible == 'true'");
    expect(workflow).toMatch(/echo "eligible=false"/);
    expect(workflow).toContain('no open pull request into dev; nothing to merge');
    expect(workflow).toContain('no automerge label');
  });

  it('queues per PR or head SHA instead of one global group', () => {
    expect(workflow).toMatch(/group:\s*>-\s*\n\s*dev-automerge-\$\{\{/);
    expect(workflow).toContain('cancel-in-progress: false');
    expect(workflow).not.toMatch(/^\s*group:\s*dev-automerge\s*$/m);
  });

  it('drops unused status and pull_request_review wakes; keeps GitGuardian check_suite', () => {
    const onBlock = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
    expect(onBlock).not.toMatch(/^\s*status:\s*$/m);
    expect(onBlock).not.toContain('pull_request_review');
    expect(onBlock).toContain('check_suite:');
    expect(workflow).toContain("github.event.check_suite.app.slug != 'github-actions'");
  });

  it('skips workflow_run and check_suite wakes when the known PR base is not dev', () => {
    expect(workflow).toContain("github.event.workflow_run.pull_requests[0].base.ref == 'dev'");
    expect(workflow).toContain("github.event.check_suite.pull_requests[0].base.ref == 'dev'");
    expect(workflow).toContain("github.event.pull_request.base.ref == 'dev'");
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

describe('evaluateAutomergeEligibility', () => {
  const openDev = {
    state: 'open',
    baseRef: 'dev',
    headSha: 'abc',
    headRepoFullName: 'goodeats/canvas-sketch-vibe',
    labels: ['automerge']
  };

  it('accepts an open same-repo automerge PR into dev at the expected head', () => {
    expect(
      evaluateAutomergeEligibility(openDev, {
        repo: 'goodeats/canvas-sketch-vibe',
        expectedHeadSha: 'abc'
      })
    ).toEqual({ eligible: true });
  });

  it('rejects closed, non-dev, fork, moved-head, and unlabeled PRs with stable reasons', () => {
    expect(
      evaluateAutomergeEligibility({ ...openDev, state: 'closed' }, { repo: openDev.headRepoFullName })
    ).toEqual({ eligible: false, reason: 'not open' });
    expect(
      evaluateAutomergeEligibility({ ...openDev, baseRef: 'main' }, { repo: openDev.headRepoFullName })
    ).toEqual({ eligible: false, reason: 'base is main, not dev' });
    expect(evaluateAutomergeEligibility(openDev, { repo: 'other/fork', expectedHeadSha: 'abc' })).toEqual({
      eligible: false,
      reason: 'head is not in this repository'
    });
    expect(
      evaluateAutomergeEligibility(openDev, {
        repo: openDev.headRepoFullName,
        expectedHeadSha: 'other'
      })
    ).toEqual({ eligible: false, reason: 'head moved; the next run decides' });
    expect(
      evaluateAutomergeEligibility(
        { ...openDev, labels: [] },
        { repo: openDev.headRepoFullName, expectedHeadSha: 'abc' }
      )
    ).toEqual({ eligible: false, reason: 'no automerge label' });
  });
});
