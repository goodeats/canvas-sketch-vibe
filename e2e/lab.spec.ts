import { expect, type APIRequestContext, type Page, test } from '@playwright/test';
import Database from 'better-sqlite3';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXPORT_PRESET_STORAGE_KEY } from '../shared/rolls/export.js';

const dbPath = join(tmpdir(), 'canvas-sketch-vibe-playwright', 'art.sqlite');
const created: string[] = [];
const createdRecipes: string[] = [];
const createdPalettes: string[] = [];

test.describe.configure({ mode: 'serial' });

type ListedRoll = { id: string; seed: string; parentRollId: string | null; recipe: string };
type ListedPalette = { id: string; name: string; colors: string[] };

async function listRolls(request: APIRequestContext): Promise<ListedRoll[]> {
  const response = await request.get('/api/rolls?limit=60');
  const body = (await response.json()) as { rolls: ListedRoll[] };
  return body.rolls;
}

function idsOf(rolls: ListedRoll[]): string[] {
  return rolls.map((roll) => roll.id).sort();
}

/** 81-column tessellate plus a large random field: ~24,888 polygons on 1080×1920. */
function denseLabRecipe({
  width = 1080,
  name = 'dense-lab'
}: {
  width?: number;
  name?: string;
} = {}) {
  return {
    schemaVersion: 1,
    name,
    canvas: { width, height: 1920, background: '#ffffff' },
    layers: [
      {
        designs: {
          layout: { style: 'tessellate', columns: 81 },
          size: { min: 4, max: 12 },
          palette: ['#111827', '#f8fafc'],
          fill: { basis: 'palette-random' }
        }
      },
      {
        designs: {
          layout: { style: 'random', count: 18_000 },
          size: { min: 4, max: 12 },
          palette: ['#111827', '#f8fafc'],
          fill: { basis: 'palette-random' }
        }
      }
    ]
  };
}

function shown(page: Page) {
  return page.locator('#app-details-docked:visible, #app-details-panel:visible, #app-details-sheet:visible');
}

function seedField(page: Page) {
  return shown(page).getByRole('textbox', { name: 'Seed', exact: true });
}

async function openControls(page: Page) {
  const save = shown(page).getByRole('button', { name: 'Save roll' });
  if (await save.isVisible()) return;
  await page.getByRole('button', { name: 'Open controls' }).click();
  await expect(shown(page).getByRole('button', { name: 'Save roll' })).toBeVisible();
}

async function chooseBlankCanvas(page: Page) {
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: /^Blank canvas/ }).click();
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

async function listPalettes(request: APIRequestContext): Promise<ListedPalette[]> {
  const response = await request.get('/api/saved-designs?kind=palette');
  const body = (await response.json()) as { designs: ListedPalette[] };
  return body.designs;
}

function applySheet(page: Page) {
  return page.locator('[data-slot="drawer-content"]:visible, [data-slot="sheet-content"]:visible');
}

test.afterAll(async ({ request }) => {
  for (const id of [...createdPalettes].reverse()) {
    await request.delete(`/api/saved-designs/${encodeURIComponent(id)}`);
  }
  if (created.length === 0 && createdRecipes.length === 0) return;
  const sqlite = new Database(dbPath);
  const remove = sqlite.prepare('DELETE FROM rolls WHERE id = ?');
  for (const id of [...created].reverse()) remove.run(id);
  if (created.length > 0) {
    sqlite
      .prepare(
        `DELETE FROM recipe_revisions
         WHERE revision > 1
           AND recipe_id = (SELECT id FROM recipes WHERE name = 'field-notes')
           AND id NOT IN (SELECT revision_id FROM rolls)`
      )
      .run();
  }
  const removeRevisions = sqlite.prepare(
    'DELETE FROM recipe_revisions WHERE recipe_id = (SELECT id FROM recipes WHERE name = ?)'
  );
  const removeRecipe = sqlite.prepare('DELETE FROM recipes WHERE name = ?');
  for (const name of createdRecipes) {
    removeRevisions.run(name);
    removeRecipe.run(name);
  }
  sqlite.close();
});

test('opening a roll loads its recipe and seed without saving', async ({ page, request }) => {
  const before = await listRolls(request);
  const roll = before.find((item) => item.seed === 'alpha-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await expect(seedField(page)).toHaveValue('alpha-seed');
  await expect(shown(page).getByLabel('Name', { exact: true })).toHaveValue('field-notes');
  const after = await listRolls(request);
  expect(idsOf(after)).toEqual(idsOf(before));
  expect(after.find((item) => item.id === roll.id)?.parentRollId).toBeNull();
});

test('a stored recipe opens with a fresh seed and does not save', async ({ page, request }) => {
  const before = await listRolls(request);
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await expect(shown(page).getByLabel('Name', { exact: true })).toHaveValue('field-notes');
  const seed = await seedField(page).inputValue();
  expect(seed).not.toBe('alpha-seed');
  expect(seed.length).toBeGreaterThan(0);
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
});

test('a preset opens from the picker without reading the filesystem in the browser', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: /^From a preset/ }).click();
  const gallery = page.getByRole('region', { name: 'Presets', exact: true });
  await expect(gallery.getByRole('link')).toHaveCount(6);
  const preset = gallery.getByRole('link', { name: 'Minimal Grid' });
  await preset.scrollIntoViewIfNeeded();
  await expect(preset.locator('img')).toBeVisible();
  await preset.click();
  await expect(page).toHaveURL(/preset=grid-minimal/);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await expect(shown(page).getByLabel('Name', { exact: true })).toHaveValue('Grid Minimal');
});

test('the editor preset gallery filters and finds uncurated fixtures at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=green-field');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await page.getByRole('button', { name: 'Presets', exact: true }).click();
  const gallery = page.getByRole('dialog', { name: 'Presets' });
  await expect(gallery).toBeVisible();
 await expect(gallery.locator("[aria-current=true]")).toHaveAccessibleName("Green Field");
  await assertNoOverflow(page);
  const search = gallery.getByRole('searchbox', { name: 'Search presets' });
  await gallery.getByRole('button', { name: 'Color', exact: true }).click();
  await expect(gallery.getByRole('link', { name: 'Cyan Outlines' })).toBeVisible();
  await search.fill('layer rotate grid 17');
  const other = gallery.getByRole('region', { name: 'More', exact: true });
  await other.getByRole('link', { name: 'Layer Rotate Grid 17', exact: true }).click();
  await expect(page).toHaveURL(/\/lab\?preset=layer-rotate-grid-17$/);
  await expect(gallery).toHaveCount(0);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
 await page.getByRole("button",{name:"Presets",exact:true}).click();
 await expect(gallery.getByText("Selected preset: Layer Rotate Grid 17")).toBeVisible();
});

test('lab opens blank at 1080×1920 and aspect chips write width and height only', async ({
  page,
  request
}) => {
  const before = await listRolls(request);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab');
  await chooseBlankCanvas(page);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);

  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  const width = shown(page).getByLabel('Canvas width', { exact: true });
  const height = shown(page).getByLabel('Canvas height', { exact: true });
  await expect(width).toHaveValue('1080');
  await expect(height).toHaveValue('1920');

  await shown(page).getByRole('button', { name: '1:1 (1080×1080)' }).click();
  await expect(width).toHaveValue('1080');
  await expect(height).toHaveValue('1080');

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'Resume canvas' }).click();
  await expect(height).toHaveValue('1080');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await chooseBlankCanvas(page);
  await expect(width).toHaveValue('1080');
  await expect(height).toHaveValue('1920');

  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
});

test('lab preview fits, pans, zooms, and keeps the recipe pixel size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab');
  await chooseBlankCanvas(page);

  const image = page.locator('[data-lab-preview] img');
  const artboard = page.locator('[data-lab-preview]');
  const stage = page.locator('[data-pan-zoom-canvas]');
  await expect(page.getByRole('button', { name: 'Onion skin' })).toHaveCount(0);
  const scale = page.locator('[data-zoom-scale]');
  await expect(image).toBeVisible();

  async function frameFitsStage() {
    const [art, frame] = await Promise.all([artboard.boundingBox(), stage.boundingBox()]);
    if (!art || !frame) return false;
    return (
      art.x >= frame.x - 1 &&
      art.y >= frame.y - 1 &&
      art.x + art.width <= frame.x + frame.width + 1 &&
      art.y + art.height <= frame.y + frame.height + 1
    );
  }

  // The default 9:16 frame opens fitted, with margin below 100%.
  await expect.poll(frameFitsStage).toBe(true);
  const fitScale = Number.parseInt((await scale.textContent()) ?? '', 10);
  expect(fitScale).toBeGreaterThan(0);
  expect(fitScale).toBeLessThan(100);

  // Reset is a true 100%, and the artboard stays at recipe pixels.
  await page.getByRole('button', { name: 'Reset to 100%' }).click();
  await expect(scale).toHaveText('100%');
  const pixelSize = await artboard.evaluate((element) => ({
    width: element.style.width,
    height: element.style.height
  }));
  expect(pixelSize).toEqual({ width: '1080px', height: '1920px' });
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(1080);
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalHeight))
    .toBe(1920);

  // Fit brings the whole frame back, and drag moves it.
  await page.getByRole('button', { name: 'Fit to view' }).click();
  await expect.poll(frameFitsStage).toBe(true);
  const beforeDrag = await artboard.boundingBox();
  const frame = await stage.boundingBox();
  if (!beforeDrag || !frame) throw new Error('preview stage was not laid out');
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width / 2 - 40, frame.y + frame.height / 2 - 30, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await artboard.boundingBox())?.x)
    .not.toBe(beforeDrag.x);

  // An aspect chip re-fits the new frame; the default chip fits it again.
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await page.getByRole('button', { name: '1:1 (1080×1080)' }).click();
  await expect.poll(frameFitsStage).toBe(true);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await chooseBlankCanvas(page);
  await expect.poll(frameFitsStage).toBe(true);
});

