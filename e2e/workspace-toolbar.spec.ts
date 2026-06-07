import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screenshotDir = path.join(__dirname, 'screenshots', 'workspace-toolbar');

test.describe('Unified workspace toolbar', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('canvas-sketch-vibe:workspace-subtitle-seen', '1');
    });
    await page.goto('/#/sketches/example-image-mosaic');
    await page.getByRole('tab', { name: 'Focus' }).waitFor({ state: 'visible' });
  });

  test('desktop toolbar screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const toolbar = page.locator('header').first();
    await expect(toolbar.getByText('Canvas Sketch Vibe')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save Changes' })).toBeVisible();

    await toolbar.screenshot({
      path: path.join(screenshotDir, 'toolbar-desktop.png')
    });
  });

  test('tablet toolbar screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 834, height: 1112 });
    await page.locator('header').first().screenshot({
      path: path.join(screenshotDir, 'toolbar-tablet.png')
    });
  });

  test('mobile toolbar screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('header').first().screenshot({
      path: path.join(screenshotDir, 'toolbar-mobile.png')
    });
  });

  test('full workspace desktop screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: path.join(screenshotDir, 'workspace-desktop.png'),
      fullPage: false
    });
  });
});
