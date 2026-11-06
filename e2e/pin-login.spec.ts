import { expect, test } from '@playwright/test';

// Runs against the PIN-gated API server started in playwright.config.ts (ACCESS_PIN=2468).
test.use({ baseURL: 'http://localhost:3101' });

test('pages redirect to the full-page PIN login', async ({ page }) => {
  await page.goto('/sketches/example');
  await expect(page).toHaveURL('/login?next=%2Fsketches%2Fexample');
  await expect(page.getByRole('heading', { name: 'Canvas Sketch Vibe' })).toBeVisible();
  await expect(page.getByText('Enter your 4-digit PIN')).toBeVisible();
  await expect(page.locator('.cell')).toHaveCount(4);
});

test('a wrong PIN shows an error, the right PIN signs in and returns to next', async ({ page }) => {
  await page.goto('/login?next=/api/sketches');
  const pin = page.getByLabel('PIN');

  await pin.pressSequentially('1111');
  await expect(page.getByRole('status')).toHaveText('Wrong PIN.');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('PIN').pressSequentially('2468');
  await expect(page).toHaveURL('/api/sketches');
  expect(Array.isArray(JSON.parse(await page.locator('body').innerText()))).toBe(true);

  await page.goto('/login?next=/api/sketches');
  await expect(page).toHaveURL('/api/sketches');
});
