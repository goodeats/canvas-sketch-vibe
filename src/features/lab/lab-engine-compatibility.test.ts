import { describe, expect, it } from 'vitest';
import { blankRecipe, editRecipe } from './lab-draft';
import { labEngineConflicts } from './lab-engine-compatibility';

describe('Lab engine picker compatibility', () => {
  it('does not restrict a blank recipe', () => {
    expect(labEngineConflicts(blankRecipe()).size).toBe(0);
  });

  it('marks older pins for legacy color ranges and current layer transforms', () => {
    const colorRange = editRecipe(blankRecipe(), (draft) => {
      draft.layers[0].designs.fill = { basis: 'range', from: '#000000', to: '#ffffff' };
    });
    const colors = labEngineConflicts(colorRange);
    expect(colors.get('1.6.0')).toContain('1.7.0');
    expect(colors.has('1.7.0')).toBe(false);

    const rotate = editRecipe(colorRange, (draft) => {
      draft.layers[0].transform = { rotate: 17 };
    });
    const transformed = labEngineConflicts(rotate);
    expect(transformed.get('2.9.0')).toContain('2.10.0');
    expect(transformed.has('2.10.0')).toBe(false);
  });
});
