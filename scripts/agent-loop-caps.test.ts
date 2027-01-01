import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runAgentLoop } from './agent-loop.js';

function initTempRepo() {
  const cwd = mkdtempSync(join(tmpdir(), 'agent-caps-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd });
  git('init', '-q');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgSign', 'false');
  git('commit', '-qm', 'base', '--allow-empty');
  git('update-ref', 'refs/remotes/origin/dev', 'HEAD');
  return { cwd, git };
}

function stubCommand(bin: string, name: string, body: string) {
  writeFileSync(join(bin, name), `#!/bin/sh\nset -e\n${body}`, { mode: 0o755 });
}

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

describe('agent loop escalations', () => {
  it('escalates an out-of-scope ticket before calling the model', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'agent-scope-'));
    try {
      const summaryOut = join(cwd, 'summary.json');
      let error: (Error & { exitCode?: number }) | null = null;
      try {
        await runAgentLoop({
          cwd,
          ticket: 'PAT-999',
          title: 'Add OAuth login flow',
          'dry-run': true,
          'skip-pr': true,
          'summary-out': summaryOut
        });
      } catch (caught) {
        error = caught as Error & { exitCode?: number };
      }
      expect(error?.exitCode).toBe(2);
      expect(error?.message).toMatch(/auth changes are out of scope/i);
      const summary = JSON.parse(readFileSync(summaryOut, 'utf8'));
      expect(summary.result).toBe('escalated');
      expect(summary.iterations).toBe(0);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('escalates after two CI failures in one run even on different checks', async () => {
    const { cwd } = initTempRepo();
    const bin = join(cwd, '.git');
    try {
      stubCommand(
        bin,
        'npm',
        `if [ "$1" = "run" ] && [ "$2" = "verify" ]; then
  n=$(cat "${bin}/npm-count" 2>/dev/null || echo 1)
  echo $((n+1)) > "${bin}/npm-count"
  if [ "$n" = "1" ]; then
    printf '> canvas-sketch-vibe@0.0.0 verify\\n> chain\\n> canvas-sketch-vibe@0.0.0 typecheck\\n> tsc\\nerror TS2304: Cannot find name Foo\\n'
  else
    printf '> canvas-sketch-vibe@0.0.0 verify\\n> chain\\n> canvas-sketch-vibe@0.0.0 lint\\n> biome ci .\\nFound 1 error.\\n'
  fi
  exit 1
fi
exit 0`
      );
      stubCommand(
        bin,
        'opencode',
        `n=$(cat "${bin}/opencode-count" 2>/dev/null || echo 0)
n=$((n+1))
echo "$n" > "${bin}/opencode-count"
printf 'change %s\\n' "$n" > "change-$n.txt"
git add -A
git commit -qm "change $n"
printf '%s\\n' '{"type":"step_finish","part":{"tokens":{"input":10,"output":2}},"cost":0.001}'`
      );
      vi.stubEnv('PATH', `${bin}:${process.env.PATH}`);
      vi.stubEnv('DEEPSEEK_API_KEY', 'test');
      vi.stubEnv('AGENT_MAX_DIFF_LINES', undefined);
      const summaryOut = join(cwd, 'summary.json');
      let error: (Error & { exitCode?: number }) | null = null;
      try {
        await runAgentLoop({
          cwd,
          ticket: 'PAT-143',
          title: 'Tighten agent loop',
          'skip-pr': true,
          'summary-out': summaryOut
        });
      } catch (caught) {
        error = caught as Error & { exitCode?: number };
      }
      expect(error?.exitCode).toBe(2);
      expect(error?.message).toMatch(/2 CI failures in one run: lint/);
      const summary = JSON.parse(readFileSync(summaryOut, 'utf8'));
      expect(summary.result).toBe('escalated');
      expect(summary.iterations).toBe(2);
      expect(readFileSync(join(bin, 'opencode-count'), 'utf8').trim()).toBe('2');
    } finally {
      vi.unstubAllEnvs();
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it('escalates a diff over the default cap instead of opening a PR', async () => {
    const { cwd } = initTempRepo();
    const bin = join(cwd, '.git');
    try {
      stubCommand(bin, 'npm', 'exit 0');
      stubCommand(
        bin,
        'opencode',
        `i=0
while [ "$i" -lt 1001 ]; do echo line; i=$((i+1)); done > big.txt
git add big.txt
git commit -qm big`
      );
      stubCommand(bin, 'gh', `touch "${bin}/gh-called"; exit 0`);
      vi.stubEnv('PATH', `${bin}:${process.env.PATH}`);
      vi.stubEnv('DEEPSEEK_API_KEY', 'test');
      vi.stubEnv('AGENT_MAX_DIFF_LINES', undefined);
      const summaryOut = join(cwd, 'summary.json');
      let error: (Error & { exitCode?: number }) | null = null;
      try {
        await runAgentLoop({
          cwd,
          ticket: 'PAT-143',
          title: 'Big change',
          branch: 'agent/PAT-143',
          'summary-out': summaryOut
        });
      } catch (caught) {
        error = caught as Error & { exitCode?: number };
      }
      expect(error?.exitCode).toBe(2);
      expect(error?.message).toMatch(/Diff line cap exceeded: .*cap: 1000/);
      const summary = JSON.parse(readFileSync(summaryOut, 'utf8'));
      expect(summary.result).toBe('escalated');
      expect(summary.escalateReason).toContain('cap: 1000');
      expect(existsSync(join(bin, 'gh-called'))).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
