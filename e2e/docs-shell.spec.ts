import { expect, test } from '@playwright/test';

test.describe('docs shell', () => {
  test('docs and guides render allowlisted Markdown', async ({ page }) => {
    await page.goto('/docs');
    await expect(page.getByRole('heading', { name: 'Docs', level: 1 })).toBeVisible();
    await expect(page.getByText('Short, practical notes')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Guides' }).first()).toHaveAttribute('href', '/guides');

    await page.goto('/guides');
    await expect(page.getByRole('heading', { name: 'Guides', level: 1 })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Your first MVP image' })).toBeVisible();
  });

  test('dashboard is a placeholder with the shared chrome', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();
    await expect(page.getByText('Studio is coming soon.')).toBeVisible();
    await expect(page.getByText('Coming soon', { exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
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

  test('phone tabs swap Starred for Docs, and More keeps the library', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/docs');
    const tabs = page.getByRole('navigation', { name: 'Primary' });
    await expect(tabs.getByRole('link', { name: 'Docs' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Starred' })).toHaveCount(0);

    await page.getByRole('button', { name: 'More' }).click();
    const navigation = page.getByRole('dialog', { name: 'Navigation' });
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'Starred' })).toHaveAttribute('href', '/rolls/starred');
    await expect(navigation.getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/dashboard');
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
});
