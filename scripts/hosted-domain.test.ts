import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const deployment = readFileSync(new URL('../docs/plans/deployment.md', import.meta.url), 'utf8');
const oauthStart = deployment.indexOf('### Create the GitHub OAuth apps');
const oauthEnd = deployment.indexOf('\n## Decision log', oauthStart);
const oauthSection = deployment.slice(oauthStart, oauthEnd === -1 ? undefined : oauthEnd);
const misspelling = ['triangles', 'com'].join('.');

describe('hosted public domain', () => {
  it('documents traingles.com (intentional spelling) and not the misspelling', () => {
    expect(deployment).toContain('https://traingles.com');
    expect(deployment).toContain('https://staging.traingles.com');
    expect(deployment).not.toContain(misspelling);
  });

  it('registers only the custom-domain homepage and callback per OAuth app', () => {
    expect(oauthSection).toContain('https://staging.traingles.com/auth/github/callback');
    expect(oauthSection).toContain('https://traingles.com/auth/github/callback');
    expect(oauthSection).toContain('up to 10 callback URLs');
    expect(oauthSection).not.toMatch(/fly\.dev/);
    expect(oauthSection).not.toMatch(/have one authorization callback URL each/i);
  });
});
