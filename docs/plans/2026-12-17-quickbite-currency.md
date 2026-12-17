# QuickBite — Валюта: вибір у акаунті, курси НБУ, валюта в замовленні

> **Для виконавця:** три кроки по черзі, як попросив Mark. Кожен крок — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Перед кодом — вибір Марка з розділу «Рішення». Задачі позначені **[бекенд]** або **[фронтенд]**.

**Мета:** користувач вибирає валюту UAH, PLN, EUR або USD. Спершу змінюється лише позначка валюти, потім суми перераховуються за офіційним курсом НБУ, потім вибрана валюта фіксується в замовленні.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділ 7.14 («Валюта відображення») і таблиця підходів («Вибір валюти»).

> ⚠️ **Конфлікт з інваріантом.** `CLAUDE.md` і дизайн (7.14) кажуть: гроші скрізь у копійках UAH, оплата завжди в UAH, валюта — лише для відображення. Крок 3 («валюта враховується при замовленні») можна зробити двома способами, і один з них ламає цей інваріант. Крок 3 не починається, доки Mark не вибере варіант у рішенні 3.

## Що є зараз

- Ціни в БД, API і Stripe — `Int` у копійках UAH; `PaymentIntent` створюється з `currency: 'uah'` (`backend/src/api/payments/payments.service.ts`), вебхук перевіряє `intent.currency === 'uah'`.
- На фронті форматування грошей розкидане: хук `screens/restaurant/hooks/useMoney.ts` і ще п'ять місць з `currency: 'UAH'` прямо в компоненті (`CartLineRow`, `CartSheet`, `OrderSummary`, `RestaurantCard`, `OrderScreen`). Крок 1 зводить це в одне місце, інакше валюту довелося б міняти в кожному файлі.
- API НБУ перевірено 2026-12-17: `GET https://bank.gov.ua/NBU_Exchange/exchange_site?start=20261217&end=20261217&sort=exchangedate&order=desc&json` без `valcode` повертає 45 валют за день одним запитом; `rate_per_unit` — гривень за одиницю (USD 45.3275, EUR 48.5583, PLN 10.8696). Обмеження «більше 3 років і більше однієї валюти» нас не стосується, бо ми просимо один день.

## Рішення (вибирає Mark)

### 1. Де зберігати вибір валюти

- **А (раджу): cookie `CURRENCY` + Zustand-стор, як у дизайні 7.14.** Перемикач `₴ | zł | € | $` у хедері поруч з `UK | EN` і пункт «Валюта» в меню акаунта. Працює й для гостя в каталозі, без бекенду й міграції. Мінус: на іншому пристрої вибір не збережеться.
- **Б: поле `User.currency` у БД** (`PATCH /users/me { currency }`), вибір лише в меню акаунта. Вибір їде з користувачем на всі пристрої. Мінуси: міграція й ендпоінт уже в кроці 1, гість бачить лише гривні.

### 2. Як бекенд отримує курси

- **А (раджу): на запит з кешем у Redis.** `GET /fx/rates` бере `fx:rates` з Redis; якщо ключа немає (TTL 1 год) — один запит до НБУ, запис у кеш і в «запасний» ключ `fx:rates:last` без TTL. НБУ недоступний → віддаємо запасний ключ з його `date`; немає і його → `503 FX_UNAVAILABLE`. Без черги й таймерів: курс НБУ змінюється раз на день.
- **Б: BullMQ-задача щогодини, як у дизайні 7.14.** Курси завжди вже в Redis, перший користувач не чекає НБУ. Мінус: ще один процесор і Job Scheduler, ще один прапорець `FX_JOBS_ENABLED` для тестів.

### 3. Що означає «валюта враховується при замовленні» ⚠️

**Вибір Mark 2026-12-17: 3А** — платимо в гривнях, користувачу лише показується сума у вибраній валюті. Інваріант `CLAUDE.md` не змінюється.

- **А (раджу): оплата лишається в UAH, замовлення запам'ятовує валюту й курс.** У `Order` додаються `displayCurrency` і `fxRate` (знімок на момент оформлення). Оформлення показує `₴ 427 (≈ $9.42)` і «Оплата в гривнях», історія й сторінка замовлення показують суму за курсом того дня, а не сьогоднішнім. Інваріант не змінюється, оплата, повернення, чайові й звірка не чіпаються. Конвертацію з гривні робить банк картки.
- **Б: справжня оплата у вибраній валюті.** `PaymentIntent` створюється в `pln`/`eur`/`usd` на суму `round(totalUAH / rate)` у центах; замовлення зберігає `chargeCurrency`, `chargeAmount`, `fxRate`. Треба переробити: створення платежу, перевірку суми у вебхуку й звірці, часткові й повні повернення (у валюті платежу, ліміт «не більше сплаченого» — у ній же), чайові, мінімальні суми Stripe (2 zł, 0,50 €, 0,50 $), і переписати інваріант у `CLAUDE.md` і розділ 7.14 дизайну. Це приблизно як половина плану оплати заново, з усіма тестами вебхуків і повернень.

## Крок 1 [фронтенд]: Вибір валюти, поки лише позначка

Гілка: `features/currency-picker`

