# Studio browser smoke check

Run locally for studio behavior changes. Skip docs-only edits. This adds no automatic checks. CI wiring waits for #516.

Use Node 24 with dependencies installed and ports 5173 and 3101 free. The shared Playwright setup also starts the production server, so build first.

```sh
npx playwright install chromium
npm run build
node --import tsx scripts/studio-smoke.ts
```

Add `--list` to the last command to check selection without starting servers. Expect two app tests in Chromium. Recheck both titles after renaming tests because a grep can still match one.

- Publications creates a record, edits manual fields and verifies saved values after reload.
- Campaigns creates a campaign, adds a variant, declares a winner and reloads.

The runner gives the seed script and both servers a fresh temporary directory and removes it after Playwright exits. It disables server reuse so an occupied port fails safely. One worker runs without retries under a 120-second Playwright limit. The terminal shows failures and elapsed time including startup, excluding build and browser installation. Check the exit code and both test results. Playwright writes failure artifacts when available under `test-results/studio-smoke/`.

## Timing evidence

At dev a774a7c both specs had changed since e5276fb. Discovery selected both tests in 0.4 seconds. The sandbox denied listening on port 5173 and the runner reported failure after 6.7 seconds. A successful browser runtime still needs measurement on a host allowing local servers.

Measure component coverage separately with `time npm run test:stories`. It starts its own browser test server and runs the full Storybook project. The sandbox denied its loopback listener after 89 ms of Vitest time, so the extra cost remains unknown. Keep that timing separate from the studio run.
