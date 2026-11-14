import type { RollFeedItem, RollFeedPage } from '@shared/rolls/feed';

export const thumbnail =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const fieldRoll: RollFeedItem = {
  id: 'roll-field',
  recipe: 'field-notes',
  revision: 2,
  seed: 'epsilon-seed',
  engineVersion: '1.5.0',
  itemCount: 1,
  starred: false,
  pngWidth: 120,
  canvasWidth: 120,
  canvasHeight: 80,
  createdAt: '2026-11-05T00:00:00.000Z',
  parentRollId: null
};

export const nightRoll: RollFeedItem = {
  ...fieldRoll,
  id: 'roll-night',
  recipe: 'night-grid',
  seed: 'delta-seed',
  engineVersion: '9.9.9',
  starred: true,
  pngWidth: 64,
  canvasWidth: 64,
  canvasHeight: 64,
  createdAt: '2026-11-04T00:00:00.000Z'
};

export const wideRoll: RollFeedItem = {
  ...fieldRoll,
  id: 'roll-wide',
  seed: 'wide-seed',
  canvasWidth: 192,
  canvasHeight: 108,
  pngWidth: 192,
  createdAt: '2026-11-06T00:00:00.000Z'
};

export const tallRoll: RollFeedItem = {
  ...fieldRoll,
  id: 'roll-tall',
  recipe: 'portrait',
  seed: 'tall-seed',
  canvasWidth: 80,
  canvasHeight: 140,
  pngWidth: 80,
  createdAt: '2026-11-03T00:00:00.000Z'
};

export function feedPage(overrides: Partial<RollFeedPage> = {}): RollFeedPage {
  return {
    rolls: [fieldRoll, nightRoll],
    nextCursor: null,
    filters: { view: 'recent', recipe: '', engine: '', q: '', cursor: '', prev: '', limit: null },
    recipes: [
      { id: 'recipe-field', name: 'field-notes', revision: 2, updatedAt: '2026-11-05T00:00:00.000Z' },
      { id: 'recipe-night', name: 'night-grid', revision: 1, updatedAt: '2026-11-04T00:00:00.000Z' }
    ],
    engines: ['1.5.0', '9.9.9'],
    refreshedAt: '2026-11-10T20:00:00.000Z',
    error: null,
    ...overrides
  };
}
