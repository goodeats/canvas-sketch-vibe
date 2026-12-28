import { z } from 'zod';
import { safeHttpsFetch } from '../packages/triangle-mcp/src/safe-https-fetch.js';

function validUrl(value: string, metadata = false) {
  if (!/^https?:\/\//.test(value) || /[\s#\\]/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.username || url.password) return false;
  if (metadata) return url.protocol === 'https:' && url.pathname !== '/';
  return url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}
export const registration = z.object({
  client_name: z.string().trim().min(1).max(128).optional(),
  redirect_uris: z
    .array(
      z
        .string()
        .max(2048)
        .refine((value) => validUrl(value))
    )
    .min(1)
    .max(16),
  token_endpoint_auth_method: z.literal('none'),
  grant_types: z
    .array(z.enum(['authorization_code', 'refresh_token']))
    .refine((values) => values.includes('authorization_code'))
    .optional(),
  response_types: z.array(z.literal('code')).min(1).optional(),
  client_secret: z.never().optional()
});
const document = registration.extend({
  client_id: z.string(),
  client_name: z.string().trim().min(1).max(128),
  token_endpoint_auth_method: z.literal('none').default('none')
});

export function metadataResolver() {
  const cache = new Map<string, { expires: number; data: z.infer<typeof document> }>();
  return async (id: string, redirect: string) => {
    if (id.length > 2048 || !validUrl(id, true)) return;
    let entry = cache.get(id);
    if (!entry || entry.expires <= Date.now()) {
      try {
        const signal = AbortSignal.timeout(5000);
        // Bound DNS resolution too, before the fetch helper starts its request timer.
        const deadline = new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        );
        const bytes = await Promise.race([
          deadline,
          safeHttpsFetch(id, {
            maxBytes: 16384,
            timeoutMs: 5000,
            signal,
            label: 'OAuth client metadata'
          })
        ]);
        signal.throwIfAborted();
        const data = document.parse(JSON.parse(bytes.toString()));
        if (data.client_id !== id) return;
        if (cache.size >= 128) cache.delete(cache.keys().next().value ?? '');
        entry = { expires: Date.now() + 300000, data };
        cache.set(id, entry);
      } catch {
        return;
      }
    }
    if (entry.data.redirect_uris.includes(redirect)) return { id, name: entry.data.client_name, redirect };
  };
}
