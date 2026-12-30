export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
    this.name = 'ValidationError';
  }
}

export class ProviderError extends AppError {
  constructor(
    message: string,
    statusCode: number,
    public readonly providerId?: string
  ) {
    super(message, statusCode);
    this.name = 'ProviderError';
  }
}

export function getErrorStatus(error: unknown, fallback = 500): number {
  return error instanceof AppError ? error.statusCode : fallback;
}

export function getErrorMessage(error: unknown, fallback: string, status = 500): string {
  if (status < 500 && error instanceof Error) return error.message;
  if (error instanceof AppError) return error.message;
  // Keep the call site, excluding messages, request data and arbitrary stack text.
  const site =
    error instanceof Error
      ? error.stack?.match(/\n +at [^\n]*?([\w-]+\.[jt]s:\d+:\d+)\)?(?:\n|$)/)?.[1]
      : undefined;
  console.error('Unexpected server error', fallback, site);
  return fallback;
}
