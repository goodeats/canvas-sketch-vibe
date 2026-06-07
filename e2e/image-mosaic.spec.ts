import { expect, test } from '@playwright/test';

async function waitForMosaicCanvas(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.width <= 8 || canvas.height <= 8) {
      return false;
    }

    return canvas.toDataURL('image/png').length > 5_000;
  });
}

test.describe('Image mosaic example', () => {
  test('example-image-mosaic renders a stable non-empty canvas', async ({ page }) => {
    await page.goto('/#/sketches/example-image-mosaic');
    await page.getByRole('tab', { name: 'Focus' }).waitFor({ state: 'visible' });
    await waitForMosaicCanvas(page);

    const canvas = page.locator('canvas').first();
    const firstRender = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));

    expect(firstRender).toMatch(/^data:image\/png;base64,/);

    await page.reload();
    await page.getByRole('tab', { name: 'Focus' }).waitFor({ state: 'visible' });
    await waitForMosaicCanvas(page);

    const secondRender = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));
    expect(secondRender).toBe(firstRender);
  });
});
