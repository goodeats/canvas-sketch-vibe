import { expect, type Page, test } from '@playwright/test';

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((image) =>
        image.complete && image.naturalWidth > 0
          ? Promise.resolve()
          : new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            })
      )
    );
  });
  // Cached images are decoded before hydration, so the fade-in state lands on the next commit.
  await page.waitForFunction(() =>
    [...document.images].every((image) => getComputedStyle(image).opacity === '1' || image.naturalWidth === 0)
  );
}

async function openThemed(page: Page, url: string, theme: 'light' | 'dark', viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ colorScheme: theme });
  await page.context().addCookies([{ name: 'theme', value: theme, url }]);
  await page.goto(url);
  await settle(page);
}

test.describe('gallery screenshots', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ request }) => {
    const listed = await request.get('http://localhost:5173/api/rolls');
    const body = (await listed.json()) as { rolls: { id: string; seed: string; starred: boolean }[] };
    const starredSeeds = new Set(['beta-seed', 'delta-seed']);
    for (const roll of body.rolls) {
      const starred = starredSeeds.has(roll.seed);
      if (roll.starred === starred) continue;
      await request.post(`http://localhost:5173/api/rolls/${roll.id}/star`, {
        data: { starred },
        headers: { 'content-type': 'application/json', accept: 'application/json' }
      });
    }
  });

  for (const theme of ['light', 'dark'] as const) {
    for (const [size, viewport] of [
      ['desktop', desktop],
      ['phone', phone]
    ] as const) {
      test(`/ home ${theme} ${size}`, async ({ page }) => {
        await openThemed(page, 'http://localhost:5173/', theme, viewport);
        await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
        await expect(page).toHaveScreenshot(`home-${theme}-${size}.png`, { animations: 'disabled' });
      });

      test(`/rolls ${theme} ${size}`, async ({ page }) => {
        await openThemed(page, 'http://localhost:5173/rolls', theme, viewport);
        await expect(page.getByRole('heading', { name: 'Recent' })).toBeVisible();
        await expect(page).toHaveScreenshot(`rolls-${theme}-${size}.png`, { animations: 'disabled' });
      });

      test(`/rolls detail ${theme} ${size}`, async ({ page }) => {
        const listed = await page.request.get('http://localhost:5173/api/rolls');
        const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
        const roll = body.rolls.find((item) => item.seed === 'epsilon-seed');
        if (!roll) throw new Error('seeded roll was not listed');
        await openThemed(page, `http://localhost:5173/rolls/${roll.id}`, theme, viewport);
        await expect(page.getByRole('heading', { name: 'field-notes' })).toBeVisible();
        await expect(page).toHaveScreenshot(`roll-detail-${theme}-${size}.png`, {
          animations: 'disabled',
          mask: [page.locator('code')]
        });
      });

      test(`/lab ${theme} ${size}`, async ({ page }) => {
        await openThemed(page, 'http://localhost:5173/lab', theme, viewport);
        await expect(page.getByRole('heading', { name: 'Start a piece' })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Blank canvas/ })).toBeVisible();
        await expect(page.getByRole('button', { name: /^From a preset/ })).toBeVisible();
        await expect(page).toHaveScreenshot(`lab-${theme}-${size}.png`, { animations: 'disabled' });
      });

      test(`/lab roll ${theme} ${size}`, async ({ page }) => {
        const listed = await page.request.get('http://localhost:5173/api/rolls');
        const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
        const roll = body.rolls.find((item) => item.seed === 'epsilon-seed');
        if (!roll) throw new Error('seeded roll was not listed');
        await openThemed(page, `http://localhost:5173/lab?rollId=${roll.id}`, theme, viewport);
        await expect(page.locator('[data-lab-preview] img')).toBeVisible();
        if (size === 'phone') await page.getByRole('button', { name: 'Open controls' }).click();
        const details = page.locator(
          '#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible'
        );
        await expect(details.getByRole('button', { name: 'Save roll' })).toBeVisible();
        await details.getByRole('tab', { name: 'Piece', exact: true }).click();
        await expect(details.getByLabel('Seed', { exact: true })).toHaveValue('epsilon-seed');
        await expect(page).toHaveScreenshot(`lab-roll-${theme}-${size}.png`, { animations: 'disabled' });
      });

      test(`/rolls thread ${theme} ${size}`, async ({ page }) => {
        const listed = await page.request.get('http://localhost:5173/api/rolls?limit=60');
        const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
        const roll = body.rolls.find((item) => item.seed === 'thread-0');
        if (!roll) throw new Error('seeded thread root was not listed');
        await openThemed(page, `http://localhost:5173/rolls/${roll.id}`, theme, viewport);
        if (size === 'phone') await page.getByRole('button', { name: 'Open details' }).click();
        const thread = page.getByRole('region', { name: 'Thread' });
        await thread.scrollIntoViewIfNeeded();
        await expect(thread).toBeVisible();
        await expect(thread.getByText('thread-1')).toBeVisible();
        const thumb = thread.locator('[data-thread-thumb]').first();
        await expect(thumb).toBeVisible();
        await expect
          .poll(() => thumb.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
        await expect(thread).toHaveScreenshot(`roll-thread-${theme}-${size}.png`, { animations: 'disabled' });
      });

      test(`/login ${theme} ${size}`, async ({ page }) => {
        await openThemed(page, 'http://localhost:3101/login', theme, viewport);
        await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
        await expect(page).toHaveScreenshot(`login-${theme}-${size}.png`, { animations: 'disabled' });
      });
    }
  }
});

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of [
    ['laptop', { width: 1024, height: 768 }],
    ['tablet', { width: 820, height: 1180 }]
  ] as const) {
    test(`/lab actions ${theme} ${size}`, async ({ page }) => {
      await openThemed(page, 'http://localhost:5173/lab?preset=grid-minimal', theme, viewport);
      await expect(page.locator('[data-lab-preview] img')).toBeVisible();
      if (viewport.width < 1024) await page.getByRole('button', { name: 'Open controls' }).click();
      const details = page.locator(
        '#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible'
      );
      await details.getByRole('tab', { name: 'Piece', exact: true }).click();
      await details.getByLabel('Seed', { exact: true }).fill('actions');
      await settle(page);
      await expect(details.getByRole('button', { name: 'Save roll' }).getByText('Save roll')).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`lab-actions-${theme}-${size}.png`, { animations: 'disabled' });
    });
  }
}

