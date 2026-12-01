import type { SavedDesignHttpResult } from '@shared/saved-designs';

export function savedDesignHttpResponse(result: SavedDesignHttpResult): Response {
  if (result.kind === 'empty') {
    return new Response(null, { status: result.status });
  }
  return Response.json(result.body, {
    status: result.status,
    headers: result.allow ? { allow: result.allow } : undefined
  });
}
