import { describe, expect, it } from 'vitest';
import {
  AppError,
  getErrorMessage,
  getErrorStatus,
  NotFoundError,
  ProviderError,
  ValidationError
} from './errors.js';

describe('error classes', () => {
  it('sets name and statusCode on each class', () => {
    expect(new AppError('a', 418)).toMatchObject({ name: 'AppError', statusCode: 418, message: 'a' });
    expect(new NotFoundError('n')).toMatchObject({ name: 'NotFoundError', statusCode: 404 });
    expect(new ValidationError('v')).toMatchObject({ name: 'ValidationError', statusCode: 400 });
    const provider = new ProviderError('p', 502, 'hf');
    expect(provider).toMatchObject({ name: 'ProviderError', statusCode: 502, providerId: 'hf' });
    expect(provider).toBeInstanceOf(AppError);
    expect(provider).toBeInstanceOf(Error);
  });
});

describe('getErrorStatus', () => {
  it('returns the statusCode of an AppError or subclass', () => {
    expect(getErrorStatus(new NotFoundError('n'))).toBe(404);
    expect(getErrorStatus(new ValidationError('v'))).toBe(400);
    expect(getErrorStatus(new AppError('a', 418))).toBe(418);
  });

  it('returns 500 for anything that is not an AppError', () => {
    expect(getErrorStatus(new Error('plain'))).toBe(500);
    expect(getErrorStatus('str')).toBe(500);
    expect(getErrorStatus(undefined)).toBe(500);
  });

  it('uses the given fallback for non-AppError values', () => {
    expect(getErrorStatus(new Error('plain'), 503)).toBe(503);
    expect(getErrorStatus(new NotFoundError('n'), 503)).toBe(404);
  });
});

describe('getErrorMessage', () => {
  it('redacts unexpected errors and preserves public messages', () => {
    expect(getErrorMessage(new Error('plain'), 'fb')).toBe('fb');
    expect(getErrorMessage(new Error('plain'), 'fb', 400)).toBe('plain');
    expect(getErrorMessage(new NotFoundError('nf'), 'fb')).toBe('nf');
  });

  it('returns the fallback for non-Error values', () => {
    expect(getErrorMessage('str', 'fb')).toBe('fb');
    expect(getErrorMessage(undefined, 'fb')).toBe('fb');
    expect(getErrorMessage({ message: 'x' }, 'fb')).toBe('fb');
  });
});
