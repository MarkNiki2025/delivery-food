import { expect, test } from '@playwright/test';

test('restaurant card opens the menu with categories and stop list', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('link', { name: /Napoli Pizza/ }).click();
  await expect(page).toHaveURL('/restaurants/napoli-pizza');
  await expect(page.getByRole('heading', { level: 1, name: 'Napoli Pizza' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Категорії меню' }).getByRole('link', { name: 'Напої' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Маргарита' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Трюфельна' })).toContainText('Немає в наявності');
});

test('unknown restaurant shows not found', async ({ page }) => {
  await page.goto('/restaurants/no-such-place');
  await expect(page.getByRole('heading', { name: 'Заклад не знайдено' })).toBeVisible();
});
