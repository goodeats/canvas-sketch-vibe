import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertDocsNavCoversAllowlist,
  DOCS_NAV,
  DOCS_NAV_SECTIONS,
  docsNavBySection,
  getDocsNavItem,
  getDocsNavNeighbors
} from './docs-nav';
import { IN_APP_DOCS } from './in-app-docs';

describe('docs-nav', () => {
  it('covers every IN_APP_DOCS key exactly once', () => {
    expect(() => assertDocsNavCoversAllowlist()).not.toThrow();
    expect(DOCS_NAV).toHaveLength(Object.keys(IN_APP_DOCS).length);
  });

  it('uses the locked section groups and paths', () => {
    const bySection = Object.fromEntries(
      docsNavBySection().map((group) => [group.section, group.items.map((item) => item.path)])
    );
    expect(DOCS_NAV_SECTIONS).toEqual(['start', 'guides', 'reference', 'more']);
    expect(bySection.start).toEqual([
      '/docs',
      '/docs/getting-started',
      '/docs/tech-stack',
      '/docs/releases',
      '/docs/glossary'
    ]);
    expect(bySection.guides).toEqual([
      '/guides',
      '/guides/first-image',
      '/guides/connect-mcp',
      '/guides/export-and-print'
    ]);
    expect(bySection.reference).toEqual([
      '/docs/lab',
      '/docs/lab/engines',
      '/docs/lab/images',
      '/docs/lab/tone',
      '/docs/lab/placement',
      '/docs/lab/fields',
      '/docs/rolls',
      '/docs/recipes',
      '/docs/presets'
    ]);
    expect(bySection.more).toEqual(['/docs/mcp', '/docs/sketch-editor']);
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
