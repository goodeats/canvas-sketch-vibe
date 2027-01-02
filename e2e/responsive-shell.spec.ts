import { expect, type Page, test } from '@playwright/test';

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    width: window.innerWidth
  }));
  expect(overflow.root).toBeLessThanOrEqual(overflow.width);
  expect(overflow.body).toBeLessThanOrEqual(overflow.width);
}

test.describe('responsive shell', () => {
  test('signed-in pages do not overflow at 360 and 390', async ({ page }) => {
    test.slow();
    const listed = await page.request.get('/api/rolls');
    const body = (await listed.json()) as { rolls: { id: string }[] };
    const rollId = body.rolls[0]?.id;
    if (!rollId) throw new Error('seeded roll was not listed');

    await page.goto('/collections');
    const collectionHref = await page
      .getByRole('link', { name: 'nursery-palette', exact: true })
      .getAttribute('href');
    if (!collectionHref) throw new Error('seeded collection was not listed');

    await page.goto('/offers');
    const offerHref = await page
      .getByRole('link', { name: 'nursery-digital-pack', exact: true })
      .getAttribute('href');
    if (!offerHref) throw new Error('seeded offer was not listed');

    await page.goto('/posting-log');
    const entryHref = await page
      .getByRole('link', { name: 'gumroad-nursery', exact: true })
      .getAttribute('href');
    if (!entryHref) throw new Error('seeded posting log entry was not listed');

    await page.goto('/saved-designs');
    const savedDesignHref = await page
      .getByRole('link', { name: 'seeded-dusk', exact: true })
      .getAttribute('href');
    if (!savedDesignHref) throw new Error('seeded saved design was not listed');

    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      for (const url of [
        '/',
        '/rolls',
        `/rolls/${rollId}`,
        '/shares',
        '/artworks',
        `/artworks/${rollId}`,
        '/collections',
        collectionHref,
        '/offers',
        offerHref,
        '/posting-log',
        entryHref,
        '/campaigns',
        '/saved-designs',
        savedDesignHref,
        '/lab',
        '/new',
        '/prompts',
        '/templates',
        '/docs',
        '/guides',
        '/dashboard'
      ]) {
        await page.goto(url);
        await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
        await expect(page.locator('[data-app-header="unified"]')).toBeVisible();
        await expect(page.locator('[data-panel-toggle="left"]')).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
        await assertNoOverflow(page);
      }
    }
  });

  test('login does not overflow at 360 and 390', async ({ page }) => {
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://localhost:3101/login');
      await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
      await assertNoOverflow(page);
    }
  });

  for (const width of [360, 390, 768, 1024, 1440]) {
    test(`panels toggle at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      // /lab has a real inspector; /rolls does not mount #app-details-docked.
      await page.goto('/lab?preset=grid-minimal');
      await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
      const left = page.locator('[data-panel-toggle="left"]');
      const right = page.locator('[data-panel-toggle="right"]');

      if (width < 1024) {
        await left.click();
        const navigation = page.getByRole('dialog', { name: 'Navigation' });
        await expect(navigation).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(navigation).toBeHidden();
        await expect(left).toBeFocused();

        await right.click();
        const details = page.getByRole('dialog', { name: 'Controls' });
        await expect(details).toBeVisible();
        if (width < 768) await expect(page.locator('[data-presentation="fullscreen"]')).toBeVisible();
        else await expect(page.locator('#app-details-sheet')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(details).toBeHidden();
        await expect(right).toBeFocused();
        return;
      }

      const dockedLeft = page.locator('[data-panel="left"]');
      const dockedRight = page.locator('#app-details-docked');
      await expect(dockedLeft).toHaveAttribute('data-state', 'expanded');
      await left.click();
      await expect(dockedLeft).toHaveAttribute('data-state', 'collapsed');
      await left.click();
      await expect(dockedLeft).toHaveAttribute('data-state', 'expanded');
      await expect(dockedRight).toBeVisible();
      await expect(dockedRight).toHaveAttribute('data-state', 'expanded');
      await right.click();
      await expect(dockedRight).toHaveCount(0);
      await right.click();
      await expect(page.locator('#app-details-docked')).toBeVisible();
    });
  }

  test('phone right panel is full-screen and stays above the keyboard', async ({ page }) => {
    const listed = await page.request.get('/api/rolls');
    const body = (await listed.json()) as { rolls: { id: string; seed: string }[] };
    const roll = body.rolls.find((item) => item.seed === 'alpha-seed');
    if (!roll) throw new Error('seeded roll was not listed');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/lab?rollId=${roll.id}`);
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: 'Open controls' }).click();

    const panel = page.locator('#app-details-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-presentation', 'fullscreen');
    const opened = await panel.boundingBox();
    expect(opened?.width ?? 0).toBeGreaterThan(389);
    expect(opened?.width ?? 0).toBeLessThan(391);
    expect(opened?.height ?? 0).toBeGreaterThan(700);

    await page.getByRole('tab', { name: /^Piece\b/ }).click();
    const width = panel.getByLabel('Canvas width', { exact: true });
    await width.focus();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden();

    // A phone keyboard shrinks the visual viewport. The panel follows it, and the field stays on screen.
    await page.setViewportSize({ width: 390, height: 500 });
    await expect.poll(async () => (await panel.boundingBox())?.height ?? 0).toBeLessThanOrEqual(500);
    const field = await width.boundingBox();
    expect(field?.y ?? 0).toBeGreaterThanOrEqual(0);
    expect((field?.y ?? 0) + (field?.height ?? 0)).toBeLessThanOrEqual(500);
    const saveButton = panel.getByRole('button', { name: 'Save as roll' });
    await expect(saveButton).toBeVisible();
    const saveBox = await saveButton.boundingBox();
    expect(saveBox?.y ?? 0).toBeGreaterThanOrEqual(0);
    expect((saveBox?.y ?? 0) + (saveBox?.height ?? 0)).toBeLessThanOrEqual(500);

    await panel.getByRole('button', { name: 'Close controls' }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open controls' })).toBeFocused();
  });

  test('phone navigation closes after a route change', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/rolls');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const navigation = page.getByRole('dialog', { name: 'Navigation' });
    await expect(navigation).toBeVisible();
    await navigation.getByRole('link', { name: 'Lab' }).click();
    await expect(page).toHaveURL(/\/lab/);
    await expect(navigation).toBeHidden();
  });

  test('docked panel cookies are in the first HTML paint', async ({ page }) => {
    const collapsed = await page.request.get('/lab?preset=grid-minimal', {
      headers: { cookie: 'sidebar_state=false; panel_right_state=true' }
    });
    const html = await collapsed.text();
    expect(html).toContain('data-panel="left"');
    expect(html).toContain('data-state="collapsed"');
    expect(html).toContain('data-panel="right" data-state="expanded"');
  });

  test('keyboard shortcuts toggle the overlays', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/lab?preset=grid-minimal');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await page.keyboard.press('Control+b');
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
    await page.keyboard.press('Control+b');
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeHidden();
    await page.keyboard.press('Control+Period');
    await expect(page.getByRole('dialog', { name: 'Controls' })).toBeVisible();
  });

  test('desktop shell polish: logo home, icon-rail labels, no empty details, unified header', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/rolls');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('#app-details-docked')).toHaveCount(0);
    await expect(page.locator('[data-panel-toggle="right"]')).toHaveCount(0);
    await expect(page.getByText('Open a roll to see')).toHaveCount(0);
    await expect(page.locator('[data-app-header="unified"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Recent', exact: true })).toBeVisible();
    // One chrome row: shell topbar only (no stacked feed title bar).
    await expect(page.locator('.app-topbar')).toHaveCount(1);

    const home = page.locator('#app-nav-docked').getByRole('link', { name: 'trAIngles home' });
    await expect(home).toHaveAttribute('href', '/');
    await home.click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
    await expect(page.locator('#app-nav-docked').getByRole('link', { name: 'Home', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );

    await page.goto('/rolls');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    const left = page.locator('[data-panel-toggle="left"]');
    await left.click();
    const nav = page.locator('#app-nav-docked');
    await expect(nav).toHaveAttribute('data-collapsible', 'icon');

    const recent = nav.getByRole('link', { name: 'Recent' });
    await expect(recent).toBeVisible();
    const labelVisible = await recent.evaluate((el) => {
      const span = el.querySelector('span');
      if (!span) return false;
      const style = window.getComputedStyle(span);
      return style.position === 'absolute' || style.width === '1px' || style.clipPath !== 'none'
        ? false
        : span.getClientRects().length > 0 && span.getBoundingClientRect().width > 4;
    });
    expect(labelVisible).toBe(false);

    await recent.focus();
    await expect(page.getByRole('tooltip', { name: 'Recent' })).toBeVisible();

    await page.goto('/lab?preset=grid-minimal');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('[data-panel-toggle="right"]')).toHaveCount(1);
    await expect(page.locator('#app-details-docked')).toBeVisible();
    await expect(page.locator('[data-app-header="unified"]')).toHaveCount(1);
    await expect(page.locator('.app-topbar')).toHaveCount(1);

    await page.goto('/new');
    await expect(page.locator('[data-panels-ready="true"]')).toBeVisible();
    await expect(page.locator('[data-app-header="unified"]')).toHaveCount(1);
    await expect(page.locator('.app-topbar')).toHaveCount(1);
    await expect(page.locator('#app-nav-docked').getByRole('link', { name: 'Sketch editor' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(page.locator('#app-nav-docked').getByRole('link', { name: 'Lab' })).not.toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(page.locator('#app-details-docked')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Workspace' })).toBeVisible();
    // Closing the inspector removes the dock; no empty collapsed rail / Expand button.
    await page.locator('[data-panel-toggle="right"]').click();
    await expect(page.locator('#app-details-docked')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Expand details' })).toHaveCount(0);
  });
});
