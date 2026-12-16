import { expect, test } from '@playwright/test';

test('catalog lists restaurants near the default address', async ({ page }) => {
  await page.goto('/restaurants');
  await expect(page.getByRole('heading', { name: 'Що замовимо сьогодні?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeVisible();
});

test('cuisine filter is stored in the url and survives reload', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('button', { name: 'Суші', exact: true }).click();
  await expect(page).toHaveURL('/restaurants?cuisine=SUSHI');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sakura' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeHidden();
});

test('search with no matches offers to reset filters', async ({ page }) => {
  await page.goto('/restaurants');
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Пошук страви чи закладу' }).fill('zzzz');
  await expect(page.getByText('Нічого не знайдено')).toBeVisible();
  await page.getByRole('button', { name: 'Скинути фільтри' }).click();
  await expect(page).toHaveURL('/restaurants');
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeVisible();
});
