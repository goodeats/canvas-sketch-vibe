import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  isStarredFeedHref,
  parseExportWidth,
  parseRollFilters,
  RollFeedInputError,
  rollDownloadName,
  rollFeedHref,
  rollsReturnPath,
  starredFeedRedirect
} from './feed.js';

describe('rolls feed query', () => {
  it('ignores the old view param and keeps the other filters', () => {
    const filters = parseRollFilters(
      new URL(
        'https://traingles.com/rolls?view=nope&recipe=field&engine=1.5.0&q=alpha&cursor=abc&prev=def&limit=2'
      )
    );
    assert.equal(filters.starred, false);
    assert.equal(filters.recipe, 'field');
    assert.equal(filters.engine, '1.5.0');
    assert.equal(filters.q, 'alpha');
    assert.equal(filters.cursor, 'abc');
    assert.equal(filters.prev, 'def');
    assert.equal(filters.limit, 2);
  });

  it('reads the starred channel from the path and drops an out-of-range limit', () => {
    const filters = parseRollFilters(
      new URL('https://staging.traingles.com/rolls/starred?view=recent&limit=999')
    );
    assert.equal(filters.starred, true);
    assert.equal(filters.limit, null);
  });

  it('builds a feed href on the matching route and omits the channel param', () => {
    assert.equal(rollFeedHref({ starred: false, recipe: 'field' }), '/rolls?recipe=field');
    assert.equal(rollFeedHref({ starred: true, q: 'a b', limit: 2 }), '/rolls/starred?q=a+b&limit=2');
  });

  it('recognizes the starred route in a back link', () => {
    assert.equal(isStarredFeedHref('/rolls/starred?q=alpha'), true);
    assert.equal(isStarredFeedHref('/rolls?q=alpha'), false);
    assert.equal(isStarredFeedHref('/rolls/starredness'), false);
  });

  it('redirects the old view=starred URL and preserves the other params', () => {
    assert.equal(
      starredFeedRedirect(new URL('https://traingles.com/rolls?view=starred&engine=1.5.0&q=a+b')),
      '/rolls/starred?engine=1.5.0&q=a+b'
    );
    assert.equal(starredFeedRedirect(new URL('https://traingles.com/rolls?view=starred')), '/rolls/starred');
    assert.equal(starredFeedRedirect(new URL('https://traingles.com/rolls?view=nope')), null);
    assert.equal(starredFeedRedirect(new URL('https://traingles.com/rolls?recipe=field')), null);
  });

  it('only accepts a rolls path as a return target', () => {
    assert.equal(rollsReturnPath('/rolls/starred?q=alpha'), '/rolls/starred?q=alpha');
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
