# QuickBite — Адмінка

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом. Кожна задача — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Задачі позначені **[бекенд]** або **[фронтенд]**; більшість має обидві частини, бекенд іде першим у тій самій гілці або окремою гілкою перед фронтом.
>
> **Переписано 2026-12-18** замість попередньої версії: додано графіки продажів, скасування адміном зі звільненням кур'єра, проблемні замовлення й скарги, які раніше були поза планом. Mark попросив передати план фронтенду одразу, тому всюди, де є вибір, **виконується рекомендований варіант А**, якщо Mark не скаже інакше.

**Мета:** адмін після входу бачить живий стан сервісу, знаходить будь-яке замовлення, може його скасувати або повернути гроші, бачить проблемні замовлення й скарги, і має графіки продажів.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділи 7.3 (адмін скасовує `ACCEPTED`–`PICKED_UP`), 7.5 (часткові повернення, `AdminAction`), 7.10 («Немає кур'єра» після 5 хв), 9 (роути `admin/live`, `orders`, `users`), 13–14 (графіки й створення акаунтів — перші на вилучення, якщо не встигаємо).

## Що є зараз (`origin/main`, 2026-12-18)

- Фронт: `app/[locale]/(protected)/admin/layout.tsx` (`Header` + `AuthGuard roles={['ADMIN']}`), `admin/live/page.tsx` — заглушка. `role-home.ts` веде `ADMIN` на `/admin/live`. `recharts` у фронті ще не встановлений.
- Бекенд: `GET /users` (адмін, курсор, без пошуку); `POST /admin/orders/:id/refunds` (`api/refunds`, часткове повернення з `AdminAction`); `GET /orders/:id` уже пускає адміна. Машина станів дозволяє `ADMIN` скасовувати `PAID`, `ACCEPTED`, `PREPARING`, `READY`, `PICKED_UP`, але **ендпоінта скасування адміном немає**.
- `Order` має `dispatchStartedAt`, `assignedAt`, `pickedUpAt`, `deliveredAt`, `paidAt` — з них рахуються затримки без нових полів. Моделей скарги немає.
- Real-time: gateway є, кімнати `admin` немає (план `2026-12-17-quickbite-realtime.md`, задачі 2+).

## Що раджу додати адміну (і чого ні)

| Розділ | Навіщо | У цьому плані |
|---|---|---|
| **Огляд** `/admin/live` | лічильники за статусами, активні замовлення, позначки «Немає кур'єра» / «Затримка» | так, задача 2 |
| **Замовлення** `/admin/orders` + деталі | пошук будь-якого замовлення, історія статусів, скасування, повернення | так, задачі 3–4 |
| **Статистика** `/admin/stats` | графіки продажів (обов'язкові за ТЗ) | так, задача 5 |
| **Скарги** | клієнт скаржиться на доставлене замовлення, адмін вирішує поверненням | так, задача 6 |
| **Користувачі** `/admin/users` | пошук користувача, перегляд ролі | так, лише читання, задача 7 |
| Створення закладів і кур'єрів | дизайн 13: проста форма, перша на вилучення | ні, окремо |
| Промокоди, блокування, зміна ролей, ручне призначення кур'єра | вимагають своїх правил і аудиту | ні |

## Рішення (виконується А, якщо Mark не змінить)

### 1. «Затримка» і «Немає кур'єра» — як рахувати
- **А (раджу):** обчислюються на льоту з наявних полів, без таблиці. «Немає кур'єра»: `courierId IS NULL` і `dispatchStartedAt < now − 5 хв`. «Затримка»: замовлення активне й `now > paidAt + avgPrepMinutes + travelMinutes(distanceM) + 10 хв` (той самий `etaRange.max` з `common/utils/delivery.ts`, що бачить клієнт). Нічого не треба записувати й синхронізувати.
- **Б:** модель `OrderIssue { type: NO_COURIER | DELAY, createdAt, resolvedAt }`, яку пише обхід BullMQ. Є історія інцидентів, але ще одна задача й стан, що може розійтись.

### 2. Скарги
- **А (раджу): модель `Complaint`.** Клієнт на `DELIVERED` замовленні натискає «Поскаржитись» (причина з переліку + текст), адмін бачить список нових скарг, відповідає й закриває — з поверненням (через наявний `RefundsService`) або без. Одна скарга на замовлення.
- **Б:** без моделі, адмін лише бачить затримки з рішення 1. Менше роботи, але «скарги» за ТЗ не буде.

### 3. Дані для графіків
- **А (раджу): SQL-агрегація на запит** — `GROUP BY date_trunc('day', "paidAt" AT TIME ZONE 'Europe/Kyiv')` за 7/30/90 днів. На демо-обсягах це мілісекунди, нічого не треба перераховувати.
- **Б:** нічна задача BullMQ пише денні підсумки в окрему таблицю. Потрібно лише на великих обсягах.

### 4. Оновлення огляду
- **А (раджу): кімната сокета `admin`**, якщо задача 2 плану real-time уже в `main` (`orderChanged` тоді просто шле ще й у `admin`); до того — опитування кожні 10 с лише як запасний варіант.
- **Б:** лише опитування.

## Глобальні обмеження

- Усе з `CLAUDE.md`. Кожен адмінський ендпоінт — `@Roles('ADMIN')` на бекенді. Тести лише ключові: права (`403` для не-адміна), один щасливий шлях на задачу, гонка там, де вона є.
- Модулі за правилом «один модуль — один контролер і один сервіс»: `api/admin-orders/` (список, деталі, скасування), `api/admin-stats/`, `api/complaints/` (клієнтська подача) і `api/admin-complaints/` (розгляд). Повернення лишаються в `api/refunds`, користувачі — в `api/users`.
- Кожна дія адміна пише `AdminAction` у тій самій транзакції.
- Гроші — копійки UAH, показ через спільний `useMoney`.
- Фронт: сторінки в `screens/admin-<сторінка>/`, тонкі `page.tsx`; таблиці — звичайна `<table>` зі стилями Tailwind (без нових бібліотек таблиць); фільтри в URL (як у каталозі).

---

### Задача 1 [фронтенд]: Каркас адмінки й навігація

Гілка: `features/admin-shell`

**Файли:**
- Create: `frontend/src/screens/admin-shell/components/AdminNav.tsx` (вкладки «Огляд», «Замовлення», «Скарги», «Статистика», «Користувачі» з бейджем кількості нових скарг — після задачі 6), `frontend/src/app/[locale]/(protected)/admin/page.tsx` (редирект на `/admin/live`), `admin/orders/page.tsx`, `admin/orders/[id]/page.tsx`, `admin/stats/page.tsx`, `admin/complaints/page.tsx`, `admin/users/page.tsx` (поки заглушки), `frontend/src/i18n/messages/{uk,en}/admin.json`.
- Modify: `admin/layout.tsx` (навігація над `children`, ширина `max-w-7xl`), `frontend/src/i18n/request.ts` (namespace `admin`).
- [ ] e2e пізніше (задача 3); тут `typecheck`, `lint`.
- [ ] **Коміт** `feat(admin): add admin layout and navigation`.

### Задача 2 [бекенд + фронтенд]: Огляд `/admin/live`

Гілка: `features/admin-live`

**Бекенд:**
- Create: `backend/src/api/admin-orders/admin-orders.module.ts`, `admin-orders.controller.ts`, `admin-orders.service.ts`, `admin-orders.types.ts`, `backend/src/common/utils/order-flags.ts` (+ `order-flags.spec.ts`: чисті функції `isNoCourier`, `isDelayed` з рішення 1А).
- `GET /admin/orders/live` →
  ```ts
  { counts: Record<OrderStatus, number>;           // лише активні: PAID…PICKED_UP
    orders: AdminOrderRow[] }                      // активні, найстаріші першими, до 200
  type AdminOrderRow = {
    id: string; number: number; status: OrderStatus; createdAt: string; paidAt: string | null;
    restaurant: { id: string; name: string };
    client: { id: string; name: string; email: string };
    courier: { id: string; name: string } | null;
    total: number; refundedTotal: number;
    flags: ('NO_COURIER' | 'DELAYED')[];
  };
  ```
- Для 4А: `backend/src/api/realtime/realtime.gateway.ts` (адмін при підключенні йде в кімнату `admin`), `realtime.service.ts` (`orderChanged` шле й у `admin`).

**Фронтенд:**
- Create: `frontend/src/entities/admin-order/admin-order.types.ts`, `admin-order.api.ts`, `admin-order.queries.ts`; `frontend/src/screens/admin-live/AdminLiveScreen.tsx`, `components/StatusCounters.tsx` (картки з числами), `components/LiveOrdersTable.tsx` (номер, статус, заклад, кур'єр, скільки хвилин минуло, червоні бейджі «Немає кур'єра» / «Затримка», рядок — посилання на деталі), `hooks/useAdminLiveFeed.ts` (подія `order:updated` у кімнаті `admin` → інвалідація; без сокета — `refetchInterval: 10000`).
- [ ] **Тести:** юніт `order-flags.spec.ts` (обидва прапорці на межі); e2e — у задачі 3.
- [ ] **Коміт** `feat(admin): add live orders overview`.

### Задача 3 [бекенд + фронтенд]: Список і деталі замовлень

Гілка: `features/admin-orders`

**Бекенд (`api/admin-orders`):**
- `GET /admin/orders?status=&restaurantId=&q=&from=&to=&cursor=&limit=` → `{ items: AdminOrderRow[]; nextCursor }`. `q` — номер замовлення (число) або email клієнта (`contains`, без регістру). `from`/`to` — дати за Києвом. DTO `dto/list-admin-orders.dto.ts` з `class-validator`.
- `GET /admin/orders/:id` → `OrderView` + `history: { id, from, to, actorRole, reason, comment, createdAt }[]` + `payments: { type, amount, status, createdAt }[]` + `refunds: { amount, reason, status, createdAt }[]` + `client`, `courier` з контактами.
- Test: `backend/test/admin-orders.e2e-spec.ts` — адмін бачить замовлення двох клієнтів і фільтр за статусом працює; клієнт на `/admin/orders` → `403`.

**Фронтенд:**
- Create: `frontend/src/screens/admin-orders/AdminOrdersScreen.tsx` (фільтри в URL: статус, заклад, пошук, період; таблиця; «Показати ще»), `components/AdminOrdersFilters.tsx`, `frontend/src/screens/admin-order/AdminOrderScreen.tsx` (склад, адреса, суми, кур'єр, платежі й повернення, хронологія статусів), `components/StatusTimeline.tsx`.
- e2e `frontend/e2e/admin.spec.ts`: адмін входить → огляд → «Замовлення» → пошук за номером → деталі з хронологією.
- [ ] **Коміт** `feat(admin): add orders list and order details`.

### Задача 4 [бекенд + фронтенд]: Скасування й повернення з деталей

Гілка: `features/admin-order-actions`

**Бекенд:**
- `POST /admin/orders/:id/cancel { reason, comment? }` в `api/admin-orders`: одна транзакція — `transition(… → CANCELLED, actor: 'ADMIN')` з поточного статусу; якщо був кур'єр — `UPDATE "CourierProfile" SET "activeOrderId" = NULL WHERE "activeOrderId" = :order`; `PENDING`-пропозиції → `EXPIRED`; промокод звільняється; `refunds.prepareFull`; `AdminAction`. Після транзакції — `refunds.send`, `realtime.orderChanged`, `courierChanged`. Перехід, якого вже не можна, → `409 INVALID_TRANSITION`.
- Часткове повернення — наявний `POST /admin/orders/:id/refunds`.
- Test (додати в `admin-orders.e2e-spec.ts`): скасування `PICKED_UP` → `CANCELLED`, кур'єр вільний, повне повернення створене; скасування `DELIVERED` → `409`.

**Фронтенд:**
- Create: `frontend/src/screens/admin-order/components/CancelOrderDialog.tsx`, `RefundDialog.tsx` (сума в гривнях → копійки, «доступно до повернення: total − refundedTotal», причина), `hooks/useAdminOrderActions.ts`.
- Помилки: `REFUND_EXCEEDS_PAID`, `INVALID_TRANSITION` — з `errors.json`.
- [ ] **Коміт** `feat(admin): cancel orders and issue refunds`.

### Задача 5 [бекенд + фронтенд]: Статистика й графіки продажів

Гілка: `features/admin-stats`

**Бекенд:**
- Create: `backend/src/api/admin-stats/admin-stats.module.ts`, `admin-stats.controller.ts`, `admin-stats.service.ts`.
- `GET /admin/stats?days=7|30|90` →
  ```ts
  { totals: { revenue: number; orders: number; avgCheck: number; refunded: number; cancelRate: number };
    daily: { date: string; revenue: number; orders: number }[];          // кожен день періоду, нулі теж
    byRestaurant: { restaurantId: string; name: string; revenue: number; orders: number }[]; // топ-10
    byHour: { hour: number; orders: number }[] }                         // 0–23 за Києвом
  ```
  Виторг — `total − refundedTotal` оплачених замовлень (`paidAt IS NOT NULL`, не `CANCELLED`/`REJECTED`); `$queryRaw` з `date_trunc` у `Europe/Kyiv` (рішення 3А).
- Modify: `backend/prisma/seed.ts` — історичні доставлені замовлення за останні 30 днів (≈200, різні заклади й години), інакше графіки порожні. Лише в seed, не в тестах.
- Test: `backend/test/admin-stats.e2e-spec.ts` — два оплачені замовлення в різні дні й одне скасоване → `daily` і `totals` правильні.

**Фронтенд:**
- Modify: `frontend/package.json` — `recharts` (є в дизайні).
- Create: `frontend/src/screens/admin-stats/AdminStatsScreen.tsx` (перемикач 7/30/90 днів у URL), `components/StatTiles.tsx` (виторг, замовлення, середній чек, повернення, % скасувань), `components/RevenueChart.tsx` (лінія/області виторгу по днях), `components/RestaurantsChart.tsx` (горизонтальні стовпці топ-10), `components/HoursChart.tsx` (стовпці за годинами). Кольори — CSS-змінні теми, щоб графіки працювали в темній темі.
- [ ] **Коміт** `feat(admin): add sales statistics and charts`.

### Задача 6 [бекенд + фронтенд]: Скарги

Гілка: `features/complaints`

**Бекенд:**
- Modify: `backend/prisma/schema.prisma`, міграція `complaints`:
  ```prisma
  enum ComplaintReason { LATE  WRONG_ITEMS  COLD_FOOD  COURIER  OTHER }
  enum ComplaintStatus { OPEN  RESOLVED  REJECTED }
  model Complaint {
    id         String          @id @default(uuid())
    orderId    String          @unique
    clientId   String
    reason     ComplaintReason
    text       String
    status     ComplaintStatus @default(OPEN)
    resolution String?
    resolvedById String?
    createdAt  DateTime @default(now())
    resolvedAt DateTime?
    @@index([status, createdAt])
  }
  ```
- Create: `backend/src/api/complaints/` (`POST /orders/:id/complaint { reason, text }` — лише власник, лише `DELIVERED`, не пізніше 48 год після `deliveredAt`; друга → `409 COMPLAINT_EXISTS`), `backend/src/api/admin-complaints/` (`GET /admin/complaints?status=&cursor=`, `POST /admin/complaints/:id/resolve { status: 'RESOLVED' | 'REJECTED', resolution, refundAmount? }` — якщо є `refundAmount`, повернення через `RefundsService` у тій самій дії; `AdminAction`).
- Test: `backend/test/complaints.e2e-spec.ts` — скарга на доставлене → `201`, друга → `409`, на `PREPARING` → `409`; адмін вирішує з поверненням → `refundedTotal` збільшився.

**Фронтенд:**
- Клієнт: `frontend/src/screens/order/components/ComplaintDialog.tsx` + кнопка «Поскаржитись» на `/orders/:id` для `DELIVERED`; після подачі — «Скаргу надіслано».
- Адмін: `frontend/src/screens/admin-complaints/AdminComplaintsScreen.tsx` (вкладки «Нові / Вирішені», картка: замовлення, клієнт, причина, текст), `components/ResolveComplaintDialog.tsx` (відповідь, необов'язкове повернення); бейдж нових скарг в `AdminNav`; на деталях замовлення — блок скарги, якщо є.
- `frontend/src/i18n/messages/{uk,en}/order.json`, `admin.json`, `errors.json` (`COMPLAINT_EXISTS`, `COMPLAINT_NOT_ALLOWED`).
- [ ] **Коміт** `feat(complaints): let clients complain and admins resolve with refunds`.

### Задача 7 [бекенд + фронтенд]: Користувачі (лише читання)

Гілка: `features/admin-users`

- Бекенд: `backend/src/api/users/dto/list-users.dto.ts` (`q` за email/ім'ям, `role`), `users.service.ts` (фільтри), відповідь з `createdAt` і `ordersCount`.
- Фронт: `frontend/src/screens/admin-users/AdminUsersScreen.tsx` (пошук і фільтр ролі в URL, таблиця, «Показати ще»), клік по клієнту → `/admin/orders?q=<email>`.
- Test: доповнити `backend/test/roles.e2e-spec.ts` або `users`-тест одним фільтром за роллю.
- [ ] **Коміт** `feat(admin): add users list with search`.

---

## Порядок і що відкладати

1 → 2 → 3 → 4 → 5 → 6 → 7. Якщо часу мало: першою відкладається задача 7, потім 6 (лишаються прапорці «Затримка» з задачі 2). Графіки (5) не відкладати: вони обов'язкові за ТЗ.

## Поза цим планом

- Створення закладів і кур'єрів адміном, промокоди, блокування й зміна ролей, ручне призначення кур'єра.
- Карта всіх кур'єрів онлайн на огляді — можна додати до задачі 2 пізніше на тому ж `components/Map`.
- Експорт CSV.
