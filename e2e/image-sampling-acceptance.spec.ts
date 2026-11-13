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

async function ensureFormMode(page: import('@playwright/test').Page) {
  if (await page.getByText('Layers').isVisible().catch(() => false)) {
    return;
  }

  await page.getByRole('button', { name: 'Edit sketch metadata' }).click();
  await page.getByRole('tab', { name: 'Form' }).click();
  await expect(page.getByText('Layers')).toBeVisible();
}

test.describe('Image sampling acceptance', () => {
  test.describe.configure({ mode: 'serial' });

  test('7.1 half-frame example exposes 50% layer frame controls', async ({ page }) => {
    await page.goto('/sketches/example-image-mosaic-half-frame');
    await waitForMosaicCanvas(page);
    await ensureFormMode(page);

    await page.getByRole('button', { name: 'Image settings' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Image settings' }).click();
    await expect(page.locator('#layer-frame-width')).toHaveValue('50');
    await expect(page.locator('#layer-frame-height')).toHaveValue('50');
  });

  test('7.4 image fit select is available on saved mosaic sketches', async ({ page }) => {
    await page.goto('/sketches/example-image-mosaic');
    await waitForMosaicCanvas(page);
    await ensureFormMode(page);

    const fitSelect = page.locator('#layer-image-fit-inline');
    await fitSelect.scrollIntoViewIfNeeded();
    await expect(fitSelect).toBeVisible();
    await fitSelect.click();
    await expect(page.getByRole('option', { name: 'None' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Cover' })).toBeVisible();
  });

  test('7.5 save is blocked when pixel fill has no source image', async ({ page }) => {
    await page.goto('/sketches/example-image-mosaic');
    await waitForMosaicCanvas(page);

    await page.getByRole('button', { name: 'Sketch', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Metadata & mode' }).click();
    // The popover opens above the trigger, so the JSON tab sits outside the viewport.
    await page.getByRole('tab', { name: 'JSON' }).evaluate((node: HTMLElement) => {
      node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1 }));
    });

    const textarea = page.locator('textarea.font-mono');
    await expect(textarea).toBeVisible();
    const json = JSON.parse(await textarea.inputValue());
    delete json.layers[0].sourceImages;
    delete json.layers[0].sourceImage;
    await textarea.fill(JSON.stringify(json, null, 2));
    await page.waitForTimeout(500);
    // Applying JSON resets the form. Change the name afterwards so Save is offered.
    await page.getByRole('button', { name: 'Sketch', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Metadata & mode' }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).evaluate((input: HTMLInputElement) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'Example Image Mosaic!');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /pixel sampling|source image/i })).toBeVisible();
  });

  test('7.2 export downloads a PNG for the mosaic sketch', async ({ page }) => {
    await page.goto('/sketches/example-image-mosaic');
    await waitForMosaicCanvas(page);
    await ensureFormMode(page);

    await page.getByRole('button', { name: 'Export settings' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Export settings' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export Example Image Mosaic/i }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.png$/i);
  });
});
