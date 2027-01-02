import sharp from 'sharp';
import { expect, test } from '@playwright/test';

type ListedRoll = { id: string; seed: string };

test('publishes, serves signed out, opts the recipe in, and revokes', async ({ request, page }) => {
  await page.setViewportSize({ width: 375, height: 844 });
  const listed = await request.get('/api/rolls?q=alpha-seed&limit=1');
  expect(listed.status()).toBe(200);
  const body = (await listed.json()) as { rolls: ListedRoll[] };
  const roll = body.rolls[0];
  expect(roll).toBeTruthy();

  const published = await request.post(`/api/rolls/${roll.id}/share`, {
    data: { includeRecipe: false }
  });
  expect(published.status()).toBe(200);
  const { share } = (await published.json()) as {
    share: { slug: string; seed: string; includeRecipe: boolean };
  };
  expect(share.includeRecipe).toBe(false);

  const signedOut = await request.get(`/s/${share.slug}`);
  expect(signedOut.status()).toBe(200);
  const imageOnly = await signedOut.text();
  expect(imageOnly).toContain('og:image');
  expect(imageOnly).not.toContain(roll.seed);
  await page.goto(`/s/${share.slug}`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', page.url());
  await expect(page.locator('h1')).toHaveText('Field Notes');
  await expect(page.getByText('By Pat Needham')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View offer' })).toHaveAttribute('href', '/o/calm-nursery');
  await expect(page.getByRole('link', { name: 'Browse gallery' })).toHaveAttribute('href', '/o');
  for (const selector of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    await expect(page.locator('meta[' + selector + ']')).toHaveAttribute(
      'content',
      /Field Notes.*Pat Needham/
    );
  }
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 844 });
    const art = page.getByRole('img', { name: 'Field Notes' });
    await expect(art).toBeInViewport({ ratio: 1 });
    await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
    const bounds = await art.boundingBox();
    if (!bounds) throw Error('Missing artwork');
    expect(Math.abs(bounds.x + bounds.width / 2 - width / 2)).toBeLessThan(1);
    for (const control of await page.locator('article :is(button,a):visible').all()) {
      const box = await control.boundingBox();
      if (!box) throw Error('Missing control');
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height <= bounds.y || box.y >= bounds.y + bounds.height).toBe(true);
    }
  }
  const sharing = page.getByRole('dialog', { name: 'Share artwork' });
  await expect(async () => {
    await page.getByRole('button', { name: 'Share', exact: true }).click({ timeout: 2000 });
    await expect(sharing).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(sharing.getByRole('status')).toHaveText(page.url());
  const preview = sharing.getByRole('img');
  const dimensions = () =>
    preview.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    });
  const [width, height] = await dimensions();
  await sharing.getByRole('checkbox').check();
  await expect(preview).toHaveAccessibleName('Framed artwork');
  const [cardWidth, cardHeight] = await dimensions();
  const scale = Math.min(1, 2048 / Math.max(width, height));
  expect(cardWidth).toBeGreaterThan(width * scale);
  expect(cardHeight).toBeGreaterThan(height * scale);
  const download = page.waitForEvent('download');
  await sharing.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe('traingles-card.png');
  await page.keyboard.press('Escape');
  await expect(sharing).toBeHidden();
  const fullscreen = page.getByRole('button', { name: /fullscreen/ });
  const viewer = page.getByRole('dialog');
  await expect(async () => {
    await fullscreen.click({ timeout: 2000 });
    await expect(viewer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(viewer.getByRole('button', { name: 'JSON' })).toHaveCount(0);

  const image = await request.get(`/s/${share.slug}/image.png`);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toContain('image/png');

  expect(image.headers()['cache-control']).toContain('no-store');
  const png = await image.body();
  expect(png.includes(roll.seed)).toBe(false);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1440, 960]);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1440');
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '960');
  const gallery = await (await request.get('/o')).text();
  expect(gallery).toContain('Calm corners');
  expect(gallery).not.toContain(share.slug);
  const optedIn = await request.post(`/api/rolls/${roll.id}/share`, {
    data: { includeRecipe: true }
  });
  const optIn = (await optedIn.json()) as { share: { slug: string; includeRecipe: boolean } };
  expect(optIn.share.slug).toBe(share.slug);
  expect(optIn.share.includeRecipe).toBe(true);
  const withRecipe = await (await request.get(`/s/${share.slug}`)).text();
  expect(withRecipe).toContain(roll.seed);
  expect(withRecipe).toContain('Recipe JSON');
  await page.reload();
  await expect(async () => {
    await fullscreen.click({ timeout: 2000 });
    await expect(viewer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await viewer.getByRole('button', { name: 'JSON' }).click();
  await expect(viewer.getByRole('textbox', { name: 'Saved recipe' })).toHaveValue(/"schemaVersion"/);

  const revoked = await request.delete(`/api/rolls/${roll.id}/share`);
  expect(revoked.status()).toBe(200);
  expect((await request.get(`/s/${share.slug}`)).status()).toBe(404);
  expect((await request.get(`/s/${share.slug}/image.png`)).status()).toBe(404);
});

test('lists the full link on phone and desktop', async ({ page, request }) => {
  const listed = await request.get('/api/rolls?q=beta-seed&limit=1');
  const body = (await listed.json()) as { rolls: ListedRoll[] };
  const roll = body.rolls[0];
  const published = await request.post(`/api/rolls/${roll.id}/share`, {
    data: { includeRecipe: false }
  });
  const { share } = (await published.json()) as { share: { slug: string } };

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/shares');
    await expect(page.getByRole('heading', { name: 'Shared', level: 1 })).toBeVisible();
    const fullUrl = new URL(`/s/${share.slug}`, page.url()).href;
    await expect(page.getByText(fullUrl, { exact: true })).toBeVisible();
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow).toBe(true);
  }

  await request.delete(`/api/rolls/${roll.id}/share`);
});

