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

test('dish without options goes straight to the cart and survives reload', async ({ page }) => {
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await expect(page.getByText('«Cola 0.5» додано в кошик')).toBeVisible();
  await page.reload();
  await expect(page.getByText('1 страва у кошику')).toBeAttached();
});

test('dish with options is configured in a dialog', async ({ page }) => {
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Обрати опції для «Маргарита»' }).click();
  const dialog = page.getByRole('dialog', { name: 'Маргарита' });
  await expect(page).toHaveURL(/\?item=/);
  await expect(dialog.getByRole('radio', { name: '30 см' })).toBeChecked();
  await dialog.getByText('40 см').click();
  await dialog.getByText('Бекон').click();
  await dialog.getByRole('button', { name: 'Більше' }).click();
  await dialog.getByRole('button', { name: 'Додати · 618 ₴' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/restaurants/napoli-pizza');
  await expect(page.getByText('2 страви у кошику')).toBeAttached();
});

test('adding from another restaurant asks to start a new cart', async ({ page }) => {
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await page.goto('/restaurants/sakura');
  await page.getByRole('button', { name: 'Додати «Філадельфія» у кошик' }).click();
  const dialog = page.getByRole('dialog', { name: 'Почати новий кошик?' });
  await expect(dialog).toContainText('Napoli Pizza');
  await dialog.getByRole('button', { name: 'Почати новий' }).click();
  await expect(page.getByText('«Філадельфія» додано в кошик')).toBeVisible();
  await expect(page.getByText('1 страва у кошику')).toBeAttached();
});

test('cart panel lists dishes and updates the dishes sum', async ({ page }) => {
  await page.goto('/restaurants/napoli-pizza');
  await page.getByRole('button', { name: 'Додати «Cola 0.5» у кошик' }).click();
  await page.getByRole('button', { name: 'Додати «Тірамісу» у кошик' }).click();
  await page.getByRole('button', { name: /^Кошик/ }).click();
  const panel = page.getByRole('dialog', { name: 'Ваш кошик' });
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await expect(panel).toContainText('161 ₴');
  await panel.getByRole('button', { name: 'Більше: Cola 0.5' }).click();
  await expect(panel).toContainText('203 ₴');
  await panel.getByRole('button', { name: 'Прибрати Тірамісу' }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await expect(panel).toContainText('84 ₴');
  await panel.getByRole('button', { name: 'Менше: Cola 0.5' }).click();
  await panel.getByRole('button', { name: 'Менше: Cola 0.5' }).click();
  await expect(panel).toContainText('Кошик порожній');
});
