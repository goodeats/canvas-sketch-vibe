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
  await page.getByLabel('Name').fill(name);
  if (options.offerName) {
    await page.getByLabel('Offer').selectOption({ label: options.offerName });
  }
  await page.getByLabel('Metric label').fill(options.metricLabel ?? 'clicks');
  await page.getByLabel('Status').selectOption(options.status ?? 'draft');
  await page.getByLabel('Hypothesis').fill(options.hypothesis ?? 'Calm copy wins.');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('status')).toContainText('created');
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

  const card = page.getByRole('listitem').filter({ hasText: name });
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
