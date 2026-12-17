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

async function openCheckoutWith(withPizza: boolean) {
  await page.evaluate(() => localStorage.removeItem('quickbite-cart'));
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  if (withPizza) {
    await page.getByRole('button', { name: 'Обрати опції для «Маргарита»' }).click();
    await page.getByRole('button', { name: /^Додати ·/ }).click();
  }
  await page.goto('/checkout');
  await expect(page.getByText('До сплати')).toBeVisible();
}

async function applyPromo(code: string) {
  await page.getByLabel('Промокод').fill(code);
  await page.getByRole('button', { name: 'Застосувати' }).click();
}

test('rejected promo codes show a translated reason', async () => {
  await openCheckoutWith(false);
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await applyPromo('pizza10');
  await expect(summary.getByRole('alert')).toHaveText('Сума замовлення замала для цього промокоду');
  await applyPromo('EXPIRED');
  await expect(summary.getByRole('alert')).toHaveText('Промокод неактивний або його термін минув');
  await applyPromo('NOPE');
  await expect(summary.getByRole('alert')).toHaveText('Такого промокоду не існує');
  await expect(summary).toContainText('71 ₴');
});

test('applied promo code lowers the total and can be removed', async () => {
  await openCheckoutWith(true);
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await applyPromo('pizza10');
  await expect(summary).toContainText('PIZZA10 застосовано');
  await expect(summary).toContainText('−23,1 ₴');
  await expect(summary).toContainText('236,9 ₴');
  await page.getByRole('button', { name: 'Прибрати промокод PIZZA10' }).click();
  await expect(summary).toContainText('260 ₴');
  await expect(page.getByLabel('Промокод')).toBeVisible();
});

test('promo that stops applying after a cart change blocks the order', async () => {
  await openCheckoutWith(true);
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await applyPromo('PIZZA10');
  await expect(summary).toContainText('PIZZA10 застосовано');
  await page.getByRole('button', { name: /^Кошик/ }).click();
  await page.getByRole('button', { name: 'Прибрати Маргарита' }).click();
  await page.keyboard.press('Escape');
  await expect(summary).toContainText('Промокод більше не діє для цього замовлення');
  await expect(page.getByRole('button', { name: 'Оформити замовлення' })).toBeDisabled();
});