for (const [size, viewport] of [['desktop', desktop], ['phone', phone]] as const) {
  test(`/lab selected layer inspector ${size}`, async ({ page }) => {
    await openThemed(page, 'http://localhost:5173/lab?preset=layered-stroke', 'light', viewport);
    const preview = page.locator('[data-lab-preview] img');
    await expect(preview).toBeVisible();
    const originalPreview = await preview.getAttribute('src');
    if (size === 'phone') await page.getByRole('button', { name: 'Open controls' }).click();
    const details = page.locator('#app-details-docked:visible, #app-details-panel:visible');
    await details.getByRole('tab', { name: 'Piece', exact: true }).click();
    await details.getByLabel('Seed', { exact: true }).fill('inspectr');
    await expect(preview).not.toHaveAttribute('src', originalPreview ?? '');
    await settle(page);
    await details.getByRole('tab', { name: 'Layers', exact: true }).click();
    const layers = details.getByRole('region', { name: 'Layers', exact: true });
    await layers.getByRole('button', { name: /^stroke / }).click();
    const inspector = details.getByRole('region', { name: 'Selected layer inspector' });
    if (size === 'phone') await inspector.locator('summary').filter({ hasText: /^Layout(?:\s*·|$)/ }).click();
    await inspector.locator('summary').filter({ hasText: /^Size(?:\s*·|$)/ }).click();
    await expect(inspector.getByLabel('Size max')).toHaveValue('11');
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`lab-inspector-${size}.png`, { animations: 'disabled' });
  });
}
