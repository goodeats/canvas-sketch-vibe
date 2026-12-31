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

async function createOffer(
  page: Page,
  name: string,
  options: {
    description?: string;
    format?: string;
    license?: string;
    sizeSet?: string;
    complianceStatus?: string;
    basePrice?: string;
    rollId?: string;
  } = {}
) {
  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'New offer' }).first().click();
  await page.getByLabel('Name').fill(name);
  if (options.rollId) {
    await page.getByLabel('Artwork', { exact: true }).selectOption(options.rollId);
  }
  await page.getByLabel('Format').selectOption(options.format ?? 'digital');
  await page.getByLabel('License').selectOption(options.license ?? 'personal');
  await page.getByLabel('Size set').fill(options.sizeSet ?? '');
  await page.getByLabel('Base price (USD)').fill(options.basePrice ?? '');
  await page.getByLabel('Description').fill(options.description ?? '');
  await page.getByLabel('Compliance status').selectOption(options.complianceStatus ?? '');
  await page.getByRole('button', { name: 'Create offer' }).click();
  const toast = page.locator('[data-sonner-toast][data-type=success]');
  await expect(toast).toContainText('created');
  const href = await page.getByRole('link', { name: name, exact: true }).getAttribute('href');
  await expect(toast.getByRole('link', { name: 'View offer' })).toHaveAttribute('href', href ?? 'missing');
  await expect(page.getByRole('button', { name: 'New offer' }).first()).toBeFocused();
  await page.getByRole('button', { name: 'New offer' }).first().click();
  await expect(page.getByLabel('Name')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New offer' }).first()).toBeFocused();
}

async function openOffer(page: Page, name: string) {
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

test('create an offer with pack fields, rename it, and reload the saved values', async ({ page }) => {
  const name = uniqueName('Nursery pack');
  await createOffer(page, name, {
    description: 'Print-at-home nursery set.',
    sizeSet: '5x7, 8x10',
    basePrice: '12.99',
    license: 'personal',
    complianceStatus: 'not_started'
  });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('Print-at-home nursery set.');
  await expect(card).toContainText('5x7');
  await expect(card).toContainText('$12.99');
  await expect(card).toContainText('1 artwork');

  await openOffer(page, name);
  await expect(page.getByLabel('Name')).toHaveValue(name);
  await expect(page.getByLabel('Size set')).toHaveValue('5x7, 8x10');
  await expect(page.getByLabel('Base price (USD)')).toHaveValue('12.99');
  await expect(page.getByLabel('License')).toHaveValue('personal');
  await expect(page.getByLabel('Compliance status')).toHaveValue('not_started');

  const renamed = `${name} edited`;
  await page.getByLabel('Name').fill(renamed);
  await page.getByLabel('License').selectOption('commercial');
  await page.getByLabel('Size set').fill('8x10, 11x14');
  await page.getByLabel('Base price (USD)').fill('19.5');
  await page.getByLabel('Compliance status').selectOption('pending_review');
  await page.getByRole('button', { name: 'Save offer' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue(renamed);
  await expect(page.getByLabel('License')).toHaveValue('commercial');
  await expect(page.getByLabel('Size set')).toHaveValue('8x10, 11x14');
  await expect(page.getByLabel('Base price (USD)')).toHaveValue('19.50');
  await expect(page.getByLabel('Compliance status')).toHaveValue('pending_review');
});

test('an artwork joins many offers and can be removed from either side', async ({ page }) => {
  const roll = await newestRoll(page);
  const first = uniqueName('First pack');
  const second = uniqueName('Second pack');
  await createOffer(page, first, { rollId: roll.id });
  await createOffer(page, second, { rollId: roll.id });

  await openOffer(page, first);
  await expect(page.getByRole('link').filter({ hasText: roll.seed }).first()).toBeVisible();

  // Add a second artwork so removing from the artwork page is allowed.
  const listed = await page.request.get('/api/rolls');
  const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
  const other = body.rolls.find((candidate) => candidate.id !== roll.id);
  if (!other) throw new Error('need a second roll for the multi-artwork offer');
  await page.getByLabel('Artwork', { exact: true }).selectOption(other.id);
  await page.getByRole('button', { name: 'Add to offer' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Artwork added'
  );

  await openArtwork(page, roll.id);
  await expect(page.getByRole('link', { name: first, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: second, exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Remove from ${first}` }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Removed from'
  );
  await expect(page.getByRole('link', { name: first, exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: second, exact: true })).toBeVisible();

  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await openOffer(page, first);
  await expect(page.getByRole('link').filter({ hasText: roll.seed })).toHaveCount(0);
  await expect(page.getByRole('link').filter({ hasText: other.seed }).first()).toBeVisible();

  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await openOffer(page, second);
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete this offer' }).click();
  await page.waitForURL(/\/offers$/);

  await openArtwork(page, roll.id);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: second, exact: true })).toHaveCount(0);
});

test('deleting an offer from the index keeps its artworks and leaves a clear empty state', async ({
  page
}) => {
  const roll = await newestRoll(page);
  const name = uniqueName('Delete me');
  await createOffer(page, name, { rollId: roll.id, sizeSet: '', basePrice: '' });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('No sizes yet.');
  await expect(card).toContainText('No price set');

  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText(
    'Offer deleted'
  );
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: name })).toHaveCount(0);

  await openArtwork(page, roll.id);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: new RegExp(roll.seed) })).toBeVisible();
});

test('offers can be created and edited on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = uniqueName('Phone pack');
  await createOffer(page, name, {
    sizeSet: '5x7',
    basePrice: '8',
    license: 'commercial'
  });

  await openOffer(page, name);
  await page.getByLabel('Name').fill(`${name} phone`);
  await page.getByLabel('Size set').fill('5x7, 8x10');
  await page.getByRole('button', { name: 'Save offer' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: `${name} phone`, level: 1 })).toBeVisible();
  await expect(page.getByLabel('License')).toHaveValue('commercial');
  await expect(page.getByLabel('Size set')).toHaveValue('5x7, 8x10');
  await expect(page.getByLabel('Base price (USD)')).toHaveValue('8');
});

test('offers list and detail fit a phone screen at 360 and 390', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/offers');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);

    await page.getByRole('link', { name: 'nursery-digital-pack', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'nursery-digital-pack', level: 1 })).toBeVisible();
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);
  }
});

test('a missing offer is a clear 404 with a way back', async ({ page }) => {
  await page.goto('/offers/not-a-real-offer');
  await expect(page.getByRole('heading', { name: 'That offer does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Offers' })).toHaveAttribute('href', '/offers');
});

test('invalid offer keeps the draft in the dialog', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const trigger = page.getByRole('button', { name: 'New offer' }).first();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('Name');
  await field.fill('   ');

  await dialog.getByRole('button', { name: 'Create offer' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Name is required');
  await expect(field).toHaveValue('   ');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(trigger).toBeFocused();
});
