import { describe, expect, it } from 'vitest';
import { parseRecipe, RecipeError } from '../src/index.js';
import { rgbaPngDataUri } from './png-uri.js';

const validUri = rgbaPngDataUri(1, 1, [[255, 255, 255, 255]]);
const uriPath = ['layers', 0, 'designs', 'image', 'source', 'uri'];

function recipeWithUri(uri: string) {
  return {
    schemaVersion: 1,
    canvas: { width: 20, height: 20, background: '#000000' },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 4, max: 4, format: 'pixel' },
          palette: ['#ffffff'],
          fill: { basis: 'pixel' },
          image: { source: { type: 'data-uri', uri } }
        }
      }
    ]
  };
}

function issuesFor(uri: string) {
  try {
    parseRecipe(recipeWithUri(uri));
  } catch (error) {
    expect(error).toBeInstanceOf(RecipeError);
    return (error as RecipeError).issues;
  }
  throw new Error('expected parseRecipe to reject');
}

describe('PNG data URI validation (PAT-119)', () => {
  it('reports only the prefix issue for a JPEG data URI', () => {
    const issues = issuesFor('data:image/jpeg;base64,AAAA');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(uriPath);
    expect(issues[0]?.message).toMatch(/expected a PNG data URI/);
    expect(issues[0]?.message).toMatch(/convert JPEG or WebP to PNG/);
  });

  it('reports only the base64 issue for a PNG prefix with invalid base64', () => {
    const issues = issuesFor('data:image/png;base64,not base64!');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(uriPath);
    expect(issues[0]?.message).toBe('PNG data URI must be standard base64');
  });

  it('accepts a valid PNG data URI', () => {
    expect(() => parseRecipe(recipeWithUri(validUri))).not.toThrow();
  });
});