test('dice changes the seed and does not save', async ({ page, request }) => {
  const before = await listRolls(request);
  const roll = before.find((item) => item.seed === 'alpha-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await shown(page).getByRole('button', { name: 'New seed' }).click();
  await expect(seedField(page)).not.toHaveValue('alpha-seed');
  await expect(page).toHaveURL(new RegExp(`rollId=${roll.id}`));
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
  expect((await listRolls(request)).find((item) => item.id === roll.id)?.seed).toBe('alpha-seed');
});

test('save stores a child of the opened roll', async ({ page, request }) => {
  const before = await listRolls(request);
  const roll = before.find((item) => item.seed === 'alpha-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await shown(page).getByLabel('Background', { exact: true }).fill('#112233');
  await expect(shown(page).getByRole('button', { name: 'Save roll' })).toBeEnabled();
  await shown(page).getByRole('button', { name: 'Save roll' }).click();
  await page.waitForURL((url) => {
    const id = url.searchParams.get('rollId');
    return Boolean(id && id !== roll.id);
  });
  const childId = new URL(page.url()).searchParams.get('rollId');
  if (!childId || childId === roll.id) throw new Error('save did not open the new roll');
  created.push(childId);
  await expect(seedField(page)).toHaveValue('alpha-seed');
  const child = (await listRolls(request)).find((item) => item.id === childId);
  expect(child?.parentRollId).toBe(roll.id);
  expect(child?.recipe).toBe('field-notes');
  expect((await listRolls(request)).find((item) => item.id === roll.id)?.seed).toBe('alpha-seed');
});

for (const width of [375, 1440]) {
  test(`Lab saves a named roll at ${width}px`, async ({ page, request }) => {
    const name = `Night Sky ${Date.now()}`;
    const before = await listRolls(request);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/lab');
    await chooseBlankCanvas(page);
    await openControls(page);
    const panel = shown(page);
    const inline = panel.getByLabel('Roll name');
    await expect(inline).toBeInViewport();
    await inline.fill('Night');
    await panel.getByRole('tab', { name: /^Piece/ }).click();
    const nameField = panel.getByLabel('Name', { exact: true });
    await expect(nameField).toHaveValue('Night');
    await nameField.fill(name);
    await expect(inline).toHaveValue(name);
    await assertNoOverflow(page);

    await panel.getByRole('button', { name: 'Save roll' }).click();
    await page.waitForURL((url) => {
      const id = url.searchParams.get('rollId');
      return Boolean(id && !before.some((roll) => roll.id === id));
    });
    const savedId = new URL(page.url()).searchParams.get('rollId');
    if (!savedId) throw new Error('blank save did not open the new roll');
    created.push(savedId);
    createdRecipes.push(name);
    await expect(page.getByRole('link', { name: 'View in Rolls' })).toHaveAttribute(
      'href',
      `/rolls/${savedId}`
    );
    const saved = (await listRolls(request)).find((item) => item.id === savedId);
    expect(saved?.recipe).toBe(name);
  });
}
test('Lab save shortcuts show errors and link to the fallback roll', async ({ page, request }) => {
  await page.goto('/lab?preset=grid-minimal');
  await openControls(page);
  const inline = shown(page).getByLabel('Roll name');
  await inline.fill('');
  await page.route('**/api/rolls', (route) => route.fulfill({ status: 500, json: {} }), { times: 1 });
  await inline.press('ControlOrMeta+Enter');
  await expect(shown(page).getByText('Could not save. Try again.')).toBeVisible();
  const link = page.getByRole('link', { name: 'View in Rolls' });
  await expect(link).toHaveCount(0);
  await inline.press('ControlOrMeta+Shift+Enter');
  await page.waitForURL(/rollId=/);
  const id = new URL(page.url()).searchParams.get('rollId');
  if (!id) throw new Error('Missing roll');
  created.push(id);
  createdRecipes.push('Grid Minimal');
  await expect(link).toHaveAttribute('href', `/rolls/${id}`);
  expect((await listRolls(request)).find((item) => item.id === id)?.recipe).toBe('Grid Minimal');
  await link.focus();
  await expect(link).toBeFocused();
  await link.press('Enter');
  await expect(page).toHaveURL(`/rolls/${id}`);
});

test('re-roll saves a new seed as a child', async ({ page, request }) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'beta-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await shown(page).getByRole('button', { name: 'Save & re-roll' }).click();
  await page.waitForURL((url) => url.searchParams.get('rollId') !== roll.id);
  const childId = new URL(page.url()).searchParams.get('rollId');
  if (!childId) throw new Error('re-roll did not open the child');
  await expect(page.getByRole('link',{name:'View in Rolls'})).toHaveAttribute('href',`/rolls/${childId}`);
  created.push(childId);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  const seed = await seedField(page).inputValue();
  expect(seed).not.toBe('beta-seed');
  const child = (await listRolls(request)).find((item) => item.id === childId);
  expect(child?.parentRollId).toBe(roll.id);
  expect(child?.seed).toBe(seed);
  expect((await listRolls(request)).find((item) => item.id === roll.id)?.seed).toBe('beta-seed');
});

test('an invalid recipe shows the field error and does not save', async ({ page, request }) => {
  const before = await listRolls(request);
  const roll = before.find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await shown(page).getByLabel('Canvas width', { exact: true }).fill('0');
  await expect(shown(page).getByRole('alert').first()).toBeVisible();
  await expect(shown(page).getByRole('button', { name: 'Save roll' })).toBeDisabled();
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
});

test('lab has no horizontal overflow and reachable actions at phone and desktop', async ({ page, request }) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await page.goto(`/lab?rollId=${roll.id}`);
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    await assertNoOverflow(page);
    const save = shown(page).getByRole('button', { name: 'Save roll' });
    const box = await save.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.getByRole('tab', { name: /^Piece\b/ }).click();
    const dice = await shown(page).getByRole('button', { name: 'New seed' }).boundingBox();
    expect(dice?.height ?? 0).toBeGreaterThanOrEqual(44);
    const fontSize = await seedField(page).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize)
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);
    const canvasWidth = await shown(page)
      .getByLabel('Canvas width', { exact: true })
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(canvasWidth).toBeGreaterThanOrEqual(16);
    await assertNoOverflow(page);
  }
});

