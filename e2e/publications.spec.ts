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

function uniqueChannel(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createPublication(
  page: Page,
  channel: string,
  options: {
    type?: string;
    subject?: 'offer' | 'artwork';
    status?: string;
    url?: string;
    publishedAt?: string;
    renewsAt?: string;
    price?: string;
    fees?: string;
    net?: string;
    visits?: string;
    favorites?: string;
    orders?: string;
    clicks?: string;
    referralTag?: string;
    notes?: string;
    targetOffer?: string;
    offer?: string;
  } = {}
) {
  await page.goto('/posting-log');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'New entry' }).first().click();
  await page.getByLabel('Channel').fill(channel);
  await page.getByLabel('Type').selectOption(options.type ?? 'sale');
  await page.getByLabel('Item', { exact: true }).selectOption(options.subject ?? 'offer');
  if (options.offer) await page.getByLabel('Offer', { exact: true }).selectOption({ label: options.offer });
  await page.getByLabel('Status').selectOption(options.status ?? 'draft');
  await page.getByLabel('URL').fill(options.url ?? '');
  if (options.publishedAt) await page.getByLabel('Posted date').fill(options.publishedAt);
  if (options.renewsAt) await page.getByLabel('Renewal or expiry date').fill(options.renewsAt);
  await page.getByLabel('Price (USD)').fill(options.price ?? '');
  await page.getByLabel('Fees (USD)').fill(options.fees ?? '');
  await page.getByLabel('Net (USD)').fill(options.net ?? '');
  await page.getByLabel('Visits / views').fill(options.visits ?? '0');
  await page.getByLabel('Favorites').fill(options.favorites ?? '0');
  await page.getByLabel('Orders').fill(options.orders ?? '0');
  await page.getByLabel('Clicks').fill(options.clicks ?? '0');
  await page.getByLabel('Referral or UTM tag').fill(options.referralTag ?? '');
  await page.getByLabel('Notes', { exact: true }).fill(options.notes ?? '');
  if (options.targetOffer) {
    await page.getByLabel('Promo target offer').selectOption({ label: options.targetOffer });
  }
  await page.getByRole('button', { name: 'Create entry' }).click();
  const toast = page.locator('[data-sonner-toast][data-type=success]');
  await expect(toast).toContainText('created');
  const href = await page.getByRole('link', { name: channel, exact: true }).getAttribute('href');
  await expect(toast.getByRole('link', { name: 'View entry' })).toHaveAttribute(
    'href',
    href ?? 'missing'
  );
  await expect(page.getByRole('button', { name: 'New entry' }).first()).toBeFocused();
  await page.getByRole('button', { name: 'New entry' }).first().click();
  await expect(page.getByLabel('Channel')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New entry' }).first()).toBeFocused();
}

