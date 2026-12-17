import { expect, test } from '@playwright/test';

test('selected currency is applied to prices and survives reload', async ({ page }) => {
  await page.goto('/restaurants');
  const prices = page.getByText(/Доставка .*₴/).first();
  await expect(prices).toBeVisible();

  const switcher = page.getByRole('group', { name: 'Валюта' });
  await switcher.getByRole('button', { name: 'Євро' }).click();
  await expect(switcher.getByRole('button', { name: 'Євро' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Доставка .*€/).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole('group', { name: 'Валюта' }).getByRole('button', { name: 'Євро' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText(/Доставка .*€/).first()).toBeVisible();
});
