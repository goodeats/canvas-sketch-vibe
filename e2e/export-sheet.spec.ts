import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

function shown(page: Page) {
  return page.locator('#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible');
}

async function openLabControls(page: Page) {
  const exportButton = shown(page).getByRole('button', { name: 'Export' });
  if (await exportButton.isVisible()) return;
  await page.getByRole('button', { name: 'Open controls' }).click();
  await expect(shown(page).getByRole('button', { name: 'Export' })).toBeVisible();
}

test('roll detail Export Sheet downloads with attachment filename and metadata', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const listed = await page.request.get('/api/rolls');
  const body = (await listed.json()) as {
    rolls: { id: string; seed: string; canvasWidth: number; canvasHeight: number; recipe: string }[];
  };
  const roll = body.rolls.find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll missing');

  const download = await page.request.get(`/api/rolls/${roll.id}.png?download=1&metadata=1`);
  expect(download.status()).toBe(200);
  const disposition = download.headers()['content-disposition'] ?? '';
  expect(disposition).toContain('attachment');
  expect(disposition).toMatch(/traingles-field-notes-epsilon-seed-\d+x\d+\.png/);
  const png = Buffer.from(await download.body());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.includes(Buffer.from('traingles'))).toBe(true);

  const display = await page.request.get(`/api/rolls/${roll.id}.png`);
  expect(display.headers()['content-disposition'] ?? '').toContain('inline');

  const print = await page.request.get(
    `/api/rolls/${roll.id}.png?download=1&size=12x18&dpi=150&metadata=0`
  );
  expect(print.status()).toBe(200);
  expect(print.headers()['content-disposition'] ?? '').toMatch(/poster-12x18-150dpi/);
  const printPng = Buffer.from(await print.body());
  expect(printPng.readUInt32BE(16)).toBe(1800);
  expect(printPng.readUInt32BE(20)).toBe(2700);

  const stripped = printPng;
  expect(stripped.includes(Buffer.from('traingles\0'))).toBe(false);

  await page.goto(`/rolls/${roll.id}`);
  await expect(page.getByRole('heading', { name: 'field-notes' })).toBeVisible({ timeout: 15_000 });
  await page.locator('.app-detail-desktop-only').getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByTestId('export-filename-preview')).toContainText('traingles-field-notes');
  const sizeTrigger = dialog.getByLabel('Size');
  await sizeTrigger.click();
  await page.getByRole('option', { name: 'Print Export' }).click();
  await expect(dialog.getByTestId('print-export-presets')).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByTestId('print-export-preset-18x24')).toContainText('5400 × 7200');
  await expect(dialog.getByTestId('print-export-preset-mug-11oz')).toContainText('2700 × 1100');
  await expect(dialog.getByTestId('print-export-preset-sticker-5x5')).toContainText('1500 × 1500');
  await expect(page).not.toHaveURL(/\?view=/);
  await page.screenshot({ path: '/opt/cursor/artifacts/export-sheet-print-presets-desktop.png', fullPage: true });
  await page.screenshot({ path: '/opt/cursor/artifacts/export-sheet-roll-desktop.png', fullPage: true });
});

test('lab Cmd/Ctrl+S quick-exports without saving the HTML page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible({ timeout: 20_000 });
  await openLabControls(page);

  const exportResponse = page.waitForResponse(
    (response) => response.url().includes('/api/lab/export') && response.request().method() === 'POST'
  );
  await shown(page).getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Download' }).click();
  expect((await exportResponse).status()).toBe(200);
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: /Exported traingles-/ })).toBeVisible({
    timeout: 15_000
  });

  const quick = page.waitForResponse(
    (response) => response.url().includes('/api/lab/export') && response.request().method() === 'POST'
  );
  await page.keyboard.press('Control+s');
  expect((await quick).status()).toBe(200);
  await expect(page).toHaveURL(/\/lab/);
  await page.screenshot({ path: '/opt/cursor/artifacts/export-sheet-lab-desktop.png', fullPage: true });
});

test('artwork detail exposes the same Export Sheet', async ({ page }) => {
  const listed = await page.request.get('/api/rolls');
  const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
  const roll = body.rolls.find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll missing');

  await page.goto(`/artworks/${roll.id}`);
  await page.getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('export-filename-preview')).toContainText('traingles-');
  await page.screenshot({ path: '/opt/cursor/artifacts/export-sheet-artwork-desktop.png', fullPage: true });
});