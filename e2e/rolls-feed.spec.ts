import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

async function waitForRolls(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll('button')].some((button) =>
      Object.keys(button).some((key) => key.startsWith('__reactProps'))
    )
  );
}

async function openFilters(page: Page) {
  await page.getByRole('button', { name: 'Search and filter rolls' }).click();
}

test('the signed-in home is the newest-first rolls feed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page).toHaveURL('/rolls');
  await expect(page.getByRole('heading', { name: 'Recent' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recent' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Starred' })).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('article').first()).toContainText('epsilon-seed');
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-grid-desktop.png', fullPage: true });
});

test('starred, recipe, engine, and text filters survive a reload', async ({ page }) => {
  await page.goto('/rolls?view=starred');
  await expect(page.getByRole('link', { name: 'Starred' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.reload();
  await expect(page).toHaveURL(/view=starred/);
  await expect(page.getByRole('article')).toHaveCount(2);

  await page.goto('/rolls');
  await waitForRolls(page);
  await openFilters(page);
  await page.getByRole('combobox', { name: 'Recipe' }).click();
  await page.getByRole('option', { name: 'night-grid' }).click();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/recipe=night-grid/);
  await expect(page.getByRole('article')).toHaveCount(2);

  await page.goto('/rolls');
  await waitForRolls(page);
  await openFilters(page);
  await page.getByRole('combobox', { name: 'Engine' }).click();
  await page.getByRole('option', { name: '1.0.0' }).click();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByText('gamma-seed')).toBeVisible();

  await page.goto('/rolls');
  await waitForRolls(page);
  await openFilters(page);
  await page.getByRole('textbox', { name: 'Search' }).fill('alpha-seed');
  await page.getByRole('textbox', { name: 'Search' }).press('Enter');
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.reload();
  await openFilters(page);
  await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('alpha-seed');
});

test('pagination keeps its place across reload and browser back', async ({ page }) => {
  await page.goto('/rolls?limit=2');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('article').first()).toContainText('epsilon-seed');
  await page.getByRole('link', { name: 'Older rolls' }).click();
  await expect(page).toHaveURL(/cursor=/);
  await expect(page.getByRole('article').first()).not.toContainText('epsilon-seed');
  await page.reload();
  await expect(page).toHaveURL(/cursor=/);
  await page.goBack();
  await expect(page.getByRole('article').first()).toContainText('epsilon-seed');
});

