import type { RollHttpResult } from '@shared/rolls/feed';

export function rollHttpResponse(result: RollHttpResult): Response {
  if (result.kind === 'file') {
    const body = typeof result.body === 'string' ? result.body : Uint8Array.from(result.body);
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': result.contentType,
        'content-disposition': `inline; filename="${result.filename.replaceAll('"', '')}"`,
        'cache-control': 'private, max-age=300'
      }
    });
  }
  return Response.json(result.body, {
    status: result.status,
    headers: result.allow ? { allow: result.allow } : undefined
  });
}
