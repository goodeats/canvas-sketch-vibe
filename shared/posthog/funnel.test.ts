import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  httpDestinationHost,
  omitNullishProperties,
  PAGEVIEW_ATTRIBUTION_KEYS,
  pageviewAttributionFromSearchParams,
  publicationDistinctId,
  studioFunnelSharedProperties,
  utmPropertiesFromAttribution
} from './funnel.js';

describe('omitNullishProperties', () => {
  it('drops null, undefined, and blank strings; trims strings', () => {
    assert.deepEqual(
      omitNullishProperties({
        a: ' x ',
        b: '',
        c: null,
        d: undefined,
        e: 0,
        f: false
      }),
      { a: 'x', e: 0, f: false }
    );
  });
});

describe('studioFunnelSharedProperties', () => {
  it('uses offer_id for sales and target_offer_id for promos; artwork_id from roll', () => {
    assert.deepEqual(
      studioFunnelSharedProperties(
        {
          id: 'pub_sale',
          type: 'sale',
          channel: 'Gumroad',
          offerId: 'offer_1',
          targetOfferId: 'offer_ignored',
          rollId: null,
          referralTag: 'spring'
        },
        'staging'
      ),
      {
        environment: 'staging',
        publication_id: 'pub_sale',
        offer_id: 'offer_1',
        channel: 'Gumroad',
        referral_tag: 'spring',
        publication_type: 'sale'
      }
    );

    assert.deepEqual(
      studioFunnelSharedProperties(
        {
          id: 'pub_promo',
          type: 'promo',
          channel: 'X',
          offerId: null,
          targetOfferId: 'offer_2',
          rollId: 'roll_9',
          referralTag: null
        },
        'production',
        { referralTagOverride: 'from-ref' }
      ),
      {
        environment: 'production',
        publication_id: 'pub_promo',
        offer_id: 'offer_2',
        artwork_id: 'roll_9',
        channel: 'X',
        referral_tag: 'from-ref',
        publication_type: 'promo'
      }
    );
  });
});

describe('pageviewAttributionFromSearchParams', () => {
  it('maps publication/offer/ref/utm_* query params onto funnel property names', () => {
    const fromSearch = pageviewAttributionFromSearchParams(
      new URLSearchParams(
        'publication=pub_1&offer=offer_1&ref=hello&utm_source=x&utm_medium=social&utm_campaign=camp&utm_content=angle-a'
      )
    );
    assert.deepEqual(fromSearch, {
      publication_id: 'pub_1',
      offer_id: 'offer_1',
      referral_tag: 'hello',
      utm_source: 'x',
      utm_medium: 'social',
      utm_campaign: 'camp',
      utm_content: 'angle-a'
    });
    assert.deepEqual([...PAGEVIEW_ATTRIBUTION_KEYS], Object.keys(fromSearch));
  });

  it('falls back referral_tag to utm_campaign when ref is absent', () => {
    assert.deepEqual(pageviewAttributionFromSearchParams({ utm_campaign: 'camp-only' }), {
      referral_tag: 'camp-only',
      utm_campaign: 'camp-only'
    });
  });

  it('omits empty or missing keys', () => {
    assert.deepEqual(pageviewAttributionFromSearchParams(new URLSearchParams('ref=&offer=')), {});
    assert.deepEqual(pageviewAttributionFromSearchParams({}), {});
  });
});

describe('utmPropertiesFromAttribution', () => {
  it('keeps only the optional URL-only UTM keys', () => {
    assert.deepEqual(
      utmPropertiesFromAttribution({
        publication_id: 'pub_1',
        referral_tag: 'r',
        utm_source: 'x',
        utm_content: 'c'
      }),
      { utm_source: 'x', utm_content: 'c' }
    );
  });
});

describe('httpDestinationHost / publicationDistinctId', () => {
  it('returns hostname for http(s) only', () => {
    assert.equal(httpDestinationHost('https://gumroad.com/l/pack?secret=1'), 'gumroad.com');
    assert.equal(httpDestinationHost('http://etsy.com/listing/1'), 'etsy.com');
    assert.equal(httpDestinationHost('javascript:alert(1)'), null);
    assert.equal(httpDestinationHost('ftp://files.example'), null);
    assert.equal(httpDestinationHost('not a url'), null);
  });

  it('builds a stable publication distinct id', () => {
    assert.equal(publicationDistinctId('pub_1'), 'publication:pub_1');
  });
});
