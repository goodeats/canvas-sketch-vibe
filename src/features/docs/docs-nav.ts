/**
 * Single docs/guides nav manifest: path, title, section, order.
 * Sidebar, prev/next, and TOC neighbors all read this. Stays in sync with
 * `IN_APP_DOCS` and `app/routes.ts` — see `docs-nav.test.ts`.
 */

import { IN_APP_DOCS, type InAppDocKey } from './in-app-docs';

export const DOCS_NAV_SECTIONS = ['start', 'guides', 'reference', 'more'] as const;

export type DocsNavSection = (typeof DOCS_NAV_SECTIONS)[number];

export type DocsNavItem = {
  key: InAppDocKey;
  path: string;
  title: string;
  section: DocsNavSection;
  order: number;
};

export const DOCS_NAV_SECTION_LABELS: Record<DocsNavSection, string> = {
  start: 'Start here',
  guides: 'Guides',
  reference: 'Reference',
  more: 'More'
};

/**
 * Sidebar order. Titles match the ticket groups; where a page h1 differs
 * (e.g. "Your first image" vs guide h1), the nav uses the short label.
 */
const DOCS_NAV_ENTRIES: ReadonlyArray<Omit<DocsNavItem, 'order'>> = [
  { key: 'docs', path: '/docs', title: 'Docs', section: 'start' },
  { key: 'gettingStarted', path: '/docs/getting-started', title: 'Getting started', section: 'start' },
  { key: 'techStack', path: '/docs/tech-stack', title: 'Tech stack', section: 'start' },
  { key: 'releases', path: '/docs/releases', title: 'Releases', section: 'start' },
  { key: 'glossary', path: '/docs/glossary', title: 'Glossary', section: 'start' },
  { key: 'guides', path: '/guides', title: 'Guides', section: 'guides' },
  { key: 'guideFirstImage', path: '/guides/first-image', title: 'First image', section: 'guides' },
  { key: 'guideConnectMcp', path: '/guides/connect-mcp', title: 'Connect MCP', section: 'guides' },
  {
    key: 'guideExportAndPrint',
    path: '/guides/export-and-print',
    title: 'Export and print',
    section: 'guides'
  },
  { key: 'lab', path: '/docs/lab', title: 'Lab', section: 'reference' },
  { key: 'labEngines', path: '/docs/lab/engines', title: 'Engine pins', section: 'reference' },
  {
    key: 'labImages',
    path: '/docs/lab/images',
    title: 'Images and pixel fill',
    section: 'reference'
  },
  { key: 'labTone', path: '/docs/lab/tone', title: 'Tone', section: 'reference' },
  { key: 'labPlacement', path: '/docs/lab/placement', title: 'Placement', section: 'reference' },
  { key: 'labFields', path: '/docs/lab/fields', title: 'Fields', section: 'reference' },
  { key: 'rolls', path: '/docs/rolls', title: 'Rolls', section: 'reference' },
  { key: 'recipes', path: '/docs/recipes', title: 'Recipes', section: 'reference' },
  { key: 'presets', path: '/docs/presets', title: 'Presets', section: 'reference' },
  { key: 'mcp', path: '/docs/mcp', title: 'MCP server', section: 'more' },
  { key: 'sketchEditor', path: '/docs/sketch-editor', title: 'Sketch editor', section: 'more' }
];

export const DOCS_NAV: ReadonlyArray<DocsNavItem> = DOCS_NAV_ENTRIES.map((entry, index) => ({
  ...entry,
  order: index
}));

const byKey = new Map(DOCS_NAV.map((item) => [item.key, item]));
const byPath = new Map(DOCS_NAV.map((item) => [item.path, item]));

export function getDocsNavItem(key: InAppDocKey): DocsNavItem {
  const item = byKey.get(key);
  if (!item) {
    throw new Error(`Missing docs nav entry for ${key}`);
  }
  return item;
}

export function getDocsNavItemByPath(path: string): DocsNavItem | undefined {
  return byPath.get(path);
}

/** Previous and next pages in flat `DOCS_NAV` order. Ends omit the missing side. */
export function getDocsNavNeighbors(key: InAppDocKey): {
  prev: DocsNavItem | null;
  next: DocsNavItem | null;
} {
  const index = DOCS_NAV.findIndex((item) => item.key === key);
  if (index < 0) {
    throw new Error(`Missing docs nav entry for ${key}`);
  }
  return {
    prev: index > 0 ? (DOCS_NAV[index - 1] ?? null) : null,
    next: index < DOCS_NAV.length - 1 ? (DOCS_NAV[index + 1] ?? null) : null
  };
}

export function docsNavBySection(): ReadonlyArray<{
  section: DocsNavSection;
  label: string;
  items: ReadonlyArray<DocsNavItem>;
}> {
  return DOCS_NAV_SECTIONS.map((section) => ({
    section,
    label: DOCS_NAV_SECTION_LABELS[section],
    items: DOCS_NAV.filter((item) => item.section === section)
  }));
}

/** Every allowlisted doc must appear in the nav exactly once. */
export function assertDocsNavCoversAllowlist(): void {
  const keys = new Set(Object.keys(IN_APP_DOCS) as InAppDocKey[]);
  const navKeys = DOCS_NAV.map((item) => item.key);
  const missing = [...keys].filter((key) => !navKeys.includes(key));
  const extras = navKeys.filter((key) => !keys.has(key));
  const duplicates = navKeys.filter((key, index) => navKeys.indexOf(key) !== index);
  if (missing.length > 0 || extras.length > 0 || duplicates.length > 0) {
    throw new Error(
      `docs nav out of sync with IN_APP_DOCS: missing=${missing.join(',') || '—'} extras=${extras.join(',') || '—'} duplicates=${duplicates.join(',') || '—'}`
    );
  }
}
