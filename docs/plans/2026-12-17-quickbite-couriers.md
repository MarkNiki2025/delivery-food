# QuickBite — Етап 3, частина 3: кур'єри й диспетчеризація

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом. Кожна задача — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Перед кодом кожної задачі — варіанти й вибір Марка. Задачі позначені **[бекенд]** або **[фронтенд]**: їх беруть відповідні потоки.

**Мета:** коли заклад прийняв замовлення, система сама пропонує його найближчому вільному кур'єру на лінії. Кур'єр має 30 с, щоб прийняти; відмова чи мовчання — пропозиція йде наступному. Один кур'єр ніколи не везе два замовлення одночасно, навіть якщо натисне «Прийняти» на двох пропозиціях паралельно. Призначений кур'єр забирає замовлення (`READY → PICKED_UP`) і доставляє (`PICKED_UP → DELIVERED`), після чого знову вільний. Кур'єр на лінії шле свою позицію; сервер знає, хто де, і віддає позицію клієнту в замовленні.

**Архітектура:** три модулі-сусіди за правилом «один модуль — один контролер і один сервіс»:
- `api/courier-shift/` — зміна кур'єра: вийти на лінію / з лінії, позиція, «що в мене зараз» (`/courier/...`);
- `api/courier-orders/` — дії кур'єра з замовленням: прийняти / відхилити пропозицію, забрав, доставив;
- `api/dispatch/` — пошук кур'єра й пропозиції; без ендпоінтів, лише сервіс і BullMQ-процесор.

Позиції кур'єрів живуть у Redis GEO (`couriers:online`), бо `GEOSEARCH` одразу дає найближчих у радіусі. Статуси змінює лише `order-state-machine.ts` (таблиця вже містить `READY → PICKED_UP` і `PICKED_UP → DELIVERED` для `COURIER`). Правило «один кур'єр — одне замовлення» тримають атомарні умовні `UPDATE` у Postgres, а не перевірка «прочитав, потім записав».

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділи 6 («Кур'єри»), 7.3, 7.10, 7.11, 7.15, 12 (рядок «Один кур'єр — два замовлення»).

**Зв'язок з іншими планами:**
- `2026-12-16-quickbite-stage-3-payments.md` — машина станів, черга BullMQ (Job Scheduler, `PAYMENT_JOBS_ENABLED`), чайові вже зроблені й нічого не потребують від цього плану.
- Прийняття закладом (`features/restaurant-accept`, уже в `main`) — `CabinetOrdersService.accept` і `ready`; сюди додається запуск пошуку кур'єра.
- `2026-12-17-quickbite-order-map.md` (гілка `features/map`) — кроки 2–3 карти чекають сокетів і цього плану. Поле `courier` в `OrderView` з цього плану дає кроку 3 позицію кур'єра ще до сокетів.

## Глобальні обмеження

- Усе з `CLAUDE.md`: без коментарів, типи поруч з використанням, `class-validator` у `dto/`, Vitest, конкурентні тести лише на справжніх Postgres і Redis.
- **Менше тестів:** у кожній задачі лише ключові сценарії (щасливий шлях, головна відмова, права, одна гонка там, де вона є).
- Таймери — лише BullMQ; `setTimeout`/`setInterval` заборонені (і в симуляторі).
- Гроші — `Int` у копійках. Заробіток кур'єра: `4000 + 800 × км` (заклад → клієнт, `Order.distanceM`), округлено до гривні, фіксується при призначенні.
- Права на бекенді для кожної дії: кур'єр бачить і змінює лише свої пропозиції й лише призначене йому замовлення; чуже — `404 NOT_FOUND`.
- Числа з дизайну (розділ 13): радіус пошуку 5 км, пропозиція живе 30 с, позиція кожні 4 с, частіші за 2 с оновлення ігноруються, кур'єр без позиції 60 с — поза лінією.
- Нові коди помилок (і переклади в `frontend/.../errors.json`): `OFFER_NOT_AVAILABLE` (409, пропозиція прострочена, відхилена або чужа), `COURIER_BUSY` (409, у кур'єра вже є замовлення), `ORDER_ALREADY_ASSIGNED` (409), `COURIER_OFFLINE` (409, позиція від кур'єра поза лінією), `COURIER_HAS_ACTIVE_ORDER` (409, спроба вийти з лінії з замовленням).

## Рішення (вибирає Mark)

