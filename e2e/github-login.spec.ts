import { expect, test } from '@playwright/test';

// Runs against the GitHub-gated API server started in playwright.config.ts.
test.use({ baseURL: 'http://localhost:3101' });

test('pages redirect to the GitHub login page', async ({ page }) => {
  await page.goto('/sketches/example');
  await expect(page).toHaveURL('/login?next=%2Fsketches%2Fexample');
  await expect(page.getByRole('heading', { name: 'trAIngles' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  await expect(page.getByText(/personal studio/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse the gallery' })).toHaveAttribute('href', '/o');
  await expect(page.getByText(/share links still open/i)).toBeVisible();
});

test('the login form posts to GitHub OAuth with a honeypot field', async ({ page }) => {
  await page.goto('/login?next=/api/sketches');
  const form = page.locator('form');
  await expect(form).toHaveAttribute('action', '/auth/github');
  await expect(form).toHaveAttribute('method', 'post');
  await expect(form.locator('input[name="website"]')).toHaveCount(1);
  await expect(form.locator('input[name="csrf"]')).toHaveCount(0);
  await expect(form.locator('input[name="next"]')).toHaveValue('/api/sketches');
});

test('login and logout round-trip through React Router auth routes', async ({ page, request }) => {
  await page.goto('/login?next=/rolls');
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();

  // Without a real GitHub, POST still creates the OAuth attempt and shows the continue page
  // (or is origin-blocked in some environments). Hitting logout without a session still 303s.
  const logout = await request.post('/logout', {
    headers: {
      origin: 'http://localhost:3101',
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/x-www-form-urlencoded'
    },
    maxRedirects: 0,
    failOnStatusCode: false
  });
  expect(logout.status()).toBe(303);
  expect(logout.headers().location).toBe('/login');

  const logoutGet = await request.get('/logout', { maxRedirects: 0, failOnStatusCode: false });
  expect(logoutGet.status()).toBe(405);
});
