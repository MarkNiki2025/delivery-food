import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

test.describe.configure({ mode: 'serial' });

let page: Page;

test.beforeAll(async ({ browser }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  page = await browser.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');
});

test.afterAll(async () => {
  await page.close();
});

async function placeOrder() {
  await page.goto('/restaurants/sakura');
  await page.getByRole('button', { name: 'Додати «Місо» у кошик' }).click();
  await page.goto('/checkout');
  await expect(page.getByText('До сплати')).toBeVisible();
  await page.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
}

test('keeping the order closes the dialog without changes', async () => {
  await placeOrder();
  await page.getByRole('button', { name: 'Скасувати замовлення' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Замовлення ще не оплачене, з вас нічого не спишуть.');
  await dialog.getByRole('button', { name: 'Ні' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Очікує оплати')).toBeVisible();
});

test('unpaid order is cancelled without a refund', async () => {
  await page.getByRole('button', { name: 'Скасувати замовлення' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Так, скасувати' }).click();
  await expect(page.getByText('Скасовано', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Оплата карткою' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Скасувати замовлення' })).toBeHidden();
  await expect(page.getByText(/Повернено/)).toBeHidden();
});

test('paid order is cancelled with a full refund', async () => {
  await placeOrder();
  const card = page.frameLocator('iframe[title="Secure payment input frame"]').first();
  await card.locator('input[name="number"]').fill('4242424242424242');
  await card.locator('input[name="expiry"]').fill('1230');
  await card.locator('input[name="cvc"]').fill('123');
  await page.getByRole('button', { name: 'Сплатити 149 ₴' }).click();
  await expect(page.getByText('Оплачено', { exact: true })).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Скасувати замовлення' }).click();
  await expect(page.getByRole('dialog')).toContainText('Гроші 149 ₴ повернуться на картку автоматично');
  await page.getByRole('dialog').getByRole('button', { name: 'Так, скасувати' }).click();
  await expect(page.getByText('Скасовано', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Повернено 149 ₴ на картку');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Повернено 149 ₴ на картку');
});
