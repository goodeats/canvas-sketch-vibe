# Local Agent Setup for macOS

This document describes how to set up a second Apple Silicon Mac for the `builder:local` lane.

## Security Note

The repository is public, so we skip GitHub self-hosted runners and use a local `gh` LaunchAgent worker instead. This worker:
- Polls outbound-only (verifies the `agent-local` labeler has `admin`, `maintain`, or `write` permission)
- Skips issues also labeled `agent-build`
- Comments on GitHub issues when timeouts or unexpected exits occur

## Power & Hardware

- Apple Silicon Mac (32 GB RAM recommended)
- Plugged into AC power with lid open
- Set power settings:
  ```bash
  sudo pmset -c sleep 0 disksleep 0 standby 0 autorestart 1
  ```

## Ollama & Model

1. Install and start Ollama:
   ```bash
   brew install ollama && brew services start ollama
   ```
2. Pull the required model:
   ```bash
   ollama pull qwen3-coder:30b
   ```
3. Create persistent environment settings:
   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
     <dict>
       <key>OLLAMA_CONTEXT_LENGTH</key>
       <string>65536</string>
       <key>OLLAMA_FLASH_ATTENTION</key>
       <string>1</string>
       <key>OLLAMA_KV_CACHE_TYPE</key>
       <string>q8_0</string>
     </dict>
   </plist>
   ```
   Save as `~/Library/LaunchAgents/com.pat.ollama-env.plist` and load with:
   ```bash
   launchctl load ~/Library/LaunchAgents/com.pat.ollama-env.plist
   ```

## Workspace & OpenCode

1. Node 24 (matching `.nvmrc`)
2. Install OpenCode CLI:
   ```bash
   npm i -g @opencode/cli@2.3.2
   ```
3. Authenticate with GitHub:
   ```bash
   gh auth login
   ```
4. Clone the repository to a dedicated location and install dependencies:
   ```bash
   mkdir -p ~/local-agent
   cd ~/local-agent
   git clone https://github.com/patndev/canvas-sketch-vibe.git
   cd canvas-sketch-vibe
   npm ci
   ```

## OpenCode Local Override

No repository edits required. Use these local files:

1. `OPENCODE_CONFIG_CONTENT` loaded from `~/local-agent/opencode-local.json`, mapping `deepseek/deepseek-flash` → `http://127.0.0.1:11434/v1` with:
   - `qwen3-coder:30b`
   - `agent.build.steps: 15`
   - `temperature: 0.2`
2. `~/local-agent/local-instructions.md` instructing the local model to edit, commit, and stop so `scripts/agent-loop.ts` runs `npm run verify` and `npm run build` without bloating Ollama context
3. Set environment variable:
   ```bash
   export DEEPSEEK_API_KEY="ollama"
   ```

## Worker LaunchAgent

1. Create `~/local-agent/worker.sh`:
   ```bash
   #!/bin/bash
   set -e
   BASE_DIR=~/local-agent
   cd "$BASE_DIR/canvas-sketch-vibe"
   
   export RUN_TIMEOUT_SEC=2100
   export OLLAMA_HOST=http://127.0.0.1:11434
   
   # Run the agent loop with wrappers in PATH
   env PATH="$BASE_DIR/bin:$PATH" GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0= GIT_CONFIG_KEY_1=credential.helper GIT_CONFIG_VALUE_1="!gh auth git-credential" \
     scripts/agent-loop.sh --max-iterations 2
   ```

The `~/local-agent/bin/npm` wrapper formats changed files with Biome and commits that before verify.
   