### 1. Сокети: у цьому плані чи окремо

- **А (раджу): окремий план «Real-time» одразу після цього.** Тут кур'єр шле позицію через `POST /courier/location`, а екран кур'єра опитує `GET /courier/me` кожні 3 с. Окремий план додасть Socket.IO-gateway, авторизацію сокета, кімнати `order:<id>`, `restaurant:<id>`, `courier:<id>`, `admin`, місток `historyId` на фронті, і подія `courier:location` просто викличе той самий `CourierShiftService.updateLocation`. Плюси: цей план менший, логіка диспетчеризації тестується без сокетів, сокети потрібні всім ролям і карті одразу, тож їм краще мати свій план. Мінус: тимчасове опитування на екрані кур'єра.
- **Б: сокети тут.** Пропозиція приходить кур'єру подією, позиція — через `courier:location`. Плюс: одразу як у дизайні. Мінус: план подвоюється, і сокет-інфраструктура (авторизація, кімнати, перепідключення) змішується з кур'єрською логікою.

### 2. Коли починати шукати кур'єра

- **А (раджу): одразу після прийняття закладом (`PREPARING`).** Кур'єр їде до закладу, поки готують, і чекає `READY`. Так описаний симулятор (7.15: «їде до закладу, чекає READY»), і так працюють справжні сервіси. Забрати (`PICKED_UP`) все одно можна лише з `READY`.
- **Б: лише після `READY`, як у 7.10.** Простіше пояснити, але їжа чекає кур'єра, а 7.15 тоді треба змінити.

### 3. Як працюють таймери диспетчеризації

- **А (раджу): одна задача-«обхід» кожні 5 с** (Job Scheduler у новій черзі `dispatch`, як ти вибрав для `accept-timeout`). Обхід: позначає прострочені пропозиції `EXPIRED`, викидає з лінії кур'єрів без позиції 60 с, кожному замовленню без кур'єра й без активної пропозиції шукає кандидата. Прийняття закладом і відмова кур'єра додають позачерговий обхід, щоб не чекати 5 с. Один воркер з `concurrency: 1` — обходи ніколи не йдуть паралельно, тож одному кур'єру не підуть дві пропозиції і Redis-лок `offer-lock` з 7.10 не потрібен. Плюси: одна функція замість трьох видів задач, нічого не губиться після рестарту, легко тестувати викликом `processor.process()`. Мінус: прострочення пропозиції спрацює з точністю до 5 с (30–35 с).
- **Б: окремі delayed-задачі як у 7.10** (`dispatch`, `offer-timeout:<offerId>` на 30 с, повтор через 15 с) + Redis-лок `SET offer-lock:courier:<id> NX EX 30`. Точніший час, але три види задач, їх треба видаляти при прийнятті й відмові, і більше місць для гонок.

### 4. Де зберігати пройдений шлях кур'єра

- **А (раджу): Redis-список для активного замовлення** `order:<id>:track` (до 500 останніх точок, TTL доба). Кроку 3 карти вистачає, щоб намалювати лінію пройденого шляху. Таблиці `CourierLocation` немає.
- **Б: таблиця `CourierLocation` з пакетним записом кожні ~30 с,** як у дизайні. Шлях лишається в БД назавжди (можна показати в адмінці), але потрібні буфер, пакетний запис і ще одна задача.

## Відхилення від дизайну (якщо вибрано рекомендовані варіанти)

- Пошук кур'єра починається з `PREPARING`, а не з `READY` (рішення 2).
- Замість `dispatch` / `offer-timeout` delayed-задач і Redis-лока — обхід кожні 5 с в одному воркері (рішення 3). Працює, бо бекенд один (горизонтальне масштабування — не-ціль дизайну).
- Немає таблиці `CourierLocation`; шлях — у Redis (рішення 4).
- Сокети — окремим планом (рішення 1); до нього — HTTP і опитування.
- Позначка «Немає кур'єра» після 5 хв: тут лише поле `Order.dispatchStartedAt`; показ — в плані адмінки.

## Фокус рев'ю