test('Lab action labels stay visible at desktop, iPad, and phone widths', async ({ page, request }) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [820, 1180],
    [390, 844]
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/lab?rollId=${roll.id}`);
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    const panel = shown(page);
    if (width < 768) await expect(panel.locator('[data-lab-save-bar]')).toBeVisible();
    else await expect(panel.locator('[data-lab-save-bar]')).toHaveCount(0);

    for (const [name, label] of [
      ['Save roll', 'Save roll'],
      ['Save & re-roll', 'Save & re-roll'],
      ['Export', 'Export']
    ] as const) {
      const button = panel.getByRole('button', { name, exact: true });
      const visible = button.getByText(label, { exact: true });
      await expect(visible).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      const labelBox = await visible.boundingBox();
      expect(labelBox?.x ?? 0).toBeGreaterThanOrEqual(box?.x ?? 0);
      expect((labelBox?.x ?? 0) + (labelBox?.width ?? 0)).toBeLessThanOrEqual(
        (box?.x ?? 0) + (box?.width ?? 0)
      );
    }

    const save = await panel.getByRole('button', { name: 'Save roll' }).boundingBox();
    const reroll = await panel.getByRole('button', { name: 'Save & re-roll' }).boundingBox();
    expect(save?.y).toBe(reroll?.y);

    await panel.getByRole('tab', { name: /^Piece\b/ }).click();
    for (const [name, label] of [
      ['New seed', 'New seed'],
      ['Copy seed', 'Copy seed']
    ] as const) {
      const button = panel.getByRole('button', { name, exact: true });
      await expect(button.getByText(label, { exact: true })).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const seedInput = await seedField(page).boundingBox();
    expect(seedInput?.width ?? 0).toBeGreaterThanOrEqual(44);
    await assertNoOverflow(page);
  }
});

test('Seed lives in Piece Variation with plain-English copy and copied feedback', async ({ page, request }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const roll = (await listRolls(request)).find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  const seed = panel.getByLabel('Seed', { exact: true });
  await expect(seed).toBeHidden();

  await panel.getByRole('tab', { name: /^Piece\b/ }).click();
  const variation = panel.getByRole('region', { name: 'Variation' });
  await expect(variation.getByRole('heading', { name: 'Variation' })).toBeVisible();
  await expect(seed).toBeVisible();
  await expect(panel.locator('.sticky').getByLabel('Seed', { exact: true })).toHaveCount(0);
  const order = await panel
    .locator('[data-lab-path="canvas"], [data-lab-path="seed"], [data-lab-path="engineVersion"]')
    .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-lab-path')));
  expect(order).toEqual(['canvas', 'seed', 'engineVersion']);
  await expect(
    variation.getByText('New seed only changes the preview. Use Save roll to keep it.')
  ).toBeVisible();

  const currentSeed = await seed.inputValue();
  const copy = variation.getByRole('button', { name: 'Copy seed' });
  await expect(copy).toBeVisible();
  await expect(variation.getByRole('button', { name: 'New seed' })).toBeVisible();

  const help = variation.getByRole('button', { name: 'About seed' });
  await help.click();
  const dialog = page.getByRole('dialog', { name: 'About seed' });
  await expect(dialog).toContainText(
    'The seed is the variation number. Same recipe + same seed always draws the same piece.'
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await copy.click();
  const status = variation.getByRole('status');
  await expect(status).toHaveAttribute('aria-live', 'polite');
  await expect(status).toHaveText('Seed copied. Paste it into Seed to get this exact piece back.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(currentSeed);
});

test('Lab phone Controls pins Save, Re-roll, and Export to the bottom above the keyboard', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  const bar = panel.locator('[data-lab-save-bar]');
  await expect(bar).toBeVisible();

  const panelBox = await panel.boundingBox();
  const barBox = await bar.boundingBox();
  if (!panelBox || !barBox) throw new Error('The phone Controls sheet and save bar must be visible');
  expect(Math.round(panelBox.y + panelBox.height - (barBox.y + barBox.height))).toBeLessThanOrEqual(1);
  for (const name of ['Save roll', 'Save & re-roll', 'Export']) {
    const button = bar.getByRole('button', { name, exact: true });
    await expect(button.getByText(name, { exact: true })).toBeVisible();
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  const scroll = panel.locator('.lab-inspector-body');
  await scroll.evaluate((element) => {
    element.scrollTop = 300;
  });
  await expect.poll(async () => scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const scrolledBar = await bar.boundingBox();
  expect(Math.round(scrolledBar?.y ?? 0)).toBe(Math.round(barBox.y));

  await page.setViewportSize({ width: 390, height: 500 });
  await expect.poll(async () => (await panel.boundingBox())?.height ?? 0).toBeLessThanOrEqual(500);
  await expect(bar).toBeVisible();
  for (const name of ['Save roll', 'Save & re-roll', 'Export']) {
    const box = await bar.getByRole('button', { name, exact: true }).boundingBox();
    expect(box?.y ?? 0).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(500);
  }
});

test('a roll thread plays as a looping flipbook of its stored stills', async ({ page, request }) => {
  const before = await listRolls(request);
  // thread-0..thread-5 are one seeded chain, so six stills run root to newest.
  const roll = before.find((item) => item.seed === 'thread-5');
  if (!roll) throw new Error('seeded thread roll was not listed');
  const frameCount = 6;

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/rolls/${roll.id}`);
  await page.getByRole('link', { name: 'Flipbook' }).click();
  await expect(page).toHaveURL(new RegExp(`rollId=${roll.id}.*flipbook=1`));

  const player = page.locator('[data-thread-flipbook]');
  await expect(player).toBeVisible();
  await expect(player.getByRole('heading', { name: /flipbook$/i })).toBeVisible();
  const frame = player.locator('[data-thread-frame]');
  await expect(frame).toBeVisible();
  await expect(player.locator('[data-frame-counter]')).toContainText(`/ ${frameCount}`);

  await player.getByRole('button', { name: 'Pause' }).click();
  await expect(player.getByRole('button', { name: 'Play' })).toBeVisible();
  const index = Number(await frame.getAttribute('data-frame-index'));
  await player.getByRole('button', { name: 'Next frame' }).click();
  await expect(frame).toHaveAttribute('data-frame-index', String((index + 1) % frameCount));
  await player.getByRole('button', { name: 'Previous frame' }).click();
  await expect(frame).toHaveAttribute('data-frame-index', String(index));

  await expect(player.getByLabel('Frames per second')).toHaveValue('4');
  for (const option of ['2', '4', '6', '8', '12', '24']) {
    await expect(player.getByLabel('Frames per second').locator(`option[value="${option}"]`)).toHaveCount(1);
  }
  await player.getByLabel('Frames per second').selectOption('12');
  await expect(player.getByLabel('Frames per second')).toHaveValue('12');
  await expect(player.getByLabel('Loop')).toBeChecked();

  // The player uses the stored PNG at its canvas size, not a re-rendered preview.
  await expect(frame).toHaveAttribute('width', '120');
  await expect(frame).toHaveAttribute('height', '80');
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
  expect((await listRolls(request)).find((item) => item.id === roll.id)?.seed).toBe('thread-5');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(player).toBeVisible();
  await assertNoOverflow(page);
  for (const name of ['Previous frame', 'Play', 'Next frame']) {
    const target = await player.getByRole('button', { name }).boundingBox();
    expect(target?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(target?.width ?? 0).toBeGreaterThanOrEqual(44);
  }

  await player.getByRole('button', { name: 'Back to preview' }).click();
  await expect(player).not.toBeVisible();
  await expect(page).not.toHaveURL(/flipbook=1/);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
});

test('Escape closes the flipbook and restores focus to Flipbook (PAT-511)', async ({
  page,
  request
}) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'thread-5');
  if (!roll) throw new Error('seeded thread roll was not listed');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/lab?rollId=${roll.id}`);
  const play = page.getByRole('button', { name: 'Flipbook' });
  await play.click();
  const player = page.locator('[data-thread-flipbook]');
  await expect(player).toBeVisible();
  await expect(player.getByRole('heading', { name: /flipbook$/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(player).not.toBeVisible();
  await expect(page).not.toHaveURL(/flipbook=1/);
  await expect(play).toBeFocused();
});

test('ping-pong plays the thread back down after the last frame', async ({ page, request }) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'thread-5');
  if (!roll) throw new Error('seeded thread roll was not listed');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/lab?rollId=${roll.id}&flipbook=1`);

  const player = page.locator('[data-thread-flipbook]');
  const frame = player.locator('[data-thread-frame]');
  await expect(frame).toBeVisible();
  await player.getByRole('button', { name: 'Pause' }).click();

  const pingPong = player.getByLabel('Ping-pong');
  await expect(pingPong).not.toBeChecked();
  await expect(pingPong).toBeEnabled();
  await pingPong.check();
  await expect(pingPong).toBeChecked();

  // Slow enough to observe the reverse step, then start at the last frame.
  await player.getByLabel('Frames per second').selectOption('4');
  const slider = player.getByRole('slider', { name: 'Frame' });
  await slider.focus();
  await page.keyboard.press('End');
  await expect(frame).toHaveAttribute('data-frame-index', '5');

  // Playback continues 5 -> 4 instead of jumping straight back to 0.
  await player.getByRole('button', { name: 'Play' }).click();
  await expect(frame).toHaveAttribute('data-frame-index', '4');
  await player.getByRole('button', { name: 'Pause' }).click();

  // Turning it off restores the ordinary forward wrap.
  await pingPong.uncheck();
  await slider.focus();
  await page.keyboard.press('End');
  await player.getByRole('button', { name: 'Next frame' }).click();
  await expect(frame).toHaveAttribute('data-frame-index', '0');
});

test('flipbook Export uses the scrubbed frame, not the opened tip (PAT-510)', async ({
  page,
  request
}) => {
  const before = await listRolls(request);
  const thread = Array.from({ length: 6 }, (_, index) => {
    const roll = before.find((item) => item.seed === `thread-${index}`);
    if (!roll) throw new Error(`thread-${index} was not listed`);
    return roll;
  });
  // Open on the tip (frame 6 / index 5), then scrub to frame 4 (index 3).
  const opened = thread[5];
  const displayed = thread[3];
  if (!opened || !displayed) throw new Error('seeded thread frames missing');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/lab?rollId=${opened.id}&flipbook=1`);

  const player = page.locator('[data-thread-flipbook]');
  const frame = player.locator('[data-thread-frame]');
  await expect(frame).toBeVisible();
  await player.getByRole('button', { name: 'Pause' }).click();
  await player.getByRole('slider', { name: 'Frame' }).focus();
  await page.keyboard.press('Home');
  for (let step = 0; step < 3; step += 1) {
    await player.getByRole('button', { name: 'Next frame' }).click();
  }
  await expect(frame).toHaveAttribute('data-frame-index', '3');
  await expect(frame).toHaveAttribute('data-frame-id', displayed.id);

  await openControls(page);
  await shown(page).getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('export-frame-label')).toHaveText('Exporting Frame 4 of 6');

  const exportResponse = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/rolls/${displayed.id}.`) &&
      response.request().method() === 'GET' &&
      response.url().includes('download=1')
  );
  await dialog.getByRole('button', { name: 'Download' }).click();
  expect((await exportResponse).url()).toContain(`/api/rolls/${displayed.id}.`);
  expect((await exportResponse).url()).not.toContain(`/api/rolls/${opened.id}.`);
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
});