test('fits square and portrait artwork with the gallery as the only CTA', async ({ page, request }) => {
  const { rolls } = await (await request.get('/api/rolls?q=gamma-seed&limit=1')).json();
  const path = `/api/rolls/${rolls[0].id}/share`;
  const { share } = await (await request.post(path, { data: { includeRecipe: false } })).json();
  try {
    for (const height of [800, 1000]) {
      const image = await sharp({ create: { width: 800, height, channels: 3, background: 'white' } })
        .png()
        .toBuffer();
      await page.route(`**/s/${share.slug}/image.png`, (route) =>
        route.fulfill({ contentType: 'image/png', body: image })
      );
      await page.goto(`/s/${share.slug}`);
      await expect(page.locator('article a')).toHaveAttribute('href', '/o');
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const art = page.locator('article img');
        await expect(art).toBeInViewport({ ratio: 1 });
        await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
        const box = await art.boundingBox();
        if (!box) throw Error('Missing artwork');
        expect(box.width / box.height).toBeCloseTo(800 / height, 2);
        expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1);
      }
    }
  } finally {
    await request.delete(path);
  }
});

test('creates, copies, and unpublishes a link from Shared', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 390, height: 844 });
  const { rolls } = (await (await request.get('/api/rolls?q=delta-seed&limit=1')).json()) as {
    rolls: ListedRoll[];
  };
  const sharePath = `/api/rolls/${rolls[0].id}/share`;
  await request.delete(sharePath);

  try {
    await page.goto('/shares');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    const trigger = page.getByRole('button', { name: 'New share link' }).first();
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'New share link' });
    await dialog.getByLabel('Roll', { exact: true }).fill('delta-seed');
    await dialog.getByRole('radio', { name: /delta-seed/ }).check();
    await dialog.getByRole('button', { name: 'Create share link' }).click();

    await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeFocused();
    const href = await dialog.getByRole('link', { name: 'Open' }).getAttribute('href');
    const fullUrl = new URL(href ?? 'missing', page.url()).href;
    await expect(dialog.getByText(fullUrl, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Copy link' }).click();
    await expect(dialog.getByText('Copied the share link.')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(fullUrl);
    expect((await request.get(fullUrl)).status()).toBe(200);

    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'New share link' }).first()).toBeFocused();
    const card = page.getByRole('main').getByRole('listitem').filter({ hasText: fullUrl });
    await expect(card).toBeVisible();

    page.once('dialog', (confirm) => confirm.dismiss());
    await card.getByRole('button', { name: 'Unpublish' }).click();
    await expect(card).toBeVisible();
    expect((await request.get(fullUrl)).status()).toBe(200);

    page.once('dialog', (confirm) => confirm.accept());
    await card.getByRole('button', { name: 'Unpublish' }).click();
    await expect(card).toHaveCount(0);
    expect((await request.get(fullUrl)).status()).toBe(404);
  } finally {
    await request.delete(sharePath);
  }
});