async function openPublication(page: Page, channel: string) {
  await page.getByRole('link', { name: channel, exact: true }).click();
  await expect(page.getByRole('heading', { name: channel, level: 1 })).toBeVisible();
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

test('create a posting log entry with manual fields, edit them, and reload the saved values', async ({
  page
}) => {
  const channel = uniqueChannel('Gumroad listing');
  await createPublication(page, channel, {
    type: 'sale',
    subject: 'offer',
    status: 'live',
    url: 'https://gumroad.com/l/example',
    publishedAt: '2026-03-15',
    renewsAt: '2027-03-15',
    price: '12.99',
    fees: '1.80',
    net: '11.19',
    visits: '100',
    favorites: '4',
    orders: '2',
    clicks: '10',
    referralTag: 'utm_source=x',
    notes: 'Direct Gumroad listing.'
  });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: channel });
  await expect(card).toContainText('Direct Gumroad listing.');
  await expect(card).toContainText('$12.99');
  await expect(card).toContainText('Visits 100');

  await openPublication(page, channel);
  await expect(page.getByLabel('Channel')).toHaveValue(channel);
  await expect(page.getByLabel('Type')).toHaveValue('sale');
  await expect(page.getByLabel('Status')).toHaveValue('live');
  await expect(page.getByLabel('URL')).toHaveValue('https://gumroad.com/l/example');
  await expect(page.getByLabel('Posted date')).toHaveValue('2026-03-15');
  await expect(page.getByLabel('Renewal or expiry date')).toHaveValue('2027-03-15');
  await expect(page.getByLabel('Price (USD)')).toHaveValue('12.99');
  await expect(page.getByLabel('Fees (USD)')).toHaveValue('1.80');
  await expect(page.getByLabel('Net (USD)')).toHaveValue('11.19');
  await expect(page.getByLabel('Visits / views')).toHaveValue('100');
  await expect(page.getByLabel('Favorites')).toHaveValue('4');
  await expect(page.getByLabel('Orders')).toHaveValue('2');
  await expect(page.getByLabel('Clicks')).toHaveValue('10');
  await expect(page.getByLabel('Referral or UTM tag')).toHaveValue('utm_source=x');
  await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('Direct Gumroad listing.');

  const renamed = `${channel} edited`;
  await page.getByLabel('Channel').fill(renamed);
  await page.getByLabel('Status').selectOption('paused');
  await page.getByLabel('Fees (USD)').fill('2.20');
  await page.getByLabel('Net (USD)').fill('10.79');
  await page.getByLabel('Visits / views').fill('250');
  await page.getByLabel('Clicks').fill('33');
  await page.getByLabel('Referral or UTM tag').fill('utm_source=newsletter');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('status')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();
  await expect(page.getByLabel('Channel')).toHaveValue(renamed);
  await expect(page.getByLabel('Status')).toHaveValue('paused');
  await expect(page.getByLabel('Fees (USD)')).toHaveValue('2.20');
  await expect(page.getByLabel('Net (USD)')).toHaveValue('10.79');
  await expect(page.getByLabel('Visits / views')).toHaveValue('250');
  await expect(page.getByLabel('Clicks')).toHaveValue('33');
  await expect(page.getByLabel('Referral or UTM tag')).toHaveValue('utm_source=newsletter');
});

test('preserves tracked clicks and asks for a retry when a manual correction is stale', async ({ page }) => {
  const channel = uniqueChannel('Tracked listing');
  await createPublication(page, channel, {
    status: 'live',
    url: 'https://gumroad.com/l/example',
    clicks: '4'
  });
  await openPublication(page, channel);
  const publicationId = new URL(page.url()).pathname.split('/').pop();
  const clicks = page.getByLabel('Clicks');
  const save = page.getByRole('button', { name: 'Save entry' });

  expect((await page.request.get(`/go/${publicationId}`, { maxRedirects: 0 })).status()).toBe(302);
  await page.getByLabel('Notes', { exact: true }).fill('Notes from the original form.');
  await save.click();
  await expect(page.getByRole('status')).toContainText('saved');
  await expect(clicks).toHaveValue('5');

  await clicks.fill('2');
  expect((await page.request.get(`/go/${publicationId}`, { maxRedirects: 0 })).status()).toBe(302);
  await save.click();
  await expect(page.getByText('The click count changed while you were editing.', { exact: false })).toBeVisible();
  await expect(clicks).toHaveValue('6');

  await clicks.fill('2');
  await save.click();
  await expect(page.getByRole('status')).toContainText('saved');
  await page.reload();
  await expect(clicks).toHaveValue('2');
  await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('Notes from the original form.');
});

