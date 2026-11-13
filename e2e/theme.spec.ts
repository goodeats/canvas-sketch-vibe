import { expect, type Page, test } from '@playwright/test';

const authPolicy =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'";

async function recordFirstFrame(page: Page) {
  await page.addInitScript(() => {
    const target = window as Window & { __firstBg?: string };
    target.__firstBg = '';
    requestAnimationFrame(() => {
      target.__firstBg = getComputedStyle(document.documentElement).backgroundColor;
    });
  });
}

async function tokenBackground(page: Page, theme: 'light' | 'dark') {
  return page.evaluate((choice) => {
    const root = document.documentElement;
    root.classList.toggle('dark', choice === 'dark');
    root.classList.toggle('light', choice === 'light');
    const probe = document.createElement('div');
    probe.style.background = 'var(--background)';
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, theme);
}

async function expectNoFlash(page: Page, theme: 'light' | 'dark') {
  await page.goto('/rolls', { waitUntil: 'load' });
  const first = await page.evaluate(() => (window as Window & { __firstBg?: string }).__firstBg ?? '');
  expect(first).toBe(await tokenBackground(page, theme));
}

test.describe('no cookie follows the OS scheme at domcontentloaded', () => {
  test.use({ colorScheme: 'dark' });
  test('dark', async ({ page }) => {
    await page.goto('/rolls', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });
});

test.describe('no cookie follows a light OS scheme', () => {
  test.use({ colorScheme: 'light' });
  test('light', async ({ page }) => {
    await page.goto('/rolls', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  });
});

test.describe('choice persists against the OS scheme', () => {
  test.use({ colorScheme: 'dark' });

  test('light stays light after reload', async ({ page }) => {
    await page.goto('/rolls');
    const theme = page.getByRole('button', { name: 'Theme' });
    const light = page.getByRole('menuitemradio', { name: 'Light' });
    // The trigger is in the server HTML. A click before hydration focuses it and does not open the menu.
    await expect(async () => {
      await theme.click();
      await expect(light).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await light.click();
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  });
});

test('server HTML includes the dark class for a dark cookie', async ({ request }) => {
  const response = await request.get('/rolls', { headers: { cookie: 'theme=dark' } });
  expect(response.status()).toBe(200);
  expect(await response.text()).toMatch(/<html[^>]*class="dark"/);
});

test.describe('first frame matches the chosen background', () => {
  test('cookie light', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.context().addCookies([{ name: 'theme', value: 'light', url: 'http://localhost:5173' }]);
    await recordFirstFrame(page);
    await expectNoFlash(page, 'light');
  });

  test('cookie dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.context().addCookies([{ name: 'theme', value: 'dark', url: 'http://localhost:5173' }]);
    await recordFirstFrame(page);
    await expectNoFlash(page, 'dark');
  });

  test('system with a dark OS', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.context().addCookies([{ name: 'theme', value: 'system', url: 'http://localhost:5173' }]);
    await recordFirstFrame(page);
    await expectNoFlash(page, 'dark');
  });

  test('system with a light OS', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.context().addCookies([{ name: 'theme', value: 'system', url: 'http://localhost:5173' }]);
    await recordFirstFrame(page);
    await expectNoFlash(page, 'light');
  });
});

test('the login page honours the theme cookie and keeps its CSP', async ({ page, request }) => {
  const light = await request.get('http://localhost:3101/login', { headers: { cookie: 'theme=light' } });
  expect(light.headers()['content-security-policy']).toBe(authPolicy);
  const lightHtml = await light.text();
  expect(lightHtml).toContain('class="light"');
  expect(lightHtml).not.toContain('<script');

  const dark = await request.get('http://localhost:3101/login', { headers: { cookie: 'theme=dark' } });
  expect(dark.headers()['content-security-policy']).toBe(authPolicy);
  expect(await dark.text()).toContain('class="dark"');

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.context().addCookies([{ name: 'theme', value: 'light', url: 'http://localhost:3101' }]);
  await page.goto('http://localhost:3101/login');
  const lightBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.context().clearCookies();
  await page.context().addCookies([{ name: 'theme', value: 'dark', url: 'http://localhost:3101' }]);
  await page.goto('http://localhost:3101/login');
  const darkBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(lightBackground).not.toBe(darkBackground);
  await expect(page.locator('html')).toHaveClass(/dark/);
});