test('starring persists, and a failed star rolls back', async ({ page }) => {
  await page.goto('/rolls');
  await waitForRolls(page);
  const card = page.getByRole('article').filter({ hasText: 'epsilon-seed' });
  await card.hover();
  await card.getByRole('button', { name: 'Star field-notes' }).click();
  await expect(card.getByRole('button', { name: 'Unstar field-notes' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await waitForRolls(page);
  await expect(
    page.getByRole('article').filter({ hasText: 'epsilon-seed' }).getByRole('button', { name: 'Unstar field-notes' })
  ).toHaveAttribute('aria-pressed', 'true');

  await page.route('**/api/rolls/*/star', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Star failed.' })
    })
  );
  await page
    .getByRole('article')
    .filter({ hasText: 'epsilon-seed' })
    .getByRole('button', { name: 'Unstar field-notes' })
    .click();
  await expect(page.getByRole('status')).toHaveText('Star failed.');
  await expect(
    page.getByRole('article').filter({ hasText: 'epsilon-seed' }).getByRole('button', { name: 'Unstar field-notes' })
  ).toHaveAttribute('aria-pressed', 'true');
});

test('detail, export, a missing engine, and a missing roll', async ({ page }) => {
  const listed = await page.request.get('/api/rolls');
  expect(listed.status()).toBe(200);
  const body = (await listed.json()) as { rolls: { id: string; seed: string; engineVersion: string }[] };
  const newest = body.rolls.find((roll) => roll.seed === 'epsilon-seed');
  const missingEngine = body.rolls.find((roll) => roll.engineVersion === '9.9.9');
  if (!newest || !missingEngine) throw new Error('seeded rolls were not listed');

  await page.goto(`/rolls/${newest.id}?from=${encodeURIComponent('/rolls?q=epsilon-seed')}`);
  await expect(page.getByRole('heading', { name: 'field-notes', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'field-notes', level: 1 })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-detail-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Back to Rolls' }).click();
  await expect(page).toHaveURL(/q=epsilon-seed/);

  const original = await page.request.get(`/api/rolls/${missingEngine.id}.png`);
  expect(original.status()).toBe(200);
  expect(original.headers()['content-type']).toContain('image/png');
  const resized = await page.request.get(`/api/rolls/${missingEngine.id}.png?width=128`);
  expect(resized.status()).toBe(409);
  expect((await resized.json()).message).toContain('9.9.9');
  const svg = await page.request.get(`/api/rolls/${newest.id}.svg?width=80`);
  expect(svg.status()).toBe(200);
  expect(svg.headers()['content-type']).toContain('image/svg+xml');
  expect(await svg.text()).toContain('width="80"');

  await page.goto('/rolls/does-not-exist');
  await expect(page.getByRole('heading', { name: 'That roll is not in the library.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Rolls' })).toHaveAttribute('href', '/rolls');
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-missing-desktop.png', fullPage: true });

  await page.goto('/does-not-exist');
  const notFound = page.getByRole('heading', { name: "We can't find this page" });
  await expect(notFound).toBeVisible();
  await expect(notFound).toHaveCSS('font-weight', '600');
  await expect(page.getByText('/does-not-exist')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Rolls' })).toHaveAttribute('href', '/rolls');
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-not-found-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Back to Rolls' }).click();
  await expect(page).toHaveURL('/rolls');

  const unknown = await page.request.get('/api/does-not-exist');
  expect(unknown.status()).toBe(404);
  expect(unknown.headers()['content-type']).toContain('application/json');

  const unknownRoll = await page.request.get('/api/rolls/does-not-exist/x', {
    headers: { accept: 'text/html' }
  });
  expect(unknownRoll.status()).toBe(404);
  expect(unknownRoll.headers()['content-type']).toContain('application/json');
  expect(await unknownRoll.json()).toEqual({ message: 'Not found.' });
});

test('the roll picture opens fullscreen and Escape returns to the detail page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const listed = await page.request.get('/api/rolls');
  const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
  const roll = body.rolls.find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');

  await page.goto(`/rolls/${roll.id}`);
  await waitForRolls(page);
  await page.getByRole('button', { name: 'View field-notes fullscreen' }).click();
  const dialog = page.getByRole('dialog', { name: 'field-notes, seed epsilon-seed' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'field-notes, seed epsilon-seed, fullscreen' })).toBeVisible();
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      return box
        ? {
            x: Math.round(box.x),
            y: Math.round(box.y),
            width: Math.round(box.width),
            height: Math.round(box.height)
          }
        : null;
    })
    .toEqual({ x: 0, y: 0, width: 1440, height: 900 });

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'field-notes', level: 1 })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/rolls/${roll.id}`));
});

test('empty and error states keep the filters', async ({ page }) => {
  await page.goto('/rolls?recipe=field-notes&q=zzzz-no-match');
  await expect(page.getByRole('heading', { name: 'No rolls match these filters' })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-empty-desktop.png', fullPage: true });
  await openFilters(page);
  await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('zzzz-no-match');

  await page.goto('/rolls?view=starred&engine=1.5.0&cursor=not-a-cursor');
  await expect(page.getByRole('alert')).toContainText('cursor');
  await openFilters(page);
  await expect(page.getByRole('combobox', { name: 'Engine' })).toContainText('1.5.0');
});

test('a phone can open the navigation sheet and the grid does not overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rolls');
  await waitForRolls(page);
  const open = page.getByRole('button', { name: 'Open navigation' });
  await open.focus();
  await open.press('Enter');
  await expect(page.getByRole('link', { name: 'Starred' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
  );
  expect(overflows).toBe(false);
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-grid-phone.png', fullPage: true });
});

test('lab opens and the legacy editor URL still opens', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByRole('heading', { name: 'Lab' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lab' })).toHaveAttribute('aria-current', 'page');
  await page.goto('/new');
  await expect(page).toHaveURL('/new');
});
