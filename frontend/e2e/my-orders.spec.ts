import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

test('new order waits in the first column and disappears from my orders after cancelling', async ({ page }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');

  await page.goto('/restaurants/sakura');
  await page.getByRole('button', { name: 'Додати «Місо» у кошик' }).click();
  await page.goto('/checkout');
  await page.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  const orderUrl = page.url();
  const heading = await page.getByRole('heading', { level: 1 }).textContent();
  const number = heading?.match(/№\d+/)?.[0] ?? '';

  await page.getByRole('button', { name: 'Олена' }).click();
  await page.getByRole('menuitem', { name: 'Мої замовлення' }).click();
  await expect(page).toHaveURL('/orders');
  const awaiting = page.getByRole('region', { name: /Очікують закладу/ });
  const row = awaiting.getByRole('link', { name: new RegExp(`${number} ·.*Sakura`) });
  await expect(row).toContainText('Очікує оплати');
  await row.click();
  await expect(page).toHaveURL(orderUrl.replace(/^https?:\/\/[^/]+/, ''));

  await page.getByRole('button', { name: 'Скасувати замовлення' }).click();
  await page.getByRole('button', { name: 'Так, скасувати' }).click();
  await expect(page.getByText('Скасовано')).toBeVisible();
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Мої замовлення' })).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(`${number} ·`) })).toHaveCount(0);
});