test('onion skin follows the focused roll and scrubbed frame without changing export', async ({
  page,
  request
}) => {
  const before = await listRolls(request);
  const thread = Array.from({ length: 6 }, (_, index) => {
    const roll = before.find((item) => item.seed === `thread-${index}`);
    if (!roll) throw new Error(`thread-${index} was not listed`);
    return roll.id;
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  // Omit timestamped metadata so the two downloads can be compared byte for byte.
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ includeMetadata: false }));
  }, EXPORT_PRESET_STORAGE_KEY);
  await page.goto(`/lab?rollId=${thread[2]}`);

  const toggle = page.getByRole('button', { name: 'Onion skin' });
  const stage = page.locator('[data-lab-preview]');
  const preview = stage.getByRole('img');
  const ghost = (direction: 'previous' | 'next') => page.locator(`[data-onion-skin="${direction}"]`);
  await expect(preview).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(ghost('previous')).toHaveCount(0);

  async function exportPng() {
    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    return readFile(await download.path());
  }

  const cleanPng = await exportPng();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(stage.locator('[data-onion-skin="previous"]')).toHaveAttribute('src', `/api/rolls/${thread[1]}.png`);
  await expect(stage.locator('[data-onion-skin="next"]')).toHaveAttribute('src', `/api/rolls/${thread[3]}.png`);
  for (const direction of ['previous', 'next'] as const) {
    await expect(ghost(direction)).toBeVisible();
    await expect(ghost(direction)).toHaveCSS('pointer-events', 'none');
    await expect.poll(() => ghost(direction).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => {
    const [overlay, artboard] = await Promise.all([ghost('previous').boundingBox(), stage.boundingBox()]);
    if (!overlay || !artboard) return false;
    return (['x', 'y', 'width', 'height'] as const).every(
      (dimension) => Math.abs(overlay[dimension] - artboard[dimension]) < 1
    );
  }).toBe(true);
  await page.getByRole('button', { name: 'Fit to view' }).click();
  const overlaidPng = await exportPng();
  expect(overlaidPng.equals(cleanPng)).toBe(true);
  expect([overlaidPng.readUInt32BE(16), overlaidPng.readUInt32BE(20)]).toEqual([120, 80]);

  await page.getByRole('button', { name: 'Flipbook' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('slider', { name: 'Frame' }).focus();
  await page.keyboard.press('Home');
  await expect(ghost('previous')).toHaveCount(0);
  await expect(ghost('next')).toHaveAttribute('src', `/api/rolls/${thread[1]}.png`);
  await page.getByRole('button', { name: 'Next frame' }).click();
  await expect(ghost('previous')).toHaveAttribute('src', `/api/rolls/${thread[0]}.png`);
  await expect(ghost('next')).toHaveAttribute('src', `/api/rolls/${thread[2]}.png`);
  await page.getByRole('slider', { name: 'Frame' }).focus();
  await page.keyboard.press('End');
  await expect(ghost('previous')).toHaveAttribute('src', `/api/rolls/${thread[4]}.png`);
  await expect(ghost('next')).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 844 });
  await assertNoOverflow(page);
  expect((await toggle.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
  await expect(ghost('previous')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to preview' }).click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await listRolls(request)).toEqual(before);
});

test('a one-roll flipbook shows a still, Add frame, and disables playback (PAT-506)', async ({
  page,
  request
}) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'epsilon-seed');
  if (!roll) throw new Error('seeded roll was not listed');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/lab?rollId=${roll.id}`);
  await expect(page.locator('[data-lab-flipbook]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'More Lab actions' })).toBeVisible();
  await page.locator('[data-lab-flipbook]').click();

  const player = page.locator('[data-thread-flipbook]');
  await expect(player).toBeVisible();
  await expect(player.locator('[data-thread-frame]')).toBeVisible();
  await expect(player.getByRole('button', { name: 'Play' })).toBeDisabled();
  await expect(player.getByRole('button', { name: 'Next frame' })).toBeDisabled();
  const pingPong = player.getByLabel('Ping-pong');
  await expect(pingPong).toBeDisabled();
  await expect(pingPong).not.toBeChecked();
  await expect(player.getByText(/One frame so far/)).toBeVisible();
  await expect(player.getByRole('button', { name: 'Add frame' })).toBeVisible();
  await expect(player.locator('[data-frame-counter]')).toContainText('1 / 1');
  await expect(page.getByRole('button', { name: 'Onion skin' })).toHaveCount(0);

  const before = idsOf(await listRolls(request));
  await player.getByRole('button', { name: 'Add frame' }).click();
  await expect.poll(async () => (await listRolls(request)).length).toBeGreaterThan(before.length);
  await expect(page).toHaveURL(/flipbook=1/);
  await expect(player.getByRole('button', { name: 'Play' })).toBeEnabled();
});

test('Smooth motion explains seed-only threads and stays on stored frames (PAT-506)', async ({
  page,
  request
}) => {
  const roll = (await listRolls(request)).find((item) => item.seed === 'thread-5');
  if (!roll) throw new Error('seeded thread roll was not listed');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/lab?rollId=${roll.id}&flipbook=1`);
  const player = page.locator('[data-thread-flipbook]');
  await expect(player).toBeVisible();
  await player.getByRole('button', { name: 'Pause' }).click();
  await player.getByLabel('Smooth motion').check();
  await expect(player.locator('[data-smooth-motion-reason]')).toContainText(/only differ by seed/i);
  await expect(player.locator('[data-thread-frame]')).toHaveAttribute('src', /\/api\/rolls\/.+\.png/);
});

test('lab saves a named palette from the current layer colors', async ({ page, request }) => {
  const name = `lab-save-${Date.now()}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);

  const panel = shown(page);
  await panel.locator('summary').filter({ hasText: /^Palette(?:\s*·|$)/ }).click();
  await panel.getByLabel('Palette 1', { exact: true }).fill('#aa1122');
  await panel.getByRole('button', { name: 'Save palette' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save palette' });
  await expect(dialog.getByRole('heading', { name: 'Save palette' })).toBeVisible();
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('button', { name: 'Save palette' }).click();
  await expect(panel.getByText(`From “${name}” (unlinked).`)).toBeVisible();

  const saved = (await listPalettes(request)).find((item) => item.name === name);
  expect(saved?.colors[0]?.toLowerCase()).toBe('#aa1122');
  if (saved) createdPalettes.push(saved.id);
});

test('lab Save as shows a conflict without overwriting an existing palette', async ({
  page,
  request
}) => {
  const name = `lab-conflict-${Date.now()}`;
  const create = await request.post('/api/saved-designs', {
    data: { name, colors: ['#aa1122'] }
  });
  expect(create.status()).toBe(201);
  const created = (await create.json()) as { design: ListedPalette };
  createdPalettes.push(created.design.id);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);

  await panel.locator('summary').filter({ hasText: /^Palette(?:\s*·|$)/ }).click();
  await panel.getByLabel('Palette 1', { exact: true }).fill('#00ff00');
  await panel.getByRole('button', { name: 'Save as' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as' });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('button', { name: 'Save palette' }).click();
  await expect(dialog.getByRole('alert')).toContainText(/already exists/i);

  const unchanged = (await listPalettes(request)).find((item) => item.name === name);
  expect(unchanged?.colors[0]?.toLowerCase()).toBe('#aa1122');
});

test('lab apply defaults to unlinked copy and can link live', async ({ page, request }) => {
  const paletteName = `lab-apply-${Date.now()}`;
  const create = await request.post('/api/saved-designs', {
    data: { name: paletteName, colors: ['#102030', '#908070', '#405060'] }
  });
  expect(create.ok()).toBeTruthy();
  const createdBody = (await create.json()) as { design: ListedPalette };
  createdPalettes.push(createdBody.design.id);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);

  await panel.locator('summary').filter({ hasText: /^Palette(?:\s*·|$)/ }).click();
  await panel.getByRole('button', { name: 'Apply palette' }).click();
  const sheet = applySheet(page);
  await expect(sheet.getByRole('heading', { name: 'Apply palette' })).toBeVisible();
  await expect(sheet.getByRole('radio', { name: /Unlinked copy/ })).toBeChecked();
  await sheet.getByRole('button', { name: paletteName }).click();
  await expect(panel.getByText(`From “${paletteName}” (unlinked).`)).toBeVisible();
  await expect(panel.getByLabel('Palette 1', { exact: true })).toHaveValue('#102030');
  await expect(panel.getByLabel('Palette 2', { exact: true })).toHaveValue('#908070');

  await panel.getByRole('button', { name: 'Apply palette' }).click();
  const sheetAgain = applySheet(page);
  await sheetAgain.getByRole('radio', { name: /Link live/ }).click();
  await sheetAgain.getByRole('button', { name: paletteName }).click();
  await expect(panel.getByText(`Linked to “${paletteName}”.`)).toBeVisible();
  await expect(panel.getByLabel('Palette 1', { exact: true })).toHaveValue('#102030');
});

test('lab overwrite asks for confirmation before replacing a named palette', async ({
  page,
  request
}) => {
  const paletteName = `lab-overwrite-${Date.now()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?recipe=field-notes');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);

  await panel.locator('summary').filter({ hasText: /^Palette(?:\s*·|$)/ }).click();
  await panel.getByLabel('Palette 1', { exact: true }).fill('#abcdef');
  await panel.getByRole('button', { name: 'Save palette' }).click();
  const saveDialog = page.getByRole('dialog', { name: 'Save palette' });
  await saveDialog.getByLabel('Name', { exact: true }).fill(paletteName);
  await saveDialog.getByRole('button', { name: 'Save palette' }).click();
  await expect(panel.getByText(`From “${paletteName}” (unlinked).`)).toBeVisible();

  const saved = (await listPalettes(request)).find((item) => item.name === paletteName);
  if (saved) createdPalettes.push(saved.id);

  await panel.getByLabel('Palette 1', { exact: true }).fill('#010203');
  await panel.getByRole('button', { name: 'Overwrite' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm.getByRole('heading', { name: `Overwrite “${paletteName}”?` })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);

  const untouched = (await listPalettes(request)).find((item) => item.name === paletteName);
  expect(untouched?.colors[0]?.toLowerCase()).toBe('#abcdef');

  await panel.getByRole('button', { name: 'Overwrite' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Overwrite' }).click();
  await expect(panel.getByText(`From “${paletteName}” (unlinked).`)).toBeVisible();

  const overwritten = (await listPalettes(request)).find((item) => item.name === paletteName);
  expect(overwritten?.colors[0]?.toLowerCase()).toBe('#010203');
  await assertNoOverflow(page);
});

test('Lab layer reorder shows an insertion line and moves a layer on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const layers = shown(page).getByRole('region', { name: 'Layers', exact: true });
  const first = layers.getByRole('region', { name: 'Layer 1', exact: true });
  const second = layers.getByRole('region', { name: 'Layer 2', exact: true });
  const handle = second.locator('[data-layer-drag-handle]');
  await expect(first.getByRole('button', { name: /^fill / })).toHaveAttribute('aria-expanded', 'true');
  await handle.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const source = await handle.boundingBox();
  const target = await first.boundingBox();
  if (!source || !target) throw new Error('Both layer rows must be available to drag');
  expect(source.y - target.y).toBeLessThan(70);

  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(source.x + source.width / 2, target.y + 8, { steps: 8 });
  await expect(first.locator('[data-layer-drop="before"]')).toBeVisible();
  await page.mouse.up();

  await expect(first.getByRole('button', { name: /^stroke / })).toBeVisible();
  await expect(second.getByRole('button', { name: /^fill / })).toHaveAttribute('aria-expanded', 'true');
  await expect(layers.getByRole('status')).toHaveText('stroke moved to position 1.');
});

test('Lab layer reorder keeps the moved row visible and announces phone menu moves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const layers = shown(page).getByRole('region', { name: 'Layers', exact: true });
  const first = layers.getByRole('region', { name: 'Layer 1', exact: true });
  const second = layers.getByRole('region', { name: 'Layer 2', exact: true });

  await first.getByRole('button', { name: 'Layer 1 actions' }).click();
  await page.getByRole('menuitem', { name: 'Move down' }).click();
  await expect(first.getByRole('button', { name: /^stroke / })).toBeVisible();
  await expect(second.getByRole('button', { name: /^fill / })).toBeInViewport({ ratio: 1 });
  await expect(layers.getByRole('status')).toHaveText('fill moved to position 2.');

  await second.getByRole('button', { name: 'Layer 2 actions' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(first.getByRole('button', { name: /^fill / })).toBeInViewport({ ratio: 1 });
  await expect(layers.getByRole('status')).toHaveText('fill moved to position 1.');
});

test('Lab start offers saved recipes and the animation workflow at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  const animation = page.getByRole('link', { name: /^Animation/ });
  const saved = page.getByRole('button', { name: /^Open a saved recipe/ });
  await expect(animation).toBeInViewport({ ratio: 1 });
  await expect(saved).toBeInViewport({ ratio: 1 });
  await assertNoOverflow(page);
  await animation.click();
  await expect(page).toHaveURL(/\/docs\/mcp#sequences-over-mcp$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Sequences over MCP' })).toBeVisible();
  await page.goBack();
  await saved.click();
  await page.getByRole('link', { name: 'Stored field-notes' }).click();
  await expect(page).toHaveURL(/\/lab\?recipe=field-notes$/);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/guides');
  await page.getByRole('link', { name: 'New', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Blank canvas/ })).toBeVisible();
});

test('Lab starts a pixel-fill draft from a photo at phone width', async ({ page, request }) => {
  const before = await listRolls(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^From an image/ })).toContainText(
    /any photo|auto-converted/i
  );
  const image = page.getByRole('button', { name: /^From an image/ });

  const invalid = page.waitForEvent('filechooser');
  await image.click();
  await (await invalid).setFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') });
  await expect(page.getByRole('alert')).toContainText(/photo|png|read/i);

  const jpegChooser = page.waitForEvent('filechooser');
  const jpegPreview = page.waitForResponse((response) => response.url().endsWith('/api/lab/export'));
  await image.click();
  // 4×4 JPEG from sharp — Lab must convert it to an embedded PNG.
  await (await jpegChooser).setFiles({
    name: 'phone.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(
      '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCKAAK2/9k=',
      'base64'
    )
  });
  expect((await jpegPreview).ok()).toBe(true);
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await shown(page).locator('summary').filter({ hasText: /^Image(?:\s*·|$)/ }).click();
  await expect(shown(page).getByAltText('Layer 1 attachment thumbnail')).toBeVisible();
  await expect(shown(page).locator('[data-lab-path="layers.0.designs.fill.basis"] select')).toHaveValue('pixel');
  expect(idsOf(await listRolls(request))).toEqual(idsOf(before));
});