1. **Два паралельні «Прийняти» від одного кур'єра на дві пропозиції** → один `200`, другий `409 COURIER_BUSY`, `CourierProfile.activeOrderId` вказує на одне замовлення, у другого `courierId = NULL`, і обхід знову шукає йому кур'єра. Тест — Задача 4.
2. **Кур'єр приймає пропозицію на 31-й секунді**, коли обхід уже позначив її `EXPIRED` або ще не встиг → `409 OFFER_NOT_AVAILABLE` в обох випадках, бо умова `expiresAt > now()` в самому `UPDATE`. Тест — Задача 4.
3. **Чужий кур'єр натискає «Забрав»** → `404`, статус не змінився. Тест — Задача 4.
4. **Після `DELIVERED` кур'єр вільний** (`activeOrderId = NULL`) і отримує наступну пропозицію. Тест — Задача 4.

---

### Задача 1 [бекенд]: Моделі кур'єрів і seed

Гілка: `features/courier-models`

**Файли:**
- Modify: `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`
- Create: міграція `couriers` (`npx prisma migrate dev --name couriers`) + рядок частково-унікального індексу, дописаний у SQL міграції вручну (Prisma не вміє `WHERE` в індексах).
- Test: доповнити `backend/test/seed.e2e-spec.ts` однією перевіркою.

**Інтерфейси:**
- Produces:
  - `model CourierProfile { userId String @id; vehicle String; isOnline Boolean @default(false); activeOrderId String? @unique; updatedAt }`, зв'язки з `User` і `Order`. `@unique` на `activeOrderId` — друга лінія захисту: одне замовлення не може бути активним у двох кур'єрів.
  - `enum OfferStatus { PENDING ACCEPTED DECLINED EXPIRED }`, `model DeliveryOffer { id; orderId; courierId; status @default(PENDING); expiresAt; createdAt; @@index([courierId, status]); @@index([orderId, status]) }` + у міграції `CREATE UNIQUE INDEX "DeliveryOffer_one_pending_per_order" ON "DeliveryOffer"("orderId") WHERE status = 'PENDING'`.
  - `Order`: `courierId String?`, `courierEarning Int?`, `dispatchStartedAt DateTime?`, `assignedAt DateTime?`, `pickedUpAt DateTime?`, `deliveredAt DateTime?`, `@@index([status, courierId])`. Зв'язки `User` ↔ `Order` отримують назви (`"ClientOrders"`, `"CourierOrders"`), бо їх тепер два.
  - Seed: `CourierProfile` для п'яти кур'єрів (велосипед / скутер / авто), усі поза лінією.
- [ ] **Крок 1:** тест seed: у п'яти кур'єрів є профіль, `isOnline = false`, `activeOrderId = null` → FAIL.
- [ ] **Крок 2:** схема, міграція, seed → PASS; `make test` зелений.
- [ ] **Крок 3: Коміт** `feat(couriers): add courier profile, delivery offer and order courier fields`.

### Задача 2 [бекенд]: Зміна кур'єра й геопозиція

Гілка: `features/courier-shift`

**Файли:**
- Create: `backend/src/api/courier-shift/courier-shift.module.ts`, `courier-shift.controller.ts`, `courier-shift.service.ts`, `courier-shift.types.ts`, `dto/update-location.dto.ts`
- Modify: `backend/src/app.module.ts`, `backend/src/common/errors/error-codes.ts`
- Test: `backend/test/courier-shift.e2e-spec.ts`

**Інтерфейси (усі `@Roles('COURIER')`):**
- `POST /courier/online` → `isOnline = true`. У `couriers:online` кур'єр потрапить з першою позицією.
- `POST /courier/offline` → `isOnline = false`, `ZREM couriers:online` і `couriers:last-seen`; з активним замовленням — `409 COURIER_HAS_ACTIVE_ORDER`.
- `POST /courier/location { lat, lng }` (`@IsLatitude`, `@IsLongitude`) → `204`:
  - поза лінією → `409 COURIER_OFFLINE`;
  - `SET courier:<id>:loc-throttle 1 NX PX 2000` не вдався → оновлення мовчки ігнорується (`204`);
  - `GEOADD couriers:online lng lat <id>`, `ZADD couriers:last-seen <now> <id>`;
  - є активне замовлення → `RPUSH order:<orderId>:track "lng,lat,ts"`, `LTRIM` до 500, `EXPIRE` доба (рішення 4А).
- `GET /courier/me` → `CourierMeView`:
  ```ts
  type CourierMeView = {
    isOnline: boolean;
    position: { lat: number; lng: number } | null;
    offer: { id: string; expiresAt: Date; order: OfferOrderView } | null;
    activeOrder: OrderView | null;
  };
  type OfferOrderView = {
    id: string; number: number;
    restaurant: { name: string; addressText: string; lat: number; lng: number };
    addressText: string; lat: number; lng: number;
    distanceM: number; pickupDistanceM: number; courierEarning: number;
  };
  ```
