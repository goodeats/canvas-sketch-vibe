import { expect, type Page, test } from '@playwright/test';

async function setSides(page: Page, sides: string) {
  const input = page.getByLabel('Sides', { exact: true }).first();
  await input.fill(sides);
  await input.press('Tab');
}

async function deleteTemplate(page: Page) {
  await page.getByRole('button', { name: 'More template actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete template' }).click();
  await expect(page).toHaveURL(/\/templates$/);
}

test('a sketch started from a template keeps its shape when the template changes', async ({ page }) => {
  const name = `E2E shape ${Date.now()}`;

  await page.goto('/templates/new', { waitUntil: 'networkidle' });
  await page.getByLabel('Name', { exact: true }).fill(name);
  await setSides(page, '5');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(page).toHaveURL(/\/templates\/e2e-shape-/);
  const templateUrl = page.url();

  await page.getByRole('button', { name: 'Start sketch' }).click();
  await expect(page).toHaveURL(/\/sketches\/e2e-shape-/);
  const sketchUrl = page.url();

  await page.goto(templateUrl, { waitUntil: 'networkidle' });
  await setSides(page, '3');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Template saved.')).toBeVisible();
  await deleteTemplate(page);

  await page.goto(sketchUrl, { waitUntil: 'networkidle' });
  const sketchMenu = page.getByRole('button', { name: 'Sketch', exact: true });
  await sketchMenu.click();
  await page.getByRole('menuitem', { name: 'Save as template' }).click();
  await page.getByLabel('Template name').fill(`${name} back`);
  await page.getByRole('button', { name: 'Save template' }).click();
  await expect(page).toHaveURL(/\/templates\/e2e-shape-.*-back$/);
  await expect(page.getByLabel('Sides', { exact: true }).first()).toHaveValue('5');
  await expect(page.getByLabel('Size', { exact: true }).first()).toHaveValue('120');
  await deleteTemplate(page);

  await page.goto(sketchUrl, { waitUntil: 'networkidle' });
  await sketchMenu.click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /delete/i }).click();
  await expect(page).not.toHaveURL(sketchUrl);
});
