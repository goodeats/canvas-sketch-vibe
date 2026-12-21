import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

function shown(page: Page) {
  return page.locator('#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible');
}

async function openControls(page: Page) {
  const save = shown(page).getByRole('button', { name: 'Save as roll' });
  if (await save.isVisible()) return;
  await page.getByRole('button', { name: 'Open controls' }).click();
  await expect(shown(page).getByRole('button', { name: 'Save as roll' })).toBeVisible();
}

async function openLab(page: Page) {
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-lab-preview] img')).toBeVisible({ timeout: 20_000 });
  await openControls(page);
}

test.describe('Lab document hotkeys (PAT-303)', () => {
  test.beforeEach(async ({ context }) => {
    // Paste runs from native paste events / the in-session copy buffer, never clipboard-read.
    await context.grantPermissions(['clipboard-write']);
  });

  test('edit → undo → redo and continuous canvas-width edits coalesce', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLab(page);
    const panel = shown(page);
    await page.getByRole('tab', { name: 'Piece', exact: true }).click();
    const width = panel.getByLabel('Canvas width', { exact: true });
    const original = await width.inputValue();

    await width.fill('900');
    await width.blur();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(width).toHaveValue(original);
    await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(width).toHaveValue('900');

    await page.locator('[data-lab-preview]').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('ControlOrMeta+KeyZ');
    await expect(width).toHaveValue(original);
    await page.keyboard.press('ControlOrMeta+Shift+KeyZ');
    await expect(width).toHaveValue('900');

    await width.fill('910');
    await width.fill('920');
    await width.fill('930');
    await width.blur();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(width).toHaveValue('900');
  });

  test('copy/paste layer and recipe; Mod+C in seed copies text', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLab(page);
    const panel = shown(page);

    await panel.getByRole('button', { name: /Layer 1 actions/i }).click();
    await page.getByRole('menuitem', { name: 'Copy layer' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Layer copied' })).toBeVisible();

    const layerRows = panel.locator('section[data-lab-path^="layers."]');
    const before = await layerRows.count();
    await page.locator('[data-lab-preview]').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('ControlOrMeta+KeyV');
    await expect(layerRows).toHaveCount(before + 1);

    const seed = panel.getByRole('textbox', { name: 'Seed', exact: true });
    await seed.fill('hotkey-seed-text');
    await seed.selectText();
    await page.keyboard.press('ControlOrMeta+KeyC');
    await page.getByRole('tab', { name: 'Piece', exact: true }).click();
    const name = panel.getByRole('textbox', { name: 'Name', exact: true });
    await name.fill('');
    await name.click();
    await page.keyboard.press('ControlOrMeta+KeyV');
    await expect(name).toHaveValue('hotkey-seed-text');
    await expect(layerRows).toHaveCount(before + 1);
    await name.blur();

    await page.evaluate(async () => {
      const recipe = {
        schemaVersion: 1,
        name: 'pasted-recipe',
        canvas: { width: 320, height: 200, background: '#102a43' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 10, max: 20, format: 'percent', basis: 'canvas-width' },
              palette: ['#ffffff'],
              fill: { basis: 'palette-random' }
            }
          }
        ]
      };
      const envelope = {
        traingles: 'lab-clipboard',
        version: 1,
        kind: 'recipe',
        engineVersion: '2.0.0',
        payload: recipe
      };
      await navigator.clipboard.writeText(JSON.stringify(envelope));
    });
    await seed.blur();
    await page.locator('[data-lab-preview]').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('ControlOrMeta+KeyV');
    await expect(panel.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('pasted-recipe');
  });

  test('opening the layer menu never reads the clipboard; Paste uses the in-session buffer', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLab(page);
    const panel = shown(page);
    await page.evaluate(() => {
      const target = window as Window & { clipboardReads?: number };
      target.clipboardReads = 0;
      Object.defineProperty(navigator.clipboard, 'readText', {
        configurable: true,
        value: () => {
          target.clipboardReads = (target.clipboardReads ?? 0) + 1;
          return Promise.reject(new Error('clipboard read was not expected'));
        }
      });
    });
    const readCount = () =>
      page.evaluate(() => (window as Window & { clipboardReads?: number }).clipboardReads ?? 0);
    const layerRows = panel.locator('section[data-lab-path^="layers."]');
    const before = await layerRows.count();

    await panel.getByRole('button', { name: /Layer 1 actions/i }).click();
    await expect(page.getByRole('menuitem', { name: 'Paste' })).toBeEnabled();
    await expect.poll(readCount).toBe(0);
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(layerRows).toHaveCount(before + 1);
    expect(await readCount()).toBe(0);

    await panel.getByRole('button', { name: /Layer 1 actions/i }).click();
    await page.getByRole('menuitem', { name: 'Copy layer' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Layer copied' })).toBeVisible();

    await panel.getByRole('button', { name: /Layer 1 actions/i }).click();
    await page.getByRole('menuitem', { name: 'Paste' }).click();
    await expect(layerRows).toHaveCount(before + 2);
    expect(await readCount()).toBe(0);
  });

  test('Mod+D at 8 layers toasts the cap; Mod+S downloads; Mod+K opens palette', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLab(page);
    const panel = shown(page);

    for (let i = 0; i < 7; i += 1) {
      const add = panel.getByRole('button', { name: 'Add layer' });
      if (await add.isDisabled()) break;
      await add.click();
    }
    await expect(panel.getByRole('button', { name: 'Add layer' })).toBeDisabled();
    await page.locator('[data-lab-preview]').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('ControlOrMeta+KeyD');
    await expect(
      page.locator('[data-sonner-toast]').filter({ hasText: 'Layer limit reached (8)' })
    ).toBeVisible();

    const exportResponse = page.waitForResponse(
      (response) => response.url().includes('/api/lab/export') && response.request().method() === 'POST'
    );
    await page.keyboard.press('ControlOrMeta+KeyS');
    expect((await exportResponse).status()).toBe(200);

    await page.keyboard.press('ControlOrMeta+KeyK');
    await expect(page.getByRole('combobox', { name: 'Find a control' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-lab-composer-palette]')).toHaveCount(0);
  });

  test('phone viewport Undo/Redo buttons are large enough', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/lab?preset=layered-stroke');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-lab-preview] img')).toBeVisible({ timeout: 20_000 });
    const undo = page.locator('[data-lab-undo]');
    const redo = page.locator('[data-lab-redo]');
    await expect(undo).toBeVisible();
    await expect(redo).toBeVisible();
    expect((await undo.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect((await redo.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect((await undo.boundingBox())?.width).toBeGreaterThanOrEqual(44);
  });
});