test('Lab icon tooltips share delayed hover, keyboard focus, and dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const tooltip = (text: string) => page.locator('[data-slot="tooltip-content"]').filter({ hasText: text });

  await page.getByRole('button', { name: 'Close controls', exact: true }).hover();
  const headerHint = tooltip('Close controls');
  await expect(headerHint).toHaveAttribute('data-state', 'delayed-open');
  await expect(headerHint).toHaveCSS('pointer-events', 'none');
  await expect(headerHint).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(headerHint).toHaveCount(0);

  const panel = shown(page);
  await panel.getByRole('tab', { name: /^Piece\b/ }).click();
  await panel.getByRole('button', { name: 'New seed' }).focus();
  const seedHint = tooltip('New variation — rolls a fresh seed without saving');
  await expect(seedHint).toBeVisible();
  await panel.locator('.lab-inspector-body').evaluate((element) => { element.scrollTop = 160; });
  await expect(seedHint).toHaveCount(0);

  const layer = panel.getByRole('button', { name: 'Layer 1 actions' });
  await layer.scrollIntoViewIfNeeded();
  await layer.focus();
  await expect(tooltip('Layer 1 actions')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(tooltip('Layer 1 actions')).toHaveCount(0);
});

test('Lab phone controls have visible labels and tooltips can appear above Details', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  const fit = page.getByRole('button', { name: 'Fit to view' });
  await expect(fit.getByText('Fit', { exact: true })).toBeVisible();
  await openControls(page);

  const panel = shown(page);
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
  const layer = panel.getByRole('button', { name: 'Layer 1 actions' });
  await expect(layer.getByText('Actions', { exact: true })).toBeVisible();
  await panel.getByRole('tab', { name: /^Piece\b/ }).click();
  await expect(panel.getByText('Seed', { exact: true })).toBeVisible();
  const copy = panel.getByRole('button', { name: 'Copy seed' });
  await expect(copy.getByText('Copy seed', { exact: true })).toBeVisible();
  await copy.focus();
  const hint = page.locator('[data-slot="tooltip-content"]').filter({ hasText: 'Copy seed' });
  await expect(hint).toBeInViewport({ ratio: 1 });
  const stacking = await hint.evaluate((element) => Number(getComputedStyle(element).zIndex));
  expect(stacking).toBeGreaterThan(await panel.evaluate((element) => Number(getComputedStyle(element).zIndex)));
  await page.keyboard.press('Escape');
  await expect(hint).toHaveCount(0);
  await expect(panel).toBeVisible();
  await assertNoOverflow(page);
});

test('Lab shows engine release metadata, compatibility, and the matching release anchor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=layer-rotate-grid-17');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  const engine = shown(page).getByLabel('Engine', { exact: true });
  await expect(engine.getByRole('option', { name: /2\.9\.0.*Incompatible/ })).toBeEnabled();
  await expect(engine.getByRole('option', { name: /2\.10\.0 · Per-layer rotate · Dec 10, 2026/ })).toHaveCount(1);
  await engine.selectOption('2.10.0');
  await expect(shown(page).getByText('Rotates any layout around its layer frame center.')).toBeVisible();
  const release = shown(page).getByRole('link', { name: 'Read release notes for 2.10.0' });
  await expect(release).toHaveAttribute('href', '/docs/releases#2-10-0');
  await release.click();
  await expect(page).toHaveURL(/\/docs\/releases#2-10-0$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: '2.10.0', exact: true })).toHaveAttribute('id', '2-10-0');
});

test('Lab inspector fits two layers and pairs frame and size fields on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  const inspector = panel.getByRole('region', { name: 'Selected layer inspector' });
  await expect(inspector.getByRole('heading', { name: 'fill', exact: true })).toBeVisible();
  await expect(inspector.locator('summary > span:first-of-type')).toHaveText([
    'Layer',
    'Frame',
    'Layout',
    'Size',
    'Rotate',
    'Palette',
    'Fill',
    'Stroke',
    'Line',
    'Image',
    'Tone',
    'Placement'
  ]);
  const panelHeight = await panel.locator('.lab-inspector-body').evaluate((element) => element.scrollHeight);
  expect(panelHeight).toBeLessThanOrEqual(2200);

  await inspector.locator('summary').filter({ hasText: /^Frame$/ }).click();
  await inspector.getByLabel('Frame', { exact: true }).selectOption('custom');
  await inspector.locator('summary').filter({ hasText: /^Size(?:\s*·|$)/ }).click();
  for (const [left, right] of [
    ['Frame x', 'Frame y'],
    ['Frame width', 'Frame height'],
    ['Size min', 'Size max']
  ]) {
    const first = await inspector.getByLabel(left, { exact: true }).boundingBox();
    const second = await inspector.getByLabel(right, { exact: true }).boundingBox();
    if (!first || !second) throw new Error(`The ${left} and ${right} controls must be present`);
    expect(first.y).toBe(second.y);
    expect(first.x).toBeLessThan(second.x);
    expect(first.height).toBeGreaterThanOrEqual(32);
  }
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  await panel.getByLabel('Canvas height').scrollIntoViewIfNeeded();
  await expect(panel.getByRole('button', { name: 'Save roll' })).toBeInViewport({ ratio: 1 });
  await panel.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Export' })).toBeVisible();
});