2. Create `~/Library/LaunchAgents/com.pat.canvas-local-worker.plist`:
   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
     <dict>
       <key>Label</key>
       <string>com.pat.canvas-local-worker</string>
       <key>ProgramArguments</key>
       <array>
         <string>/bin/bash</string>
         <string>~/local-agent/worker.sh</string>
       </array>
       <key>RunAtLoad</key>
       <true/>
       <key>StartInterval</key>
       <integer>120</integer>
       <key>KeepAlive</key>
       <false/>
     </dict>
   </plist>
   ```
   
3. Load the LaunchAgent:
   ```bash
   launchctl load ~/Library/LaunchAgents/com.pat.canvas-local-worker.plist
   ```

## Wrappers and Loop Environment

All files live in `~/local-agent` with no repository edits:

1. `~/local-agent/bin/opencode`: wrapper that runs the real `opencode`, then commits any leftover edits (only if 10 or fewer files changed) using the ticket title as the commit message.

2. `~/local-agent/bin/npm`: wrapper that skips `npm run verify` and `npm run build` only when `scripts/ci-docs-only.ts` (with `BASE_REF=origin/dev`) reports `docs_only=true`, the same rule CI uses for operator-docs-only PRs. Anything else runs the real npm. For any other change, it runs the real `npm run verify`. It saves output to `~/local-agent/logs/last-verify.log` and `~/local-agent/logs/last-build.log`. Targeted runs are only a local inner-loop shortcut; they do not change this wrapper ([`docs/local-test-selection.md`](local-test-selection.md)).

3. The worker runs the loop as:
   ```bash
   env PATH="$BASE_DIR/bin:$PATH" GIT_CONFIG_COUNT=2 \
     git_config_0="credential.helper=!" \
     git_config_1="credential.helper=git-credential-gh" \
     scripts/agent-loop.sh ...
   ```

4. Git push authenticates through `gh auth git-credential`.

## Handoff to DeepSeek

### PAT-308 inspection — blocked

At `origin/dev` commit `86f6646` on the Mac, neither ticket had a registered worktree to inspect for staged or unstaged edits. Both local branches had been reset to ancestors of dev. Their pre-reset reflog tips matched cached remote-tracking refs. These refs do not establish live remote state or which run produced the commits.

| Ticket | Pre-reset tip | Later change on dev |
| --- | --- | --- |
| PAT-286 | `acd0bbe` | #380 (`a43586f`) revised the account menu story |
| PAT-297 | `51f0e43` | #383 (`579736d`) updated the three engine tests |

Both surviving patch bases include PAT-271 (#320). The original timeout bases remain unknown. Neither patch exactly matches the merged change. No recovery or rerouting was attempted.

The LaunchAgent, worker wrapper and logs are outside this repository's permitted scope. The Mac owner must inspect the timeout and failure exits alongside the worker and verify logs before diagnosing lost work. Worker repair and fixture verification remain open. No handoff was issued.

### Required checkpoint before pickup

1. Stop the child and confirm it has exited before inspecting the checkout. Compare commits, index, unstaged and untracked files with current `origin/dev` and any PR. Preserve unrelated edits. Commit only reviewed ticket files and push `agent/<ticket>` without force. Verify the exact remote ref with `git ls-remote --heads origin refs/heads/agent/<ticket>` against the full local commit SHA.
   - Record owner, source lane, branch, checkout path, local and observed remote SHAs (or missing), failure and next action. For no edits, unclear scope, rejected push, missing ref or unverified SHA, mark **local only**, preserve the checkout and report the exact blocker to Pat. Stop before labeling.
   - Before enabling pickup, exercise the actual Mac worker in isolation with a disposable bare remote, no model calls and no live triggers. Force a timeout with scoped edits and verify the matching SHA and checkpoint. Repeat with no edits, a rejected push and a missing ref. Each failure must retain the checkout and report local-only status. Leave active jobs and running configuration alone.
   - Confirm the current builder has released the ticket and [lane routing](agent-build.md) permits the one-hop transfer.
2. Optional but recommended: comment the failing verify/build log with this exact first line (HTML comment marker):
   ```text
   <!-- agent-local-failure -->
   ```
   Only comments from `goodeats` that include that marker are passed to DeepSeek (newest one wins). The Mac worker already posts as `goodeats`; do not rely on an `agent-local` GitHub login (anyone could register that name). Do not paste failure text into labels or the workflow YAML.
3. On the GitHub issue, add **`from-local` first**, then `agent-build`. Order matters: the Actions job wakes on `agent-build` and only resumes when `from-local` is already present. Do **not** add `agent-local` again (one hop only).
4. DeepSeek fetches and checks out `origin/agent/<slug>` (not a fresh `dev`), runs `--resume` with a small budget (`--max-iterations 2 --max-usd 0.10 --max-diff-lines 40`), and either publishes if verify already passes or runs a fix-only model pass. If the remote branch is missing, it escalates and clears the handoff labels instead of rebuilding from `dev`. Issues labeled `local-experiment` skip the `automerge` label after publish.
5. On finish the workflow removes `from-local` and `agent-build`. Failure still escalates to Pat as a normal agent-build run.

Details: [`docs/agent-build.md`](agent-build.md#from-local-resume).

## Adding a Second Mac

Running two Macs against `agent-local` requires either:
- Separate per-machine labels, or
- An atomic claim guard so two workers don't pick up the same issue in the same poll window.

## Writing the PR body

When the Mac worker supplies its own body, follow `.github/pull_request_template.md`. Place Linear and GitHub links directly below **What this does**. End the human section with **Merge requirements** before collapsed agent details. Include **Review needed** after the summary only when someone needs to act. Identify the reviewer, triggering file or open question, consequence, evidence and gap, and the decision.

Use short bullets, one point each. Keep risks, decisions and test gaps visible. Put optional technical notes last in a collapsed <details> block with <summary>Agent details</summary>.

- **Pat** — Review the Chromium path filter in `.github/workflows/ci.yml`.
- **Impact** — A failing story blocks UI merges.
- **Action** — Check runtime in the linked run. Add `infra-reviewed` if approved, or request changes.

Keep partially delivered tickets open with `Refs`. Never report a blocked check as passing. Verify the labels and resulting ticket state independently of the PR text.

## Merge requirements

- **Required labels** — List approval labels (including infra-reviewed when applicable), why, and which are present or missing. Say none if verified.
- **Automerge** — State whether enabled, held or planned and why. Name the automerge opt-in label, checks and blockers. Verify live labels before claiming approval or activation.
