import { contentDispositionHeader, type RollHttpResult } from '@shared/rolls/feed';

export function rollHttpResponse(result: RollHttpResult): Response {
  if (result.kind === 'file') {
    const body = typeof result.body === 'string' ? result.body : Uint8Array.from(result.body);
    const disposition = result.disposition ?? 'inline';
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': result.contentType,
        'content-disposition': contentDispositionHeader(disposition, result.filename),
        'cache-control': 'private, max-age=300'
      }
    });
  }
  return Response.json(result.body, {
    status: result.status,
    headers: result.allow ? { allow: result.allow } : undefined
  });
}
