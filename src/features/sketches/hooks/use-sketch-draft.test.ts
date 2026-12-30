import { expect, it } from 'vitest';
import { createEmptyDraft } from '../model/sketch-draft';
import { reconcileSave } from './use-sketch-draft';

it('adopts server normalization without replacing edits made after submit', () => {
  const submitted = { ...createEmptyDraft(), name: ' Sketch ' };
  const saved = { ...submitted, name: 'Sketch' };
  const current = { ...submitted, description: 'Edited while saving' };
  expect(reconcileSave(saved, submitted, current)).toEqual({ ...saved, description: 'Edited while saving' });
  expect(reconcileSave(saved, submitted, submitted)).toEqual(saved);
});
