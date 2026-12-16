import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

async function loginAsClient(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');
}

test.beforeAll(() => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
});

test('cart checkout button opens the checkout page with cart contents', async ({ page }) => {
  await loginAsClient(page);
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await page.getByRole('button', { name: /^Кошик/ }).click();
  await page.getByRole('link', { name: 'Оформити замовлення' }).click();
  await expect(page).toHaveURL('/checkout');
  await expect(page.getByRole('heading', { name: 'Оформлення замовлення' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Адреса доставки' })).toContainText('вул. Хрещатик, 22');
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await expect(summary).toContainText('Napoli Pizza');
  await expect(summary).toContainText('Cola 0.5 × 1');
  await expect(summary).toContainText('42 ₴');
});

test('checkout with an empty cart points back to restaurants', async ({ page }) => {
  await loginAsClient(page);
  await page.goto('/checkout');
  await expect(page.getByText('Кошик порожній — нічого оформлювати')).toBeVisible();
});

test('server calculates the order and placing it opens the order page', async ({ page }) => {
  await loginAsClient(page);
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await page.goto('/checkout');
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await expect(summary).toContainText('Доставка (0,3 км)');
  await expect(summary).toContainText('До сплати');
  await expect(summary).toContainText('71 ₴');
  await page.getByLabel('Квартира').fill('14');
  await page.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: /Замовлення №\d+/ })).toBeVisible();
  await expect(page.getByText('Очікує оплати')).toBeVisible();
  await expect(page.getByText('вул. Хрещатик, 22, кв. 14')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Кошик/ })).not.toContainText(/\d/);
});

test('restaurant outside the delivery zone blocks checkout', async ({ page }) => {
  await loginAsClient(page);
  await page.goto('/restaurants/taco-loco');
  await page.getByRole('button', { name: 'Додати «Тако з куркою» у кошик' }).click();
  await page.goto('/checkout');
  await expect(page.getByRole('region', { name: 'Підсумок' }).getByRole('alert')).toContainText(
    'Заклад не доставляє на цю адресу',
  );
  await expect(page.getByRole('button', { name: 'Оформити замовлення' })).toBeDisabled();
});
