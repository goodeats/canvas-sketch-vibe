import { getErrorMessage, getErrorStatus } from '../../server/errors.js';

/** JSON success/error for `/api/generation` resource routes (PAT-108). */
export async function generationJsonResponse(
  run: () => Promise<unknown> | unknown,
  options: {
    okStatus?: number;
    errorFallbackStatus?: number;
    errorFallbackMessage: string;
  }
): Promise<Response> {
  try {
    const body = await run();
    return Response.json(body, { status: options.okStatus ?? 200 });
  } catch (error) {
    const status = getErrorStatus(error, options.errorFallbackStatus ?? 500);
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage, status) },
      { status }
    );
  }
}

/** 204 (or error JSON) for DELETE handlers. */
export async function generationEmptyResponse(
  run: () => Promise<void> | void,
  options: { errorFallbackStatus?: number; errorFallbackMessage: string }
): Promise<Response> {
  try {
    await run();
    return new Response(null, { status: 204 });
  } catch (error) {
    const status = getErrorStatus(error, options.errorFallbackStatus ?? 500);
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage, status) },
      { status }
    );
  }
}

/** Binary asset body (prompt library image bytes). */
export async function generationBinaryResponse(
  run: () => Promise<{ buffer: Buffer; mimeType: string }>,
  options: { errorFallbackStatus?: number; errorFallbackMessage: string }
): Promise<Response> {
  try {
    const { buffer, mimeType } = await run();
    return new Response(Uint8Array.from(buffer), {
      status: 200,
      headers: { 'content-type': mimeType }
    });
  } catch (error) {
    const status = getErrorStatus(error, options.errorFallbackStatus ?? 404);
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage, status) },
      { status }
    );
  }
}

export function generationMethodNotAllowed(allow: string): Response {
  return Response.json({ message: 'Method not allowed' }, { status: 405, headers: { allow } });
}
