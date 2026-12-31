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

test('the artwork catalog lists rolls with provenance and variant summary', async ({ page }) => {
  const roll = await newestRoll(page);
  await page.goto('/artworks');
  await expect(page.getByRole('heading', { name: 'Artworks', level: 1 })).toBeVisible();
  const card = page.getByRole('link').filter({ hasText: roll.seed }).first();
  await expect(card).toBeVisible();
  await expect(card).toContainText(roll.recipe);
  await expect(card).toContainText(`engine ${roll.engineVersion}`);
  await expect(card).not.toContainText('No file variants yet');
  await expect(card).not.toContainText('No curation notes yet.');
  await expect(card.locator('img')).toHaveCSS('object-fit', 'contain');
});

test('curation notes save, reload, and appear on the catalog card', async ({ page }) => {
  const roll = await newestRoll(page);
  await page.goto(`/artworks/${roll.id}`);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByText(roll.seed, { exact: false }).first()).toBeVisible();
  await expect(page.getByText(`engine ${roll.engineVersion}`).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Provenance' })).toBeVisible();

  const notes = `Selected for the winter set. ${roll.seed}`;
  await page.getByRole('textbox', { name: 'Notes' }).fill(notes);
  await page.getByRole('button', { name: 'Save curation notes' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toHaveText(
    'Curation notes saved.'
  );
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveValue(notes);

  await page.goto('/artworks');
  await expect(page.getByRole('link').filter({ hasText: roll.seed }).first()).toContainText(notes);
});

test('a file variant can be added, reloaded, and deleted without deleting the roll', async ({ page }) => {
  const roll = await newestRoll(page);
  await page.goto(`/artworks/${roll.id}`);
  await expect(page.getByRole('heading', { name: 'File variants' })).toBeVisible();

  await page.getByLabel('Pixel width').fill('1290');
  await page.getByLabel('Pixel height').fill('2796');
  await page.getByLabel('Label').fill('Phone wallpaper');
  await page.getByLabel('Aspect ratio').fill('9:16');
  await page.getByLabel('Print size').fill('18 × 24 in');
  await page.getByLabel('DPI').fill('300');
  await page.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toHaveText(
    'File variant added.'
  );
  await expect(page.getByText('Phone wallpaper')).toBeVisible();
  await expect(page.getByText('1290×2796 px · 9:16 · 300 DPI')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Phone wallpaper')).toBeVisible();
  await page.goto('/artworks');
  await expect(page.getByRole('link').filter({ hasText: roll.seed }).first()).toContainText(
    '1 variant · Phone wallpaper'
  );
  await page.goto(`/artworks/${roll.id}`);
  const variant = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Phone wallpaper' });
  page.on('dialog', (dialog) => dialog.accept());
  await variant.getByRole('button', { name: /Delete Phone wallpaper/ }).click();
  await expect(page.locator('[data-sonner-toast][data-type=success] [data-title]')).toHaveText(
    'File variant deleted. The roll is unchanged.'
  );
  await expect(page.getByText('Phone wallpaper')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: roll.recipe, level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: new RegExp(roll.seed) })).toBeVisible();
});

test('a missing artwork is a clear 404 with a way back', async ({ page }) => {
  await page.goto('/artworks/not-a-real-roll');
  await expect(page.getByRole('heading', { name: 'That artwork is not in the catalog.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Artworks' })).toHaveAttribute('href', '/artworks');
});
