import { expect, test, type Page } from '@playwright/test';

/** Primary layout triangle-count control in the design-row inspector. */
function layoutCountInput(page: Page) {
  return page.locator('[id^="sidebar-layout-count-"]').first();
}

function layerNameInput(page: Page, layerName: string) {
  return page.getByRole('textbox', { name: new RegExp(`Layer name for ${layerName}`, 'i') });
}

test.describe('Multi-layer layout inspector', () => {
  test('new sketch: layer 1 layout count persists after editing layer 2', async ({ page }) => {
    await page.goto('/new', { waitUntil: 'networkidle' });

    const layoutCount = layoutCountInput(page);
    await layoutCount.waitFor({ state: 'visible' });

    await layoutCount.fill('5000');
    await expect(layoutCount).toHaveValue('5000');

    await page.getByRole('button', { name: 'Add layer' }).click();
    await expect(layerNameInput(page, 'Layer 2')).toBeVisible();

    await layoutCount.fill('8');
    await expect(layoutCount).toHaveValue('8');

    await layerNameInput(page, 'Layer 1').click();
    await expect(layoutCount).toBeVisible();
    await expect(layoutCount).toHaveValue('5000');
  });

  test('new sketch: design panels are not empty after switching back to layer 1', async ({ page }) => {
    await page.goto('/new', { waitUntil: 'networkidle' });

    const layoutCount = layoutCountInput(page);
    await layoutCount.waitFor({ state: 'visible' });
    await layoutCount.fill('120');

    await page.getByRole('button', { name: 'Add layer' }).click();
    await expect(layerNameInput(page, 'Layer 2')).toBeVisible();

    await layoutCount.fill('8');
    await layerNameInput(page, 'Layer 1').click();

    await expect(layoutCount).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add layout variant' })).toBeEnabled();

    const sizeMin = page.locator('[id^="sidebar-size-min-"]').first();
    await expect(sizeMin).toBeVisible();
  });

  test('layer toggles do not leak WebGL contexts', async ({ page }) => {
    const webglWarnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.text().includes('Too many active WebGL contexts')) {
        webglWarnings.push(msg.text());
      }
    });

    await page.goto('/new', { waitUntil: 'networkidle' });
    const layoutCount = layoutCountInput(page);
    await layoutCount.waitFor({ state: 'visible' });
    await layoutCount.fill('120');

    await page.getByRole('button', { name: 'Add layer' }).click();
    await expect(layerNameInput(page, 'Layer 2')).toBeVisible();

    await layoutCount.fill('8');

    for (let i = 0; i < 6; i += 1) {
      await layerNameInput(page, i % 2 === 0 ? 'Layer 1' : 'Layer 2').click();
      await page.waitForTimeout(250);
    }

    await expect(layoutCount).toBeVisible();
    expect(webglWarnings).toEqual([]);
  });

  test('add layer migrates sketch layout edits onto layer 1', async ({ page }) => {
    await page.goto('/new', { waitUntil: 'networkidle' });

    const layoutCount = layoutCountInput(page);
    await layoutCount.waitFor({ state: 'visible' });
    await layoutCount.fill('3333');

    await page.getByRole('button', { name: 'Add layer' }).click();
    await expect(layerNameInput(page, 'Layer 2')).toBeVisible();

    await layerNameInput(page, 'Layer 1').click();
    await expect(layoutCount).toHaveValue('3333');
  });
});
