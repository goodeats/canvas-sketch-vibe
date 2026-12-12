import { APP_DESCRIPTION, pageTitle } from '@shared/brand';
import type { MetaDescriptor } from 'react-router';

/**
 * Default head tags for non-share pages. Share links and `/o/:slug` landings keep
 * their own `meta` exports with a real `og:image`.
 */
export function pageMeta(page?: string, description: string = APP_DESCRIPTION): MetaDescriptor[] {
  const title = pageTitle(page);
  return [
    { title },
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description }
  ];
}
