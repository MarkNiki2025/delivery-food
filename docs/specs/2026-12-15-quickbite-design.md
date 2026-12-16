# QuickBite — дизайн-документ

Дата: 2026-12-15
Статус: погоджено

## 1. Що будуємо і навіщо

Тестове завдання full-stack trainee (підвищена складність): сервіс доставки їжі з чотирма ролями. Клієнт замовляє в закладу, заклад готує, найближчий вільний кур'єр везе, клієнт бачить кур'єра на карті в реальному часі. Оплата через Stripe у тестовому режимі.

Основна частина балів (45 зі 100) — коректність замовлень, оплати, промокодів, конкурентність, фонові задачі й real-time. Тому пріоритет — надійна логіка бекенду, а не кількість екранів.

## 2. Цілі, не-цілі, анти-цілі

**Цілі**
- Усі обов'язкові вимоги таски й усі обов'язкові тести.
- Запуск однією командою (`make up`) з seed-даними й симулятором кур'єрів.
- README з обґрунтуванням кожного вибору й компромісів.

**Не-цілі (на старті)**
- Бонуси (Stripe Connect, збережені картки, групування замовлень, прогноз часу приготування, PWA, метрики). Беремо лише якщо лишиться час після обов'язкового.
- Переклад вмісту (назв страв і закладів). Перекладається лише інтерфейс.
- Горизонтальне масштабування бекенду (кілька інстансів).

**Анти-цілі (провал, навіть якщо «працює»)**
- Сервер довіряє ціні від клієнта.
- Замовлення стає оплаченим за відповіддю браузера, а не за вебхуком.
- Ліміт промокоду або «один кур'єр — одне замовлення» можна обійти паралельними запитами.
- Таймери втрачаються після перезапуску сервера.
- Номер картки потрапляє на сервер або в логи.

## 3. Обмеження

- Next.js + NestJS на TypeScript (вимога таски).
- Stripe лише в тестовому режимі. Акаунт треба зареєструвати з країною, яку підтримує Stripe (не Україна), і перевірити, що доступна валюта UAH.
- Розробка на Omarchy Linux, але запуск має працювати в ментора на будь-якій ОС з Docker.
- Час — близько 30 годин на 6 етапів.

## 4. Розглянуті підходи

