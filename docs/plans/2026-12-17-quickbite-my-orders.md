# QuickBite — Сторінка «Мої замовлення»

> **Для виконавця:** дві задачі, кожна — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Перед кодом — вибір Марка з розділу «Рішення». Задачі позначені **[бекенд]** або **[фронтенд]**.

**Мета:** клієнт відкриває «Мої замовлення» з меню акаунта й бачить свої замовлення від найновішого: номер, заклад, дату, статус, суму. Клік відкриває `/orders/:id`. Внизу — «Показати ще», якщо замовлень багато.

**Що є зараз (перевірено в `main` 2026-12-17):**
- Бекенд: `GET /orders/:id`, `POST /orders`, `POST /orders/quote`, `POST /orders/:id/cancel`. **Списку замовлень клієнта немає.** Індекс `Order(clientId, createdAt, id)` уже є, курсорні хелпери `afterCursor` / `toCursorPage` і `CursorQueryDto` — у `common/pagination`.
- Фронт: роут `app/[locale]/(protected)/(client)/orders/page.tsx` показує `PlaceholderScreen`; у `UserMenu` лише email і «Вийти». Каталог уже використовує `useInfiniteQuery` + «Показати ще» — той самий підхід.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділ 9 (роут `(client)/orders`).

## Глобальні обмеження

- Усе з `CLAUDE.md`. Тести лише ключові.
- Клієнт бачить лише свої замовлення: фільтр `clientId = user.id` на бекенді, не на фронті.
- Неоплачені `CREATED` теж у списку (клієнт може повернутись до оплати зі сторінки замовлення).
- Суми — через спільний `useMoney` / `<Money>` з плану валюти. Якщо крок 3 валюти (`displayCurrency`, `fxRate` в замовленні) вже в `main`, сума показується за курсом замовлення, інакше — у гривнях. Список від цього не залежить і не чекає.

## Рішення (вибирає Mark)

### 1. Що повертає список

- **А (раджу): коротка картка `OrderListItemView`** — лише те, що видно в рядку списку. Один запит до БД з `include` закладу й `_count` позицій. Швидко й мало даних.

### 2. Вигляд сторінки

- **А (раджу): один список від найновішого,** статус — кольоровий бейдж («Готується», «Доставлено», «Скасовано»). Активні замовлення й так нагорі, бо найновіші. саме ці на фото є розбіжності 


## Контракт

```ts
GET /orders?cursor=&limit=20      @Roles('CLIENT')
→ { items: OrderListItemView[]; nextCursor: string | null }

type OrderListItemView = {
  id: string;
  number: number;
  status: OrderStatus;
  restaurant: { name: string; slug: string; imageUrl: string | null };
  itemsCount: number;
  total: number;
  refundedTotal: number;
  displayCurrency?: string;
  fxRate?: number | null;
  createdAt: string;
};
```
`displayCurrency` і `fxRate` з'являються лише після кроку 3 плану валюти.

---

### Задача 1 [бекенд]: `GET /orders` для клієнта

Гілка: `features/my-orders-api`

**Файли:**
- Create: `backend/src/api/orders/dto/list-orders.dto.ts` (`extends CursorQueryDto`, без власних полів для 2А)
- Modify: `backend/src/api/orders/orders.controller.ts` (`@Get()` з `@Roles('CLIENT')`; оголосити **перед** `@Get(':id')`), `orders.service.ts` (`listOwn(user, query)`: `where: { clientId: user.id, ...afterCursor(query.cursor) }`, `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`, `take: limit + 1`, `include: { restaurant: { select: { name, slug, imageUrl } }, _count: { select: { items: true } } }` → `toCursorPage` → `toListItem`), `orders.types.ts` (`OrderListItemView`)
- Test: доповнити `backend/test/orders.e2e-spec.ts`

- [ ] **Крок 1:** тести: клієнт з трьома замовленнями й `limit=2` отримує 2 найновіші й `nextCursor`, друга сторінка — третє; замовлення іншого клієнта в список не потрапляє; заклад на `GET /orders` → `403` → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(orders): list client orders with cursor pagination`.

### Задача 2 [фронтенд]: Сторінка й пункт меню

Гілка: `features/my-orders-page`. Залежить від задачі 1.

**Файли:**
- Create:
  - `frontend/src/screens/orders/OrdersScreen.tsx` — заголовок, список, «Показати ще», порожній стан «Ви ще нічого не замовляли» з кнопкою до `/restaurants`, скелетони під час завантаження;
  - `frontend/src/screens/orders/components/OrderListItem.tsx` — фото закладу, назва, `№ number`, дата (`useFormatter().dateTime`), «N позицій» (ICU plural), бейдж статусу, сума; якщо `refundedTotal > 0` — «Повернено ₴ X»; уся картка — `Link` на `/orders/:id`;
  - `frontend/src/components/OrderStatusBadge.tsx` — бейдж за статусом; у `components/`, бо знадобиться й на `/orders/:id`, і в кабінетах.
- Modify:
  - `frontend/src/entities/order/order.types.ts` (`OrderListItem`), `order.api.ts` (`listOrders(cursor)`), `order.queries.ts` (`orderKeys.list()`, `ordersInfiniteQuery()`);
  - `frontend/src/app/[locale]/(protected)/(client)/orders/page.tsx` — `OrdersScreen` замість заглушки;
  - `frontend/src/components/UserMenu.tsx` — пункт «Мої замовлення» з `ReceiptIcon`, лише для ролі `CLIENT`;
  - `frontend/src/i18n/messages/{uk,en}/order.json` — `myOrders`, `empty`, `itemsCount`, `refunded` (назви статусів уже є в `order.status`).
- Після оплати, скасування й (у плані real-time) подій `order:updated` — `invalidateQueries({ queryKey: orderKeys.list() })`, щоб список не показував старий статус.

- [ ] **Крок 1:** e2e `frontend/e2e/my-orders.spec.ts`, один сценарій: клієнт з одним замовленням відкриває меню → «Мої замовлення» → бачить номер і статус → клік відкриває `/orders/:id`.
- [ ] **Крок 2:** реалізація; `typecheck`, `lint`, `make e2e` один раз.
- [ ] **Крок 3: Коміт** `feat(orders): add my orders page`.

---

## Поза цим планом

- «Повторити замовлення» (кошик з тих самих страв) — окремо, якщо лишиться час.
- Фільтри за статусом і пошук.
![alt text](image.png)