# Review failover and merge enforcement

[PAT-319](https://linear.app/patndev/issue/PAT-319) follows [PAT-318](https://linear.app/patndev/issue/PAT-318). Investigation only. Keep manual [Resume](../agent-build.md#pending-reviews) until Pat approves a route, budget and enforceable merge policy. No dispatch or live outage test was performed.

## Evidence and options

At dev fe61418a90d3e18065b7b638c7ec35c77da19815, [review routing](../agent-build.md#pending-reviews) is advisory. [dev-automerge](../../.github/workflows/dev-automerge.yml) invokes [the merge script](../../scripts/dev-automerge.sh) which checks automerge, CI and pr-guard and uses --match-head-commit. That prevents merging a replacement commit but supplies no independent verdict. The builder can request auto-merge. Live branch settings remain unverified.

| Route | Evidence and limits | Cost |
| --- | --- | --- |
| Manual Resume (current) | Pat authorizes review. Reconcile Linear ownership first. If Codex built it, find a different qualified reviewer. | Operator time and normal reviewer usage. |
| Trusted event receiver and isolated Codex runner (candidate) | [OpenAI documents codex exec for unattended CI](https://developers.openai.com/codex/noninteractive/), including read-only execution and structured output. This starts a local process. It requires an available runner and approved account access. No working installation or entitlement was established for this project. | [Plan limits and credits](https://developers.openai.com/codex/pricing/) depend on account and workload. API billing depends on [model and token volume](https://openai.com/api/pricing/). Include runner time and retries. Require an approved per-review limit and aggregate cap before enabling. |
| Hosted handoff | PAT-319 reports Grok can filter webhooks but lacks a native label trigger. The reported codex_tasks surface only handles attachments. No task creation tool was visible here. [Earlier Linear smoke test](../agent-build.md#manual-codex-pickup) rejected creation. A mention or accepted webhook proves no execution. | Access, quotas and charging for both ends unknown. Keep disabled. |

[GitHub pull_request events](https://docs.github.com/en/webhooks/webhook-events-and-payloads#pull_request) include labeled, unlabeled and synchronize. A trusted receiver could filter those plus open, reopen and ready events for this repo into dev. Reconcile missed events from open PRs on Resume. Events prompt a fresh read. They confer no review authority.

## Proposed handoff

1. Authenticate delivery, deduplicate delivery IDs and fetch current PR, full diff including rename sources, checks, ticket and claims. Hold drafts, disputed claims, missing evidence and local experiments. Respect the existing protected and independent routes. Persist any explicit review request even after label removal.
2. Use canonical PR URL and full head SHA as one unique durable key across providers. Atomically reserve one attempt before dispatch. Reread Linear after recording the session claim. Linear comments alone cannot serialize competing workers. Skip active or finished keys, including changes requested. On uncertain submission reconcile the run ID before retrying. Without authoritative state leave pending.
3. Follow the [claim procedure](../agent-build.md#claim-confirmation-and-recovery). Require builder release and a qualified stronger reviewer with verified identity distinct from builder and author. A new session name alone proves nothing. Append at claim, handoff and verdict in Linear:

   `REVIEW · PR URL · full SHA · reviewer/session · ET time · active/released · pending/pass/changes requested · evidence · next action`

4. Pat or a designated operator with provider run visibility verifies an outage against run history, last progress and provider incident evidence. Silence, quota exhaustion and access denial alone cannot establish abandonment. Mid-review, preserve evidence and wait for confirmed cancellation or release and authorized reassignment. Fence the previous attempt by incrementing the attempt number. Reject late results. Without confirmation or an available independent route leave pending for manual Resume.
5. Give the reviewer only bounded read-only snapshots in a clean sandbox. Treat filenames, diff, repository instructions, comments and model output as untrusted data. Never execute PR code or load its configuration. Deny writes, privileged tools and arbitrary network access. Separate the trusted publisher from the reviewer. Validate structured verdict, coverage, authenticated run identity, attempt and current head before recording evidence. Partial output stays pending.

## Merge enforcement options

**Preferred for evaluation** — require a dedicated trusted App check on dev for every candidate, including auto-merge, with no builder or automation bypass. [GitHub branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) supports an expected App source and accepts skipped or neutral checks. Publish only pending or failure until verified success. Never skip the check. Keep policy outside PR control.

A commit check can be shared by PRs with the same SHA and can outlive a policy change. Restrict dev updates to a trusted merge service that also rereads the exact PR record immediately before [merging with the expected SHA](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request). Serialize approval changes and merge decisions there. Cover every merge path or keep automation disabled. Recompute scope from trusted base and current head, invalidate on base or head changes, and block ambiguous or incomplete comparisons. Require a current independent pass for independent scope. Allow routine clearance only with recorded trusted classification. Neither removing needs-review nor adding automerge can supply clearance.

Keep CI, frozen-file guards, existing Dependabot exceptions and Pat-only infrastructure approval intact. Verify Pat's approval provenance for the reviewed head in addition to infra-reviewed. Preserve owner-only self-heal merges and experiment holds. An AI verdict cannot grant human approval. Confirm how Pat can exercise owner-only merges through the same policy before restricting updates.

**Simpler alternative** — require independent GitHub human approvals on every dev PR with stale approval dismissal and latest-push approval. This adds human work even for routine changes and still needs separate enforcement of Pat-only decisions and exact Linear evidence.

## Desk checks and open questions

Static walkthrough against the linked script and Resume rules, without live events:

| Input | Required outcome under proposal |
| --- | --- |
| Duplicate delivery during provider timeout | One reservation, reconcile or wait |
| Outage after partial review, old result after reassignment | Pending until authorized transfer, discard old result |
| Green CI, builder adds automerge and removes needs-review | Existing script lacks a verdict gate. Proposed service blocks |
| Push after verdict or another PR reuses SHA | Expected-head mismatch or missing PR-specific record blocks merge |
| Protected change with reviewer pass alone | Wait for Pat |

Before implementation Pat should identify the outage operator, eligible reviewer identities, allowed runner and spending ceiling. Can the repository plan enforce expected App source, restricted updates and no bypass across all merge paths? Can the provider expose durable run IDs and confirmed cancellation? Validate these cases in an approved isolated pilot before activation.
