import { expect, test } from '@playwright/test';

test('cart button opens and closes the side panel', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('button', { name: 'Кошик', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Ваш кошик' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Кошик порожній');
  await panel.getByRole('button', { name: 'Закрити кошик' }).click();
  await expect(panel).toBeHidden();
});
