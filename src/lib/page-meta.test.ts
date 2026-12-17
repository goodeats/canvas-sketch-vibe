import { APP_BRAND, APP_DESCRIPTION, pageTitle } from '@shared/brand';
import { describe, expect, it } from 'vitest';
import { pageMeta } from './page-meta';

describe('page meta helpers', () => {
  it('builds the brand title and default description', () => {
    expect(pageMeta('Lab')).toEqual([
      { title: `Lab — ${APP_BRAND}` },
      { name: 'description', content: APP_DESCRIPTION },
      { property: 'og:title', content: `Lab — ${APP_BRAND}` },
      { property: 'og:description', content: APP_DESCRIPTION }
    ]);
  });

  it('uses the bare brand for the root document', () => {
    expect(pageMeta()[0]).toEqual({ title: APP_BRAND });
    expect(pageTitle()).toBe(APP_BRAND);
  });

  it('accepts a page-specific description', () => {
    const meta = pageMeta('Studio', 'Studio rolls.');

    expect(meta[1]).toEqual({ name: 'description', content: 'Studio rolls.' });
    expect(meta[3]).toEqual({ property: 'og:description', content: 'Studio rolls.' });
  });
});
