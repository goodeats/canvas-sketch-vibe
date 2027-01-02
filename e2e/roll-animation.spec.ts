import { expect, test } from '@playwright/test';

test('roll and share pages play saved animations and respect reduced motion', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 844 });
  const { rolls } = await (await request.get('/api/rolls?q=thread-side&limit=1')).json();
  const id = rolls[0].id;
  const { share } = await (
    await request.post(`/api/rolls/${id}/share`, { data: { includeRecipe: false } })
  ).json();
  try {
    const gif = '/api/mcp/artifacts/gif_abc.gif';
    await page.route(gif, (route) =>
      route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
      }),
    );
    for (const [path, lookup] of [
      [`/rolls/${id}`, `/api/mcp/animation/${id}`],
      [`/s/${share.slug}`, `/s/${share.slug}/animation`],
    ] as const) {
      await page.route(lookup, (route) => route.fulfill({ json: { id: 'gif_abc' } }));
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(path);
      const playing = page.locator(`img[src="${gif}"]`);
      await expect(playing).toBeVisible();
      await page.getByRole('button', { name: 'Pause animation' }).click();
      await expect(playing).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.reload();
      const play = page.getByRole('button', { name: 'Play animation' });
      await expect(play).toBeVisible();
      await expect(playing).toHaveCount(0);
      await play.click();
      await expect(playing).toBeVisible();
      await page.unroute(lookup);
      const response = page.waitForResponse((r) => new URL(r.url()).pathname === lookup);
      await page.reload();
      expect(await (await response).json()).toEqual({ id: null });
      await expect(page.getByRole('button', { name: /^(Play|Pause) animation$/ })).toHaveCount(0);
    }
  } finally {
    await request.delete(`/api/rolls/${id}/share`);
  }
});
