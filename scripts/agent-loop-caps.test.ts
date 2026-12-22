import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runAgentLoop } from './agent-loop.js';

describe('agent loop diff limits', () => {
  it.each([
    [55, 5, 'success'],
    [55, 41, 'resume diff exceeds'],
    [360, 40, 'success'],
    [996, 5, 'cap: 1000'],
    [1001, 0, 'cap: 1000'],
    [55, 0, 'success'],
    [55, 5, 'cap: 40', false]
  ] as const)(
    '%i inherited lines and %i repair lines yield %s',
    async (local, repair, expected, resume = true) => {
      const cwd = mkdtempSync(join(tmpdir(), 'agent-caps-'));
      const git = (...args: string[]) => execFileSync('git', args, { cwd });
      try {
        git('init', '-q');
        git('config', 'user.email', 'test@example.invalid');
        git('config', 'user.name', 'Test');
        git('config', 'commit.gpgSign', 'false');
        git('commit', '-qm', 'base', '--allow-empty');
        git('update-ref', 'refs/remotes/origin/dev', 'HEAD');
        writeFileSync(join(cwd, 'local'), 'line\n'.repeat(local));
        git('add', 'local');
        git('commit', '-qm', 'handoff');
        const bin = join(cwd, '.git');
        const stub = (name: string, body: string) =>
          writeFileSync(join(bin, name), `#!/bin/sh\nset -e\n${body}`, { mode: 0o755 });
        stub('npm', repair ? 'test -f repair' : 'exit 0');
        stub(
          'opencode',
          `printf '%s\\n' ${'line '.repeat(repair)} > repair
git add repair
git commit -qm repair`
        );
        vi.stubEnv('PATH', `${bin}:${process.env.PATH}`);
        vi.stubEnv('DEEPSEEK_API_KEY', 'test');
        vi.stubEnv('AGENT_MAX_DIFF_LINES', undefined);
        const result = runAgentLoop({
          cwd,
          ticket: 'PAT-286',
          resume,
          'skip-pr': true,
          'max-diff-lines': '40',
          'summary-out': join(bin, 'summary.json')
        });
        if (expected === 'success') await expect(result).resolves.toMatchObject({ result: 'success' });
        else await expect(result).rejects.toThrow(expected);
      } finally {
        vi.unstubAllEnvs();
        rmSync(cwd, { recursive: true, force: true });
      }
    }
  );
});
