// Pure eligibility checks for the pre-checkout gate in
// `.github/workflows/dev-automerge.yml` and the early exits in `dev-automerge.sh`.
// Kept as TypeScript so unit tests pin the skip reasons without running bash.

export type AutomergePrSnapshot = {
  state: string;
  baseRef: string;
  headSha: string;
  headRepoFullName: string;
  labels: string[];
};

export type AutomergeEligibility = { eligible: true } | { eligible: false; reason: string };

/**
 * Decide whether a PR snapshot is eligible for the labeled squash-merge path.
 * `expectedHeadSha` is the event SHA; when empty, head-moved is not checked
 * (the gate resolved the PR from an open-dev lookup and trusts current head).
 */
export function evaluateAutomergeEligibility(
  pr: AutomergePrSnapshot,
  opts: { repo: string; expectedHeadSha?: string }
): AutomergeEligibility {
  if (pr.state !== 'open') return { eligible: false, reason: 'not open' };
  if (pr.baseRef !== 'dev') return { eligible: false, reason: `base is ${pr.baseRef}, not dev` };
  if (pr.headRepoFullName !== opts.repo) {
    return { eligible: false, reason: 'head is not in this repository' };
  }
  const expected = String(opts.expectedHeadSha ?? '').trim();
  if (expected && pr.headSha !== expected) {
    return { eligible: false, reason: 'head moved; the next run decides' };
  }
  if (!pr.labels.includes('automerge')) {
    return { eligible: false, reason: 'no automerge label' };
  }
  return { eligible: true };
}
