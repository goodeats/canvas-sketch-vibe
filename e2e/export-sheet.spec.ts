import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

function shown(page: Page) {
  return page.locator('#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible');
}

async function openLabControls(page: Page) {
  const exportButton = shown(page).getByRole('button', { name: 'Export' });
  if (await exportButton.isVisible()) return;
  await page.getByRole('button', { name: 'Open details' }).click();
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
  expect(print.headers()['content-disposition'] ?? '').toMatch(/1800x2700-150dpi/);

  const stripped = Buffer.from(await print.body());
  expect(stripped.includes(Buffer.from('traingles\0'))).toBe(false);

  await page.goto(`/rolls/${roll.id}`);
  await page.locator('.app-detail-desktop-only').getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('export-filename-preview')).toContainText('traingles-field-notes');
  await expect(page).not.toHaveURL(/\?view=/);
  await page.screenshot({ path: '/opt/cursor/artifacts/export-sheet-roll-desktop.png', fullPage: true });
});

test('lab Cmd/Ctrl+S quick-exports without saving the HTML page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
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