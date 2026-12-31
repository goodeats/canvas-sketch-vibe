import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { expect, test } from '@playwright/test';
import { openAppStore } from '../server/persistence/index.js';

function seed(count: number) {
  const store = openAppStore(join(tmpdir(), 'canvas-sketch-vibe-playwright', 'art.sqlite'));
  try {
    const revision = store.getRevision('night-grid');
    const batch = store.createBatch({
      name: 'Night studies ' + count,
      source: 'script',
      spec: { base: 'night-grid' }
    });
    for (let i = 0; i < count; i++) {
      const seed = 'study-' + count + '-' + i;
      store.addRoll({
        revisionId: revision.revisionId,
        engineVersion: revision.engineVersion,
        batchId: batch.id,
        seed,
        itemCount: 1,
        pngWidth: 64,
        png: renderPng(renderSvg(generate(revision.recipe, seed)))
      });
    }
    return batch;
  } finally {
    store.close();
  }
}
test('keyboard decisions, undo and bulk review control library visibility', async ({ page }, info) => {
  const batch = seed(120);
  await page.goto('/batches');
  await page
    .getByRole('link', { name: /Night studies 120/ })
    .first()
    .click();
  const selected = page.locator('button[aria-label^="Select study"][aria-pressed=true]');
  await expect(selected).toBeVisible();
  const kept = await selected.getAttribute('aria-label');
  await info.attach('desktop', { body: await page.screenshot(), contentType: 'image/png' });
  await page.route(
    '**/api/batches/*/triage',
    (route) => route.fulfill({ status: 409, json: { message: 'Review conflict' } }),
    { times: 1 }
  );
  await page.keyboard.press('x');
  await expect(page.getByRole('alert').filter({ hasText: 'Review conflict' })).toBeVisible();
  await expect(selected).toHaveAttribute('aria-label', kept ?? '');
  await page.keyboard.press('k');
  await expect(page.getByRole('button', { name: /kept 1/i })).toBeVisible();
  const beforeStep = await selected.getAttribute('aria-label');
  await page.keyboard.press('ArrowRight');
  await expect(selected).not.toHaveAttribute('aria-label', beforeStep ?? '');
  const rejected = await selected.getAttribute('aria-label');
  await page.keyboard.press('x');
  await expect(page.getByRole('button', { name: /rejected 1/i })).toBeVisible();
  await page.keyboard.press('u');
  await expect(selected).toHaveAttribute('aria-label', rejected ?? '');
  await page.setViewportSize({ width: 390, height: 844 });
  await selected.click();
  await expect(page.getByText('Re-roll from this')).toBeVisible();
  await info.attach('mobile', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByText('Bulk actions').click();
  page.once('dialog', (d) => d.accept());
  await page.getByText('Reject remaining unreviewed').click();
  await expect
    .poll(async () => (await (await page.request.get('/api/batches/' + batch.id)).json()).counts.rejected)
    .toBe(119);
  await page.goto('/rolls');
  await expect(
    page.getByRole('link', { name: 'night-grid, seed ' + kept?.slice(7), exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'night-grid, seed ' + rejected?.slice(7), exact: true })
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Show rejected' }).click();
  await expect(
    page.getByRole('link', { name: 'night-grid, seed ' + rejected?.slice(7), exact: true })
  ).toBeVisible();
  await page.goto('/artworks');
  await expect(
    page
      .getByRole('link')
      .filter({ hasText: kept?.slice(7) })
      .first()
  ).toBeVisible();
});
test('compact sheet stays below 3 MB warm without roll PNGs', async ({ page }) => {
  const batch = seed(300);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  const png: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/rolls\/.*\.png/.test(r.url())) png.push(r.url());
  });
  await page.goto('/batches/' + batch.id);
  await page.waitForLoadState('networkidle');
  const scan = async () => {
    const seen = await page.locator('[data-batch-grid]').evaluate(async (grid) => {
      if (!grid.clientHeight) throw Error('Contact sheet has no height');
      const images = new Set<string>();
      for (let y = 0; y < grid.scrollHeight; y += grid.clientHeight) {
        grid.scrollTop = y;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (const image of grid.querySelectorAll('img')) images.add(image.src);
        await Promise.all(Array.from(grid.querySelectorAll('img'), (image) => image.decode()));
      }
      grid.scrollTop = 0;
      return images.size;
    });
    expect(seen).toBe(300);
  };
  await scan();
  await page.reload();
  await page.waitForLoadState('networkidle');
  await scan();
  await page.waitForLoadState('networkidle');
  expect(
    await page
      .locator('img[src*=".thumb.webp"]')
      .first()
      .evaluate((el) => (el as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0);
  const bytes = await page.evaluate(() =>
    ['navigation', 'resource']
      .flatMap((type) => performance.getEntriesByType(type) as PerformanceResourceTiming[])
      .reduce((n, r) => n + r.transferSize, 0)
  );
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(3000000);
  expect(png).toEqual([]);
});

test('mobile batch fullscreen steps through rolls, copies the saved recipe, and restores the grid', async ({
  page,
  context
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const batch = seed(20);
  await page.goto(`/batches/${batch.id}`);
  const grid = page.locator('[data-batch-grid]');
  await grid.evaluate((element) => {
    element.scrollTop = 240;
  });
  const expand = grid.getByRole('button', { name: 'View Roll, seed study-20-9 fullscreen' });
  await expand.scrollIntoViewIfNeeded();
  const top = await grid.evaluate((element) => element.scrollTop);
  expect(top).toBeGreaterThan(0);
  await expand.click();

  const viewer = page.getByRole('dialog');
  await expect(viewer).toHaveAccessibleName('Roll, seed study-20-9');
  await expect(viewer).toHaveCSS('height', '844px');
  await expect(viewer).toHaveCSS('width', '390px');
  await expect(viewer.getByRole('textbox', { name: 'Saved recipe' })).toHaveCount(0);
  await expect
    .poll(() => viewer.getByRole('img').evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('batch-fullscreen.png') });

  const firstRecipe = page.waitForResponse(/\/api\/rolls\/[^/]+\.json$/);
  await viewer.getByRole('button', { name: 'JSON', exact: true }).click();
  const recipe = viewer.getByRole('textbox', { name: 'Saved recipe' });
  const first = await firstRecipe;
  const { recipe: saved } = await first.json();
  await expect(recipe).toHaveValue(JSON.stringify(saved, null, 2));
  await viewer.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(JSON.stringify(saved, null, 2));
  await page.screenshot({ path: info.outputPath('batch-recipe-json.png') });

  const nextRecipe = page.waitForResponse(/\/api\/rolls\/[^/]+\.json$/);
  await viewer.getByRole('button', { name: 'Next roll' }).click();
  await expect(viewer).not.toHaveAccessibleName('Roll, seed study-20-9');
  expect((await nextRecipe).url()).not.toBe(first.url());
  await expect(recipe).toHaveValue(JSON.stringify(saved, null, 2));
  await viewer.getByRole('button', { name: 'Previous roll' }).click();
  await expect(viewer).toHaveAccessibleName('Roll, seed study-20-9');

  await viewer.getByRole('button', { name: 'Exit fullscreen' }).click();
  await expect(viewer).toBeHidden();
  await expect(expand).toBeFocused();
  expect(await grid.evaluate((element) => element.scrollTop)).toBe(top);
  await expect(page).toHaveURL(`/batches/${batch.id}`);
});

test('mobile batch dialog opens the selected roll batch', async ({ page }) => {
  const batch = seed(6);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route('**/api/batches', async (route) => {
    const { rollId } = route.request().postDataJSON();
    if (!rollId) return route.fulfill({ status: 503, json: { message: 'DeepSeek unavailable' } });
    return route.fulfill({ json: { batchId: batch.id } });
  });
  await page.goto('/batches');
  await page.getByRole('button', { name: 'New batch' }).click();
  const dialog = page.getByRole('dialog');
  const run = dialog.getByRole('button', { name: 'Run batch' });
  if (await dialog.getByRole('button', { name: 'From prompt' }).isDisabled()) {
    await expect(dialog.getByRole('status')).toContainText('AI prompts and edits are unavailable');
    await expect(dialog.getByLabel('Variation', { exact: true })).toBeDisabled();
  } else {
    await dialog.getByLabel('Art direction').fill('Evening light');
    await run.click();
    await expect(dialog.getByRole('alert')).toContainText('DeepSeek unavailable');
    await dialog.getByRole('button', { name: 'From roll' }).click();
    await expect(dialog.getByLabel('What should change?')).toHaveValue('Evening light');
  }
  const source = dialog.getByRole('button', { name: /recent roll 1$/ });
  await expect(source).toContainText('recent roll 1');
  await source.click();
  await run.click();
  await expect(page).toHaveURL(`/batches/${batch.id}`);
  await expect(page.locator('[data-batch-grid]')).toBeVisible();
});
