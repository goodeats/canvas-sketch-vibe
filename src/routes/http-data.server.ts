import { data } from 'react-router';
import { AppError } from '../../server/errors.js';

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

export function actionFailure(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  const status = error instanceof AppError ? error.statusCode : 500;
  return data({ ok: false, message } satisfies ActionResult, { status });
}

export function notFound(message: string): never {
  throw data({ message }, { status: 404 });
}
