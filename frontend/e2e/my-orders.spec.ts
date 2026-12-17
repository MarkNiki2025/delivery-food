import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

test('client finds a new order in my orders and opens it', async ({ page }) => {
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
  const row = page.getByRole('link', { name: new RegExp(`Sakura.*${number} ·`) });
  await expect(row).toContainText('Очікує оплати');
  await row.click();
  await expect(page).toHaveURL(orderUrl.replace(/^https?:\/\/[^/]+/, ''));
});
