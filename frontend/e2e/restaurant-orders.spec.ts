import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
}

test('restaurant accepts a paid order and marks it ready', async ({ browser }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  const client = await browser.newPage();
  await login(client, 'olena@quickbite.test');
  await expect(client).toHaveURL('/restaurants');
  await client.goto('/restaurants/sakura');
  await client.getByRole('button', { name: 'Додати «Місо» у кошик' }).click();
  await client.goto('/checkout');
  await client.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(client).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  const number = (await client.getByRole('heading', { level: 1 }).textContent())?.match(/№\d+/)?.[0] ?? '';

  const card = client.frameLocator('iframe[title="Secure payment input frame"]').first();
  await expect(card.locator('input[name="number"]')).toBeVisible({ timeout: 20_000 });
  await card.locator('input[name="number"]').fill('4242424242424242');
  await card.locator('input[name="expiry"]').fill('1230');
  await card.locator('input[name="cvc"]').fill('123');
  await client.getByRole('button', { name: 'Сплатити 149 ₴' }).click();
  await expect(client.getByText('Оплачено', { exact: true })).toBeVisible({ timeout: 20_000 });
  await client.close();

  const owner = await browser.newPage();
  await login(owner, 'sakura@quickbite.test');
  await expect(owner).toHaveURL('/restaurant/orders');
  const order = (column: string) =>
    owner.getByRole('region', { name: new RegExp(column) }).getByRole('article', { name: `${number} · 149 ₴` });

  await expect(order('Нові')).toContainText(/Прийняти за \d:\d{2}/);
  await order('Нові').getByRole('button', { name: 'Прийняти' }).click();
  await order('Готуються').getByRole('button', { name: 'Готово' }).click();
  await expect(order('Готові')).toContainText('Чекає кур’єра');
  await owner.close();
});
