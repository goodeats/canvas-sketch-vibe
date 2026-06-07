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

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
