import { expect, test } from '@playwright/test';

test.describe('Preview Focus / Board', () => {
  test('Focus canvas pixels match after Board tab round-trip (scripted sketch)', async ({ page }) => {
    await page.goto('/#/sketches/scripted-starburst');
    await page.getByRole('tab', { name: 'Focus' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      return canvas !== null && canvas.width > 8 && canvas.height > 8;
    });

    const canvas = page.locator('canvas').first();
    const before = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));

    await page.getByRole('tab', { name: 'Board' }).click();
    await expect(page.getByRole('toolbar', { name: 'Board zoom controls' })).toBeVisible();
    await expect(page.locator('[data-board-view] article').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Focus' }).click();
    await page.waitForTimeout(300);
    const after = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));

    expect(after).toBe(before);
  });
});
