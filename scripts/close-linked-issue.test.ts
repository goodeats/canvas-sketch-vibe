import { describe, expect, it, vi } from 'vitest';
import {
  AGENT_LABELS_TO_REMOVE,
  agentLabelsPresent,
  closedByComment,
  closeIssueAsCompleted,
  closeLinkedIssuesForMergedPr,
  type IssueLike,
  isCloseableIssue,
  MERGED_RETRY_DELAYS_MS,
  matchOpenIssuesByPatTicket,
  parseLinkedIssueNumbers,
  parsePatTickets,
  resolveIssuesToClose,
  waitForPullRequestMerged
} from './close-linked-issue.js';

describe('parseLinkedIssueNumbers', () => {
  it('reads Closes / Fixes / Resolves #N and Source issue: #N', () => {
    const body = `
Fixes PAT-150
Closes #84
Source issue: #84
This also Resolves #90 and fixed #91.
close #92
`;
    expect(parseLinkedIssueNumbers(body)).toEqual([84, 90, 91, 92]);
  });

  it('reads optional colon and markdown-linked #N forms GitHub also accepts', () => {
    expect(parseLinkedIssueNumbers('Fixes: #84\nCloses [#85](https://github.com/o/r/issues/85)')).toEqual([
      84, 85
    ]);
    expect(parseLinkedIssueNumbers('Resolves: [#86](https://example.com)')).toEqual([86]);
  });

  it('does not treat Fixes PAT-123 as a GitHub issue number', () => {
    expect(parseLinkedIssueNumbers('Fixes PAT-123\nSee PAT-99')).toEqual([]);
  });

  it('dedupes and ignores empty input', () => {
    expect(parseLinkedIssueNumbers('Closes #7\nCloses #7\nSource issue: #7')).toEqual([7]);
    expect(parseLinkedIssueNumbers('')).toEqual([]);
    expect(parseLinkedIssueNumbers(null)).toEqual([]);
  });

  it('ignores non-positive numbers', () => {
    expect(parseLinkedIssueNumbers('Closes #0\nFixes #-3')).toEqual([]);
  });
});

describe('parsePatTickets', () => {
  it('collects tickets from body, title, and agent/ branch', () => {
    expect(
      parsePatTickets('Fixes PAT-150 and mentions pat-151', 'PAT-152: something', 'agent/PAT-153')
    ).toEqual(['PAT-150', 'PAT-151', 'PAT-152', 'PAT-153']);
  });

  it('dedupes case-insensitively', () => {
    expect(parsePatTickets('PAT-10', 'pat-10', 'agent/PAT-10')).toEqual(['PAT-10']);
  });
});

describe('matchOpenIssuesByPatTicket', () => {
  const issues: IssueLike[] = [
    { number: 10, title: 'PAT-150: Advertise closed-world MCP tools', state: 'open' },
    { number: 11, title: 'PAT-150: duplicate title should also match', state: 'open' },
    { number: 12, title: 'Unrelated', state: 'open' },
    { number: 13, title: 'PAT-999: already done', state: 'closed' },
    {
      number: 14,
      title: 'PAT-200: this is a PR',
      state: 'open',
      pull_request: { url: 'https://api.github.com/repos/o/r/pulls/14' }
    },
    { number: 15, title: 'pat-160: lowercase prefix still matches', state: 'open' }
  ];

  it('matches open non-PR issues whose title starts with PAT-XXX:', () => {
    expect(matchOpenIssuesByPatTicket(['PAT-150', 'PAT-160'], issues)).toEqual([10, 11, 15]);
  });

  it('returns nothing when tickets are empty or no titles match', () => {
    expect(matchOpenIssuesByPatTicket([], issues)).toEqual([]);
    expect(matchOpenIssuesByPatTicket(['PAT-404'], issues)).toEqual([]);
  });

  it('skips closed issues and pull requests', () => {
    expect(matchOpenIssuesByPatTicket(['PAT-999', 'PAT-200'], issues)).toEqual([]);
  });
});

describe('isCloseableIssue', () => {
  it('requires an open non-PR issue', () => {
    expect(isCloseableIssue({ number: 1, title: 'x', state: 'open' })).toBe(true);
    expect(isCloseableIssue({ number: 1, title: 'x', state: 'closed' })).toBe(false);
    expect(isCloseableIssue({ number: 1, title: 'x', state: 'open', pull_request: {} })).toBe(false);
    expect(isCloseableIssue(null)).toBe(false);
  });
});

