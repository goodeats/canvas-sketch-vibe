import { data } from 'react-router';
import { getErrorMessage, getErrorStatus } from '../../server/errors.js';

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

export function actionFailure(error: unknown, fallback: string) {
  const message = getErrorMessage(error, fallback);
  const status = getErrorStatus(error);
  return data({ ok: false, message } satisfies ActionResult, { status });
}

export function notFound(message: string): never {
  throw data({ message }, { status: 404 });
}