async function openLabComposer(page: Page, via: 'trigger' | 'shortcut' | 'slash' = 'trigger') {
  await expect(page.locator('[data-lab-composer-palette]')).toHaveCount(0);
  if (via === 'trigger') {
    await page.getByRole('button', { name: 'Find a control' }).click();
  } else if (via === 'shortcut') {
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${mod}+KeyK`);
  } else {
    await page.keyboard.press('/');
  }
  const composer = page.getByRole('combobox', { name: 'Find a control' });
  await expect(composer).toBeVisible();
  return composer;
}

test('Lab command palette opens from the header and has no permanent bottom bar (desktop)', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await expect(page.locator('.lab-composer')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Find a control' })).toHaveCount(0);

  const trigger = page.getByRole('button', { name: 'Find a control' });
  await expect(trigger).toBeVisible();
  const box = await trigger.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeGreaterThanOrEqual(44);

  await openLabComposer(page, 'trigger');
  await expect(page.getByRole('option').first()).toBeVisible();
  await expect(page.getByText('Selected layer', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-lab-composer-palette]')).toHaveCount(0);

  const viaShortcut = await openLabComposer(page, 'shortcut');
  await viaShortcut.fill('fill');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-lab-composer-palette]')).toHaveCount(0);

  await openControls(page);
  const panel = shown(page);
  await panel.getByRole('button', { name: /^stroke / }).click();
  await expect(panel.getByRole('heading', { name: 'stroke', exact: true })).toBeVisible();
  const widthSearch = await openLabComposer(page, 'shortcut');
  await widthSearch.fill('Canvas width');
  await widthSearch.press('Enter');
  await expect(panel.getByLabel('Canvas width', { exact: true })).toBeFocused();
  await panel.getByRole('tab', { name: 'Piece' }).focus();
  const viaSlash = await openLabComposer(page, 'slash');
  await viaSlash.fill('fill');
  await expect(page.getByRole('option').first()).toContainText(/Fill/i);
  await viaSlash.press('Enter');
  const inspector = panel.getByRole('region', { name: 'Selected layer inspector' });
  await expect(inspector.getByRole('heading', { name: 'stroke', exact: true })).toBeVisible();
  await expect(inspector.getByLabel('Fill', { exact: true })).toBeFocused();
});

test('Lab command palette scopes fill to layer 2 and jumps inside the phone sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=layered-stroke');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await expect(page.locator('.lab-composer')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Find a control' })).toHaveCount(0);

  const more = page.getByRole('button', { name: 'More Lab actions' });
  await expect(more).toBeVisible();
  const moreBox = await more.boundingBox();
  expect(moreBox?.height).toBeGreaterThanOrEqual(44);
  const controlsToggle = page.getByRole('button', { name: /Open controls|Close controls/ });
  const controlsBox = await controlsToggle.boundingBox();
  if (moreBox && controlsBox) {
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(controlsBox.x + 4);
  }

  await openControls(page);
  const panel = shown(page);
  await panel.getByRole('button', { name: /^stroke / }).click();
  await expect(panel.getByRole('heading', { name: 'stroke', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Close controls' }).click();
  await expect(panel).toHaveCount(0);

  await more.click();
  await page.getByRole('menuitem', { name: 'Find a control' }).click();
  const composer = page.getByRole('combobox', { name: 'Find a control' });
  await expect(composer).toBeVisible();
  await expect(page.getByText('Selected layer', { exact: true }).first()).toBeVisible();
  await composer.fill('fill');
  const firstOption = page.getByRole('option').first();
  await expect(firstOption).toBeVisible();
  await expect(firstOption).toContainText(/Fill/i);
  await composer.press('Enter');

  const sheet = shown(page);
  const inspector = sheet.getByRole('region', { name: 'Selected layer inspector' });
  await expect(inspector.getByRole('heading', { name: 'stroke', exact: true })).toBeVisible();
  await expect(inspector.getByLabel('Fill', { exact: true })).toBeFocused();
  expect((await inspector.getByLabel('Fill', { exact: true }).boundingBox())?.height).toBeGreaterThanOrEqual(
    44
  );
  await assertNoOverflow(page);

  await sheet.getByRole('button', { name: 'Close controls' }).click();
  await expect(sheet).toHaveCount(0);
  const again = await openLabComposer(page, 'slash');
  await again.fill('layer 2 size max');
  await expect(page.getByRole('option', { name: /size max/i })).toBeVisible();
  await again.press('Enter');
  await expect(inspector.getByLabel('Size max')).toBeFocused();
  await expect(inspector.getByRole('heading', { name: 'stroke', exact: true })).toBeVisible();

  await sheet.getByRole('button', { name: 'Close controls' }).click();
  await openControls(page);
  await expect(inspector.getByLabel('Size max')).toBeVisible();
});

for (const [width, height] of [[1440, 900], [1024, 768], [820, 1180], [390, 844]] as const) {
  test(`Lab design stacks explain usage at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/lab?preset=design-stack');
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    const inspector = shown(page).getByRole('region', { name: 'Selected layer inspector' });
    await expect(inspector.locator('summary').filter({ hasText: /^Layout/ })).toContainText('1 of 3 used');
    const layouts = inspector.locator('[data-design-stack="layouts"]');
    await expect(layouts.getByTitle('This is the one the canvas uses')).toContainText('In use');
    await layouts.getByRole('button', { name: /Show entry 2/ }).click();
    await expect(layouts.locator('[data-design-stack-row="1"]')).toHaveCSS('opacity', '0.7');
  });
}

test('Lab design stacks: add, hide, reorder, and duplicate preserve entries (desktop)', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=design-stack');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  const inspector = panel.getByRole('region', { name: 'Selected layer inspector' });

  // Layout starts open for the selected layer.
  const layouts = inspector.locator('[data-design-stack="layouts"]');
  await expect(layouts).toBeVisible();
  await layouts.scrollIntoViewIfNeeded();
  await expect(layouts.locator('[data-design-stack-row]')).toHaveCount(3);
  await expect(layouts.locator('[data-design-stack-hidden="true"]')).toHaveCount(2);
  await expect(layouts.locator('[data-design-stack-active="true"]')).toHaveCount(1);

  // Collapse the expanded entry so the + control stays in view.
  const expandedSelect = layouts.locator('[data-design-stack-row][data-design-stack-active="true"] [data-design-stack-select]');
  if (await expandedSelect.count()) await expandedSelect.click();
  const addLayout = layouts.getByRole('button', { name: 'Add layout' });
  await addLayout.scrollIntoViewIfNeeded();
  await expect(addLayout).toBeVisible();
  await addLayout.click({ force: true });
  await expect(layouts.locator('[data-design-stack-row]')).toHaveCount(4);

  const secondRow = layouts.locator('[data-design-stack-row="1"]');
  await secondRow.scrollIntoViewIfNeeded();
  await secondRow.getByRole('button', { name: /Show entry 2|Hide entry 2/ }).click();
  await expect(layouts.locator('[data-design-stack-hidden="true"]')).toHaveCount(1);

  await panel.getByRole('button', { name: 'Layer 1 actions' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect(panel.getByRole('button', { name: /^stack / })).toHaveCount(2);

  await panel.getByRole('button', { name: /^stack / }).nth(1).click();
  const duplicateInspector = panel.getByRole('region', { name: 'Selected layer inspector' });
  await expect(
    duplicateInspector.locator('[data-design-stack="layouts"] [data-design-stack-row]')
  ).toHaveCount(4);
});

test('Lab paint stacks hydrate and stay editable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab?preset=paint-stack');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  const inspector = panel.getByRole('region', { name: 'Selected layer inspector' });

  await inspector.locator('summary').filter({ hasText: /^Fill(?:\s*·|$)/ }).click();
  const fills = inspector.locator('[data-design-stack="fills"]');
  await expect(fills.getByText('All visible paints are drawn, bottom to top.')).toBeVisible();
  await expect(fills.getByText(/^(pass|in use)/i)).toHaveCount(0);
  await fills.scrollIntoViewIfNeeded();
  await expect(fills.locator('[data-design-stack-row]')).toHaveCount(3);
  await expect(fills.locator('[data-design-stack-hidden="true"]')).toHaveCount(1);
  const add = fills.getByRole('button', { name: 'Add fill' });
  await add.scrollIntoViewIfNeeded();
  expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await add.click();
  await expect(fills.locator('[data-design-stack-row]')).toHaveCount(4);
  await assertNoOverflow(page);
});

