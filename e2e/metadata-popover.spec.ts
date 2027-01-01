import { expect, test } from '@playwright/test';

async function openSketchRoute(page: import('@playwright/test').Page) {
  await page.goto('/sketches/example-image-mosaic');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.width <= 8 || canvas.height <= 8) {
      return false;
    }
    return canvas.toDataURL('image/png').length > 5_000;
  });
}

async function openMetadataPopover(page: import('@playwright/test').Page) {
  const openInspector = page.getByRole('button', { name: 'Open inspector' });
  if (await openInspector.isVisible().catch(() => false)) {
    await openInspector.click();
  }
  const trigger = page.getByRole('button', { name: 'Sketch', exact: true });
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Metadata & mode' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return { dialog, trigger };
}

async function expectInsideViewport(page: import('@playwright/test').Page, dialog: import('@playwright/test').Locator) {
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error('Missing viewport size');
  }
  const box = await dialog.boundingBox();
  if (!box) {
    throw new Error('Expected the metadata popover to have a bounding box');
  }
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
}

for (const [name, width, height] of [
  ['phone', 375, 667],
  ['tablet', 768, 900],
  ['desktop', 1440, 900]
] as const) {
  test(`Metadata & mode stays in the viewport when reopened at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSketchRoute(page);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { dialog, trigger } = await openMetadataPopover(page);
      await expectInsideViewport(page, dialog);

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    }
  });
}

test('Metadata & mode scrolls internally on a short phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 480 });
  await openSketchRoute(page);

  const { dialog } = await openMetadataPopover(page);
  await expectInsideViewport(page, dialog);

  const scrollable = await dialog.evaluate((element) => ({
    overflowY: getComputedStyle(element).overflowY,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight
  }));
  expect(scrollable.overflowY).toBe('auto');
  expect(scrollable.scrollHeight).toBeGreaterThan(scrollable.clientHeight);

  const jsonTab = dialog.getByRole('tab', { name: 'JSON' });
  await jsonTab.scrollIntoViewIfNeeded();
  await expect(jsonTab).toBeVisible();
  await jsonTab.click();
  await expect(page.locator('textarea.font-mono')).toBeVisible();
});

for (const width of [375, 1440]) {
  test(`header and metadata share the sketch name at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openSketchRoute(page);
    const name = page.getByRole('textbox', { name: 'Sketch name', exact: true });
    await expect(name).toBeInViewport({ ratio: 1 });
    await name.fill('Morning mist');
    const { dialog } = await openMetadataPopover(page);
    const metadata = dialog.getByLabel('Name', { exact: true });
    await expect(metadata).toHaveValue('Morning mist');
    await metadata.fill('Evening mist');
    await page.keyboard.press('Escape');
    await expect(name).toHaveValue('Evening mist');
  });
}
