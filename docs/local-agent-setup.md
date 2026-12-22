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

When the local lane cannot finish a ticket (verify stuck, timeout, or the worker gives up), hand the existing `agent/<ticket>` branch to the hosted DeepSeek loop instead of starting over:

1. Push the local branch as `agent/<PAT-xxx>` (same name the cloud loop uses).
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
