import { expect, test } from '@playwright/test';
test.use({ baseURL: 'http://localhost:3101' });
test('signed out navigation from a public 404', async ({ page, request }) => {
  expect((await page.goto('/o/'))?.status()).toBe(404);
  const data = await request.get('/rolls.data');
  expect(data.status()).toBe(401);
  expect(await data.json()).toMatchObject({ login: '/login' });
  await page.waitForFunction(() => '__reactRouterDataRouter' in window);
  await page.evaluate(() => {
    const router = (
      window as unknown as { __reactRouterDataRouter: { navigate(path: string): Promise<void> } }
    ).__reactRouterDataRouter;
    void router.navigate('/rolls');
  });
  await expect(page).toHaveURL('/login?next=%2Frolls');
  await expect(page.locator('body')).not.toContainText('Unexpected token');
});
for (const width of [375, 1280]) {
  test(`public 404 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect((await page.goto('/s/'))?.status()).toBe(404);
      await page.waitForFunction(() => '__reactRouterDataRouter' in window);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
      });
      const title = page.getByRole('heading', { name: "We can't find this page" });
      await expect(title).toBeVisible();
      await expect(title).toHaveCSS('text-align', 'center');
      await expect
        .poll(() =>
          title.evaluate((heading) => {
            const box = heading.getBoundingClientRect();
            return Math.abs(box.x + box.width / 2 - window.innerWidth / 2);
          })
        )
        .toBeLessThan(2);
      await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
    }
    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await expect(page).toHaveURL('/login');
  });
}
