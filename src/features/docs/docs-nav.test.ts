import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertDocsNavCoversAllowlist, DOCS_NAV, getDocsNavItem, getDocsNavNeighbors } from './docs-nav';
import { IN_APP_DOCS } from './in-app-docs';

describe('docs-nav', () => {
  it('covers every IN_APP_DOCS key exactly once', () => {
    expect(() => assertDocsNavCoversAllowlist()).not.toThrow();
    expect(DOCS_NAV).toHaveLength(Object.keys(IN_APP_DOCS).length);
  });

  it('paths match app/routes.ts registrations', () => {
    const routesSource = readFileSync(join(process.cwd(), 'app/routes.ts'), 'utf8');
    for (const item of DOCS_NAV) {
      const routePath = item.path.replace(/^\//, '');
      expect(routesSource, item.path).toContain(`route('${routePath}'`);
      expect(item.title.length).toBeGreaterThan(0);
      expect(IN_APP_DOCS[item.key]).toBeDefined();
    }
  });

  it('looks up items by key', () => {
    expect(getDocsNavItem('glossary')).toMatchObject({
      path: '/docs/glossary',
      section: 'start',
      title: 'Glossary'
    });
  });

  it('derives prev/next from flat DOCS_NAV order', () => {
    expect(getDocsNavNeighbors('docs')).toEqual({
      prev: null,
      next: expect.objectContaining({ path: '/docs/getting-started', title: 'Getting started' })
    });
    expect(getDocsNavNeighbors('gettingStarted')).toEqual({
      prev: expect.objectContaining({ path: '/docs', title: 'Docs' }),
      next: expect.objectContaining({ path: '/docs/tech-stack', title: 'Tech stack' })
    });
    expect(getDocsNavNeighbors('techStack')).toEqual({
      prev: expect.objectContaining({ path: '/docs/getting-started', title: 'Getting started' }),
      next: expect.objectContaining({ path: '/docs/releases', title: 'Releases' })
    });
    expect(getDocsNavNeighbors('releases')).toEqual({
      prev: expect.objectContaining({ path: '/docs/tech-stack', title: 'Tech stack' }),
      next: expect.objectContaining({ path: '/docs/glossary', title: 'Glossary' })
    });
    expect(getDocsNavNeighbors('sketchEditor')).toEqual({
      prev: expect.objectContaining({ path: '/docs/mcp', title: 'MCP server' }),
      next: null
    });
  });
});
