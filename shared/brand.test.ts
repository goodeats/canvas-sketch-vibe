import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { APP_BRAND, pageTitle } from './brand.js';
import { LANDING_BRAND } from './studio/landings.js';

describe('shared brand', () => {
  it('keeps landings and page titles on the same public brand constant', () => {
    assert.equal(LANDING_BRAND, APP_BRAND);
    assert.match(pageTitle('Gallery'), new RegExp(`^Gallery — ${APP_BRAND}$`));
    assert.match(pageTitle('Shared roll'), new RegExp(`^Shared roll — ${APP_BRAND}$`));
  });
});
