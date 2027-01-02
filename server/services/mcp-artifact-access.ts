import { createHmac, timingSafeEqual } from 'node:crypto';

/** Private MCP GIF artifacts stay fetchable without a session for this long. */
export const MCP_ARTIFACT_SIGNED_TTL_SECONDS = 24 * 60 * 60;

export type ArtifactSignInput = {
  id: string;
  /** Unix seconds expiry. */
  exp: number;
};

/**
 * Prefer SESSION_SECRET (already required on hosted apps). Fall back to the
 * operator bearer so local MCP tests without GitHub auth can still sign URLs.
 * Never invent a new Fly secret.
 */
export function resolveArtifactSigningSecret(
  env: NodeJS.ProcessEnv = process.env,
  sessionSecret?: string
): string | undefined {
  const session = sessionSecret?.trim() || env.SESSION_SECRET?.trim();
  if (session) return session;
  const bearer = env.MCP_BEARER_TOKEN?.trim();
  return bearer || undefined;
}

function signingPayload(id: string, exp: number): string {
  return `${id}.${exp}`;
}

export function signArtifactAccess(secret: string, input: ArtifactSignInput): string {
  return createHmac('sha256', secret).update(signingPayload(input.id, input.exp)).digest('base64url');
}

export function verifyArtifactAccess(
  secret: string,
  input: ArtifactSignInput & { sig: string },
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!/^gif_[a-f0-9]+$/.test(input.id)) return false;
  if (!Number.isInteger(input.exp) || input.exp <= nowSeconds) return false;
  // Reject absurdly long-lived tokens (clock skew + one TTL).
  if (input.exp > nowSeconds + MCP_ARTIFACT_SIGNED_TTL_SECONDS + 60) return false;
  if (typeof input.sig !== 'string' || input.sig.length === 0) return false;
  const expected = signArtifactAccess(secret, { id: input.id, exp: input.exp });
  const left = Buffer.from(expected);
  const right = Buffer.from(input.sig);
  if (left.byteLength !== right.byteLength) return false;
  return timingSafeEqual(left, right);
}

/** Build `/api/mcp/artifacts/:id.gif?exp=&sig=` against a public origin. */
export function signedArtifactGifUrl(
  publicBaseUrl: string,
  secret: string,
  id: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  ttlSeconds = MCP_ARTIFACT_SIGNED_TTL_SECONDS
): { url: string; exp: number } {
  const exp = nowSeconds + ttlSeconds;
  const sig = signArtifactAccess(secret, { id, exp });
  const url = `${publicBaseUrl}/api/mcp/artifacts/${encodeURIComponent(id)}.gif?exp=${exp}&sig=${encodeURIComponent(sig)}`;
  return { url, exp };
}
