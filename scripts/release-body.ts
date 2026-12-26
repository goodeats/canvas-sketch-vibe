import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { classifyReviewRisk } from './pr-guard.js';

interface ReleaseCommit {
  sha: string;
  message: string;
  paths: string[];
}

const heading = '## Protected paths and owner holds (advisory)';

export function releaseBody(draft: string, commits: ReleaseCommit[]): string {
  const rows: string[] = [];
  for (const { sha, message, paths } of commits) {
    const files = paths.map((path) => ({ path, status: 'M' }));
    const reasons = [];
    if (
      classifyReviewRisk(files).startsWith('protected') ||
      paths.some((path) => /(?:^|[/._-])tokens?(?:[/._-]|$)/i.test(path))
    ) {
      reasons.push('protected path');
    }
    if (/\b(?:no[- ]automerge|hold for owner\b[^\n]*?\breview)\b/i.test(message)) {
      reasons.push('owner hold');
    }
    if (reasons.length) {
      // Squash subjects include the linked PR number, e.g. (#509).
      rows.push(`- ${sha} ${message.split('\n')[0]} — ${reasons.join(', ')}`);
    }
  }
  const summary = draft
    .split(/^## /m)
    .filter((section) => !section.startsWith(`${heading.slice(3)}\n`))
    .join('## ')
    .trim();
  return [summary, heading, rows.join('\n') || 'None detected.'].filter(Boolean).join('\n\n');
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const log = git('log', '--reverse', '--format=%H%x00%B', '-z', 'origin/main..origin/dev').split('\0');
  const commits: ReleaseCommit[] = [];
  for (let i = 0; i + 1 < log.length; i += 2) {
    const sha = log[i];
    // Disabling rename detection includes both the old and new paths.
    const paths = git(
      'diff-tree',
      '--root',
      '--diff-merges=first-parent',
      '--no-renames',
      '--no-commit-id',
      '-r',
      '--name-only',
      '-z',
      sha
    )
      .split('\0')
      .filter(Boolean);
    commits.push({ sha, message: log[i + 1], paths });
  }
  console.log(releaseBody(process.stdin.isTTY ? '' : readFileSync(0, 'utf8'), commits));
}
