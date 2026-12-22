import { expect, it } from 'vitest';
import { batchPage, batchTriage, rollTriage, thumbnailWidth } from './batches.js';

it('bounds thumbnail keys and batch sizes', () => {
  expect(thumbnailWidth.parse(['240'])).toBe(240);
  for (const w of [['0320'], ['240', '320'], ['321']])
    expect(thumbnailWidth.safeParse(w).success).toBe(false);
  expect(batchPage.parse({ limit: '500' }).limit).toBe(500);
  expect(batchPage.safeParse({ limit: '501' }).success).toBe(false);
  expect(
    batchTriage.safeParse({ action: 'set', rollIds: Array(501).fill('id'), status: 'kept' }).success
  ).toBe(false);
  expect(rollTriage.parse({ status: null }).status).toBeNull();
  expect(rollTriage.safeParse({}).success).toBe(false);
});
