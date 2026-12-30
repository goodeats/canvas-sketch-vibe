import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { deleteMergedHead } from './delete-merged-head.js';

vi.mock('node:child_process', () => ({ spawnSync: vi.fn() }));
const repo = 'owner/project';
const head = { ref: 'fix/issue#580', repo: { full_name: repo } };

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it.each(['dev', 'dependabot'])('%s cleanup runs immediately after a successful non-dry merge', (name) => {
  const script = readFileSync(new URL(`./${name}-automerge.sh`, import.meta.url), 'utf8');
  expect(script).toContain('set -euo pipefail');
  expect(script).toMatch(
    /if \[ -n "\$DRY_RUN" \]; then\n.*\n {2}exit 0\nfi\n\ngh pr merge .*\nprintf "%s" "\$pr" \| node --experimental-strip-types "\$here\/delete-merged-head.ts" \|\| echo "::warning::/
  );
});

it.each(['dev', 'main'])('preserves %s', (ref) => {
  deleteMergedHead(repo, { ...head, ref });
  expect(spawnSync).not.toHaveBeenCalled();
});

it('leaves the matching local name alone for fork heads', () => {
  deleteMergedHead('another/project', head);
  expect(spawnSync).not.toHaveBeenCalled();
});

it.each([204, 404, 422, 403])('deletes the remote ref and handles HTTP %i', (status) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.mocked(spawnSync).mockReturnValue({
    status: status === 204 ? 0 : 1,
    stderr: status === 204 ? '' : `gh: error (HTTP ${status})`,
    stdout: '',
    pid: 1,
    output: [],
    signal: null
  });
  deleteMergedHead(repo, head);
  expect(spawnSync).toHaveBeenCalledWith(
    'gh',
    ['api', '--method', 'DELETE', 'repos/owner/project/git/refs/heads/fix/issue%23580'],
    expect.anything()
  );
  expect(warn).toHaveBeenCalledTimes(status === 403 ? 1 : 0);
});
