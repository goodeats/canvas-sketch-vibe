import { test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screenshotDir = path.join(__dirname, 'screenshots', 'workspace-toolbar', 'storybook');

const stories = [
  { id: 'workspace-toolbar--desktop', file: 'storybook-desktop.png', width: 1280, height: 120 },
  { id: 'workspace-toolbar--tablet', file: 'storybook-tablet.png', width: 834, height: 140 },
  { id: 'workspace-toolbar--mobile', file: 'storybook-mobile.png', width: 390, height: 180 },
  { id: 'workspace-toolbar-explorations--wt-014-combined-direction', file: 'exploration-wt014-desktop.png', width: 1280, height: 400 },
  { id: 'workspace-toolbar-explorations--wt-014-combined-mobile', file: 'exploration-wt014-mobile.png', width: 390, height: 500 },
  { id: 'workspace-toolbar-explorations--baseline', file: 'exploration-baseline.png', width: 1280, height: 120 },
] as const;

test.describe('Storybook workspace toolbar', () => {
  for (const story of stories) {
    test(`${story.id} screenshot`, async ({ page }) => {
      await page.setViewportSize({ width: story.width, height: 800 });
      await page.goto(`http://localhost:6006/iframe.html?id=${story.id}&viewMode=story`, {
        waitUntil: 'networkidle'
      });
      await page.locator('#storybook-root').waitFor({ state: 'visible', timeout: 60_000 });
      await page.locator('#storybook-root').getByText(/Canvas Sketch Vibe|Example Image Stack|Baseline|Inspector/i).first().waitFor({
        state: 'visible',
        timeout: 60_000
      });

      const root = page.locator('#storybook-root');
      const isFullLayout = story.id.includes('wt-014') || story.id.includes('wt-002') || story.id.includes('wt-009');
      const target = isFullLayout
        ? root
        : (await root.locator('header').count()) > 0
          ? root.locator('header').first()
          : root;

      await target.screenshot({
        path: path.join(screenshotDir, story.file)
      });
    });
  }
});
