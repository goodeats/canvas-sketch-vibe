import { describe, expect, it } from 'vitest';
import { formatCreated, formatRelativeTime, rollTransitionName } from './roll-time';

const NOW = Date.parse('2026-12-19T12:00:00Z');

describe('formatRelativeTime', () => {
  it.each([
    ['2026-12-19T12:00:00Z', 'now'],
    ['2026-12-19T11:59:59Z', '1 second ago'],
    ['2026-12-19T11:59:30Z', '30 seconds ago'],
    ['2026-12-19T12:00:30Z', 'in 30 seconds'],
    ['2026-12-19T11:59:00Z', '1 minute ago'],
    ['2026-12-19T12:05:00Z', 'in 5 minutes'],
    ['2026-12-19T11:00:00Z', '1 hour ago'],
    ['2026-12-19T09:00:00Z', '3 hours ago'],
    ['2026-12-18T12:00:00Z', 'yesterday'],
    ['2026-12-20T12:00:00Z', 'tomorrow'],
    ['2026-12-17T12:00:00Z', '2 days ago'],
    ['2026-12-12T12:00:00Z', 'last week'],
    ['2026-12-26T12:00:00Z', 'next week'],
    ['2026-11-19T12:00:00Z', 'last month'],
    ['2025-12-19T12:00:00Z', 'last year'],
    ['2024-12-19T12:00:00Z', '2 years ago'],
    ['not-a-date', 'not-a-date']
  ])('formatRelativeTime(%s, NOW) = %s', (iso, expected) => {
    expect(formatRelativeTime(iso, NOW)).toBe(expected);
  });
});

describe('formatCreated', () => {
  it('formats created date correctly', () => {
    expect(formatCreated('2026-12-19T15:04:00Z')).toMatch(/^Dec 19, 2026, 3:04\sPM$/);
    expect(formatCreated('2026-07-04T23:59:00Z')).toMatch(/^Jul 4, 2026, 11:59\sPM$/);
    expect(formatCreated('garbage')).toBe('garbage');
  });
});

describe('rollTransitionName', () => {
  it('generates transition names correctly', () => {
    expect(rollTransitionName('abc-123_X')).toBe('roll-abc-123_X');
    expect(rollTransitionName('a b/c!d')).toBe('roll-abcd');
    expect(rollTransitionName('')).toBe('roll-item');
    expect(rollTransitionName('!!!')).toBe('roll-item');
  });
});

it('shows the local wall clock for rolls', () => {
  const instant = new Date(2026, 11, 19, 15, 4).toISOString();
  expect(formatCreated(instant, 'local')).toMatch(/^Dec 19, 2026, 3:04\sPM$/);
});
