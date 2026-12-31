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

test('the signed-in home is the dashboard at /', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page).toHaveURL('/');
  await expect(page).toHaveTitle(/Home/);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: /Recent rolls/ })).toHaveAttribute('href', '/rolls');
  await expect(page.getByRole('main').getByRole('link', { name: /^Starred/ })).toHaveAttribute(
    'href',
    '/rolls/starred'
  );
  await expect(page.getByRole('main').getByRole('link', { name: /^Open Lab/ })).toHaveAttribute('href', '/lab');
  await expect(page.getByRole('main').getByRole('link', { name: /^Studio/ })).toHaveAttribute(
    'href',
    '/dashboard'
  );
  const art = page.getByRole('main').getByRole('img');
  await expect(art.first()).toHaveAttribute('alt', /epsilon-seed/);
  await expect(art).toHaveCount(5);
  for (const image of await art.all()) {
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    const src = await image.getAttribute('src');
    await expect(image.locator('..')).toHaveAttribute('href', src!.replace('/api', '').replace('.png', ''));
  }
  const featured = await art.first().boundingBox();
  const thumbnail = await art.nth(1).boundingBox();
  expect(featured?.width).toBeGreaterThan(thumbnail!.width);
  await page.screenshot({ path: 'test-results/home-dashboard-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  const brand = await page.locator('.app-top-mark').boundingBox();
  const title = await page.locator('[data-app-header-title]').boundingBox();
  expect(title?.x).toBeGreaterThan(brand!.x + brand!.width + 8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('the rolls feed is still newest-first at /rolls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/rolls');
  await expect(page).toHaveURL('/rolls');
  await expect(page.getByRole('heading', { name: 'Recent' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recent' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Starred' })).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Starred' })).toHaveAttribute('href', '/rolls/starred');
  await expect(page.getByRole('article').first()).toContainText('epsilon-seed');
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-grid-desktop.png', fullPage: true });
});

test('starred, recipe, engine, and text filters survive a reload', async ({ page }) => {
  await page.goto('/rolls/starred');
  await expect(page.getByRole('link', { name: 'Starred' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.reload();
  await expect(page).toHaveURL('/rolls/starred');
  await expect(page.getByRole('article')).toHaveCount(2);

  await page.goto('/rolls?view=starred&engine=1.5.0');
  await expect(page).toHaveURL('/rolls/starred?engine=1.5.0');
  await expect(page.getByRole('link', { name: 'Starred' })).toHaveAttribute('aria-current', 'page');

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

  await page.goto('/rolls/starred?engine=1.5.0&cursor=not-a-cursor');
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

test('the phone bottom tabs show Rolls, Lab, Studio, and More', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rolls/starred');
  const tabs = page.getByRole('navigation', { name: 'Primary' });
  await expect(tabs.getByRole('link', { name: 'Rolls' })).toHaveAttribute('href', '/rolls');
  await expect(tabs.getByRole('link', { name: 'Lab' })).toHaveAttribute('href', '/lab');
  await expect(tabs.getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/dashboard');
  await expect(tabs.getByRole('button', { name: 'More' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Docs' })).toHaveCount(0);
  await expect(tabs.getByRole('link', { name: 'Starred' })).toHaveCount(0);
  await expect(tabs.getByRole('link', { name: 'Rolls' })).toHaveAttribute('aria-current', 'page');
});

test('the phone feed is a two-column gallery clearing the tab bar, and search is a bottom sheet', async ({
  page
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto('/rolls');
  await waitForRolls(page);

  const cards = page.locator('.justified-item');
  await expect(cards.first()).toBeVisible();
  const firstRow = await cards.evaluateAll((items) =>
    items.slice(0, 2).map((item) => {
      const rect = item.getBoundingClientRect();
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      };
    })
  );
  const [left, right] = firstRow;
  if (!left || !right) throw new Error('the phone feed did not render two cards');
  expect(left.y).toBe(right.y);
  expect(left.width).toBe(right.width);
  expect(left.height).toBe(right.height);
  expect(left.width).toBeGreaterThan(150);
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(left.x).toBeGreaterThanOrEqual(0);
  expect(right.x + right.width).toBeLessThanOrEqual(375);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const lastCard = await cards.last().boundingBox();
  const tabbar = await page.getByRole('navigation', { name: 'Primary' }).boundingBox();
  if (!lastCard || !tabbar) throw new Error('the feed or tab bar was not measured');
  expect(lastCard.y + lastCard.height).toBeLessThanOrEqual(tabbar.y);

  await openFilters(page);
  const sheet = page.getByRole('dialog', { name: 'Find rolls' });
  await expect(sheet).toBeVisible();
  await expect
    .poll(async () => {
      const current = await sheet.boundingBox();
      return current ? Math.round(current.y + current.height) : null;
    })
    .toBe(844);
  const box = await sheet.boundingBox();
  if (!box) throw new Error('the search sheet was not measured');
  expect(Math.round(box.x)).toBe(0);
  expect(Math.round(box.width)).toBe(375);
  expect(box.height).toBeLessThanOrEqual(844 * 0.85 + 1);
  const scrolls = await sheet.evaluate((dialog) => {
    const region = dialog.querySelector('[data-scroll-region="search"]');
    return region ? getComputedStyle(region).overflowY : null;
  });
  expect(scrolls).toBe('auto');

  const search = page.getByRole('textbox', { name: 'Search' });
  await search.focus();
  const fontSize = await search.evaluate((input) => Number.parseFloat(getComputedStyle(input).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  await search.fill('alpha-seed');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/q=alpha-seed/);
  await expect(sheet).toBeHidden();
  await page.screenshot({ path: '/opt/cursor/artifacts/rolls-grid-phone-two-columns.png', fullPage: true });
});

test('lab opens and the legacy editor URL still opens', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByRole('heading', { name: 'Start a piece' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lab' })).toHaveAttribute('aria-current', 'page');
  await page.goto('/new');
  await expect(page).toHaveURL('/new');
});

test('the mobile feed and Lab open the same stored roll viewer', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/rolls?q=epsilon-seed');
  await waitForRolls(page);
  const gallery = page.getByRole('link', { name: 'field-notes, seed epsilon-seed' });
  const detail = await gallery.getAttribute('href');
  const rollId = detail?.match(/\/rolls\/([^?]+)/)?.[1];
  if (!rollId) throw new Error('Seeded roll was not listed.');

  const expand = page.getByRole('button', { name: 'View field-notes, seed epsilon-seed fullscreen' });
  await expand.click();
  const viewer = page.getByRole('dialog', { name: 'field-notes, seed epsilon-seed' });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(expand).toBeFocused();
  await expect(gallery).toBeVisible();

  await page.goto(`/lab?rollId=${rollId}`);
  await waitForRolls(page);
  await expand.click();
  await expect(viewer.getByRole('img')).toHaveAttribute('src', `/api/rolls/${rollId}.png`);
  await viewer.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(viewer.getByRole('textbox', { name: 'Saved recipe' })).toHaveValue(/"schemaVersion"/);
  await viewer.getByRole('button', { name: 'Exit fullscreen' }).click();
  await expect(page).toHaveURL(`/lab?rollId=${rollId}`);
});

test('Rolls canvas remembers the view and distinguishes a pan from opening a roll', async ({ page }) => {
  await page.goto('/rolls');
  await waitForRolls(page);
  await expect(page.locator('.justified-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Canvas', exact: true }).click();
  const board = page.getByRole('region', { name: 'Rolls canvas' });
  await expect(board).toBeVisible();
  await page.reload();
  await expect(board).toBeVisible();
  await board.getByRole('button', { name: 'Reset to 100%' }).click();
  await expect(board.locator('[data-zoom-scale]')).toHaveText('100%');
  await board.getByRole('button', { name: 'Fit to view' }).click();
  await expect(board.locator('[data-zoom-scale]')).not.toHaveText('100%');
  const tile = board.locator('li a').first();
  await tile.hover();
  const box = await tile.boundingBox();
  if (!box) throw new Error('Missing roll');
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y + 12, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await tile.boundingBox())?.x).toBeGreaterThan(box.x + 10);
  await expect(page).toHaveURL('/rolls');
  const href = await tile.getAttribute('href');
  await tile.click();
  await expect(page).toHaveURL(href ?? '');
  await page.goto('/rolls/starred');
  await expect(page.getByRole('button', { name: 'Canvas', pressed: true })).toBeVisible();
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await page.goto('/rolls');
  await expect(page.locator('.justified-grid')).toBeVisible();
});
