import { test, expect } from '@playwright/test';
test('sketch history groups typing and restores a deleted layer', async ({ page }) => {
  await page.goto('/new', { waitUntil: 'networkidle' });
  const undo = page.getByRole('button', { name: 'Undo', exact: true }).first();
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  const layers = page.getByRole('textbox', { name: /Layer name for/ });
  await expect(undo).toBeDisabled();
  await page.getByRole('button', { name: 'Add layer' }).click();
  const layer = layers.nth(1);
  await layer.fill('Sky');
  await layer.fill('Sky blue');
  const nativeUndo = await layer.evaluate((input) =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
    )
  );
  expect(nativeUndo).toBe(true);
  await undo.click();
  await expect(layer).toHaveValue('Layer 2');
  await page.keyboard.press('Meta+Shift+z');
  await expect(layer).toHaveValue('Sky blue');
  await page.getByLabel('Delete variant', { exact: true }).nth(1).click();
  await expect(layers).toHaveCount(1);
  await page.locator('[data-sonner-toast]').getByText('Undo').click();
  await expect(layer).toHaveValue('Sky blue');
  await redo.click();
  await expect(layers).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(layer).toHaveValue('Sky blue');
  await page.keyboard.press('Control+y');
  await expect(layers).toHaveCount(1);
  await page.keyboard.press('Meta+z');
  await layer.fill('Cloud');
  await expect(redo).toBeDisabled();
});

test('returning to saved content allows switching sketches and clears redo', async ({ page }) => {
  await page.goto('/sketches/bands-triangle-field', { waitUntil: 'networkidle' });
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await page.getByRole('button', { name: 'Add layer' }).click();
  await undo.click();
  await expect(redo).toBeEnabled();
  await page.getByRole('tab', { name: /Starters/ }).click();
  await page.locator('a[href="/sketches/burst-triangle-field"]').first().click();
  await expect(page).toHaveURL('/sketches/burst-triangle-field');
  await expect(redo).toBeDisabled();
  await expect(undo).toBeDisabled();
});