/** PAT-352: phone header must not overlap; Controls sheet + centered zoom stay usable. */
test('Lab phone header does not overlap and Controls opens the inspector', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 375, height: 667 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/lab?preset=grid-minimal');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await assertNoOverflow(page);

    const header = page.locator('[data-app-header="unified"]');
    await expect(header.getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Redo' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'More Lab actions' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Open controls' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'New' })).toHaveCount(0);
    await expect(header.getByRole('button', { name: 'Help' })).toHaveCount(0);
    await expect(header.getByRole('button', { name: 'Find a control' })).toHaveCount(0);

    const brand = header.locator('.app-top-mark a');
    const undo = header.getByRole('button', { name: 'Undo' });
    const more = header.getByRole('button', { name: 'More Lab actions' });
    const controls = header.getByRole('button', { name: 'Open controls' });
    const brandBox = await brand.boundingBox();
    const undoBox = await undo.boundingBox();
    const moreBox = await more.boundingBox();
    const controlsBox = await controls.boundingBox();
    expect(brandBox && undoBox && moreBox && controlsBox).toBeTruthy();
    if (!(brandBox && undoBox && moreBox && controlsBox)) return;

    // No horizontal overlap between brand, Undo, More, and Controls.
    expect(brandBox.x + brandBox.width).toBeLessThanOrEqual(undoBox.x + 1);
    expect(undoBox.x + undoBox.width).toBeLessThanOrEqual(moreBox.x + 1);
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(controlsBox.x + 1);
    expect(controlsBox.x + controlsBox.width).toBeLessThanOrEqual(viewport.width + 1);
    for (const box of [undoBox, moreBox, controlsBox]) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }

    const zoom = page.locator('[data-zoom-toolbar]');
    await expect(zoom).toBeVisible();
    const zoomBox = await zoom.boundingBox();
    const stage = await page.locator('[data-pan-zoom-canvas]').boundingBox();
    expect(zoomBox && stage).toBeTruthy();
    if (zoomBox && stage) {
      const zoomCenter = zoomBox.x + zoomBox.width / 2;
      const stageCenter = stage.x + stage.width / 2;
      expect(Math.abs(zoomCenter - stageCenter)).toBeLessThanOrEqual(8);
      expect(zoomBox.x).toBeGreaterThanOrEqual(stage.x - 1);
      expect(zoomBox.x + zoomBox.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    }

    await more.click();
    await expect(page.getByRole('menuitem', { name: 'Find a control' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'New' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Presets' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Help' })).toBeVisible();
    await page.keyboard.press('Escape');

    await openControls(page);
    const panel = shown(page);
    await expect(panel.getByRole('button', { name: 'Save roll' })).toBeVisible();
    await expect(panel.getByRole('region', { name: 'Layers', exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Export' })).toBeVisible();
    await panel.getByRole('tab', { name: /^Piece\b/ }).click();
    await expect(panel.getByLabel('Seed', { exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'New seed' })).toBeVisible();
    await panel.getByRole('button', { name: 'Close controls' }).click();
    await expect(panel).toHaveCount(0);
  }
});

/** PAT-366: dense recipes above 20k items update live via the server PNG preview. */
test('Lab previews recipes above 20k items as a live raster and shows only the engine budget error', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=grid-minimal');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  const textarea = panel.locator('[data-recipe-json-editor="inline"]');

  const pngRequest = page.waitForRequest(
    (request) =>
      request.url().endsWith('/api/lab/export') &&
      request.method() === 'POST' &&
      (request.postDataJSON() as { format?: string } | null)?.format === 'png'
  );
  await textarea.fill(JSON.stringify(denseLabRecipe()));
  const request = await pngRequest;
  expect((request.postDataJSON() as { includeMetadata?: boolean }).includeMetadata).toBe(false);

  const preview = page.locator('[data-lab-preview]');
  const image = preview.locator('img');
  await expect(preview).toHaveAttribute('data-preview-format', 'raster');
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0))
    .toBe(true);
  await expect(page.getByText(/above the live preview limit/)).toHaveCount(0);

  // Pan/zoom still uses the same shared stage and recipe-pixel artboard.
  await expect(preview).toHaveCSS('width', '1080px');
  await expect(preview).toHaveCSS('height', '1920px');
  const scale = page.locator('[data-zoom-scale]');
  const scaleBefore = await scale.textContent();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(scale).not.toHaveText(scaleBefore ?? '');

  // The engine's real 200,000-item budget is still the only hard-limit error.
  await textarea.fill(
    JSON.stringify({
      ...denseLabRecipe({ name: 'over-budget' }),
      layers: [
        denseLabRecipe().layers[0],
        {
          designs: {
            layout: { style: 'random', count: 200_000 },
            size: { min: 4, max: 12 },
            palette: ['#111827', '#f8fafc'],
            fill: { basis: 'palette-random' }
          }
        }
      ]
    })
  );
  await expect(panel.getByRole('alert')).toContainText(/exceeds 200000/i);
  await expect(page.getByText(/above the live preview limit/)).toHaveCount(0);
});

test('Lab cancels stale high-density preview requests on rapid edits', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=grid-minimal');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();
  const textarea = panel.locator('[data-recipe-json-editor="inline"]');

  let pngRequests = 0;
  let aborted = 0;
  await page.route('**/api/lab/export', async (route) => {
    const body = route.request().postDataJSON() as { format?: string } | null;
    if (body?.format !== 'png') {
      await route.continue();
      return;
    }
    pngRequests += 1;
    if (pngRequests === 1) {
      // Keep the first response in flight while the draft changes again.
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    await route.continue().catch(() => undefined);
  });
  page.on('requestfailed', (request) => {
    if (request.url().endsWith('/api/lab/export')) aborted += 1;
  });

  await textarea.fill(JSON.stringify(denseLabRecipe({ width: 1440, name: 'first-edit' })));
  await expect.poll(() => pngRequests).toBe(1);
  await textarea.fill(JSON.stringify(denseLabRecipe({ width: 1000, name: 'second-edit' })));
  await expect.poll(() => pngRequests).toBe(2);

  const image = page.locator('[data-lab-preview] img');
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth))
    .toBe(1000);
  expect(aborted).toBeGreaterThanOrEqual(1);
  // The stale first response must not replace the latest preview after it settles.
  await page.waitForTimeout(1400);
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBe(1000);
});

