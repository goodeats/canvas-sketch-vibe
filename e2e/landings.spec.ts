import { expect, test } from '@playwright/test';

test('serves the seeded public landing with artwork, offer facts, and a hop CTA', async ({
  page,
  request
}) => {
  const response = await request.get('/o/calm-nursery');
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('og:image');
  expect(html).toContain('/o/calm-nursery/image.png');
  expect(html).toContain('trAIngles');
  expect(html).not.toContain('fly.dev');

  const image = await request.get('/o/calm-nursery/image.png');
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toContain('image/png');

  await page.goto('/o/calm-nursery');
  await expect(page.getByText('trAIngles').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calm corners', level: 1 })).toBeVisible();
  await expect(page.getByText('personal', { exact: true })).toBeVisible();
  await expect(page.getByText('$12.99')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop the print' })).toHaveAttribute(
    'href',
    /\/go\/.+\?utm_source=traingles/
  );
  // Public marketing page: no signed-in shell.
  await expect(page.locator('[data-panels-ready="true"]')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);

  expect(html).not.toMatch(/nursery-digital-pack|nursery-angle-test/);
  const images = page.locator('main img');
  await expect(images).toHaveCount(2);
  for (const image of await images.all())
    await expect
      .poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThanOrEqual(1200);
  const link = page.getByRole('link', { name: 'Shop the print' });
  const hop = await request.get((await link.getAttribute('href'))!, { maxRedirects: 0 });
  expect(hop.status()).toBe(302);
  // The linked live promotion in seed-rolls points to this post.
  expect(hop.headers().location).toBe(
    'https://x.com/example/status/1?utm_source=traingles&utm_campaign=calm-nursery&utm_content=calm-nursery'
  );
  const social = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(social).toBe(new URL('/o/calm-nursery/image.png?social=1', page.url()).href);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', social!);
  for (const label of ['Share', 'Save image']) {
    const action = page.getByText(label, { exact: true }).first();
    await expect(action).toBeVisible();
    expect(
      await action.evaluate((el) =>
        Boolean(
          document.querySelector('main a')!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
        )
      )
    ).toBe(true);
  }
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow).toBe(true);
    for (const dark of [false, true]) {
      await page.evaluate((value) => document.documentElement.classList.toggle('dark', value), dark);
      await link.hover();
      await link.focus();
      await expect
        .poll(() =>
          link.evaluate((el) => {
            const style = getComputedStyle(el);
            const ctx = document.createElement('canvas').getContext('2d')!;
            function luminance(color: string) {
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 1, 1);
              const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (v) => v / 255).map((v) =>
                v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
              );
              return 0.05 + r! * 0.2126 + g! * 0.7152 + b! * 0.0722;
            }
            const bg = luminance(style.backgroundColor),
              fg = luminance(style.color);
            return Math.max(bg, fg) / Math.min(bg, fg);
          })
        )
        .toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('unknown and unpublished landings 404 without a login redirect', async ({ request }) => {
  const missing = await request.get('/o/does-not-exist', { maxRedirects: 0 });
  expect(missing.status()).toBe(404);
  expect(missing.headers()['location']).toBeUndefined();
  expect(await missing.text()).toContain('This landing page is not available.');
});

test('campaign detail shows view and copy landing actions for a slug', async ({ page }) => {
  await page.goto('/campaigns');
  await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
  await page.getByRole('link', { name: 'nursery-angle-test', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'nursery-angle-test', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View landing' })).toHaveAttribute('href', '/o/calm-nursery');
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(page.getByText('/o/calm-nursery').first()).toBeVisible();
});
