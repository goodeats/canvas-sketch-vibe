import { expect, it } from 'vitest';
import { releaseBody } from './release-body.js';

it('lists protected commits with their PR and omits routine changes', () => {
  const body = releaseBody('Highlights', [
    { sha: 'abc1234', message: 'Owner access (#509)', paths: ['server/auth-gate.test.ts'] },
    { sha: 'def5678', message: 'Rotate (#510)', paths: ['server/mcp-token.ts'] },
    { sha: 'fed4321', message: 'Copy (#511)', paths: ['docs/help.md'] }
  ]);
  expect(body).toContain('abc1234 Owner access (#509) — protected path');
  expect(body).toContain('Rotate (#510) — protected path');
  expect(body).not.toContain('#511');
  expect(releaseBody(body, [])).toBe(releaseBody('Highlights', []));
});
it.each(['no-automerge', 'No automerge', 'hold for owner security review'])(
  'detects %s in the body',
  (marker) => {
    const body = releaseBody('', [
      { sha: 'abc1234', message: `Update (#12)\n\n${marker}`, paths: ['docs/help.md'] }
    ]);
    expect(body).toContain('Update (#12) — owner hold');
  }
);
