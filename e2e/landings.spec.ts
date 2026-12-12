import { expect, test } from '@playwright/test';

test('serves the seeded public landing with artwork, offer facts, and a hop CTA', async ({
  page,
  request
}) => {
  const response = await request.get('/o/calm-nursery');
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('og:image');
  expect(html).toContain('/o/calm-nursery/image.png');
  expect(html).toContain('trAIngles');
  expect(html).not.toContain('fly.dev');

  const image = await request.get('/o/calm-nursery/image.png');
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toContain('image/png');

  await page.goto('/o/calm-nursery');
  await expect(page.getByText('trAIngles').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calm corners', level: 1 })).toBeVisible();
  await expect(page.getByText('personal', { exact: true })).toBeVisible();
  await expect(page.getByText('$12.99')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop the print' })).toHaveAttribute(
    'href',
    /\/go\/.+\?utm_source=traingles/
  );
  // Public marketing page: no signed-in shell.
  await expect(page.locator('[data-panels-ready="true"]')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(noOverflow).toBe(true);
  }
});

test('unknown and unpublished landings 404 without a login redirect', async ({ request }) => {
  const missing = await request.get('/o/does-not-exist', { maxRedirects: 0 });
  expect(missing.status()).toBe(404);
  expect(missing.headers()['location']).toBeUndefined();
  expect(await missing.text()).toContain('This landing page is not available.');
});

test('campaign detail shows view and copy landing actions for a slug', async ({ page }) => {
  await page.goto('/campaigns');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('link', { name: 'nursery-angle-test', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'nursery-angle-test', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View landing' })).toHaveAttribute(
    'href',
    '/o/calm-nursery'
  );
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(page.getByText('/o/calm-nursery').first()).toBeVisible();
});
