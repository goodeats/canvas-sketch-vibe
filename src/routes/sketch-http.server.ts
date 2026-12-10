import { getErrorMessage, getErrorStatus } from '../../server/errors.js';

/** JSON success/error for `/api/sketches` resource routes (PAT-108). */
export async function sketchJsonResponse(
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
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage) },
      { status: getErrorStatus(error, options.errorFallbackStatus ?? 500) }
    );
  }
}

/** 204 (or error JSON) for DELETE handlers. */
export async function sketchEmptyResponse(
  run: () => Promise<void> | void,
  options: { errorFallbackStatus?: number; errorFallbackMessage: string }
): Promise<Response> {
  try {
    await run();
    return new Response(null, { status: 204 });
  } catch (error) {
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage) },
      { status: getErrorStatus(error, options.errorFallbackStatus ?? 500) }
    );
  }
}

/** Binary sketch asset body. */
export async function sketchBinaryResponse(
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
    return Response.json(
      { message: getErrorMessage(error, options.errorFallbackMessage) },
      { status: getErrorStatus(error, options.errorFallbackStatus ?? 404) }
    );
  }
}

export function sketchMethodNotAllowed(allow: string): Response {
  return Response.json({ message: 'Method not allowed' }, { status: 405, headers: { allow } });
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
