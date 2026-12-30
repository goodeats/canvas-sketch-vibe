import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

type Head = { ref: string; repo: { full_name: string } | null };

export function deleteMergedHead(repo: string | undefined, head: Head) {
  if (!repo || head.repo?.full_name !== repo || !head.ref || head.ref === 'dev' || head.ref === 'main')
    return;

  const branch = head.ref.split('/').map(encodeURIComponent).join('/');
  const result = spawnSync('gh', ['api', '--method', 'DELETE', `repos/${repo}/git/refs/heads/${branch}`], {
    encoding: 'utf8'
  });
  if (result.status === 0 || /\(HTTP (404|422)\)/.test(result.stderr ?? '')) return;
  console.warn(
    `::warning::Could not delete merged head ${branch}: ${result.error?.message ?? result.stderr}`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  deleteMergedHead(process.env.GH_REPO, JSON.parse(readFileSync(0, 'utf8')).head);
}
