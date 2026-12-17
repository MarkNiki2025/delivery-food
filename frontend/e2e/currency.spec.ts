import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

test('currency chosen in the account menu is applied to prices and survives reload', async ({ page }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');
  await expect(page.getByText(/Доставка .*₴/).first()).toBeVisible();

  await page.getByRole('button', { name: 'Олена' }).click();
  await page.getByRole('menuitem', { name: 'Валюта' }).click();
  await page.getByRole('menuitemradio', { name: /Євро/ }).click();
  await expect(page.getByText(/Доставка ≈\s\d+,\d{2}\s€/).first()).toBeVisible();

  await page.reload();
  await expect(page.getByText(/Доставка ≈\s\d+,\d{2}\s€/).first()).toBeVisible();
});
