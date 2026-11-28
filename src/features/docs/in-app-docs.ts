/**
 * The allowlist of Markdown that may render in the app.
 *
 * Vite inlines each `?raw` import at build time, so the page never reads files
 * from disk in the browser. Operator docs (`docs/plans`, `docs/agent-*`,
 * `docs/ops-*`, `docs/shipping.md`, `docs/tech-decisions.md`) deliberately live
 * outside `docs/web/` and can never be requested as an in-app route.
 */

import docsGettingStarted from '../../../docs/web/getting-started.md?raw';
import docsGlossary from '../../../docs/web/glossary.md?raw';
import guidesIndex from '../../../docs/web/guides.md?raw';
import docsIndex from '../../../docs/web/index.md?raw';

export const IN_APP_DOCS = {
  docs: {
    title: 'Docs',
    source: docsIndex
  },
  gettingStarted: {
    title: 'Getting started',
    source: docsGettingStarted
  },
  glossary: {
    title: 'Glossary',
    source: docsGlossary
  },
  guides: {
    title: 'Guides',
    source: guidesIndex
  }
} as const;

export type InAppDocKey = keyof typeof IN_APP_DOCS;
