import { expect, type Page, test } from '@playwright/test';

async function newestRoll(page: Page) {
  const listed = await page.request.get('/api/rolls');
  expect(listed.status()).toBe(200);
  const body = (await listed.json()) as {
    rolls: { id: string; seed: string; recipe: string; engineVersion: string }[];
  };
  const roll = body.rolls[0];
  if (!roll) throw new Error('seeded rolls were not listed');
  return roll;
}

function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createCollection(
  page: Page,
  name: string,
  options: { description?: string; tags?: string; keywords?: string } = {}
) {
  await page.goto('/collections');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'New collection' }).first().click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Description').fill(options.description ?? '');
  await page.getByLabel('Tags').fill(options.tags ?? '');
  await page.getByLabel('Keywords').fill(options.keywords ?? '');
  await page.getByRole('button', { name: 'Create collection' }).click();
  const toast = page.locator('[data-sonner-toast][data-type=success]');
  await expect(toast).toContainText('created');
  const href = await page.getByRole('link', { name: name, exact: true }).getAttribute('href');
  await expect(toast.getByRole('link', { name: 'View collection' })).toHaveAttribute(
    'href',
    href ?? 'missing'
  );
  await expect(page.getByRole('button', { name: 'New collection' }).first()).toBeFocused();
  await page.getByRole('button', { name: 'New collection' }).first().click();
  await expect(page.getByLabel('Name')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New collection' }).first()).toBeFocused();
}

async function openCollection(page: Page, name: string) {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
}

async function openArtwork(page: Page, rollId: string) {
  await page.goto(`/artworks/${rollId}`);
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
}

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    width: window.innerWidth
  }));
  expect(overflow.root).toBeLessThanOrEqual(overflow.width);
  expect(overflow.body).toBeLessThanOrEqual(overflow.width);
}

