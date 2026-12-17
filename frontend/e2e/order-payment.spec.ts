import { expect, test, type FrameLocator } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

async function fillCard(card: FrameLocator, number: string) {
  await card.locator('input[name="number"]').fill(number);
  await card.locator('input[name="expiry"]').fill('1230');
  await card.locator('input[name="cvc"]').fill('123');
}

test('client pays for a new order and sees it become paid', async ({ page }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');
  await page.goto('/restaurants/sakura');
  await page.getByRole('button', { name: 'Додати «Місо» у кошик' }).click();
  await page.goto('/checkout');
  await expect(page.getByText('До сплати')).toBeVisible();
  await page.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);

  const payment = page.getByRole('region', { name: 'Оплата карткою' });
  await expect(payment).toContainText('Платіжна форма Stripe · ми не бачимо номер картки');
  const card = page.frameLocator('iframe[title="Secure payment input frame"]').first();
  await expect(card.locator('input[name="number"]')).toBeVisible({ timeout: 20_000 });

  await fillCard(card, '4000000000000002');
  await payment.getByRole('button', { name: 'Сплатити 149 ₴' }).click();
  await expect(payment.getByRole('alert')).toHaveText('Your card has been declined.', { timeout: 20_000 });

  await fillCard(card, '4242424242424242');
  await payment.getByRole('button', { name: 'Сплатити 149 ₴' }).click();
  await expect(page.getByRole('heading', { name: 'Оплату отримано' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Оплачено', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(payment).toBeHidden();

  await page.reload();
  await expect(page.getByText('Оплачено', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Оплата карткою' })).toBeHidden();
});
