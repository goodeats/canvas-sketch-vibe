import { expect, test } from '@playwright/test';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';

test.describe('docs shell', () => {
  test('docs and guides render allowlisted Markdown', async ({ page }) => {
    await page.goto('/docs');
    await expect(page.getByRole('heading', { name: 'Docs', level: 1 })).toBeVisible();
    await expect(page.getByText('generative triangle art')).toBeVisible();
    const article = page.locator('article');
    await expect(article.getByRole('link', { name: 'Guides' }).first()).toHaveAttribute('href', '/guides');
    await expect(article.getByRole('link', { name: 'Getting started' }).first()).toHaveAttribute(
      'href',
      '/docs/getting-started'
    );
    await expect(article.getByRole('link', { name: 'Tech stack' }).first()).toHaveAttribute(
      'href',
      '/docs/tech-stack'
    );
    await expect(article.getByRole('link', { name: 'Releases' }).first()).toHaveAttribute(
      'href',
      '/docs/releases'
    );
    await expect(article.getByRole('link', { name: 'Lab' }).first()).toHaveAttribute('href', '/lab');
    await expect(article.getByRole('link', { name: 'Rolls' }).first()).toHaveAttribute('href', '/rolls');
    await expect(article.getByRole('link', { name: 'Lab reference' })).toHaveAttribute('href', '/docs/lab');
    await expect(article.getByRole('link', { name: 'Rolls reference' })).toHaveAttribute('href', '/docs/rolls');
    await expect(article.getByRole('link', { name: 'Recipe reference' })).toHaveAttribute(
      'href',
      '/docs/recipes'
    );
    await expect(article.getByRole('link', { name: 'Presets' })).toHaveAttribute('href', '/docs/presets');
    await expect(article.getByRole('link', { name: 'MCP server', exact: true })).toHaveAttribute(
      'href',
      '/docs/mcp'
    );
    await expect(article.getByRole('link', { name: 'Sketch editor (legacy)' })).toHaveAttribute(
      'href',
      '/docs/sketch-editor'
    );
    await expect(article.getByRole('link', { name: 'Engine pins' })).toHaveAttribute(
      'href',
      '/docs/lab/engines'
    );
    await expect(article.getByRole('link', { name: 'Images and pixel fill' })).toHaveAttribute(
      'href',
      '/docs/lab/images'
    );
    await expect(article.getByRole('link', { name: 'Tone' })).toHaveAttribute('href', '/docs/lab/tone');
    await expect(article.getByRole('link', { name: 'Placement (stub)' })).toHaveAttribute(
      'href',
      '/docs/lab/placement'
    );
    await expect(article.getByRole('link', { name: 'Fields (stub)' })).toHaveAttribute(
      'href',
      '/docs/lab/fields'
    );
    await expect(article.getByRole('link', { name: 'Make your first image in Lab' })).toHaveAttribute(
      'href',
      '/guides/first-image'
    );
    await expect(article.getByRole('link', { name: 'Connect the MCP server' })).toHaveAttribute(
      'href',
      '/guides/connect-mcp'
    );
    await expect(article.getByRole('link', { name: 'Export and print' })).toHaveAttribute(
      'href',
      '/guides/export-and-print'
    );

    await page.goto('/guides');
    await expect(page.getByRole('heading', { name: 'Guides', level: 1 })).toBeVisible();
    const guidesArticle = page.locator('article');
    await expect(guidesArticle.getByRole('cell', { name: 'Make your first image in Lab' })).toBeVisible();
    await expect(guidesArticle.getByRole('link', { name: 'Make your first image in Lab' })).toHaveAttribute(
      'href',
      '/guides/first-image'
    );
    await expect(guidesArticle.getByRole('link', { name: 'Connect the MCP server' })).toHaveAttribute(
      'href',
      '/guides/connect-mcp'
    );
    await expect(guidesArticle.getByRole('link', { name: 'Export and print' })).toHaveAttribute(
      'href',
      '/guides/export-and-print'
    );
  });

  test('guide articles render with real paths and images', async ({ page }) => {
    for (const [path, heading, text] of [
      ['/guides/first-image', 'Make your first image in Lab', 'Save as roll'],
      ['/guides/connect-mcp', 'Connect the triangle MCP server', 'Bearer token'],
      ['/guides/export-and-print', 'Export and print', 'Custom width']
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page.getByText(text).first()).toBeVisible();
      const hrefs = await page.locator('article a').evaluateAll((links) =>
        links.map((link) => link.getAttribute('href') ?? '')
      );
      expect(hrefs.some((href) => href.includes('view=')), path).toBe(false);
    }

    await page.goto('/guides/first-image');
    const firstImage = page.locator('article img').first();
    await expect(firstImage).toBeVisible();
    await expect
      .poll(() => firstImage.evaluate((image) => (image as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  });

  test('getting started can be followed from the hosted app', async ({ page }) => {
    await page.goto('/docs/getting-started');
    await expect(page.getByRole('heading', { name: 'Getting started', level: 1 })).toBeVisible();
    await expect(page.getByText('Sign in with GitHub')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Save a roll', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Put it on your phone', level: 2 })).toBeVisible();
    const article = page.locator('article');
    await expect(article.getByRole('link', { name: 'Lab' }).first()).toHaveAttribute('href', '/lab');
    await expect(article.getByRole('link', { name: 'Rolls' }).first()).toHaveAttribute('href', '/rolls');
    const hrefs = await article.locator('a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.filter((href) => href.includes('traingles.com'))).toEqual([]);
  });

  test('glossary uses the app words and current engine', async ({ page }) => {
    await page.goto('/docs/glossary');
    await expect(page.getByRole('heading', { name: 'Glossary', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The one-minute version', level: 2 })).toBeVisible();
    const currentEngine = ENGINE_VERSION.replace(/\./g, '\\.');
    await expect(page.getByRole('cell', { name: new RegExp(`currently ${currentEngine}`) })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'pinned engine', exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Back in after a break/)).toHaveCount(0);
  });

  test('lab and rolls reference pages render with the current UI words', async ({ page }) => {
    for (const [path, heading, text] of [
      ['/docs/lab', 'Lab', 'Save as roll'],
      ['/docs/lab/engines', 'Engine pins', 'Why old rolls stay frozen'],
      ['/docs/lab/images', 'Images and pixel fill', 'Attach PNG'],
      ['/docs/lab/tone', 'Tone', 'Tone needs engine 2.3.0 or later'],
      ['/docs/rolls', 'Rolls', 'Find a roll'],
      ['/docs/lab/placement', 'Placement (stub)', 'Stub.'],
      ['/docs/lab/fields', 'Fields (stub)', 'Seeded fields are in the recipe schema but not in Lab yet']
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page.getByText(text).first()).toBeVisible();
    }
  });

  test('recipe, preset, MCP, and sketch editor references render with real paths', async ({ page }) => {
    for (const [path, heading, text] of [
      ['/docs/recipes', 'Recipes', 'Field reference'],
      ['/docs/presets', 'Presets', 'green-field'],
      ['/docs/mcp', 'MCP server', 'Bearer token'],
      ['/docs/sketch-editor', 'Sketch editor (legacy)', 'New work happens in Lab']
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page.getByText(text).first()).toBeVisible();
      const hrefs = await page.locator('article a').evaluateAll((links) =>
        links.map((link) => link.getAttribute('href') ?? '')
      );
      expect(hrefs.some((href) => href.includes('view=')), path).toBe(false);
    }

    await page.goto('/docs/recipes');
    await expect(page.getByText(/engine 2\.3\.0/i).first()).toBeVisible();
    await expect(page.getByText(/engine 2\.1\.0/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pins and portable JSON', level: 2 })).toBeVisible();
  });

  test('tech stack renders and is reachable from the in-docs Learn list', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs');
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached();
    await page.getByRole('button', { name: 'Open details' }).first().click();
    const learn = page.getByRole('navigation', { name: 'Learn' });
    await learn.getByRole('link', { name: 'Tech stack' }).click();
    await expect(page).toHaveURL('/docs/tech-stack');
    await expect(page.getByRole('heading', { name: 'Tech stack', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Services and settings', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How the agent-build loop works', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Agent-build loop diagram', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Improve next', level: 2 })).toBeVisible();
    await expect(page.getByText('React Router v7')).toBeVisible();
    await expect(page.getByText('triangle-core', { exact: true })).toBeVisible();
    await expect(page.getByText('DEEPSEEK_API_KEY')).toBeVisible();
    await expect(page.getByText('AGENT_BUILD_GITHUB_TOKEN')).toBeVisible();
    await expect(page.getByText('REGISTRY_TOKEN').first()).toBeVisible();
    await expect(page.getByText('SLACK_ALERTS_WEBHOOK_URL').first()).toBeVisible();
    await expect(page.getByText('PM Bot')).toBeVisible();
    const diagram = page.locator('article img[src="/diagrams/agent-build-loop.svg"]');
    await diagram.scrollIntoViewIfNeeded();
    await expect(diagram).toBeVisible();
    await expect
      .poll(() => diagram.evaluate((image) => (image as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
    const hrefs = await page.locator('article a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.some((href) => href.includes('view='))).toBe(false);
  });

  test('releases page shows production and engine sections with real paths', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs');
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached();
    await page.getByRole('button', { name: 'Open details' }).first().click();
    const learn = page.getByRole('navigation', { name: 'Learn' });
    await learn.getByRole('link', { name: 'Releases' }).click();
    await expect(page).toHaveURL('/docs/releases');
    expect(new URL(page.url()).search).toBe('');
    await expect(page.getByRole('heading', { name: 'Releases', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Production releases', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Engine and library', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: /2\.6\.0/ }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /2\.1\.0/ }).first()).toBeVisible();
    const article = page.locator('article');
    await expect(
      article.getByRole('heading', { name: /2026-11-28 — Release #196/ })
    ).toBeVisible();
    await expect(article.getByRole('link', { name: 'Engine pins' }).first()).toHaveAttribute(
      'href',
      '/docs/lab/engines'
    );
    const hrefs = await article.locator('a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.some((href) => href.includes('view='))).toBe(false);
    for (const text of [
      /fly secrets set/i,
      /openssl/i,
      /MCP_BEARER_TOKEN/,
      /hooks\.slack\.com/i,
      /ghp_[A-Za-z0-9]+/,
      /github_pat_[A-Za-z0-9_]+/,
      /sk-[A-Za-z0-9]+/,
      /-----BEGIN/
    ]) {
      await expect(page.getByText(text)).toHaveCount(0);
    }
  });

  test('presets page names every fixture preset', async ({ page }) => {
    await page.goto('/docs/presets');
    for (const preset of listPresets()) {
      await expect(page.getByText(preset.name, { exact: true }).first()).toBeVisible();
    }
  });

  test('MCP, tech stack, and releases pages have no secrets or token-minting commands', async ({
    page
  }) => {
    for (const path of ['/docs/mcp', '/docs/tech-stack', '/docs/releases']) {
      await page.goto(path);
      for (const text of [
        /fly secrets set/i,
        /openssl/i,
        /MCP_BEARER_TOKEN/,
        /fly\.dev/i,
        /hooks\.slack\.com/i,
        /ghp_[A-Za-z0-9]+/,
        /github_pat_[A-Za-z0-9_]+/,
        /sk-[A-Za-z0-9]+/,
        /-----BEGIN/
      ]) {
        await expect(page.getByText(text)).toHaveCount(0);
      }
    }

    await page.goto('/docs/tech-stack');
    for (const name of [
      'DEEPSEEK_API_KEY',
      'AGENT_BUILD_GITHUB_TOKEN',
      'SENTRY_DSN',
      'SLACK_ALERTS_WEBHOOK_URL',
      'REGISTRY_TOKEN'
    ]) {
      await expect(page.getByText(name).first()).toBeVisible();
    }
  });

  test('docs pages are readable on a phone without a sideways page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [path, heading] of [
      ['/docs', 'Docs'],
      ['/docs/getting-started', 'Getting started'],
      ['/docs/glossary', 'Glossary'],
      ['/docs/lab', 'Lab'],
      ['/docs/lab/engines', 'Engine pins'],
      ['/docs/lab/images', 'Images and pixel fill'],
      ['/docs/lab/tone', 'Tone'],
      ['/docs/rolls', 'Rolls'],
      ['/docs/lab/placement', 'Placement (stub)'],
      ['/docs/lab/fields', 'Fields (stub)'],
      ['/docs/recipes', 'Recipes'],
      ['/docs/presets', 'Presets'],
      ['/docs/mcp', 'MCP server'],
      ['/docs/sketch-editor', 'Sketch editor (legacy)'],
      ['/docs/tech-stack', 'Tech stack'],
      ['/docs/releases', 'Releases'],
      ['/guides', 'Guides'],
      ['/guides/first-image', 'Make your first image in Lab'],
      ['/guides/connect-mcp', 'Connect the triangle MCP server'],
      ['/guides/export-and-print', 'Export and print']
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });

  test('dashboard shows Studio rollups and the shared chrome', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();
    await expect(page.getByText(/Hand-entered publication metrics/)).toBeVisible();
    await expect(page.getByText('In progress', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Navigation' })).toBeVisible();
    await expect(page.getByText(/selling tables/i)).toHaveCount(0);
  });

  test('operator docs are not in-app routes', async ({ page }) => {
    for (const path of [
      '/docs/tech-decisions',
      '/docs/agent-access',
      '/docs/agent-build',
      '/docs/ops-sentry',
      '/docs/shipping',
      '/docs/plans/headless-recipe-engine'
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });

  test('phone tabs show Studio instead of Docs, and More keeps Docs and Starred', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached();
    const tabs = page.getByRole('navigation', { name: 'Primary' });
    await expect(tabs.getByRole('link', { name: 'Studio' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Docs' })).toHaveCount(0);
    await expect(tabs.getByRole('link', { name: 'Starred' })).toHaveCount(0);

    await page.getByRole('button', { name: 'More' }).click();
    const navigation = page.getByRole('dialog', { name: 'Navigation' });
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'Starred' })).toHaveAttribute('href', '/rolls/starred');
    await expect(navigation.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');
    await expect(navigation.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/guides');
  });

  test('desktop sidebar has Learn and Studio with real paths', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs');
    const sidebar = page.locator('[data-panel="left"]');
    await expect(sidebar.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');
    await expect(sidebar.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/guides');
    await expect(sidebar.getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/dashboard');
    await expect(sidebar.getByRole('link', { name: 'Starred' })).toHaveAttribute('href', '/rolls/starred');
    const hrefs = await sidebar.getByRole('link').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.some((href) => href.includes('view='))).toBe(false);
  });

  test('docs section sidebar groups pages and marks the active page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs/recipes');
    const nav = page.getByRole('navigation', { name: 'Docs sections' });
    await expect(nav.getByRole('heading', { name: 'Start here' })).toBeVisible();
    await expect(nav.getByRole('heading', { name: 'Guides' })).toBeVisible();
    await expect(nav.getByRole('heading', { name: 'Reference' })).toBeVisible();
    await expect(nav.getByRole('heading', { name: 'More' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Recipes', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(nav.getByRole('link', { name: 'Tech stack' })).toHaveAttribute('href', '/docs/tech-stack');
    await expect(nav.getByRole('link', { name: 'Releases' })).toHaveAttribute('href', '/docs/releases');
    await expect(nav.getByRole('link', { name: 'First image' })).toHaveAttribute(
      'href',
      '/guides/first-image'
    );
    await expect(nav.getByRole('link', { name: 'Connect MCP' })).toHaveAttribute(
      'href',
      '/guides/connect-mcp'
    );
    await expect(nav.getByRole('link', { name: 'Export and print' })).toHaveAttribute(
      'href',
      '/guides/export-and-print'
    );

    const hrefs = await nav.getByRole('link').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.length).toBeGreaterThan(10);
    expect(hrefs.every((href) => href.startsWith('/'))).toBe(true);
    expect(hrefs.some((href) => href.includes('view='))).toBe(false);
    expect(hrefs.some((href) => href.includes('?'))).toBe(false);

    await nav.getByRole('link', { name: 'Recipes', exact: true }).click();
    await expect(page).toHaveURL('/docs/recipes');
  });

  test('nested sidebar section links scroll on the same page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs/getting-started');
    const nav = page.getByRole('navigation', { name: 'Docs sections' });
    const sectionLink = nav.getByRole('link', { name: '4. Save a roll' });
    await expect(sectionLink).toHaveAttribute('href', '/docs/getting-started#4-save-a-roll');
    await sectionLink.click();
    await expect(page).toHaveURL(/\/docs\/getting-started#4-save-a-roll/);
    await expect(page.getByRole('heading', { name: 'Save a roll', level: 2 })).toBeInViewport();

    await page.goto('/docs/tech-stack');
    const techNav = page.getByRole('navigation', { name: 'Docs sections' });
    await expect(techNav.getByRole('link', { name: 'Services and settings' })).toHaveAttribute(
      'href',
      '/docs/tech-stack#services-and-settings'
    );
    await expect(techNav.getByRole('link', { name: 'How the agent-build loop works' })).toHaveAttribute(
      'href',
      '/docs/tech-stack#how-the-agent-build-loop-works'
    );
    await techNav.getByRole('link', { name: 'Agent-build loop diagram' }).click();
    await expect(page).toHaveURL(/\/docs\/tech-stack#agent-build-loop-diagram/);
    await expect(page.getByRole('heading', { name: 'Agent-build loop diagram', level: 2 })).toBeInViewport();
  });

  test('glossary stays one route with nested h2 sidebar links', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs/glossary');
    await expect(page).toHaveURL('/docs/glossary');
    const nav = page.getByRole('navigation', { name: 'Docs sections' });
    await expect(nav.getByRole('link', { name: 'Glossary', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );
    for (const [label, id] of [
      ['The one-minute version', 'the-one-minute-version'],
      ['Making art', 'making-art'],
      ['Keeping art', 'keeping-art'],
      ['Versions: six different things', 'versions-six-different-things'],
      ['Ways in', 'ways-in'],
      ['How names are spelled', 'how-names-are-spelled'],
      ['Say this, not that', 'say-this-not-that']
    ] as const) {
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute(
        'href',
        `/docs/glossary#${id}`
      );
    }
    await nav.getByRole('link', { name: 'Say this, not that' }).click();
    await expect(page).toHaveURL(/\/docs\/glossary#say-this-not-that/);
    await expect(page.getByRole('heading', { name: 'Say this, not that', level: 2 })).toBeInViewport();
  });

  test('phone docs menu is a drawer without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/docs/glossary');
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached();
    const menuButton = page.locator('button[aria-controls="docs-menu-sheet"]');
    await expect(menuButton).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Docs sections' })).toHaveCount(0);

    await menuButton.click();
    const dialog = page.locator('#docs-menu-sheet');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    const nav = dialog.getByRole('navigation', { name: 'Docs sections' });
    await expect(nav.getByRole('link', { name: 'Glossary', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(nav.getByRole('link', { name: 'Tech stack' })).toHaveAttribute('href', '/docs/tech-stack');
    await expect(nav.getByRole('link', { name: 'Releases' })).toHaveAttribute('href', '/docs/releases');
    await expect(nav.getByRole('link', { name: 'First image' })).toHaveAttribute(
      'href',
      '/guides/first-image'
    );

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menuButton).toBeFocused();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('prev and next follow flat DOCS_NAV order', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs/getting-started');
    const pager = page.getByRole('navigation', { name: 'Previous and next' });
    await expect(pager.getByRole('link', { name: /Previous/ })).toHaveAttribute('href', '/docs');
    await expect(pager.getByRole('link', { name: /Next/ })).toHaveAttribute('href', '/docs/tech-stack');
    await pager.getByRole('link', { name: /Next/ }).click();
    await expect(page).toHaveURL('/docs/tech-stack');

    const techPager = page.getByRole('navigation', { name: 'Previous and next' });
    await expect(techPager.getByRole('link', { name: /Next/ })).toHaveAttribute('href', '/docs/releases');
    await techPager.getByRole('link', { name: /Next/ }).click();
    await expect(page).toHaveURL('/docs/releases');
    await expect(page.getByRole('heading', { name: 'Releases', level: 1 })).toBeVisible();

    await page.goto('/docs');
    const firstPager = page.getByRole('navigation', { name: 'Previous and next' });
    await expect(firstPager.getByRole('link', { name: /Previous/ })).toHaveCount(0);
    await expect(firstPager.getByRole('link', { name: /Next/ })).toHaveAttribute(
      'href',
      '/docs/getting-started'
    );

    await page.goto('/docs/sketch-editor');
    const lastPager = page.getByRole('navigation', { name: 'Previous and next' });
    await expect(lastPager.getByRole('link', { name: /Next/ })).toHaveCount(0);
    await expect(lastPager.getByRole('link', { name: /Previous/ })).toHaveAttribute('href', '/docs/mcp');
  });

  test('wide-screen TOC jumps to heading ids without changing path', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/docs/getting-started');
    const toc = page.locator('[data-docs-toc="wide"]');
    await expect(toc).toBeVisible();
    const tocNav = toc.getByRole('navigation', { name: 'On this page' });
    const link = tocNav.getByRole('link', { name: '4. Save a roll' });
    await expect(link).toHaveAttribute('href', '/docs/getting-started#4-save-a-roll');
    await link.click();
    await expect(page).toHaveURL(/\/docs\/getting-started#4-save-a-roll/);
    expect(new URL(page.url()).search).toBe('');
    await expect(page.getByRole('heading', { name: 'Save a roll', level: 2 })).toBeInViewport();
  });

  test('phone On this page menu scrolls to headings without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/docs/getting-started');
    await expect(page.locator('[data-docs-toc="wide"]')).toBeHidden();
    const onThisPage = page.locator('details').filter({ hasText: 'On this page' });
    await expect(onThisPage).toBeVisible();
    await onThisPage.locator('summary').click();
    const tocNav = onThisPage.getByRole('navigation', { name: 'On this page' });
    await tocNav.getByRole('link', { name: '4. Save a roll' }).click();
    await expect(page).toHaveURL(/\/docs\/getting-started#4-save-a-roll/);
    expect(new URL(page.url()).search).toBe('');
    await expect(page.getByRole('heading', { name: 'Save a roll', level: 2 })).toBeInViewport();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
