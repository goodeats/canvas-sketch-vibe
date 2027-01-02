import { expect, test } from '@playwright/test';

test.describe('studio dashboard', () => {
  test('shows rollups from seeded posting log entries on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();
    await expect(page.getByText('In progress', { exact: true })).toHaveCount(0);
    await expect(page.getByText('No posting log entries yet')).toHaveCount(0);

    await expect(page.getByText('Net revenue · all time')).toBeVisible();
    await expect(page.getByText('$11.19').first()).toBeVisible();
    await expect(page.getByText('Paid orders')).toBeVisible();
    await expect(page.getByText('Live entries')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Conversion per entry', level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'gumroad-nursery' })).toBeVisible();
    await expect(page.getByText(/1 \/ 40/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'x-nursery-promo' })).toBeVisible();
    await expect(page.getByText('No visits yet').first()).toBeVisible();

    await expect(page.getByRole('heading', { name: 'By offer', level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'nursery-digital-pack' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'By collection', level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'nursery-palette' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Orders by referral tag', level: 2 })).toBeVisible();
    await expect(page.getByText('utm_campaign=nursery')).toBeVisible();
    await expect(page.getByText('utm_source=x')).toBeVisible();
    await expect(page.getByText('No referral tags entered on posting log entries yet.')).toHaveCount(0);

    await expect(page.getByText(/selling tables/i)).toHaveCount(0);
    const hrefs = await page.getByRole('main').locator('a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? '')
    );
    expect(hrefs.some((href) => href.includes('view='))).toBe(false);
  });

  test('phone dashboard clears the tab bar and marks Studio current', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();
    await expect(page.getByText('$11.19').first()).toBeVisible();
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached({ timeout: 15_000 });

    const tabs = page.getByRole('navigation', { name: 'Primary' });
    await expect(tabs.getByRole('link', { name: 'Rolls' })).toHaveAttribute('href', '/rolls');
    await expect(tabs.getByRole('link', { name: 'Lab' })).toHaveAttribute('href', '/lab');
    await expect(tabs.getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/dashboard');
    await expect(tabs.getByRole('link', { name: 'Studio' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Docs' })).toHaveCount(0);
    await expect(tabs.getByRole('button', { name: 'More' })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('phone More keeps Docs, Guides, and Starred reachable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();
    await expect(page.locator('header[data-panels-ready="true"]')).toBeAttached({ timeout: 15_000 });
    await page.getByRole('button', { name: 'More' }).click();
    const navigation = page.getByRole('dialog', { name: 'Navigation' });
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');
    await expect(navigation.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/guides');
    await expect(navigation.getByRole('link', { name: 'Starred' })).toHaveAttribute('href', '/rolls/starred');
  });
});