test('create a collection with tags and keywords, rename it, and reload the saved values', async ({
  page
}) => {
  const name = uniqueName('Nursery set');
  await createCollection(page, name, {
    description: 'Soft prints for a nursery wall.',
    tags: 'nursery, botanical',
    keywords: 'neutral printable, woodland animal print'
  });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('Soft prints for a nursery wall.');
  await expect(card).toContainText('nursery');
  await expect(card).toContainText('neutral printable');
  await expect(card).toContainText('0 artworks');

  await openCollection(page, name);
  await expect(page.getByLabel('Name')).toHaveValue(name);
  await expect(page.getByLabel('Tags')).toHaveValue('nursery, botanical');
  await expect(page.getByLabel('Keywords')).toHaveValue('neutral printable, woodland animal print');

  const renamed = `${name} edited`;
  await page.getByLabel('Name').fill(renamed);
  await page.getByLabel('Tags').fill('nursery, earth tones');
  await page.getByLabel('Keywords').fill('');
  await page.getByRole('button', { name: 'Save collection' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue(renamed);
  await expect(page.getByLabel('Tags')).toHaveValue('nursery, earth tones');
  await expect(page.getByLabel('Keywords')).toHaveValue('');
});

test('an artwork joins many collections and can be removed from either side', async ({ page }) => {
  const roll = await newestRoll(page);
  const first = uniqueName('First series');
  const second = uniqueName('Second series');
  await createCollection(page, first);
  await createCollection(page, second);

  await openCollection(page, first);
  await page.getByLabel('Artwork', { exact: true }).selectOption(roll.id);
  await page.getByRole('button', { name: 'Add to collection' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Artwork added'
  );
  await expect(page.getByRole('link').filter({ hasText: roll.seed }).first()).toBeVisible();

  await openArtwork(page, roll.id);
  await expect(page.getByRole('link', { name: first, exact: true })).toBeVisible();
  await page.getByLabel('Add to collection').selectOption({ label: second });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText('Added to');
  await expect(page.getByRole('link', { name: second, exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Remove from ${first}` }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Removed from'
  );
  await expect(page.getByRole('link', { name: first, exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: second, exact: true })).toBeVisible();

  await page.goto('/collections');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await openCollection(page, first);
  await expect(page.getByText('No artworks in this collection yet.')).toBeVisible();

  await page.goto('/collections');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await openCollection(page, second);
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete this collection' }).click();
  await page.waitForURL(/\/collections$/);

  await openArtwork(page, roll.id);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: second, exact: true })).toHaveCount(0);
});

test('deleting a collection from the index keeps its artworks and leaves a clear empty state', async ({
  page
}) => {
  const roll = await newestRoll(page);
  const name = uniqueName('Delete me');
  await createCollection(page, name, { tags: '', keywords: '' });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('No tags yet.');
  await expect(card).toContainText('No keywords yet.');

  await openCollection(page, name);
  await page.getByLabel('Artwork', { exact: true }).selectOption(roll.id);
  await page.getByRole('button', { name: 'Add to collection' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Artwork added'
  );

  await page.goto('/collections');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Collection deleted'
  );
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: name })).toHaveCount(0);

  await openArtwork(page, roll.id);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: new RegExp(roll.seed) })).toBeVisible();
});

test('collections can be created and edited on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = uniqueName('Phone set');
  await createCollection(page, name, {
    tags: 'nursery',
    keywords: 'phone keyword, second phrase'
  });

  await openCollection(page, name);
  await page.getByLabel('Name').fill(`${name} phone`);
  await page.getByLabel('Keywords').fill('edited keyword');
  await page.getByRole('button', { name: 'Save collection' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: `${name} phone`, level: 1 })).toBeVisible();
  await expect(page.getByLabel('Tags')).toHaveValue('nursery');
  await expect(page.getByLabel('Keywords')).toHaveValue('edited keyword');
});

test('collections list and detail fit a phone screen at 360 and 390', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/collections');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);

    await page.getByRole('link', { name: 'nursery-palette', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'nursery-palette', level: 1 })).toBeVisible();
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);
  }
});

test('a missing collection is a clear 404 with a way back', async ({ page }) => {
  await page.goto('/collections/not-a-real-collection');
  await expect(page.getByRole('heading', { name: 'That collection does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Collections' })).toHaveAttribute(
    'href',
    '/collections'
  );
});

test('phone keeps duplicate collection input and action above navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/collections');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'New collection' }).first().click();
  const name = page.getByLabel('Name');
  await name.fill('nursery-palette');
  const create = page.getByRole('button', { name: 'Create collection' });
  await create.click();
  const form = page.getByRole('form', { name: 'New collection' });
  await expect(form.getByRole('alert')).toContainText('already exists');
  await expect(name).toHaveValue('nursery-palette');
  const nav = page.locator('.app-tabbar');
  await expect(nav).toBeVisible();
  const top = await nav.evaluate((el) => el.getBoundingClientRect().top);
  await expect
    .poll(() => form.getByRole('alert').evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(top + 1);
  await page.getByLabel('Keywords').focus();
  await page.keyboard.press('Tab');
  await expect(create).toBeFocused();
  await expect
    .poll(() => create.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(top + 1);
  await page.getByRole('button', { name: 'Cancel' }).click();
  const last = page.getByRole('main').getByRole('button').last();
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await expect
    .poll(() => last.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(top + 1);
});

test('failed artwork assignment stays inline and a retry confirms once above navigation', async ({
  page
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const name = uniqueName('Retry');
  await createCollection(page, name);
  await openCollection(page, name);
  const artwork = page.getByLabel('Artwork', { exact: true });
  const roll = await artwork.inputValue();
  const add = page.getByRole('button', { name: 'Add to collection' });
  await artwork.evaluate((select: HTMLSelectElement) => {
    select.name = 'missing';
  });
  await add.click();
  await expect(page.locator('form').filter({ has: add }).getByRole('alert')).toBeVisible();
  await expect(artwork).toHaveValue(roll);
  await artwork.evaluate((select: HTMLSelectElement) => {
    select.name = 'rollId';
  });
  await add.click();
  const confirmation = page.getByText(/Artwork added to/);
  await expect(confirmation).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const top = await page.locator('.app-tabbar').evaluate((el) => el.getBoundingClientRect().top);
  await expect.poll(() => confirmation.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(top);
  await page.setViewportSize({ width: 390, height: 667 });
  await expect(confirmation).toHaveCount(1);
});