- Для інших модулів (`exports`): `nearby(point, radiusM): Promise<{ courierId: string; distanceM: number }[]>` (`GEOSEARCH ... BYRADIUS ... ASC WITHDIST`), `position(courierId)`, `dropStale(olderThanMs)` (прибирає з обох сетів і ставить `isOnline = false`).
- [ ] **Крок 1:** тести: онлайн → позиція → `GET /courier/me` повертає `position`; позиція з `lat = 200` → `400`; позиція поза лінією → `409 COURIER_OFFLINE`; клієнт на `/courier/online` → `403` → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(couriers): let couriers go online and report location`.

### Задача 3 [бекенд]: Диспетчеризація — пропозиції найближчому вільному

Гілка: `features/dispatch`

**Файли:**
- Create: `backend/src/api/dispatch/dispatch.module.ts`, `dispatch.service.ts`, `processors/dispatch.processor.ts`, `backend/src/common/utils/courier-earning.ts`, `courier-earning.spec.ts`
- Modify: `backend/src/api/cabinet-orders/cabinet-orders.service.ts` (`accept` → `dispatchStartedAt = now()` і позачерговий обхід), `cabinet-orders.module.ts`, `backend/src/app.module.ts`, `backend/src/config/env.validation.ts`, `backend/.env.example`, `backend/.env.test` (`DISPATCH_JOBS_ENABLED=false`)
- Test: `backend/test/dispatch.e2e-spec.ts`

**Інтерфейси:**
- `DispatchProcessor` (черга `dispatch`, `concurrency: 1`, Job Scheduler `sweep` кожні 5 с, вмикається `DISPATCH_JOBS_ENABLED`) → `DispatchService.sweep()`:
  1. `UPDATE "DeliveryOffer" SET status = 'EXPIRED' WHERE status = 'PENDING' AND "expiresAt" <= now()`;
  2. `courierShift.dropStale(60_000)`;
  3. замовлення `PREPARING`/`READY`, `courierId IS NULL`, без `PENDING`-пропозиції, від найстаршого `dispatchStartedAt` → для кожного `offerOrder(order)`.
- `offerOrder`: `nearby(заклад, 5000)` → перший кандидат, у якого `isOnline`, `activeOrderId IS NULL`, немає `PENDING`-пропозиції і немає `DECLINED`/`EXPIRED` для цього замовлення → `DeliveryOffer(PENDING, expiresAt = now + 30 с)`. Кандидатів немає → нічого, наступний обхід спробує знову. Якщо відмовились усі поруч — список відмов не скидається (простіше; замовлення побачить адмін).
- `DispatchService.trigger()` — `queue.add('sweep', {})`, щоб не чекати 5 с; викликають `CabinetOrdersService.accept` і відмова кур'єра.
- `courierEarning(distanceM): number` — `4000 + 800 × км`, округлено до гривні.
- [ ] **Крок 1:** тести (обхід викликається напряму `processor.process()`):
  - два кур'єри на лінії, ближчий отримує пропозицію; зайнятий і поза лінією — ні;
  - пропозиція прострочена (підкрутити `expiresAt` у БД) → обхід робить `EXPIRED` і пропонує наступному;
  - юніт `courier-earning.spec.ts`: 3,2 км → 6600 копійок.
  → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(dispatch): offer ready orders to the nearest free courier`.

### Задача 4 [бекенд]: Прийняти, забрав, доставив

Гілка: `features/courier-orders`

**Файли:**
- Create: `backend/src/api/courier-orders/courier-orders.module.ts`, `courier-orders.controller.ts`, `courier-orders.service.ts`
- Modify: `backend/src/api/orders/orders.service.ts` (`findVisible` для `COURIER`: `{ courierId: user.id }`; `toView` додає `courier`), `orders.types.ts`, `backend/src/app.module.ts`
- Test: `backend/test/courier-orders.e2e-spec.ts`, `backend/test/dispatch-concurrency.e2e-spec.ts`

