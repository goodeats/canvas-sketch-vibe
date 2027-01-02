import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { expect, type Page, test } from '@playwright/test';

type ListedRoll = { id: string; seed: string; engineVersion: string; parentRollId: string | null };

async function rolls(page: Page): Promise<ListedRoll[]> {
  const listed = await page.request.get('/api/rolls?limit=60');
  expect(listed.status()).toBe(200);
  const body = (await listed.json()) as { rolls: ListedRoll[] };
  return body.rolls;
}

async function rollBySeed(page: Page, seed: string): Promise<ListedRoll> {
  const match = (await rolls(page)).find((roll) => roll.seed === seed);
  if (!match) throw new Error(`missing seeded roll ${seed}`);
  return match;
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll('button')].some((button) =>
      Object.keys(button).some((key) => key.startsWith('__reactProps'))
    )
  );
}

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    width: window.innerWidth
  }));
  expect(overflow.root).toBeLessThanOrEqual(overflow.width);
  expect(overflow.body).toBeLessThanOrEqual(overflow.width);
}

test('a deep thread expands, continues, and stays on screen', async ({ page }) => {
  const root = await rollBySeed(page, 'thread-0');
  const thread = await page.request.get(`/api/rolls/${root.id}/thread`);
  expect(thread.status()).toBe(200);
  const body = (await thread.json()) as { children: { seed: string; children: { seed: string }[] }[] };
  expect(JSON.stringify(body)).toContain('thread-5');

  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/rolls/${root.id}`);
    if (width < 1024) await page.getByRole('button', { name: 'Open details' }).click();
    await expect(page.getByRole('region', { name: 'Thread' })).toBeVisible();
    await assertNoOverflow(page);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/rolls/${root.id}`);
  const rootThumb = page.locator('[data-seed="thread-0"] [data-thread-thumb]').first();
  await expect(rootThumb).toBeVisible();
  await expect
    .poll(() => rootThumb.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  const expander = page.getByRole('button', { name: /replies to thread-3/ });
  await expander.focus();
  await expander.press('Enter');
  await expect(expander).toHaveAttribute('aria-expanded', 'true');
  await expect(expander).toBeFocused();
  await expect(page.getByRole('link', { name: 'thread-4' })).toBeVisible();
  await expect(page.locator('[data-seed="thread-4"] [data-thread-thumb]').first()).toBeVisible();
  const thread4 = await rollBySeed(page, 'thread-4');
  await page.locator('[data-seed="thread-4"]').getByRole('link', { name: 'Continue thread' }).click();
  await expect(page).toHaveURL(new RegExp(`/rolls/${thread4.id}`));
  await expect(page.getByRole('link', { name: 'thread-5' })).toBeVisible();

  await page.goto(`/rolls/${root.id}`);
  const again = page.getByRole('button', { name: /replies to thread-3/ });
  await again.focus();
  await again.press('Enter');
  await again.press('Enter');
  await expect(again).toHaveAttribute('aria-expanded', 'false');
  await expect(again).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/rolls/${thread4.id}`);
  await page.getByRole('button', { name: 'Open details' }).click();
  await expect(page.getByRole('link', { name: 'thread-5' })).toBeVisible();
  const trail = page.getByRole('navigation', { name: 'Ancestor trail' });
  await expect(trail.locator('[data-thread-thumb]')).toHaveCount(4);
  await expect
    .poll(() => trail.locator('[data-thread-thumb]').first().evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await assertNoOverflow(page);
});

test('re-roll branches from a mid-thread node and focuses the child', async ({ page }) => {
  const mid = await rollBySeed(page, 'thread-2');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/rolls/${mid.id}`);
  await waitForHydration(page);
  await page
    .locator('.app-detail-desktop-only')
    .getByRole('button', { name: 'Re-roll', exact: true })
    .click();
  await page.waitForURL((url) => url.pathname.startsWith('/rolls/') && !url.pathname.endsWith(mid.id));
  const childId = new URL(page.url()).pathname.split('/').pop() ?? '';
  expect(childId).not.toBe(mid.id);
  const child = await page.request.get(`/api/rolls/${childId}`);
  expect(child.status()).toBe(200);
  const childBody = (await child.json()) as { roll: ListedRoll };
  expect(childBody.roll.parentRollId).toBe(mid.id);
  expect(childBody.roll.seed).not.toBe(mid.seed);
  await expect(page.getByText('new seed').first()).toBeVisible();
  await expect(
    page.locator(`[data-seed="${childBody.roll.seed}"] [data-thread-thumb]`).first()
  ).toBeVisible();

  const parent = await page.request.get(`/api/rolls/${mid.id}`);
  const parentBody = (await parent.json()) as { roll: ListedRoll };
  expect(parentBody.roll.seed).toBe('thread-2');
  expect(parentBody.roll.engineVersion).toBe(mid.engineVersion);

  await page.goto('/rolls');
  await expect(page.getByText(childBody.roll.seed)).toBeVisible();
});

test('re-roll onto the latest engine leaves the parent pin alone', async ({ page }) => {
  const gamma = await rollBySeed(page, 'gamma-seed');
  expect(gamma.engineVersion).toBe('1.0.0');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/rolls/${gamma.id}`);
  await waitForHydration(page);
  const options = page
    .locator('.app-detail-desktop-only')
    .getByRole('button', { name: 'Re-roll options for engine 1.0.0' });
  await options.focus();
  await options.press('Enter');
  await page.getByRole('menuitem', { name: `Use latest engine (${ENGINE_VERSION})` }).click();
  await page.waitForURL((url) => !url.pathname.endsWith(gamma.id));
  const childId = new URL(page.url()).pathname.split('/').pop() ?? '';
  const child = (await (await page.request.get(`/api/rolls/${childId}`)).json()) as { roll: ListedRoll };
  expect(child.roll.engineVersion).toBe(ENGINE_VERSION);
  expect(child.roll.parentRollId).toBe(gamma.id);
  expect(child.roll.seed).not.toBe(gamma.seed);
  const parent = (await (await page.request.get(`/api/rolls/${gamma.id}`)).json()) as { roll: ListedRoll };
  expect(parent.roll.engineVersion).toBe('1.0.0');
  expect(parent.roll.seed).toBe('gamma-seed');

  await page.goto(`/rolls/${gamma.id}`);
  await page.reload();
  await expect(page.getByText(child.roll.seed)).toBeVisible();
});

test('a root with no replies shows the empty thread, and unknown api paths stay JSON', async ({ page }) => {
  const epsilon = await rollBySeed(page, 'epsilon-seed');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/rolls/${epsilon.id}`);
  await expect(
    page.getByText('One frame so far. Save & re-roll to add more frames for the flipbook.')
  ).toBeVisible();

  const unknown = await page.request.get('/api/rolls/does-not-exist/nope', { headers: { accept: 'text/html' } });
  expect(unknown.status()).toBe(404);
  expect(unknown.headers()['content-type']).toContain('application/json');
  expect(await unknown.json()).toEqual({ message: 'Not found.' });
});