test('offer and artwork detail pages list linked posting log entries', async ({ page }) => {
  const channel = uniqueChannel('Offer listing');
  await createPublication(page, channel, {
    subject: 'offer',
    offer: 'nursery-digital-pack',
    status: 'live',
    notes: 'Shown on offer detail.'
  });

  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('link', { name: 'nursery-digital-pack', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'nursery-digital-pack', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: channel, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'gumroad-nursery', exact: true })).toBeVisible();

  const roll = await newestRoll(page);
  const artworkChannel = uniqueChannel('Artwork listing');
  await createPublication(page, artworkChannel, {
    subject: 'artwork',
    status: 'draft',
    notes: 'Shown on artwork detail.'
  });
  await page.goto(`/artworks/${roll.id}`);
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.getByRole('link', { name: artworkChannel, exact: true })).toBeVisible();
});

test('deleting an entry keeps the offer and artwork and leaves a clear empty state', async ({
  page
}) => {
  const channel = uniqueChannel('Delete me');
  await createPublication(page, channel, {
    subject: 'offer',
    price: '',
    fees: '',
    net: ''
  });

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: `Delete ${channel} entry` }).click();
  await expect(page.getByRole('status')).toContainText('Entry deleted');
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: channel })).toHaveCount(0);

  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'nursery-digital-pack', exact: true })).toBeVisible();

  const roll = await newestRoll(page);
  await page.goto(`/artworks/${roll.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('entries can be created and edited on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const channel = uniqueChannel('Phone listing');
  await createPublication(page, channel, {
    subject: 'offer',
    status: 'live',
    price: '8',
    visits: '12'
  });

  await openPublication(page, channel);
  await page.getByLabel('Channel').fill(`${channel} phone`);
  await page.getByLabel('Visits / views').fill('20');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('status')).toContainText('saved');
  await page.reload();

  await expect(page.getByRole('heading', { name: `${channel} phone`, level: 1 })).toBeVisible();
  await expect(page.getByLabel('Status')).toHaveValue('live');
  await expect(page.getByLabel('Price (USD)')).toHaveValue('8');
  await expect(page.getByLabel('Visits / views')).toHaveValue('20');
});

test('posting log list and detail fit a phone screen at 360 and 390', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/posting-log');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);

    await page.getByRole('link', { name: 'gumroad-nursery', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'gumroad-nursery', level: 1 })).toBeVisible();
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);
  }
});

test('a missing entry is a clear 404 with a way back', async ({ page }) => {
  await page.goto('/posting-log/not-a-real-entry');
  await expect(page.getByRole('heading', { name: 'That posting log entry does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Posting log' })).toHaveAttribute(
    'href',
    '/posting-log'
  );
});

test('invalid entry keeps the draft in the dialog', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/posting-log');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const trigger = page.getByRole('button', { name: 'New entry' }).first();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('Channel');
  await field.fill('   ');

  await dialog.getByRole('button', { name: 'Create entry' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Channel is required');
  await expect(field).toHaveValue('   ');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(trigger).toBeFocused();
});

test('old publications addresses land on the same posting log pages', async ({ page }) => {
  await page.goto('/publications?ref=bookmark');
  await expect(page).toHaveURL('/posting-log?ref=bookmark');
  await expect(page.getByRole('heading', { name: 'Posting log', level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('does not publish anything or create a share link');

  const entryHref = await page
    .getByRole('link', { name: 'gumroad-nursery', exact: true })
    .getAttribute('href');
  if (!entryHref) throw new Error('seeded posting log entry was not listed');
  await page.goto(entryHref.replace('/posting-log/', '/publications/'));
  await expect(page).toHaveURL(entryHref);
  await expect(page.getByRole('heading', { name: 'gumroad-nursery', level: 1 })).toBeVisible();
});

test('marking an entry live does not create a share link', async ({ page }) => {
  const expectUnshared = async () => {
    const roll = await newestRoll(page);
    await page.goto(`/rolls/${roll.id}`);
    await expect(page.getByRole('button', { name: 'Create share link' })).toBeVisible();
  };
  await expectUnshared();
  await createPublication(page, uniqueChannel('Live artwork'), { subject: 'artwork', status: 'live' });
  await expectUnshared();
});
