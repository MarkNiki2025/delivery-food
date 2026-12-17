import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';
const OBOLON = { label: 'Оболонський проспект 21, Київ', lat: 50.5038, lng: 30.4981 };

async function mockGeocoder(page: Page) {
  await page.route('**/geo/search?**', (route) => route.fulfill({ json: { items: [OBOLON] } }));
}

async function pickObolon(page: Page) {
  await page.getByRole('searchbox', { name: 'Пошук адреси' }).fill('Оболонський 21');
  await page.getByRole('list', { name: 'Знайдені адреси' }).getByRole('button', { name: OBOLON.label }).click();
}

test('header address opens search and the catalog follows the new point', async ({ page }) => {
  await mockGeocoder(page);
  await page.goto('/restaurants');
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeVisible();
  await page.getByRole('button', { name: /Адреса доставки/ }).click();
  await pickObolon(page);
  await expect(page.getByRole('button', { name: /Адреса доставки/ })).toContainText(OBOLON.label);
  await expect(page.getByRole('heading', { name: 'Taco Loco' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Napoli Pizza' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: /Адреса доставки/ })).toContainText(OBOLON.label);
});

test('changing the address on checkout recalculates the order', async ({ page }) => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
  await mockGeocoder(page);
  await page.goto('/login');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/restaurants');
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await page.goto('/checkout');
  const summary = page.getByRole('region', { name: 'Підсумок' });
  await expect(summary).toContainText('До сплати');
  await page.getByRole('region', { name: 'Адреса доставки' }).getByRole('button', { name: 'Змінити' }).click();
  await pickObolon(page);
  await expect(page.getByRole('region', { name: 'Адреса доставки' })).toContainText(OBOLON.label);
  await expect(summary.getByRole('alert')).toContainText('Заклад не доставляє на цю адресу');
});