| Питання | Розглянуто | Вибрано | Чому |
|---|---|---|---|
| Фонові задачі | BullMQ (Redis), pg-boss (Postgres), setTimeout | **BullMQ** | Переживає рестарт, delayed і repeatable задачі з коробки, Redis уже є |
| Real-time | Socket.IO, SSE, сирий ws | **Socket.IO + redis-adapter** | Двосторонній канал (кур'єр шле позицію), кімнати, автоперепідключення |
| Геопошук | PostGIS, lat/lng + гаверсинус у SQL | **PostGIS** (`$queryRaw`) + гаверсинус у коді для юніт-тестів | Геоіндекс, радіус одним запитом |
| Позиції кур'єрів | Redis GEO, Postgres | **Redis GEO** для останньої точки, Postgres для маршруту | `GEOSEARCH` одразу дає найближчих |
| Машина станів | XState, власна таблиця | **Власна таблиця переходів** + умовний UPDATE | Простіше й достатньо, легко тестувати |
| Карта | MapLibre, Leaflet, Mapbox/Google | **MapLibre + OpenFreeMap** | Векторна, плавна, без ключа |
| ETA | формула, OSRM | **Формула** (відстань × 1.3 / 25 км/год) | Детермінована, юніт-тестується |
| Геокодинг | Photon, Nominatim, без геокодингу | **Photon** через бекенд-проксі | Безкоштовний, придатний для автопідказок |
| Валідація бекенду | class-validator, nestjs-zod | **class-validator** | Стандарт Nest, Swagger читає DTO |
| Фото | Docker volume, MinIO | **Docker volume** | Достатньо для одного інстансу; компроміс у README |
| Розміщення compose | корінь, `backend/`, `docker/` | **`docker/` + Makefile у корені** | Чистий корінь, `make up` — одна команда |
| Чайові | в оформленні, після доставки | **Після доставки**, окремий PaymentIntent | Так у тексті вимог; розбіжність з макетом пояснюємо в README |
| Вибір валюти | лише відображення, оплата у вибраній валюті | **Лише відображення**, оплата завжди в UAH | Не зачіпає оплату й повернення; ~1 год роботи |
| Хто створює заклади й кур'єрів | будь-яка роль при реєстрації, адмін/seed | **Адмін/seed**; реєстрація лише для клієнтів | Реалістичніше |

## 5. Стек

**Інфраструктура**: Docker Compose (postgis/postgis, redis, backend, frontend, stripe-cli), Makefile.

**Backend**: NestJS, Prisma 7, PostgreSQL + PostGIS, Redis (ioredis), `@nestjs/bullmq`, `@nestjs/websockets` + Socket.IO + `@socket.io/redis-adapter`, `stripe`, passport-jwt + argon2, class-validator / class-transformer, `@nestjs/throttler` (Redis storage), `nestjs-pino`, `@nestjs/terminus`, `@nestjs/swagger`, `@nestjs/serve-static`, multer + `file-type` + `sharp`, `date-fns` + `@date-fns/tz`, Jest + supertest.

**Frontend**: Next.js 16 (App Router), axios, TanStack Query, Zustand (`persist`), nuqs, next-intl, react-hook-form + Zod, shadcn/ui + Tailwind, next-themes, motion, sonner, dnd-kit, recharts, react-map-gl/maplibre, `@stripe/react-stripe-js` (Payment Element), socket.io-client, Playwright.

## 6. Модель даних

Гроші — `Int` у копійках. Точки — `geography(Point, 4326)` (через `Unsupported` у Prisma).

**Користувачі**
- `User`: email, passwordHash, name, phone, role (CLIENT / RESTAURANT / COURIER / ADMIN), locale.
- `RefreshToken`: сесії.
- `Address`: userId, рядок адреси, квартира, точка, коментар кур'єру.

**Каталог**
- `Restaurant`: ownerId, slug, name, cuisine, location, deliveryRadiusM, timezone, deliveryBaseFee, deliveryPerKmFee, avgPrepMinutes, ratingAvg, ratingCount, isAcceptingOrders.
- `OpeningHours`: restaurantId, weekday, opensAtMin, closesAtMin (закриття може бути після півночі).
- `MenuCategory`: restaurantId, name, sortOrder.
- `MenuItem`: categoryId, name, description, price, imageUrl, isAvailable (стоп-лист), sortOrder.
- `OptionGroup`: itemId, name, isRequired, minSelect, maxSelect, sortOrder.
- `Option`: groupId, name, priceDelta.

**Замовлення**
- `Order`: number, clientId, restaurantId, courierId?, status, знімок адреси + точка, distanceM, subtotal, deliveryFee, discount, total, refundedTotal, promoCodeId?, idempotencyKey `@unique`, scheduledFor?, releasedAt?, acceptDeadline?, courierEarning, timestamps.
- `OrderItem`: знімок назви, unitPrice, quantity, знімок опцій (JSON), lineTotal.
- `OrderStatusHistory`: orderId, from, to, actorId?, actorRole, reason, createdAt. Id використовується як курсор пропущених подій.

**Промокоди**
- `PromoCode`: code `@unique`, type (PERCENT / FIXED), value, minOrderAmount, validFrom, validTo, usageLimit, usedCount, restaurantId?.
- `PromoRedemption`: promoCodeId, userId, orderId, `@@unique([promoCodeId, userId])`.

**Оплата**
- `Payment`: orderId, type (ORDER / TIP), stripePaymentIntentId `@unique`, amount, status, createdAt.
- `Refund`: paymentId, stripeRefundId `@unique`?, amount, reason, status, createdById.
- `StripeEvent`: id (Stripe event id, PK), type, processedAt.

**Кур'єри**
- `CourierProfile`: userId, vehicle, plate, ratingAvg, isOnline, activeOrderId `@unique`?.
- `DeliveryOffer`: orderId, courierId, status (PENDING / ACCEPTED / DECLINED / EXPIRED), expiresAt.
- `CourierLocation`: courierId, orderId?, точка, recordedAt.

**Інше**
- `Review`: orderId `@unique`, clientId, restaurantId, rating, text.
- `AdminAction`: adminId, action, targetType, targetId, payload (JSON), createdAt.

Кошика на сервері немає: він живе в Zustand, а сервер при оформленні отримує лише id страв і опцій.

## 7. Ключові механізми

### 7.1 Розрахунок ціни
`pricing.service.ts` (чисті функції + завантаження даних):
1. Завантажити страви й опції з БД; перевірити, що страви належать закладу, доступні (не в стоп-листі), опції належать страві, обов'язкові групи заповнені, кількість вибраних у межах min/max.
2. subtotal = Σ (price + Σ priceDelta) × quantity.
3. Відстань від закладу до адреси (PostGIS); якщо > deliveryRadiusM — помилка `OUT_OF_DELIVERY_ZONE`.
4. deliveryFee = deliveryBaseFee + deliveryPerKmFee × max(0, км − 1), округлено до гривні.
5. discount за промокодом (від subtotal); не більше subtotal.
6. total = subtotal + deliveryFee − discount.

Сума від клієнта не приймається взагалі. Endpoint `POST /orders/quote` повертає той самий розрахунок без створення замовлення (для екрана оформлення).

### 7.2 Промокоди
Застосування в одній транзакції зі створенням замовлення:
- перевірка терміну, мінімальної суми, закладу;
- `INSERT PromoRedemption` — унікальний індекс не дає використати код двічі одному користувачу;
- `UPDATE PromoCode SET usedCount = usedCount + 1 WHERE id = ? AND usedCount < usageLimit` — 0 рядків означає вичерпаний ліміт, транзакція відкочується.

Якщо неоплачене замовлення скасовується, redemption видаляється, а usedCount зменшується (у тій самій транзакції, що й скасування).

### 7.3 Машина станів

Статуси: `CREATED, PAID, ACCEPTED, PREPARING, READY, PICKED_UP, DELIVERED, CANCELLED, REJECTED`.

| З | Дозволено в | Хто |
|---|---|---|
| CREATED | PAID | система (вебхук / звірка) |
| CREATED | CANCELLED | клієнт, система (неоплачене > 30 хв) |
| PAID | ACCEPTED, REJECTED | заклад (після release, якщо замовлення відкладене) |
| PAID | CANCELLED | клієнт, система (3 хв без прийняття), адмін |
| ACCEPTED | PREPARING | система, одразу після прийняття |
| PREPARING | READY | заклад |
| READY | PICKED_UP | призначений кур'єр |
| PICKED_UP | DELIVERED | призначений кур'єр |
| ACCEPTED, PREPARING, READY, PICKED_UP | CANCELLED | адмін |

Реалізація: `assertTransition(from, to, actorRole)` + `UPDATE "Order" SET status = :to WHERE id = :id AND status = :from`. Якщо оновлено 0 рядків — хтось змінив статус раніше, повертаємо `409 INVALID_TRANSITION`. Кожен перехід пише рядок в `OrderStatusHistory` у тій самій транзакції. Будь-яке скасування оплаченого замовлення запускає повне повернення.

### 7.4 Оплата (Stripe)
1. Клієнт надсилає `POST /orders` із заголовком `Idempotency-Key` (UUID, генерується фронтом один раз на спробу оформлення).
2. Якщо замовлення з таким ключем уже є — повертаємо його й існуючий `clientSecret`. Дубля не буде.
3. Інакше: розрахунок ціни → Order (CREATED) → `paymentIntents.create({ amount: total, currency: 'uah', metadata: { orderId } }, { idempotencyKey })` → `Payment`.
4. Фронт підтверджує платіж через Payment Element (3-D Secure обробляє Stripe), після чого переходить на `/orders/:id`. Поки статус CREATED, сторінка показує «Чекаємо підтвердження оплати».
5. Вебхук `POST /payments/webhook` (raw body):
   - `stripe.webhooks.constructEvent` — неправильний підпис дає 400;
   - `INSERT StripeEvent` — дубль події відкидається;
   - `payment_intent.succeeded` → спільний обробник `markOrderPaid(orderId)`, ідемпотентний: якщо статус уже не CREATED — нічого не робить. Якщо замовлення вже скасоване (неоплачене > 30 хв), автоматично повертаємо кошти;
   - `payment_intent.payment_failed` → замовлення лишається CREATED, клієнт може спробувати ще раз із тим самим PaymentIntent;
   - невпорядковані події не ламають стан, бо обробник дивиться на поточний статус, а не на порядок подій.
6. Після PAID: якщо замовлення не відкладене — ставимо задачу «3 хв на прийняття» й повідомляємо заклад.

### 7.5 Повернення коштів
- Повне: автоматично при будь-якому скасуванні оплаченого замовлення (тайм-аут, відхилення, скасування клієнтом, адміном).
- Часткове: адмін вказує суму й причину.
- У транзакції з `SELECT ... FOR UPDATE` на замовлення: перевірка `refundedTotal + amount ≤ paid`, створення `Refund` (PENDING), збільшення `refundedTotal`. Потім виклик `refunds.create` з `idempotencyKey = refund.id`. Якщо Stripe повернув помилку — Refund FAILED, `refundedTotal` повертається назад.
- Кожне повернення пише `AdminAction` (якщо від адміна) і рядок в історії замовлення.

### 7.6 Чайові
Після DELIVERED клієнт на екрані підсумку вибирає 0 / 20 / 50 ₴ або свою суму. Створюється окремий PaymentIntent з типом TIP (одна оплата чайових на замовлення). Сума замовлення не змінюється.

### 7.7 Звірка платежів
Repeatable job кожну хвилину: замовлення CREATED з PaymentIntent, старшим за 2 хв → `paymentIntents.retrieve`. Якщо `succeeded` → той самий `markOrderPaid`. Окремий repeatable job скасовує неоплачені замовлення старші за 30 хв (і скасовує їхні PaymentIntent).

### 7.8 Таймер закладу
BullMQ delayed job `accept-timeout` на 3 хв з `jobId = order:<id>:accept`. Після спрацювання: перехід PAID → CANCELLED (якщо статус ще PAID) і повне повернення. Задача зберігається в Redis, тому переживає рестарт. При прийнятті замовлення задача видаляється.

### 7.9 Відкладена доставка («На певний час»)
- Клієнт вибирає слот кроком 15 хв: не раніше ніж зараз + 60 хв, не пізніше кінця наступного дня, лише в години роботи закладу (з урахуванням його часового поясу).
- Замовлення оплачується одразу й стає PAID зі `scheduledFor`.
- `releaseAt = scheduledFor − avgPrepMinutes − ETA доставки`. Delayed job `release-scheduled` у цей момент ставить `releasedAt`, `acceptDeadline` і запускає таймер 3 хв.
- До release заклад бачить замовлення в колонці «Заплановані», але прийняти його не може. Клієнт до release може скасувати з повним поверненням.

### 7.10 Диспетчеризація
1. Перехід у READY ставить задачу `dispatch` для замовлення.
2. `GEOSEARCH couriers:online FROMLONLAT <заклад> BYRADIUS 5 km ASC` → кандидати.
3. Відфільтрувати: немає `activeOrderId`, ще не відмовлявся від цього замовлення, немає іншої активної пропозиції.
4. Зарезервувати кур'єра для пропозиції: `SET offer-lock:courier:<id> <orderId> NX EX 30`. Не вдалося — наступний кандидат. Так один кур'єр не отримає дві пропозиції одночасно.
5. `DeliveryOffer` (PENDING, +30 с), подія кур'єру в сокет, delayed job `offer-timeout` на 30 с.
6. Кур'єр приймає → транзакція: `UPDATE CourierProfile SET activeOrderId = :order WHERE userId = :courier AND activeOrderId IS NULL` і `UPDATE "Order" SET courierId = :courier WHERE id = :order AND courierId IS NULL`. Якщо будь-який з них оновив 0 рядків — відкат і 409.
7. Відмова або тайм-аут → EXPIRED / DECLINED, лок знімається, повтор з кроку 2.
8. Якщо кандидатів немає — повтор через 15 с. Після 5 хв без кур'єра замовлення з'являється в адмінці як «Немає кур'єра».

Заробіток кур'єра: 40 ₴ + 8 ₴ за км (заклад → клієнт), фіксується в замовленні при призначенні.

### 7.11 Відстеження
- Кур'єр на лінії надсилає `courier:location` через сокет кожні 4 с.
- Сервер: ігнорує частіші за 2 с оновлення від одного кур'єра (Redis-ключ з TTL), валідує координати, `GEOADD couriers:online`, зберігає останню точку з часом.
- Якщо є активне замовлення: точка додається в буфер маршруту (запис у `CourierLocation` пачками кожні ~30 с), перераховується ETA, подія `order:courier-location` йде в кімнату замовлення.
- Кур'єр виходить з лінії або не надсилає позицію 60 с — видаляється з `couriers:online`.

### 7.12 Real-time і кеш
- Кімнати: `order:<id>` (клієнт), `restaurant:<id>`, `courier:<id>`, `admin`. Права перевіряються при приєднанні до кімнати.
- Кожна подія статусу несе `historyId` і повний новий стан замовлення.
- На фронті місток `features/realtime`: якщо `historyId` новіший за збережений у кеші — `queryClient.setQueryData`, для списків — `invalidateQueries`. Старіші події ігноруються.
- При перепідключенні клієнт надсилає останній відомий `historyId` для кожної кімнати, сервер дошле пропущені події. Додатково після перепідключення інвалідуються активні запити.
- Позиція кур'єра — не в кеші Query, а в окремому Zustand-сторі живого стану.
- Оптимістичні оновлення (стоп-лист, порядок меню): `onMutate` змінює кеш, `onError` відкочує, `onSettled` інвалідує.

### 7.13 Геокодинг
Бекенд-ендпоінт `GET /geo/search?q=` та `GET /geo/reverse?lat=&lng=` проксує Photon, кешує відповіді в Redis на добу й обмежує частоту запитів. Перевірку зони доставки завжди робить сервер.

### 7.14 Валюта відображення
- Усі ціни зберігаються, рахуються й оплачуються в UAH. Stripe-акаунт виплачує в PLN, конвертацію робить сам Stripe.
- Клієнт може вибрати валюту відображення: UAH, PLN, USD, EUR. Вибір у cookie `CURRENCY`, не залежить від мови.
- Курси: repeatable job раз на годину бере курси з API НБУ, кладе в Redis; `GET /fx/rates` віддає `{ base: 'UAH', rates, updatedAt }`.
- Фронт: компонент `Money` (`src/components`) показує суму у вибраній валюті з позначкою «≈»; на оформленні й в історії замовлень — `₴ 427 (≈ $10.30)` і примітка «оплата в гривнях».
- Курс ніде не впливає на суми в БД, Stripe чи поверненнях.

### 7.15 Симулятор кур'єрів
- Окремий процес `backend/simulator/` (поза `src/`), працює лише через HTTP API й сокет (axios + socket.io-client), не імпортує нічого з `src/`.
- Логіниться під тестовими кур'єрами (крім Максима, якого веде людина), виходить на лінію, вільним кружляє по центру Києва, шле позицію кожні 4 с.
- На пропозицію: 80% приймає через 2–8 с, 10% відмовляє, 10% ігнорує (тайм-аут).
- Їде до закладу маршрутом OSRM (запасний варіант — пряма), чекає READY, PICKED_UP, їде до клієнта, DELIVERED.
- `SIM_SPEED` (за замовчуванням 6) прискорює рух для демо.
- Сервіс `simulator` у `docker/compose.yml` на образі бекенду, `npm run simulate`; стартує разом з `make up`.
- На `/courier` dev-перемикач «Симулювати рух» підміняє GPS точками маршруту для ручного кур'єра.
- Етап 3: вихід на лінію, прийняття пропозицій, статуси. Етап 5: рух маршрутом і перемикач.

### 7.16 Фото страв
multer (memoryStorage) → `file-type` (magic bytes, лише jpeg/png/webp, ≤ 5 МБ) → `sharp` (800px, WebP, без метаданих) → `/app/uploads/<uuid>.webp` у named volume → роздача через `@nestjs/serve-static`.

## 8. Структура репозиторію

```
quickbite/
├── Makefile
├── README.md
├── docker/
│   ├── compose.yml
│   ├── compose.test.yml
│   └── postgres/init.sql
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── prisma/ (schema.prisma, migrations/, seed.ts)
│   ├── seed/images/
│   ├── simulator/ (index.ts, courier-bot.ts, route.ts, simulator.types.ts)
│   ├── test/ (конкурентні й інтеграційні тести)
│   └── src/
│       ├── main.ts, app.module.ts
│       ├── common/ (decorators, guards, filters, utils)
│       ├── infra/ (prisma, redis, queue, stripe)
│       └── api/
│           ├── auth, users, restaurants, menu, uploads, geo, fx
│           ├── promo-codes, orders, payments
│           ├── dispatch, couriers, realtime
│           └── reviews, admin, health
└── frontend/
    ├── Dockerfile
    ├── .env.example
    └── src/
        ├── proxy.ts
        ├── global.d.ts
        ├── app/[locale]/ (див. розділ 9)
        ├── screens/<сторінка>/ (Screen.tsx, components/, hooks/, <сторінка>.types.ts)
        ├── features/ (auth, cart, checkout, realtime, courier-location)
        ├── entities/ (restaurant, menu, order, courier — запити, query keys, типи; без компонентів)
        ├── components/ (ui/ для shadcn, Header, CartPanel, Map/, EmptyState)
        ├── shared/ (api — axios, lib, socket, config)
        └── i18n/ (routing.ts, request.ts, navigation.ts, messages/uk/*.json, messages/en/*.json)
```

Модуль бекенду: `<m>.module.ts`, `<m>.controller.ts`, `<m>.service.ts`, `<m>.types.ts` (якщо типи потрібні кільком файлам), `dto/`, `processors/` (якщо є задачі), `*.spec.ts` поруч.

Makefile: `up`, `down`, `logs`, `seed`, `simulate`, `test`, `e2e`.

## 9. Роути й доступ

```
app/[locale]/
├── layout.tsx
├── restaurants/page.tsx          публічно
├── r/[slug]/page.tsx             публічно
├── (guest)/                      лише для незалогінених
│   ├── login/page.tsx
│   └── register/page.tsx         реєстрація лише клієнтів
└── (protected)/                  потрібен логін
    ├── (client)/                 роль CLIENT
    │   ├── checkout/page.tsx
    │   ├── orders/page.tsx
    │   └── orders/[id]/page.tsx
    ├── restaurant/               роль RESTAURANT: orders, menu, stats
    ├── courier/                  роль COURIER
    └── admin/                    роль ADMIN: live, orders, users
```

Перевірки — `AuthGuard` (`features/auth/components`) з пропом `roles` у `layout.tsx` групи. Access token у пам'яті, сесія відновлюється через refresh cookie. Бекенд перевіряє права на кожну дію незалежно від фронту. Кошик живе в Zustand і переживає перехід на логін і назад.

## 10. i18n

- next-intl, `locales: ['uk', 'en']`, `defaultLocale: 'uk'`, `localePrefix: 'as-needed'` (`/restaurants`, `/en/orders`). Вибір зберігається в cookie `NEXT_LOCALE`.
- Словники розбиті на namespace-файли й склеюються в `request.ts`.
- Множина — ICU plural (у української форми one / few / many / other).
- Гроші, дати, відстані — `useFormatter()`.
- Бекенд повертає коди помилок (`PROMO_LIMIT_REACHED`), фронт перекладає їх через `errors.json`.
- Вміст (назви закладів і страв) не перекладається.

## 11. Конвенції коду

- Без коментарів у коді.
- Типи — максимально близько до використання: в одному файлі — у цьому файлі; кільком файлам модуля — `<модуль>.types.ts` поруч; спільні сутності — `entities/<сутність>/<сутність>.types.ts`. Папок `types/` немає.
- Zod-схеми — у файлі, де використовуються.
- Папки компонентів — `components`; `src/components/ui` лише для shadcn; компоненти не лежать в `entities`.
- Хуки сторінки — у `screens/<сторінка>/hooks`.
- Коміти — Conventional Commits англійською.

## 12. Тести

| Що | Де | Як |
|---|---|---|
| Недозволені переходи | `order-state-machine.spec.ts` | юніт |
| Один кур'єр — два замовлення | `test/dispatch-concurrency.e2e-spec.ts` | 2 паралельні accept, справжні Postgres/Redis |
| Ліміт промокоду | `test/promo-concurrency.e2e-spec.ts` | N паралельних замовлень, перевірка `usedCount ≤ limit` |
| Вебхуки | `test/stripe-webhooks.e2e-spec.ts` | неправильний підпис, дубль, невпорядковані події (`generateTestHeaderString`) |
| Повернення | `test/refunds.e2e-spec.ts` | перевищення суми, сума кількох часткових |
| Звірка | `test/reconciliation.e2e-spec.ts` | Stripe-клієнт підмінений, PaymentIntent succeeded без вебхука |
| Відстань, доставка, ETA | `common/utils/*.spec.ts` | юніт |
| E2E | Playwright | кошик → оплата тестовою карткою → заклад приймає → кур'єр (симулятор) доставляє |

`docker/compose.test.yml` піднімає окрему тестову БД і Redis.

## 13. Рішення, прийняті мною (перевір)

- `ACCEPTED → PREPARING` відбувається автоматично одразу після прийняття. На макеті кабінету немає окремої кнопки «Почати готувати», а статус вимагається.
- Курсор пропущених подій — id з `OrderStatusHistory`.
- Неоплачені замовлення скасовуються через 30 хв; промокод при цьому звільняється.
- Тариф доставки: перший км входить у базову ставку.
- Пошук кур'єрів у радіусі 5 км, повтор пошуку кожні 15 с, позначка «Немає кур'єра» після 5 хв.
- Позиція кур'єра — кожні 4 с, сервер ігнорує оновлення частіші за 2 с.
- Чайові — одна оплата на замовлення.
- Створення закладів і кур'єрів в адмінці — проста форма; якщо не вистачить часу, лишаються лише seed-акаунти.
- Photon не має української як параметра мови; для `uk` беремо назви за замовчуванням (в Україні вони з OSM українською). Перевірено 2026-12-16.

### Відхилення етапу 2 (погоджено Mark 2026-12-16)

- Курсор каталогу — `(distanceM, id)` і `(ratingAvg, id)` замість `(createdAt, id)`; курсор за відстанню прив'язаний до адреси.
- `Order.idempotencyKey` унікальний у парі з клієнтом, а не глобально.
- Створення замовлення (`POST /orders`, ідемпотентність, списання промокоду) зроблене в етапі 2; поля етапу 3 (`courierId`, `refundedTotal`, `scheduledFor` тощо) додасть міграція етапу 3.
- Збережених адрес (`Address`) немає: квота й замовлення приймають точку й рядок адреси напряму.
- Доставка на певний час і валюта відображення перенесені з етапу 2.
- Кабінет закладу — два модулі: `cabinet-restaurant` (профіль і години) і `cabinet-menu` (меню); ціноутворення — окремий модуль `pricing`. Правило: один модуль — один контролер і один сервіс.
- Фото страви завантажується одним кроком `PUT/DELETE /cabinet/menu/items/:id/photo` замість `POST /uploads/menu-images` + поля `imageUrl`; фото закладів і seed-фото страв беруться з `backend/seed/images`.
- Photon перевірено: параметр `lang=uk` дає 400, тому мова не передається, назви в Україні й так українською.

## 14. Ризики

- Stripe-акаунт з України: перевірити реєстрацію й UAH до початку Етапу 3.
- Публічний Photon може бути недоступний — запасний варіант: вибір точки на карті без автопідказок.
- Відкладена доставка додає ще одну гілку таймерів; якщо Етап 3 затягнеться, її можна відкласти й описати в README.
- Обсяг: якщо не вкладаємося в час, першими відкладаються графіки продажів і створення акаунтів в адмінці.
