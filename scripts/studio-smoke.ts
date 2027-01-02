import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const scratch = mkdtempSync(join(tmpdir(), 'studio-smoke-'));
const started = performance.now();
try {
  // The shared config and seed-rolls both resolve their databases via os.tmpdir().
  // CI prevents Playwright from reusing a developer's running server.
  const result = spawnSync(
    process.execPath,
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      ...(process.argv.includes('--list') ? ['--list'] : []),
      'e2e/(publications|campaigns)\\.spec\\.ts$',
      '--project=app',
      '--grep=create a posting log entry with manual fields|create a campaign, add a variant',
      '--workers=1',
      '--retries=0',
      '--global-timeout=120000',
      '--output=test-results/studio-smoke'
    ],
    { stdio: 'inherit', env: { ...process.env, CI: '1', TMPDIR: scratch, TMP: scratch, TEMP: scratch } }
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  console.log(`Studio smoke elapsed: ${((performance.now() - started) / 1000).toFixed(1)}s`);
  rmSync(scratch, { recursive: true, force: true });
}
