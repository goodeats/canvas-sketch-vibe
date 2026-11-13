import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  parseExportWidth,
  parseRollFilters,
  RollFeedInputError,
  rollDownloadName,
  rollFeedHref,
  rollsReturnPath
} from './feed.js';

describe('rolls feed query', () => {
  it('normalizes an unknown view to recent and keeps the other filters', () => {
    const filters = parseRollFilters(
      new URL(
        'https://traingles.com/rolls?view=nope&recipe=field&engine=1.5.0&q=alpha&cursor=abc&prev=def&limit=2'
      )
    );
    assert.equal(filters.view, 'recent');
    assert.equal(filters.recipe, 'field');
    assert.equal(filters.engine, '1.5.0');
    assert.equal(filters.q, 'alpha');
    assert.equal(filters.cursor, 'abc');
    assert.equal(filters.prev, 'def');
    assert.equal(filters.limit, 2);
  });

  it('treats view=starred as the starred channel and drops an out-of-range limit', () => {
    const filters = parseRollFilters(new URL('https://staging.traingles.com/rolls?view=starred&limit=999'));
    assert.equal(filters.view, 'starred');
    assert.equal(filters.limit, null);
  });

  it('builds a feed href and omits the default view', () => {
    assert.equal(rollFeedHref({ view: 'recent', recipe: 'field' }), '/rolls?recipe=field');
    assert.equal(rollFeedHref({ view: 'starred', q: 'a b', limit: 2 }), '/rolls?view=starred&q=a+b&limit=2');
  });

  it('only accepts a rolls path as a return target', () => {
    assert.equal(rollsReturnPath('/rolls?view=starred'), '/rolls?view=starred');
    assert.equal(rollsReturnPath('https://traingles.com/rolls'), '/rolls');
    assert.equal(rollsReturnPath('//traingles.com'), '/rolls');
    assert.equal(rollsReturnPath('/sketches/example'), '/rolls');
  });

  it('bounds export width and treats a blank width as the stored original', () => {
    assert.equal(parseExportWidth(null), undefined);
    assert.equal(parseExportWidth('  '), undefined);
    assert.equal(parseExportWidth('512'), 512);
    assert.throws(() => parseExportWidth('32'), RollFeedInputError);
    assert.throws(() => parseExportWidth('4097'), RollFeedInputError);
    assert.throws(() => parseExportWidth('nope'), RollFeedInputError);
  });

  it('builds a safe download name', () => {
    assert.equal(rollDownloadName('field notes', 'seed/1', 'png'), 'field-notes-seed-1.png');
  });
});