**Важливо:** у цьому кроці число лишається гривнями, змінюється тільки знак, тобто `250 ₴` покажеться як `250 $`. Це навмисний проміжний стан, як попросив Mark; крок 2 виправляє числа. Гілку краще не мерджити в `main` окремо, а злити після кроку 2, щоб у `main` не було неправильних сум.

**Файли (варіант 1А):**
- Create: `frontend/src/features/currency/currency.store.ts` (Zustand: `currency: 'UAH' | 'PLN' | 'EUR' | 'USD'`, запис у cookie `CURRENCY` на рік), `frontend/src/features/currency/components/CurrencySwitcher.tsx` (той самий вигляд, що `LocaleSwitcher`), `frontend/src/components/Money.tsx` і `frontend/src/shared/lib/useMoney.ts` (єдине форматування: `useFormatter().number(..., { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })`).
- Delete: `frontend/src/screens/restaurant/hooks/useMoney.ts` (переїжджає в `shared/lib`, бо ним користуються кілька сторінок).
- Modify: `frontend/src/components/Header.tsx` (перемикач), `frontend/src/components/UserMenu.tsx` (пункт «Валюта»), шість місць з `currency: 'UAH'` → `useMoney`/`<Money>`, `frontend/src/i18n/messages/{uk,en}/common.json` (`currency`, назви валют).
- Для 1Б замість стора: `backend/prisma/schema.prisma` (`enum Currency`, `User.currency @default(UAH)`), міграція, `backend/src/api/users/` (`PATCH /users/me`), `frontend/src/features/auth` (поле в користувачі).

- [ ] **Крок 1:** e2e `frontend/e2e/currency.spec.ts`: вибрати `€` → ціни в каталозі показані зі знаком `€`, після перезавантаження вибір лишився.
- [ ] **Крок 2:** реалізація; `typecheck`, `lint`, `make e2e` один раз.
- [ ] **Крок 3: Коміт** `feat(currency): add display currency picker`.

## Крок 2 [бекенд + фронтенд]: Курси НБУ

Гілка: `features/fx-rates`

**Файли:**
- Бекенд — Create: `backend/src/api/fx/fx.module.ts`, `fx.controller.ts`, `fx.service.ts`; Modify: `backend/src/app.module.ts`, `backend/src/common/errors/error-codes.ts` (`FX_UNAVAILABLE`), `backend/.env.example` (`NBU_API_URL=https://bank.gov.ua/NBU_Exchange/exchange_site`). Для 2Б ще `processors/fx.processor.ts`.
- Бібліотека не потрібна: вбудований `fetch` Node, формат JSON (параметр `json`), без `valcode`, `start = end = сьогодні` за Києвом.
- Фронтенд — Create: `frontend/src/entities/fx/fx.queries.ts`, `fx.types.ts` (`staleTime` 1 год); Modify: `frontend/src/shared/lib/useMoney.ts` (сума в UAH ÷ курс, для не-UAH префікс `≈`; курси не завантажились → показуємо гривні).

**Контракт:**
```ts
GET /fx/rates  (публічний)
→ { base: 'UAH'; date: string; rates: { PLN: number; EUR: number; USD: number }; updatedAt: string }
```
`rates.X` — гривень за 1 одиницю валюти (`rate_per_unit` НБУ). Перерахунок: `kopecks / 100 / rates.X`.

- [ ] **Крок 1:** тест `backend/test/fx.e2e-spec.ts` з підміненим `fetch`: повертає три курси; другий запит не йде в НБУ (кеш); НБУ впав → відповідь із запасного ключа. Юніт фронту не потрібен.
- [ ] **Крок 2:** реалізація → PASS; на сайті `€` показує `≈ 5,15 €` замість `250 €`.
- [ ] **Крок 3: Коміт** `feat(fx): convert displayed prices with NBU rates`.

## Крок 3 [бекенд + фронтенд]: Валюта в замовленні (варіант 3А)

Гілка: `features/order-currency`

**Варіант 3А (файли):**
- Бекенд — Modify: `backend/prisma/schema.prisma` (`Order.displayCurrency String @default("UAH")`, `Order.fxRate Float?`), міграція `order_currency`; `backend/src/api/orders/dto/create-order.dto.ts` (`displayCurrency` з `@IsIn`), `orders.service.ts` (курс береться з `FxService` на сервері, не від клієнта), `orders.types.ts` (`displayCurrency`, `fxRate` в `OrderView`).
- Фронтенд — Modify: `frontend/src/features/checkout/hooks/useCreateOrder.ts` (передає вибрану валюту), `frontend/src/screens/checkout/components/OrderSummary.tsx` (`₴ 427 (≈ $9.42)` + «Оплата в гривнях»), `frontend/src/screens/order/OrderScreen.tsx` і список замовлень (сума за `order.fxRate`), `frontend/src/i18n/messages/{uk,en}/checkout.json`.
- [ ] **Крок 1:** тест у `backend/test/orders.e2e-spec.ts`: замовлення з `displayCurrency: 'EUR'` зберігає курс із `FxService`, `total` і сума `PaymentIntent` лишаються в копійках UAH.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(orders): remember display currency and rate in orders`.

**Варіант 3Б:** розписується окремим планом після вибору, бо зачіпає `payments`, `refunds`, вебхук, звірку, чайові й їхні тести, а також інваріант у `CLAUDE.md` і дизайні.
