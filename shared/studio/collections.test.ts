import { describe, expect, it } from 'vitest';
import {
  COLLECTION_KEYWORDS_MAX,
  COLLECTION_TAGS_MAX,
  CollectionInputError,
  collectionArtworkCount,
  collectionListText,
  parseCollectionId,
  parseCollectionInput,
  parseCollectionList,
  parseCollectionRollId
} from './collections.js';

describe('parseCollectionInput', () => {
  it('trims the name and turns comma or newline text into lists', () => {
    expect(
      parseCollectionInput({
        name: '  Nursery palette  ',
        description: '  Soft prints for a nursery.  ',
        tags: 'nursery, botanical\nEarth tones, nursery',
        keywords: 'neutral printable, woodland animal print\nnursery wall art'
      })
    ).toEqual({
      name: 'Nursery palette',
      description: 'Soft prints for a nursery.',
      tags: ['nursery', 'botanical', 'Earth tones'],
      keywords: ['neutral printable', 'woodland animal print', 'nursery wall art']
    });
  });

  it('treats blank tags and keywords as valid empty lists', () => {
    expect(parseCollectionInput({ name: 'Quiet set', tags: '', keywords: '' })).toEqual({
      name: 'Quiet set',
      description: '',
      tags: [],
      keywords: []
    });
    expect(parseCollectionInput({ name: 'Quiet set' }).tags).toEqual([]);
  });

  it('requires a name', () => {
    expect(() => parseCollectionInput({ name: '   ' })).toThrow(CollectionInputError);
    expect(() => parseCollectionInput({})).toThrow(/Name is required/);
  });

  it('caps list counts and item lengths with a clear message', () => {
    const tooManyTags = Array.from({ length: COLLECTION_TAGS_MAX + 1 }, (_, index) => `tag ${index}`).join(
      ', '
    );
    expect(() =>
      parseCollectionList(tooManyTags, {
        label: 'Tags',
        maxItems: COLLECTION_TAGS_MAX,
        maxLength: 40
      })
    ).toThrow(/or fewer/);
    expect(() => parseCollectionList('x'.repeat(41), { label: 'Tags', maxItems: 1, maxLength: 40 })).toThrow(
      /40 characters or fewer/
    );
    expect(() =>
      parseCollectionList('x'.repeat(COLLECTION_KEYWORDS_MAX + 1), {
        label: 'Keywords',
        maxItems: 30,
        maxLength: COLLECTION_KEYWORDS_MAX
      })
    ).toThrow();
  });
});

describe('collection helpers', () => {
  it('requires collection and roll ids', () => {
    expect(parseCollectionId(' c1 ')).toBe('c1');
    expect(() => parseCollectionId('')).toThrow(/Choose a collection/);
    expect(parseCollectionRollId(' r1 ')).toBe('r1');
    expect(() => parseCollectionRollId(undefined)).toThrow(/Choose an artwork/);
  });

  it('formats stored lists and counts for the UI', () => {
    expect(collectionListText(['nursery', 'botanical'])).toBe('nursery, botanical');
    expect(collectionArtworkCount(0)).toBe('0 artworks');
    expect(collectionArtworkCount(1)).toBe('1 artwork');
    expect(collectionArtworkCount(3)).toBe('3 artworks');
  });
});
