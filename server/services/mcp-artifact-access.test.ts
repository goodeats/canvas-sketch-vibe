import { describe, expect, it } from 'vitest';
import {
  MCP_ARTIFACT_SIGNED_TTL_SECONDS,
  resolveArtifactSigningSecret,
  signArtifactAccess,
  signedArtifactGifUrl,
  verifyArtifactAccess
} from './mcp-artifact-access.js';

describe('mcp artifact access signing', () => {
  const secret = 'test-session-secret';
  const id = 'gif_c92473d7d6754e5e9d983e3c';

  it('accepts a fresh signature and rejects expiry or a bad sig', () => {
    const now = 1_700_000_000;
    const exp = now + 60;
    const sig = signArtifactAccess(secret, { id, exp });
    expect(verifyArtifactAccess(secret, { id, exp, sig }, now)).toBe(true);
    expect(verifyArtifactAccess(secret, { id, exp, sig }, exp)).toBe(false);
    expect(verifyArtifactAccess(secret, { id, exp, sig: `${sig}x` }, now)).toBe(false);
    expect(verifyArtifactAccess(secret, { id, exp: now - 1, sig }, now)).toBe(false);
  });

  it('builds a signed gif URL with the default TTL', () => {
    const { url, exp } = signedArtifactGifUrl('https://staging.traingles.com', secret, id, 1_700_000_000);
    expect(exp).toBe(1_700_000_000 + MCP_ARTIFACT_SIGNED_TTL_SECONDS);
    expect(url).toMatch(
      /^https:\/\/staging\.traingles\.com\/api\/mcp\/artifacts\/gif_c92473d7d6754e5e9d983e3c\.gif\?exp=\d+&sig=/
    );
  });

  it('prefers SESSION_SECRET then MCP_BEARER_TOKEN', () => {
    expect(resolveArtifactSigningSecret({ SESSION_SECRET: 'a', MCP_BEARER_TOKEN: 'b' })).toBe('a');
    expect(resolveArtifactSigningSecret({ MCP_BEARER_TOKEN: 'b' })).toBe('b');
    expect(resolveArtifactSigningSecret({}, 'from-auth')).toBe('from-auth');
    expect(resolveArtifactSigningSecret({})).toBeUndefined();
  });
});