**Інтерфейси (усі `@Roles('COURIER')`, повертають `OrderView`):**
- `POST /courier/offers/:id/accept` — одна транзакція, кожен `UPDATE` з перевіркою кількості рядків:
  1. `UPDATE "DeliveryOffer" SET status = 'ACCEPTED' WHERE id = :offer AND "courierId" = :me AND status = 'PENDING' AND "expiresAt" > now()` → 0 → `409 OFFER_NOT_AVAILABLE`;
  2. `UPDATE "CourierProfile" SET "activeOrderId" = :order WHERE "userId" = :me AND "activeOrderId" IS NULL` → 0 → `409 COURIER_BUSY`;
  3. `UPDATE "Order" SET "courierId" = :me, "courierEarning" = :e, "assignedAt" = now() WHERE id = :order AND "courierId" IS NULL AND status IN ('PREPARING','READY')` → 0 → `409 ORDER_ALREADY_ASSIGNED`.
  Будь-яка помилка відкочує всю транзакцію.
- `POST /courier/offers/:id/decline` → `DECLINED` (лише своя `PENDING`), `dispatch.trigger()`; `204`.
- `POST /courier/orders/:id/pick-up` → замовлення з `courierId = me`, інакше `404`; `transition(READY → PICKED_UP, actor: 'COURIER')` + `pickedUpAt`. З `PREPARING` → `409 INVALID_TRANSITION`.
- `POST /courier/orders/:id/deliver` → `transition(PICKED_UP → DELIVERED)` + `deliveredAt` + `UPDATE "CourierProfile" SET "activeOrderId" = NULL WHERE "userId" = :me AND "activeOrderId" = :order` в одній транзакції; `DEL order:<id>:track` після неї.
- `OrderView` отримує поле (для клієнта, закладу, кур'єра, адміна):
  ```ts
  courier: { name: string; lat: number | null; lng: number | null; etaMinutes: number | null } | null;
  courierEarning: number | null;
  ```
  Позиція — з `couriers:online`; `etaMinutes` — `travelMinutes` з `common/utils/delivery.ts` від кур'єра до клієнта, лише в `PICKED_UP`. `courierEarning` бачать лише кур'єр і адмін (для інших `null`).
- [ ] **Крок 1:** тести:
  - `dispatch-concurrency.e2e-spec.ts`: два замовлення, у кур'єра дві `PENDING`-пропозиції (вставлені в БД напряму), два паралельні `accept` → рівно один `200` і один `409 COURIER_BUSY`; `activeOrderId` = переможець; у другого замовлення `courierId = NULL`;
  - `courier-orders.e2e-spec.ts`: щасливий шлях `accept → pick-up` (`409`, поки `PREPARING`) `→ заклад READY → pick-up → deliver` → кур'єр вільний, клієнт бачить `DELIVERED` і `courier.name`; `accept` простроченої пропозиції → `409 OFFER_NOT_AVAILABLE`; чужий кур'єр на `pick-up` → `404`.
  → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(couriers): let couriers accept offers, pick up and deliver orders`.

### Задача 5 [фронтенд]: Екран кур'єра `/courier`

Гілка: `features/courier-screen`. Залежить від задач 2 і 4 у `main`.

**Файли:**
- Create:
  - `frontend/src/entities/courier/courier.types.ts` (`CourierMe`, `OfferOrder`), `courier.queries.ts` (query keys і запити `/courier/*`);
  - `frontend/src/features/courier-location/useCourierLocation.ts` (`navigator.geolocation.watchPosition`; нова точка надсилається `POST /courier/location`, якщо від попереднього надсилання минуло ≥ 4 с — без власних таймерів), `courier-location.store.ts` (Zustand: моя позиція, помилка доступу до геолокації);
  - `frontend/src/screens/courier/CourierScreen.tsx`, `components/ShiftToggle.tsx`, `components/OfferCard.tsx` (заклад, адреса, відстані, заробіток, зворотний відлік від `expiresAt`, «Прийняти» / «Відхилити»), `components/ActiveOrderCard.tsx` (адреси, коментар, `OrderMap` з маркером кур'єра, кнопки «Забрав» (активна лише в `READY`) і «Доставив»), `hooks/useCourierMe.ts` (опитування `GET /courier/me` кожні 3 с, рішення 1А), `hooks/useOfferActions.ts`, `hooks/useDeliveryActions.ts`;
  - `frontend/src/i18n/messages/{uk,en}/courier.json`.
- Modify: `frontend/src/app/[locale]/(protected)/courier/page.tsx` (замість `PlaceholderScreen`), `frontend/src/i18n/request.ts` (namespace `courier`), `frontend/src/i18n/messages/{uk,en}/errors.json` (нові коди), `frontend/src/components/Map/OrderMap.tsx` (необов'язковий маркер кур'єра `courier?: { lat; lng }`).

**Поведінка:** перемикач «На лінії» → `POST /courier/online` і запит геолокації браузера; браузер не дав доступ → пояснення й кнопка повтору. Порожній стан «Чекаємо замовлення». Пропозиція прострочилась на екрані → картка зникає з тостом. Гроші — `useFormatter()`, відстані — `useFormatter().number` у км.

- [ ] **Крок 1:** e2e `frontend/e2e/courier.spec.ts`, один сценарій: кур'єр Максим виходить на лінію (геолокація підмінена через `context.setGeolocation`), бачить пропозицію, приймає, після `READY` (через API закладу) натискає «Забрав», потім «Доставив» → «Чекаємо замовлення».
- [ ] **Крок 2:** реалізація; `npm run typecheck`, `npm run lint`, `make e2e` один раз.
- [ ] **Крок 3: Коміт** `feat(courier): add courier screen with offers and delivery actions`.

### Задача 6 [фронтенд]: Кур'єр у замовленні клієнта й закладу

Гілка: `features/order-courier-info`. Залежить від задачі 4.

**Файли:**
- Modify: `frontend/src/entities/order/order.types.ts` (`courier`, `courierEarning`), `frontend/src/screens/order/OrderScreen.tsx` (рядок «Кур'єр Ігор їде до закладу / везе ваше замовлення, ~N хв»; маркер кур'єра на `OrderMap`, якщо є `lat/lng`), картка замовлення в кабінеті закладу (ім'я кур'єра або «Шукаємо кур'єра»), `frontend/src/i18n/messages/{uk,en}/order.json`, `restaurant.json`.
- Сторінка замовлення вже опитує `GET /orders/:id`; до плану сокетів опитування лишається для статусів `PREPARING`–`PICKED_UP` кожні 5 с.
- [ ] **Крок 1:** без нового e2e: перевірка вручну разом із задачею 7 (симулятор), `typecheck` + `lint`.
- [ ] **Крок 2: Коміт** `feat(orders): show assigned courier on order pages`.

### Задача 7 [бекенд]: Мінімальний симулятор кур'єрів

Гілка: `features/courier-simulator`. Першою відкладається, якщо не вистачає часу.

**Файли:**
- Create: `backend/simulator/index.ts`, `courier-bot.ts`, `simulator.types.ts`
- Modify: `backend/package.json` (`"simulate": "tsx simulator/index.ts"`), `docker/compose.yml` (сервіс `simulator` на образі бекенду), `Makefile` (`simulate`), `backend/.env.example` (`SIM_API_URL`, `SIM_SPEED`)

**Поведінка (етап 3 за 7.15, без OSRM і сокетів):** логін під Ігоря, Андрія, Оксану й Тараса (не Максима) → `online` → кожні 4 с позиція (вільний — випадкове блукання біля центру Києва) → опитує `GET /courier/me`; на пропозицію 80% приймає через 2–8 с, 10% відхиляє, 10% мовчить → їде прямою до закладу, чекає `READY`, `pick-up`, їде прямою до клієнта, `deliver`. Цикл — `await sleep()` у `for`-циклі окремого процесу; це не таймер бекенду, правило про BullMQ стосується сервера. Нічого не імпортує з `src/`.
- [ ] **Крок 1:** без автотестів; перевірка: `make up`, замовити, заклад приймає → за кілька секунд пропозиція в бота, замовлення доходить до `DELIVERED`.
- [ ] **Крок 2: Коміт** `feat(simulator): add courier bots that accept and deliver orders`.

---

## Поза цим планом

- **Сокети й real-time** (рішення 1А): gateway, кімнати, `courier:location` через сокет, пропозиція кур'єру подією, `historyId`-місток, кроки 2–3 карти. Наступний план.
- **Скасування адміном** замовлень `ACCEPTED`–`PICKED_UP`: коли з'явиться, у тій самій транзакції звільнити кур'єра (`activeOrderId = NULL`) і закрити `PENDING`-пропозицію.
- **Адмінка «Немає кур'єра»** (за `dispatchStartedAt` > 5 хв) — план адмінки.
- **Рух маршрутом OSRM** у симуляторі й перемикач «Симулювати рух» — етап 5 за дизайном.
