import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? '';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
}

test.beforeAll(() => {
  if (!SEED_PASSWORD) throw new Error('SEED_PASSWORD is not set');
});

test('client registers and lands on catalog', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Ім’я').fill('Тест');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@test.dev`);
  await page.getByLabel('Пароль', { exact: true }).fill('Secret123!');
  await page.getByLabel('Повторіть пароль').fill('Secret123!');
  await page.getByRole('button', { name: 'Зареєструватися' }).click();
  await expect(page).toHaveURL('/restaurants');
});

test('courier is sent to courier home', async ({ page }) => {
  await login(page, 'maksym@quickbite.test');
  await expect(page).toHaveURL('/courier');
});

test('client cannot open admin', async ({ page }) => {
  await login(page, 'olena@quickbite.test');
  await expect(page).toHaveURL('/restaurants');
  await page.goto('/admin/live');
  await expect(page).toHaveURL('/restaurants');
});

test('session survives reload', async ({ page }) => {
  await login(page, 'olena@quickbite.test');
  await expect(page).toHaveURL('/restaurants');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Олена' })).toBeVisible();
});

test('english choice is remembered', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL('/en/restaurants');
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\//);
});

test('guest who opens checkout returns there after login', async ({ page }) => {
  await page.goto('/checkout');
  await expect(page).toHaveURL('/login?redirect=%2Fcheckout');
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/checkout');
});

test('redirect to another site is ignored after login', async ({ page }) => {
  await page.goto('/login?redirect=' + encodeURIComponent('/\\example.com'));
  await page.getByLabel('Email').fill('olena@quickbite.test');
  await page.getByLabel('Пароль').fill(SEED_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('http://localhost:3000/restaurants');
});

test('switching between login and register keeps the redirect', async ({ page }) => {
  await page.goto('/login?redirect=%2Fcheckout');
  await page.getByRole('main').getByRole('link', { name: 'Зареєструватися' }).click();
  await expect(page).toHaveURL('/register?redirect=%2Fcheckout');
  await page.getByRole('main').getByRole('link', { name: 'Увійти' }).click();
  await expect(page).toHaveURL('/login?redirect=%2Fcheckout');
});