test('Lab Recipe JSON copies, expands, syncs edits, and reports invalid JSON in both editors', async ({
  page
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lab?preset=grid-minimal');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  await page.getByRole('tab', { name: /^Piece\b/ }).click();

  const section = panel.locator('[data-lab-path="recipe-json"]');
  const inline = section.locator('[data-recipe-json-editor="inline"]');
  const inlineAlert = section.locator('[role="alert"]');
  const expand = section.getByRole('button', { name: 'Expand', exact: true });
  const inlineCopy = section.getByRole('button', { name: 'Copy', exact: true });
  const initial = await inline.inputValue();

  await inlineCopy.click();
  await expect(section.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
  await expect(section.getByRole('status')).toHaveText('Recipe copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(initial);
  await expect(inlineCopy).toBeVisible({ timeout: 3000 });

  const invalid = '{"schemaVersion": 1,';
  await inline.fill(invalid);
  await expect(inlineAlert).toContainText('JSON error:');
  await expect(inline).toHaveValue(invalid);

  await expand.click();
  const editor = page.getByRole('dialog', { name: 'Recipe JSON' });
  await expect(editor).toHaveAttribute('data-slot', 'dialog-content');
  const expanded = editor.locator('[data-recipe-json-editor="expanded"]');
  await expect(expanded).toHaveValue(invalid);
  await expect(editor.getByRole('alert')).toContainText('JSON error:');

  const validEdit = JSON.stringify(
    { ...JSON.parse(initial), name: 'edited-in-expanded' },
    null,
    4
  );
  await expanded.fill(validEdit);
  await expect(inline).toHaveValue(validEdit);
  await expect(editor.getByRole('alert')).toHaveCount(0);
  await expect(inlineAlert).toHaveCount(0);
  await expect(panel.getByLabel('Name', { exact: true })).toHaveValue('edited-in-expanded');

  await expanded.fill(invalid);
  await expect(inline).toHaveValue(invalid);
  await expect(editor.getByRole('alert')).toContainText('JSON error:');
  await expect(inlineAlert).toContainText('JSON error:');

  await editor.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
  await expect(editor.getByRole('status')).toHaveText('Recipe copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(invalid);

  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await expect(expand).toBeFocused();
  await expect(inline).toHaveValue(invalid);
  await expect(inlineAlert).toContainText('JSON error:');
});

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [820, 1180],
  [390, 844]
]) {
  test(`Lab Recipe JSON expands at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/lab?preset=grid-minimal');
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    const panel = shown(page);
    await page.getByRole('tab', { name: /^Piece\b/ }).click();

    const section = panel.locator('[data-lab-path="recipe-json"]');
    const copy = section.getByRole('button', { name: 'Copy', exact: true });
    const expand = section.getByRole('button', { name: 'Expand', exact: true });
    await expand.scrollIntoViewIfNeeded();
    await expect(copy).toBeVisible();
    await expect(expand).toBeVisible();
    if (width < 1024) {
      expect((await copy.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect((await expand.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await expand.click();
    const editor = page.getByRole('dialog', { name: 'Recipe JSON' });
    await expect(editor).toBeVisible();
    await expect(editor).toHaveAttribute('data-slot', width < 768 ? 'sheet-content' : 'dialog-content');
    await editor.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
    const box = await editor.boundingBox();
    expect(box).toBeTruthy();
    if (box) {
      if (width < 768) {
        expect(box.width).toBeGreaterThanOrEqual(width - 1);
        expect(box.height).toBeGreaterThanOrEqual(height - 1);
      } else {
        const expectedWidth = Math.min(width * 0.9, 56 * 16);
        expect(Math.abs(box.width - expectedWidth)).toBeLessThanOrEqual(2);
        expect(Math.abs(box.height - height * 0.8)).toBeLessThanOrEqual(2);
      }
    }
    await expect(editor.locator('[data-recipe-json-editor="expanded"]')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(expand).toBeFocused();
    await assertNoOverflow(page);
  });
}

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [820, 1180],
  [390, 844]
]) {
  test(`Lab inspector scopes at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/lab?preset=layered-stroke');
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    const url = page.url();
    await openControls(page);
    const panel = shown(page);
    const layers = panel.getByRole('tab', { name: 'Layers', exact: true });
    const piece = panel.getByRole('tab', { name: /^Piece\b/ });
    await expect(layers).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByLabel('Canvas width', { exact: true })).toBeHidden();
    if (width >= 768) {
      if (width < 1024) await panel.getByRole('button', { name: 'Close controls' }).click();
      await page.getByTitle('Open piece settings').click();
    } else await piece.click();
    await expect(piece).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByLabel('Name', { exact: true })).toBeInViewport();
    await expect(panel.getByRole('region', { name: 'Selected layer inspector' })).toBeHidden();
    await panel.locator('[data-lab-path="recipe-json"]').scrollIntoViewIfNeeded();
    await expect(layers).toBeInViewport({ ratio: 1 });
    if (width < 1024) expect((await layers.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await layers.click();
    await expect(panel.getByRole('region', { name: 'Selected layer inspector' })).toBeVisible();
    await expect(page).toHaveURL(url);
  });
}

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [820, 1180],
  [390, 844]
]) {
  test(`Lab jumps back to Line after switching layers at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/lab?preset=layered-stroke');
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    const panel = shown(page);
    await panel.getByRole('button', { name: 'Add layer', exact: true }).click();
    const line = panel.locator('details[data-lab-path$=".sections.line"]');
    await line.locator('summary').evaluate((el: HTMLElement) => {
      el.click();
      el.scrollIntoView({ block: 'center' });
    });
    const chip = panel.getByRole('button', { name: /^Editing:/ });
    if (width >= 1280) {
      await expect(chip).toHaveCount(0);
      const first = panel.locator('[aria-label^="Layer "] button.flex-1').first();
      await expect(first).toBeInViewport();
      await panel.getByRole('tab', { name: 'Piece' }).click();
      await expect(first).toBeInViewport();
      await first.click();
      await expect(first).toHaveAttribute('aria-expanded', 'true');
      await expect(line).toHaveAttribute('open', '');
      return;
    }
    await expect(chip).toBeInViewport();
    await chip.click();
    const row = panel.locator('[aria-label^="Layer "] button.flex-1[aria-expanded=false]').first();
    await expect(row).toBeInViewport();
    await row.click();
    await expect(line).toHaveAttribute('open', '');
    await expect(line.locator('summary')).toBeInViewport();
    await expect(chip).toBeInViewport();
  });
}

test('Lab keeps the artwork size when controls split at 1280px', async ({ page }) => {
  async function measure(width: number) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/lab?preset=layered-stroke');
    await openControls(page);
    const preview = page.locator('[data-lab-preview] img');
    await expect(preview).toBeVisible();
    const panel = shown(page);
    const list = panel.getByRole('region', { name: 'Layers', exact: true });
    const inspector = panel.getByRole('region', { name: 'Selected layer inspector' });
    await expect(inspector).toBeVisible();
    if (width >= 1280) {
      await expect(panel.getByRole('tab', { name: 'Piece' })).toContainText('1:1 · 1080×1080');
      const rows = await list.boundingBox();
      expect(rows!.x + rows!.width).toBeLessThanOrEqual((await inspector.boundingBox())!.x);
    } else {
      await expect(panel.getByRole('tab', { name: 'Piece' })).toHaveText('Piece');
    }
    return preview.boundingBox();
  }
  const before = await measure(1279);
  const after = await measure(1280);
  expect(after!.width).toBeGreaterThanOrEqual(before!.width - 1);
});

test('Lab previews and applies a connected background cutout on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible({ timeout: 15000 });
  const { default: sharp } = await import('sharp');
  const buffer = await sharp(
    Buffer.from(
      '<svg width="240" height="180" xmlns="http://www.w3.org/2000/svg"><rect width="240" height="180" fill="white"/><circle cx="120" cy="90" r="65" fill="#155aaa"/><circle cx="120" cy="90" r="20" fill="white"/></svg>'
    )
  )
    .png()
    .toBuffer();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^From an image/ }).click();
  await (await chooser).setFiles({ name: 'ring.png', mimeType: 'image/png', buffer });
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const controls = shown(page);
  await controls
    .locator('summary')
    .filter({ hasText: /^Image(?:\s*·|$)/ })
    .click();
  const thumbnail = controls.getByAltText('Layer 1 attachment thumbnail');
  const before = await thumbnail.getAttribute('src');
  const open = controls.getByRole('button', { name: 'Remove plain background' });
  await open.click();
  const sample = controls.getByRole('button', { name: /Sample background/ });
  await expect(sample.locator('canvas')).toHaveAttribute('width', '240');
  await sample.click({ position: { x: 10, y: 10 } });
  await expect(controls.getByRole('button', { name: 'Use cutout' })).toBeEnabled();
  await controls.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(thumbnail).toHaveAttribute('src', before!);
  await open.click();
  await expect(sample.locator('canvas')).toHaveAttribute('width', '240');
  await sample.click({ position: { x: 10, y: 10 } });
  await controls.getByRole('button', { name: 'Use cutout' }).click();
  await expect(thumbnail).not.toHaveAttribute('src', before!);
  const uri = await thumbnail.getAttribute('src');
  const pixels = await sharp(Buffer.from(uri!.split(',')[1], 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer();
  expect(pixels[3]).toBe(0);
  expect(pixels[(90 * 240 + 120) * 4 + 3]).toBe(255);
});

for (const width of [375, 820, 1440, 1920]) {
  test(`Lab truncates layer names and keeps actions clear of controls at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1072 : 812 });
    await page.goto('/lab?preset=layered-stroke');
    await expect(page.locator('[data-lab-preview] img')).toBeVisible();
    await openControls(page);
    const panel = shown(page);
    const body = panel.locator('.lab-inspector-body');
    const header = panel.locator('[data-inspector-header]');
    const save = panel.getByRole('button', { name: 'Save roll', exact: true });
    const piece = panel.getByRole('tab', { name: /^Piece\b/ });
    const initialY = await save.evaluate((el) => el.getBoundingClientRect().top);
    const name = 'UnbrokenLayerName'.repeat(4);
    await panel.getByLabel('Layer name', { exact: true }).fill(name);
    const title = panel.locator('button[aria-expanded=true]').getByText(name, { exact: true });
    await title.scrollIntoViewIfNeeded();
    expect(
      await title.evaluate((el) => {
        const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight);
        return (
          el.scrollWidth > el.clientWidth &&
          el.clientHeight <= lineHeight * 1.5 &&
          el.getAttribute('title') === el.textContent
        );
      })
    ).toBe(true);
    await assertNoOverflow(page);
    await piece.click();
    const saveBox = await save.boundingBox();
    const pieceBox = await piece.boundingBox();
    expect(saveBox && pieceBox).toBeTruthy();
    if (saveBox && pieceBox) {
      const overlapX =
        Math.min(saveBox.x + saveBox.width, pieceBox.x + pieceBox.width) -
        Math.max(saveBox.x, pieceBox.x);
      const overlapY =
        Math.min(saveBox.y + saveBox.height, pieceBox.y + pieceBox.height) -
        Math.max(saveBox.y, pieceBox.y);
      expect(overlapX <= 0 || overlapY <= 0).toBe(true);
    }
    const field = panel.getByLabel('Canvas height', { exact: true });
    await body.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await field.focus();
    await expect(field).toBeInViewport();
    expect(await save.evaluate((el) => el.getBoundingClientRect().top)).toBe(initialY);
    const bottom = await header.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(await body.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom);
    expect(await field.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom);
    await panel.getByRole('tab', { name: 'Layers' }).click();
    await expect(title).toBeInViewport();
  });
}

test('Roll saved toast stays clear of Find a control at 1920×1072 (PAT-512)', async ({
  page,
  request
}) => {
  const before = await listRolls(request);
  await page.setViewportSize({ width: 1920, height: 1072 });
  await page.goto('/lab?preset=grid-minimal');
  await expect(page.locator('[data-lab-preview] img')).toBeVisible();
  await openControls(page);
  const panel = shown(page);
  await panel.getByRole('tab', { name: /^Piece\b/ }).click();
  await panel.getByLabel('Roll name', { exact: true }).fill(`toast-clear-${Date.now()}`);
  await panel.getByRole('button', { name: 'Save roll', exact: true }).click();
  const toast = page.getByText('Roll saved', { exact: true });
  await expect(toast).toBeVisible();
  const find = page.getByRole('button', { name: 'Find a control' });
  await expect(find).toBeVisible();
  const toastBox = await toast.boundingBox();
  const findBox = await find.boundingBox();
  expect(toastBox && findBox).toBeTruthy();
  if (toastBox && findBox) {
    const overlapX =
      Math.min(toastBox.x + toastBox.width, findBox.x + findBox.width) -
      Math.max(toastBox.x, findBox.x);
    const overlapY =
      Math.min(toastBox.y + toastBox.height, findBox.y + findBox.height) -
      Math.max(toastBox.y, findBox.y);
    expect(overlapX <= 0 || overlapY <= 0).toBe(true);
  }
  await find.click();
  await expect(page.getByRole('combobox', { name: 'Find a control' })).toBeVisible();
  expect(idsOf(await listRolls(request)).length).toBeGreaterThan(idsOf(before).length);
});
