import { expect, test } from '@playwright/test';

type ListedRoll = { id: string; seed: string };

test('publishes, serves signed out, opts the recipe in, and revokes', async ({ request, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
  const sharing = page.getByRole('dialog', { name: 'Share artwork' });
  await expect(async () => {
    await page.getByRole('button', { name: 'Share', exact: true }).click({ timeout: 2000 });
    await expect(sharing).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(sharing.getByRole('status')).toHaveText(page.url());
  const preview = sharing.getByRole('img');
  const dimensions = () => preview.evaluate(async (image: HTMLImageElement) => {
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

test('lists a published link on phone and desktop', async ({ page, request }) => {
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
    await expect(page.getByText(`/s/${share.slug}`).first()).toBeVisible();
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(noOverflow).toBe(true);
  }

  await request.delete(`/api/rolls/${roll.id}/share`);
});
