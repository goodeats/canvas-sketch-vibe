import { expect, type Page, test } from '@playwright/test';

function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createPalette(
  page: Page,
  name: string,
  colors: string[] = ['#aabbcc', '#112233', '#ddeeff']
) {
  const response = await page.request.post('/api/saved-designs', {
    data: { kind: 'palette', name, colors }
  });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as { design: { id: string; name: string; colors: string[] } };
  return body.design;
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

test('lists saved designs with swatches, renames from the list, and reloads', async ({ page }) => {
  const name = uniqueName('List dusk');
  await createPalette(page, name, ['#264653', '#e76f51']);

  await page.goto('/saved-designs');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saved designs', level: 1 })).toBeVisible();

  const card = page.getByRole('listitem').filter({ hasText: name });
  await expect(card).toContainText('2 colors');
  await expect(card.getByRole('link', { name, exact: true })).toBeVisible();

  const renamed = `${name} edited`;
  await card.getByLabel('Rename').fill(renamed);
  await card.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('status')).toContainText('renamed');
  await page.reload();

  await expect(page.getByRole('link', { name: renamed, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
});

test('detail shows hex swatches, renames, and deletes with confirmation', async ({ page }) => {
  const name = uniqueName('Detail dusk');
  const design = await createPalette(page, name, ['#111111', '#abcdef']);

  await page.goto(`/saved-designs/${design.id}`);
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('#111111')).toBeVisible();
  await expect(page.getByText('#abcdef')).toBeVisible();

  const renamed = `${name} kept`;
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(renamed);
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('status')).toContainText('saved');
  await page.reload();
  await expect(page.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete this saved design' }).click();
  await page.waitForURL(/\/saved-designs$/);
  await expect(page.getByRole('link', { name: renamed, exact: true })).toHaveCount(0);
});

test('deleting from the index uses a clear confirmation and removes the card', async ({ page }) => {
  const name = uniqueName('Delete me');
  await createPalette(page, name);

  await page.goto('/saved-designs');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await expect(page.getByRole('status')).toContainText('Saved design deleted');
  await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
});

test('saved designs list and detail fit a phone screen at 360 and 390', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/saved-designs');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);

    await page.getByRole('link', { name: 'seeded-dusk', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'seeded-dusk', level: 1 })).toBeVisible();
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await assertNoOverflow(page);
  }
});

test('Library nav links to Saved designs; phone More includes it without a new tab', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/rolls');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('link', { name: 'Saved designs' }).click();
  await expect(page).toHaveURL(/\/saved-designs$/);
  await expect(page.getByRole('heading', { name: 'Saved designs', level: 1 })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rolls');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const primary = page.getByRole('navigation', { name: 'Primary' });
  await expect(primary.getByRole('link', { name: 'Rolls' })).toBeVisible();
  await expect(primary.getByRole('link', { name: 'Lab' })).toBeVisible();
  await expect(primary.getByRole('link', { name: 'Studio' })).toBeVisible();
  await expect(primary.getByRole('link', { name: 'Saved designs' })).toHaveCount(0);
  await primary.getByRole('button', { name: 'More' }).click();
  const navigation = page.getByRole('dialog', { name: 'Navigation' });
  await expect(navigation.getByRole('link', { name: 'Saved designs' }).first()).toBeVisible();
  await navigation.getByRole('link', { name: 'Saved designs' }).first().click();
  await expect(page).toHaveURL(/\/saved-designs$/);
});

test('a missing saved design is a clear 404 with a way back', async ({ page }) => {
  await page.goto('/saved-designs/not-a-real-saved-design');
  await expect(page.getByRole('heading', { name: 'That saved design does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Saved designs' })).toHaveAttribute(
    'href',
    '/saved-designs'
  );
});

for (const kind of ['palette', 'style']) {
  test(`Use in Lab copies a ${kind} and protects edits`, async ({ page }) => {
    const palette = await createPalette(page, uniqueName('Coast'));
    const name = kind === 'palette' ? palette.name : uniqueName('Grain');
    if (kind === 'style') {
      const response = await page.request.post('/api/saved-designs', {
        data: { kind, name, surface: [{ type: 'grain' }], palette: palette.id }
      });
      expect(response.status()).toBe(201);
    }
    await page.goto('/saved-designs');
    for (const section of ['Palettes', 'Styles'])
      await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
    await page.getByRole('link', { name, exact: kind === 'palette' }).click();
    if (kind === 'style') {
      await expect(page.getByText('grain', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Save name' })).toHaveCount(0);
    }
    await page.getByRole('link', { name: 'Use in Lab' }).click();
    await expect(page.locator("[data-panels-ready=true]")).toBeVisible();
    const controls = page.getByRole("button", { name: "Open controls" });
    if (await controls.isVisible()) await controls.click();
    await page.getByRole('tab', { name: /^Piece\b/ }).click();
    const editor = page.locator('[data-recipe-json-editor="inline"]:visible');
    const recipe = JSON.parse(await editor.inputValue());
    expect(recipe.layers[0].designs.palette).toEqual(palette.colors);
    if (kind === 'style') expect(recipe.surface[0].type).toBe('grain');
    await editor.fill(JSON.stringify({ ...recipe, name: 'Edited copy' }));
    await editor.blur();
    await page.goBack();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(editor).toHaveValue(/Edited copy/);
  });
}

test('signed-out visitors cannot browse or open private styles in Lab', async ({ request }) => {
  for (const path of ['/saved-designs', '/saved-designs/private-style', '/lab?design=private-style']) {
    const response = await request.get(`http://localhost:3101${path}`, {
      maxRedirects: 0,
      headers: { accept: 'text/html' }
    });
    expect(response.headers().location).toBe(`/login?next=${encodeURIComponent(path)}`);
  }
});