describe('resolveIssuesToClose', () => {
  const openIssues: IssueLike[] = [
    { number: 84, title: 'PAT-150: tools', state: 'open' },
    { number: 99, title: 'PAT-200: other', state: 'open' }
  ];

  it('returns nothing when the PR was not merged', () => {
    expect(
      resolveIssuesToClose({
        merged: false,
        prBody: 'Closes #84\nFixes PAT-150',
        prTitle: 'PAT-150: tools',
        prBranch: 'agent/PAT-150',
        openIssues
      })
    ).toEqual([]);
  });

  it('unions keyword refs with PAT title matches', () => {
    expect(
      resolveIssuesToClose({
        merged: true,
        prBody: 'Source issue: #84\nFixes PAT-200',
        prTitle: 'something',
        prBranch: 'cursor/foo',
        openIssues
      })
    ).toEqual([84, 99]);
  });

  it('falls back to branch ticket when body has no Closes line', () => {
    expect(
      resolveIssuesToClose({
        merged: true,
        prBody: 'No closing keyword.',
        prTitle: 'Advertise tools',
        prBranch: 'agent/PAT-150',
        openIssues
      })
    ).toEqual([84]);
  });

  it('dedupes when keyword and PAT point at the same issue', () => {
    expect(
      resolveIssuesToClose({
        merged: true,
        prBody: 'Closes #84\nFixes PAT-150',
        prTitle: 'PAT-150: tools',
        prBranch: 'agent/PAT-150',
        openIssues
      })
    ).toEqual([84]);
  });
});

describe('agentLabelsPresent', () => {
  it('returns only the agent lane labels that exist on the issue', () => {
    expect(
      agentLabelsPresent({
        number: 1,
        title: 'x',
        labels: [{ name: 'agent-build' }, { name: 'bug' }, 'from-local', { name: 'agent-local' }]
      })
    ).toEqual([...AGENT_LABELS_TO_REMOVE]);
    expect(agentLabelsPresent({ number: 1, title: 'x', labels: [{ name: 'bug' }] })).toEqual([]);
  });
});

describe('closedByComment', () => {
  it('names the merging PR and the default branch', () => {
    expect(closedByComment(121)).toBe('Closed by #121 (merged to `dev`).');
  });
});

describe('closeIssueAsCompleted', () => {
  it('closes, comments, and deletes agent labels', async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const api = vi.fn(async (path: string, init?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: init?.method, body: init?.body });
      if (path === '/issues/84' && (init?.method == null || init.method === 'GET')) {
        return {
          number: 84,
          title: 'PAT-150: tools',
          state: 'open',
          labels: [{ name: 'agent-build' }, { name: 'bug' }]
        };
      }
      return null;
    });

    await expect(closeIssueAsCompleted(api, 84, 121)).resolves.toBe(true);
    expect(calls).toEqual([
      { path: '/issues/84', method: undefined, body: undefined },
      {
        path: '/issues/84',
        method: 'PATCH',
        body: { state: 'closed', state_reason: 'completed' }
      },
      {
        path: '/issues/84/comments',
        method: 'POST',
        body: { body: 'Closed by #121 (merged to `dev`).' }
      },
      { path: '/issues/84/labels/agent-build', method: 'DELETE', body: undefined }
    ]);
  });

  it('skips already-closed issues and pull requests', async () => {
    const api = vi.fn(async () => ({
      number: 10,
      title: 'x',
      state: 'closed'
    }));
    await expect(closeIssueAsCompleted(api, 10, 1)).resolves.toBe(false);
    expect(api).toHaveBeenCalledTimes(1);
  });
});

describe('waitForPullRequestMerged', () => {
  it('retries until merged=true then returns the PR payload', async () => {
    const sleeps: number[] = [];
    const api = vi
      .fn()
      .mockResolvedValueOnce({ merged: false, body: 'Closes #1' })
      .mockResolvedValueOnce({ merged: true, body: 'Closes #84', title: 'x', head: { ref: 'b' } });

    await expect(
      waitForPullRequestMerged(api, 12, [0, 10], async (ms) => {
        sleeps.push(ms);
      })
    ).resolves.toEqual({
      merged: true,
      attempts: 2,
      pr: { merged: true, body: 'Closes #84', title: 'x', head: { ref: 'b' } }
    });
    expect(api).toHaveBeenCalledTimes(2);
    expect(sleeps).toEqual([10]);
  });

  it('exhausts delays when merged stays false', async () => {
    const api = vi.fn(async () => ({ merged: false }));
    await expect(waitForPullRequestMerged(api, 1, [0, 0], async () => {})).resolves.toEqual({
      merged: false,
      attempts: 2,
      pr: { merged: false }
    });
    expect(MERGED_RETRY_DELAYS_MS.length).toBeGreaterThanOrEqual(2);
  });
});

