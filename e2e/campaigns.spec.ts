import { expect, type Page, test } from '@playwright/test';

function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createCampaign(
  page: Page,
  name: string,
  options: {
    hypothesis?: string;
    metricLabel?: string;
    status?: string;
    offerName?: string;
  } = {}
) {
  await page.goto('/campaigns');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'New campaign' }).first().click();
  await page.getByLabel('Name').fill(name);
  if (options.offerName) {
    await page.getByLabel('Offer').selectOption({ label: options.offerName });
  }
  await page.getByLabel('Metric label').fill(options.metricLabel ?? 'clicks');
  await page.getByLabel('Status').selectOption(options.status ?? 'draft');
  await page.getByLabel('Hypothesis').fill(options.hypothesis ?? 'Calm copy wins.');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const toast = page.locator('[data-sonner-toast][data-type=success]');
  await expect(toast).toContainText('created');
  const href = await page.getByRole('link', { name: name, exact: true }).getAttribute('href');
  await expect(toast.getByRole('link', { name: 'View campaign' })).toHaveAttribute('href', href ?? 'missing');
  await expect(page.getByRole('button', { name: 'New campaign' }).first()).toBeFocused();
  await page.getByRole('button', { name: 'New campaign' }).first().click();
  await expect(page.getByLabel('Name')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New campaign' }).first()).toBeFocused();
}

async function openCampaign(page: Page, name: string) {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
}

test('create a campaign, add a variant, declare a winner, and reload', async ({ page }) => {
  const name = uniqueName('Angle test');
  await createCampaign(page, name, {
    hypothesis: 'Calm nursery beats bold graphic.',
    metricLabel: 'orders',
    offerName: 'nursery-digital-pack',
    status: 'active'
  });

  const card = page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('Calm nursery beats bold graphic.');
  await expect(card).toContainText('orders');

  await openCampaign(page, name);
  await page.getByLabel('Angle name').fill('calm nursery');
  await page.getByLabel('Channel').fill('Gumroad');
  await page.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.getByRole('status')).toContainText('Variant added');
  await expect(page.getByRole('table')).toContainText('calm nursery');
  await expect(page.getByRole('table')).toContainText('Gumroad');

  await page.locator('#winner-variant').selectOption({ label: 'calm nursery' });
  await page.getByRole('button', { name: 'Save winner' }).click();
  await expect(page.getByRole('status')).toContainText('Winner declared');
  await expect(page.getByText('Declared winner').first()).toBeVisible();

  await page.reload();
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Declared winner').first()).toBeVisible();
});

test('seeded campaign appears on offer detail and dashboard links to campaigns', async ({ page }) => {
  await page.goto('/offers');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('link', { name: 'nursery-digital-pack', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'nursery-digital-pack', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'nursery-angle-test', exact: true })).toBeVisible();

  await page.goto('/dashboard');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.locator('#rolls-content').getByRole('link', { name: 'Campaigns', exact: true })).toHaveAttribute(
    'href',
    '/campaigns'
  );
});

test('missing campaign id shows a clear 404', async ({ page }) => {
  await page.goto('/campaigns/not-a-real-campaign');
  await expect(page.getByRole('heading', { name: 'That campaign does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Campaigns' })).toHaveAttribute(
    'href',
    '/campaigns'
  );
});

test('edit a variant, cancel restores defaults, and invalid metric shows an error', async ({ page }) => {
  const name = uniqueName('Variant editor');
  await createCampaign(page, name, {
    hypothesis: 'Extracted editor keeps save and cancel.',
    metricLabel: 'clicks',
    offerName: 'nursery-digital-pack',
    status: 'active'
  });

  await openCampaign(page, name);
  await page.getByLabel('Angle name').fill('calm nursery');
  await page.getByLabel('Channel').fill('Gumroad');
  await page.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.getByRole('status')).toContainText('Variant added');

  const variantRow = page.getByRole('listitem').filter({ hasText: 'calm nursery' }).first();
  const angleInput = variantRow.getByLabel('Angle name');
  const channelInput = variantRow.getByLabel('Channel');
  const metricInput = variantRow.getByLabel('clicks');

  await expect(angleInput).toHaveValue('calm nursery');
  await expect(channelInput).toHaveValue('Gumroad');

  await angleInput.fill('bold graphic');
  await channelInput.fill('Etsy');
  await metricInput.fill('12');
  await variantRow.getByRole('button', { name: 'Save variant' }).click();
  await expect(page.getByRole('status')).toContainText('Variant saved');
  await expect(page.getByRole('table')).toContainText('bold graphic');
  await expect(page.getByRole('table')).toContainText('Etsy');
  await expect(page.getByRole('table')).toContainText('12');

  await page.reload();
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const savedRow = page.getByRole('listitem').filter({ hasText: 'bold graphic' }).first();
  await expect(savedRow.getByLabel('Angle name')).toHaveValue('bold graphic');
  await expect(savedRow.getByLabel('Channel')).toHaveValue('Etsy');
  await expect(savedRow.getByLabel('clicks')).toHaveValue('12');

  await savedRow.getByLabel('Angle name').fill('should not stick');
  await savedRow.getByLabel('Channel').fill('should not stick');
  await savedRow.getByRole('button', { name: 'Cancel' }).click();
  await expect(savedRow.getByLabel('Angle name')).toHaveValue('bold graphic');
  await expect(savedRow.getByLabel('Channel')).toHaveValue('Etsy');

  await savedRow.getByLabel('clicks').fill('not-a-number');
  await savedRow.getByRole('button', { name: 'Save variant' }).click();
  await expect(page.getByRole('alert')).toContainText('Metric value must be a number.');
  await expect(savedRow.getByLabel('Angle name')).toHaveValue('bold graphic');
  await expect(page.getByRole('table')).toContainText('bold graphic');
});

test('invalid campaign keeps the draft in the dialog', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/campaigns');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const trigger = page.getByRole('button', { name: 'New campaign' }).first();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('Name');
  await field.fill('   ');
  await dialog.getByLabel('Metric label').fill('orders');
  await dialog.getByLabel('Hypothesis').fill('More orders');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Name is required');
  await expect(field).toHaveValue('   ');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(trigger).toBeFocused();
});
