import { expect, test } from '@playwright/test';

test.describe('Canvas dimensions', () => {
  test('new sketch preview uses default 1080×1920 frame', async ({ page }) => {
    await page.goto('/#/new');
    await page.getByLabel('Width').waitFor({ state: 'visible' });

    await expect(page.getByLabel('Width')).toHaveValue('1080');
    await expect(page.getByLabel('Height')).toHaveValue('1920');

    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      return canvas !== null && canvas.width > 8 && canvas.height > 8;
    });

    const frameAspect = await page.evaluate(() => {
      const frame = document.querySelector('[data-sketch-frame]');
      if (!frame) {
        return null;
      }

      const rect = frame.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }

      return rect.width / rect.height;
    });

    expect(frameAspect).not.toBeNull();
    expect(frameAspect!).toBeCloseTo(1080 / 1920, 2);
  });
});