describe('closeLinkedIssuesForMergedPr', () => {
  it('does nothing when merged is false', async () => {
    const api = vi.fn();
    const lines: string[] = [];
    await expect(
      closeLinkedIssuesForMergedPr({
        repo: 'goodeats/canvas-sketch-vibe',
        token: 't',
        prNumber: 1,
        merged: false,
        api,
        log: (line) => lines.push(line)
      })
    ).resolves.toEqual({ closed: [], skipped: [] });
    expect(api).not.toHaveBeenCalled();
    expect(lines.some((line) => line.includes('was not merged'))).toBe(true);
  });

  it('warns after retries when the fetched PR keeps reporting merged=false', async () => {
    const api = vi.fn(async () => ({
      body: 'Closes #84',
      title: 'x',
      head: { ref: 'agent/PAT-150' },
      merged: false
    }));
    const lines: string[] = [];
    await expect(
      closeLinkedIssuesForMergedPr({
        repo: 'goodeats/canvas-sketch-vibe',
        token: 't',
        prNumber: 12,
        merged: true,
        api,
        mergedRetryDelaysMs: [0, 0],
        sleep: async () => {},
        log: (line) => lines.push(line)
      })
    ).resolves.toEqual({ closed: [], skipped: [] });
    expect(api).toHaveBeenCalledTimes(2);
    expect(lines.some((line) => line.includes('merged=false after 2 attempt'))).toBe(true);
  });

  it('recovers when merged flips true on a later attempt', async () => {
    let pulls = 0;
    const api = vi.fn(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (path.startsWith('/pulls/')) {
        pulls += 1;
        return {
          body: 'Closes #84',
          title: 'tools',
          head: { ref: 'cursor/foo' },
          merged: pulls >= 2
        };
      }
      if (path.startsWith('/issues?')) {
        return [{ number: 84, title: 'PAT-150: tools', state: 'open' }];
      }
      if (path === '/issues/84') {
        if (!init?.method || init.method === 'GET') {
          return { number: 84, title: 'PAT-150: tools', state: 'open', labels: [] };
        }
        return null;
      }
      if (path.includes('/comments') || path.includes('/labels/')) return null;
      throw new Error(`unexpected ${path}`);
    });
    const lines: string[] = [];
    const result = await closeLinkedIssuesForMergedPr({
      repo: 'goodeats/canvas-sketch-vibe',
      token: 't',
      prNumber: 200,
      merged: true,
      api,
      mergedRetryDelaysMs: [0, 0],
      sleep: async () => {},
      log: (line) => lines.push(line)
    });
    expect(result).toEqual({ closed: [84], skipped: [] });
    expect(lines.some((line) => line.includes('merged=true on attempt 2'))).toBe(true);
    expect(lines.some((line) => line.includes('closed #84'))).toBe(true);
  });

  it('closes keyword and PAT matches from a merged PR', async () => {
    const closedBodies: unknown[] = [];
    const api = vi.fn(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (path.startsWith('/pulls/')) {
        return {
          body: 'Source issue: #84\nFixes PAT-200',
          title: 'tools',
          head: { ref: 'cursor/foo' },
          merged: true
        };
      }
      if (path.startsWith('/issues?')) {
        return [
          { number: 84, title: 'PAT-150: tools', state: 'open' },
          { number: 99, title: 'PAT-200: other', state: 'open' },
          {
            number: 100,
            title: 'PR disguised as issue',
            state: 'open',
            pull_request: { url: 'x' }
          }
        ];
      }
      if (path === '/issues/84' || path === '/issues/99') {
        if (!init?.method || init.method === 'GET') {
          return {
            number: Number(path.split('/').pop()),
            title: path.endsWith('84') ? 'PAT-150: tools' : 'PAT-200: other',
            state: 'open',
            labels: path.endsWith('84') ? [{ name: 'from-local' }] : []
          };
        }
        closedBodies.push(init.body);
        return null;
      }
      if (path.includes('/comments') || path.includes('/labels/')) return null;
      throw new Error(`unexpected ${path}`);
    });

    const result = await closeLinkedIssuesForMergedPr({
      repo: 'goodeats/canvas-sketch-vibe',
      token: 't',
      prNumber: 200,
      merged: true,
      api,
      log: () => {}
    });
    expect(result).toEqual({ closed: [84, 99], skipped: [] });
    expect(closedBodies).toEqual([
      { state: 'closed', state_reason: 'completed' },
      { state: 'closed', state_reason: 'completed' }
    ]);
    expect(api).toHaveBeenCalledWith('/issues/84/labels/from-local', { method: 'DELETE' });
  });
});
