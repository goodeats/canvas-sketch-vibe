import { expect, test } from '@playwright/test';

test.describe('Canvas dimensions', () => {
  test('new sketch preview uses default 1080×1920 frame', async ({ page }) => {
    await page.goto('/new');
    await page.getByLabel('Width').waitFor({ state: 'visible' });

    await expect(page.getByLabel('Width')).toHaveValue('1080');
    await expect(page.getByLabel('Height')).toHaveValue('1920');

    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      return canvas !== null && canvas.width > 8 && canvas.height > 8;
    });

    const frameAspect = await page.evaluate(() => {
      const frame = document.querySelector('[data-sketch-frame]');
      if (!frame) {
        return null;
      }

      const rect = frame.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }

      return rect.width / rect.height;
    });

    expect(frameAspect).not.toBeNull();
    expect(frameAspect!).toBeCloseTo(1080 / 1920, 2);
  });
});

test('invalid width keeps its draft and blocks create with focus and an error',async({page})=>{
await page.goto('/new');
const width=page.getByLabel('Width',{exact:true});
const posts:string[]=[];
page.on('request',request=>{if(request.method()==='POST'&&request.url().includes('/api/sketches'))posts.push(request.url())});
await width.clear();
await page.getByRole('button',{name:'Create',exact:true}).click();
await expect(width).toBeFocused();
await expect(width).toHaveValue('');
await expect(width).toHaveAccessibleDescription('Enter a number.');
await expect(page.getByText('Enter a number.',{exact:true})).toBeVisible();
expect(posts).toEqual([]);
});
