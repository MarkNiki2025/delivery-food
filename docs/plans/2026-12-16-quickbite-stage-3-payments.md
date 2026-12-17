# QuickBite — Етап 3, частина 1: оплата через Stripe

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом. Кроки позначені чекбоксами (`- [ ]`). Кожна задача — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди.

**Мета:** клієнт оплачує замовлення тестовою карткою через Stripe Payment Element (з 3-D Secure і зрозумілою помилкою відхиленої картки). Замовлення стає `PAID` лише після підписаного вебхука або фонової звірки. Неоплачене замовлення скасовується через 30 хв. Скасування оплаченого замовлення повертає гроші повністю, адмін може повернути частину, і сума повернень ніколи не перевищує сплаченого. Після доставки клієнт може залишити чайові окремим платежем.

**Архітектура:** уся робота зі Stripe-клієнтом іде через `infra/stripe` (обгортка без ендпоінтів), тож у тестах його легко підмінити. Статуси змінює лише `order-state-machine.ts` через умовний `UPDATE ... WHERE status = :from` і рядок `OrderStatusHistory` у тій самій транзакції. Єдиний шлях до `PAID` — ідемпотентна `markOrderPaid`, яку викликають вебхук і звірка. Таймери — BullMQ у Redis, переживають рестарт. Мережевий виклик Stripe ніколи не робиться всередині транзакції БД.

**Стек етапу:** `stripe` (Node SDK 23.x), `@nestjs/bullmq` + `bullmq`, Stripe CLI у Docker Compose для локальних вебхуків, `@stripe/stripe-js` + `@stripe/react-stripe-js` (Payment Element) на фронті.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділи 6 («Оплата»), 7.3–7.7, 12. ТЗ: `delivery-task.html`, «Етап 3».

**Передумова (робить Mark):** Stripe-акаунт у тестовому режимі (sandbox) з країною, яку підтримує Stripe (не Україна, наприклад Польща). Потрібні `pk_test_...` і `sk_test_...` з Dashboard → Developers → API keys. UAH Stripe підтримує як валюту платежу; виплати конвертуються в PLN самим Stripe.

## Глобальні обмеження

- Усе з `CLAUDE.md` і планів етапів 1–2: без коментарів, типи поруч з використанням, `class-validator` у `dto/`, Vitest, конкурентні тести лише на справжніх Postgres і Redis.
- Гроші — `Int` у копійках UAH; `currency: 'uah'` у кожному PaymentIntent і Refund. Сума платежу береться лише з `Order.total` (чайові — з DTO, але в межах 1..500000 копійок і лише для `DELIVERED`).
- Ключі лише в змінних середовища: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (бекенд), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (фронт). У `.env.example` — заглушки. Секретний ключ не логується.
- Номер картки ніколи не потрапляє на наш сервер: лише Payment Element на фронті.
- Вебхук: сирий body, `stripe.webhooks.constructEvent`, `StripeEvent.id` як первинний ключ; запис події й обробка — в одній транзакції, тож помилка обробки відкочує запис і Stripe надішле подію знову.
- Обробник дивиться на поточний статус замовлення і платежу, а не на порядок подій.
- Кожен виклик Stripe, що щось створює, має `idempotencyKey`: `order:<orderId>:payment`, `order:<orderId>:tip`, `refund:<refundId>`.
- Повернення: `SELECT ... FOR UPDATE` на рядок замовлення, перевірка `refundedTotal + amount <= paid`, і CHECK у БД `0 <= refundedTotal <= total`.
- Таймери — лише BullMQ; `setTimeout`/`setInterval` заборонені.
- Нові коди помилок: `PAYMENT_UNAVAILABLE` (Stripe не відповів), `INVALID_TRANSITION` (409), `REFUND_EXCEEDS_PAID` (409), `ORDER_NOT_PAYABLE` (409), `TIP_ALREADY_PAID` (409).

## Фокус рев'ю

1. **Вебхук прийшов, а замовлення вже скасоване за 30 хв.** Клієнт заплатив на 31-й хвилині → замовлення лишається `CANCELLED`, гроші повертаються автоматично повним поверненням. Тест — Задача 5.
2. **Звірка й вебхук одночасно.** Обидва викликають `markOrderPaid` для одного замовлення → один перехід `CREATED → PAID`, один рядок історії, жодної помилки. Тест — Задача 6.
3. **Скасування неоплаченого, коли оплата щойно пройшла.** Задача скасування перед переходом питає Stripe: якщо PaymentIntent уже `succeeded`, замовлення стає `PAID`, а не `CANCELLED`. Тест — Задача 6.
4. **Два паралельні часткові повернення** на 300 ₴ і 250 ₴ для замовлення на 500 ₴ → одне проходить, друге отримує `409 REFUND_EXCEEDS_PAID`, `refundedTotal` не більший за 500 ₴. Тест — Задача 7.
5. **Подія `payment_failed` після `succeeded`** (Stripe не гарантує порядок) → платіж лишається `SUCCEEDED`, замовлення `PAID`. Тест — Задача 5.

---

### Задача 1: Stripe-клієнт, ключі й локальні вебхуки

Гілка: `features/stripe-setup`

**Файли:**
- Create: `backend/src/infra/stripe/stripe.module.ts`, `backend/src/infra/stripe/stripe.service.ts`
- Modify: `backend/src/main.ts`, `backend/test/utils/create-test-app.ts` (`rawBody: true`), `backend/src/app.module.ts`, `backend/src/config/env.validation.ts`, `backend/.env.example`, `backend/.env.test`, `frontend/.env.example`, `docker/compose.yml` (сервіс `stripe-cli`), `Makefile` (`stripe-secret`), `backend/package.json`

**Інтерфейси:**
- Produces: `@Global() StripeModule`, що експортує `StripeService` з полем `client: Stripe` і `constructEvent(rawBody: Buffer, signature: string): Stripe.Event`. У тестах замінюється через `overrideProvider(StripeService)`.
- Compose: сервіс `stripe-cli` (образ `stripe/stripe-cli`) запускає `listen --forward-to backend:4000/payments/webhook` з `STRIPE_API_KEY` з `backend/.env`; профіль `stripe`, щоб `make up` без ключів не падав.
- `make stripe-secret` друкує `whsec_...` через `stripe listen --print-secret`, і його вставляють у `STRIPE_WEBHOOK_SECRET`.

- [ ] **Крок 1:** Тест, що падає: застосунок без `STRIPE_SECRET_KEY` не стартує з повідомленням про змінну; `constructEvent` з підписом від `stripe.webhooks.generateTestHeaderString` повертає подію, з чужим підписом кидає помилку.
- [ ] **Крок 2:** → FAIL. **Крок 3:** реалізувати. **Крок 4:** → PASS; `make up` + `docker compose --profile stripe up stripe-cli` показує «Ready! Your webhook signing secret is whsec_...».
- [ ] **Крок 5: Коміт** `feat(stripe): add stripe client and local webhook forwarding`.

### Задача 2: Машина станів замовлення

Гілка: `features/order-state-machine`

**Файли:**
- Create: `backend/src/api/orders/order-state-machine.ts`, `order-state-machine.spec.ts`
- Modify: `backend/src/common/errors/error-codes.ts`

**Інтерфейси:**
- Produces:
  - `canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean`, де `Actor = Role | 'SYSTEM'` — таблиця з розділу 7.3 дизайну;
  - `transition(tx, { orderId, from, to, actor, actorId?, reason? }): Promise<OrderStatusHistory>` — `assert` + `UPDATE "Order" SET status = :to WHERE id = :id AND status = :from`; 0 рядків → `409 INVALID_TRANSITION`; рядок історії в тій самій `tx`.
- [ ] **Крок 1:** Юніт-тести таблиці: кожен дозволений перехід із правильною роллю `true`; клієнт не може `PAID → ACCEPTED`; `DELIVERED` — кінцевий стан. E2E: два паралельні `transition` з `CREATED → PAID` → рівно один успіх і один рядок історії.
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS.
- [ ] **Крок 5: Коміт** `feat(orders): add order state machine with conditional transitions`.

### Задача 3: Моделі платежів

Гілка: `features/payment-models`

**Файли:**
- Modify: `backend/prisma/schema.prisma`; Create: міграція `payments`

**Інтерфейси:**
- Produces:
  - `enum PaymentType { ORDER TIP }`, `enum PaymentStatus { PENDING SUCCEEDED FAILED CANCELED }`, `enum RefundStatus { PENDING SUCCEEDED FAILED }`;
  - `Payment`: `id`, `orderId`, `type`, `stripePaymentIntentId @unique`, `amount`, `status`, `createdAt`, `updatedAt`; `@@unique([orderId, type])` (одна оплата замовлення і одні чайові);
  - `Refund`: `id`, `orderId`, `paymentId`, `stripeRefundId @unique?`, `amount`, `reason`, `status`, `createdById?`, `createdAt`;
  - `StripeEvent`: `id String @id` (id події Stripe), `type`, `processedAt`;
  - `AdminAction`: `adminId`, `action`, `targetType`, `targetId`, `payload Json`, `createdAt`;
  - `Order.refundedTotal Int @default(0)`, `Order.paidAt DateTime?`;
  - CHECK: `Payment.amount > 0`, `Refund.amount > 0`, `0 <= "refundedTotal" AND "refundedTotal" <= total`.
- [ ] **Кроки 1–4:** тест, що CHECK не пускає `refundedTotal > total`; міграція; PASS.
- [ ] **Крок 5: Коміт** `feat(payments): add payment, refund and stripe event models`.

### Задача 4: PaymentIntent при оформленні

Гілка: `features/payment-intent`

**Файли:**
- Create: `backend/src/api/payments/payments.module.ts`, `payments.service.ts`, `payments.controller.ts`
- Modify: `backend/src/api/orders/orders.service.ts`, `orders.controller.ts`, `orders.types.ts`
- Test: `backend/test/payments.e2e-spec.ts` (Stripe підмінений)

**Інтерфейси:**
- Produces:
  - `POST /orders` → `{ order: OrderView, payment: { clientSecret: string } }` (фронт створює замовлення лише після `elements.submit()`, deferred intent). Порядок: транзакція замовлення (етап 2) → `paymentIntents.create({ amount: order.total, currency: 'uah', automatic_payment_methods: { enabled: true }, metadata: { orderId, type: 'ORDER' } }, { idempotencyKey: 'order:<id>:payment' })` → `Payment(PENDING)`. Повтор із тим самим `Idempotency-Key` повертає той самий `clientSecret` (`paymentIntents.retrieve`), а не новий платіж.
  - Якщо Stripe недоступний: замовлення лишається `CREATED`, відповідь `503 PAYMENT_UNAVAILABLE`; повтор із тим самим ключем дотворює платіж.
  - `GET /orders/:id/payment` (власник, лише `CREATED`) → `{ clientSecret }` — для перезавантаження сторінки оплати; інакше `409 ORDER_NOT_PAYABLE`.
- [ ] **Крок 1:** Тести: сума PaymentIntent дорівнює `order.total` навіть якщо клієнт підсунув `total` у тілі; повтор з тим самим ключем → `paymentIntents.create` викликано 1 раз; Stripe кинув помилку → 503, повтор створює платіж; чужий клієнт не отримує `clientSecret` (404).
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS.
- [ ] **Крок 5: Коміт** `feat(payments): create payment intent for each order`.

### Задача 5: Вебхук і `markOrderPaid`

Гілка: `features/stripe-webhook`

**Файли:**
- Modify: `backend/src/api/payments/payments.controller.ts`, `payments.service.ts`
- Test: `backend/test/stripe-webhooks.e2e-spec.ts`

**Інтерфейси:**
- Produces:
  - `POST /payments/webhook` (`@Public`, без throttling) читає `req.rawBody` і `stripe-signature`; неправильний підпис → `400`.
  - `markOrderPaid(tx, paymentIntent)`: знаходить `Payment` за `stripePaymentIntentId`; перевіряє `amount` і `currency`; `Payment → SUCCEEDED`; якщо замовлення `CREATED` → `transition(CREATED → PAID, SYSTEM)` і `paidAt`; якщо вже `PAID` або далі → нічого; якщо `CANCELLED` → повне повернення (Задача 7) з причиною `late_payment`.
  - Події: `payment_intent.succeeded` → `markOrderPaid`; `payment_intent.payment_failed` → `Payment → FAILED` лише якщо він ще `PENDING`; решта подій записується й ігнорується.
- [ ] **Крок 1:** Тести (справжній підпис через `generateTestHeaderString` і тестовий секрет): чужий підпис → 400, стан не змінився; та сама подія двічі → один перехід, один рядок історії, обидві відповіді 200; `payment_failed` після `succeeded` → лишається `PAID`; `succeeded` для `CANCELLED` замовлення → `refunds.create` на повну суму.
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS. Ручна перевірка: `stripe trigger payment_intent.succeeded` доходить до бекенду (лог) і відкидається, бо такого платежу немає в БД.
- [ ] **Крок 5: Коміт** `feat(payments): handle signed stripe webhooks idempotently`.

### Задача 6: BullMQ — звірка й скасування неоплачених

Гілка: `features/payment-reconciliation`

**Файли:**
- Create: `backend/src/infra/queue/queue.module.ts`, `backend/src/api/payments/processors/payments.processor.ts`
- Modify: `backend/src/app.module.ts`, `backend/src/api/payments/payments.module.ts`, `backend/src/api/promo-codes/promo-codes.service.ts` (`release(tx, orderId)`)
- Test: `backend/test/reconciliation.e2e-spec.ts`

**Інтерфейси:**
- Produces:
  - Черга `payments`, repeatable job `reconcile` щохвилини: `Payment(ORDER, PENDING)` старші за 2 хв → `paymentIntents.retrieve` → `succeeded` → `markOrderPaid`.
  - Repeatable job `cancel-unpaid` щохвилини: замовлення `CREATED` старші за 30 хв → спершу `retrieve` (якщо `succeeded` → `markOrderPaid`), інакше `paymentIntents.cancel`, `transition(CREATED → CANCELLED, SYSTEM, reason 'unpaid')`, `promoCodes.release` (видалити redemption, `usedCount - 1`).
  - `jobId` фіксований, тож рестарт не дублює задачі.
- [ ] **Крок 1:** Тести (Stripe підмінений, процесор викликається напряму): оплачений без вебхука → `PAID`; паралельно вебхук і звірка → один перехід; 31 хв без оплати → `CANCELLED`, промокод знову доступний; 31 хв, але Stripe каже `succeeded` → `PAID`.
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS. Ручна перевірка: після `docker compose restart backend` у Redis лишається одна repeatable-задача кожного типу.
- [ ] **Крок 5: Коміт** `feat(payments): reconcile stuck payments and cancel unpaid orders`.

### Задача 7: Повернення коштів

Гілка: `features/refunds`

**Файли:**
- Create: `backend/src/api/refunds/refunds.module.ts`, `refunds.controller.ts`, `refunds.service.ts`, `dto/create-refund.dto.ts`
- Modify: `backend/src/api/orders/orders.controller.ts`, `orders.service.ts` (`POST /orders/:id/cancel`)
- Test: `backend/test/refunds.e2e-spec.ts`

**Інтерфейси:**
- Produces:
  - `RefundsService.refund({ orderId, amount, reason, actorId? }): Promise<RefundView>`: транзакція з `SELECT ... FOR UPDATE` на `Order` → `refundedTotal + amount <= paid` інакше `409 REFUND_EXCEEDS_PAID` → `Refund(PENDING)`, `refundedTotal += amount`, рядок історії з `reason`, `AdminAction` для адміна → після транзакції `refunds.create({ payment_intent, amount }, { idempotencyKey: 'refund:<id>' })` → `SUCCEEDED`/`PENDING`; помилка Stripe → `FAILED` і `refundedTotal -= amount`.
  - `refundFull(tx?, orderId, reason)` для скасувань.
  - `POST /admin/orders/:id/refunds { amount, reason }` (`@Roles('ADMIN')`).
  - `POST /orders/:id/cancel` (клієнт, лише `CREATED` або `PAID`): `CREATED` → скасування PaymentIntent і промокоду; `PAID` → `CANCELLED` + повне повернення.
- [ ] **Крок 1:** Тести: два паралельні часткові повернення понад суму → один `201`, один `409`; три часткові по 100 ₴ сумуються в `refundedTotal = 300 ₴`; Stripe відмовив → `FAILED`, `refundedTotal` повернувся; клієнт скасовує `PAID` → `CANCELLED` і повне повернення; не адмін → 403.
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS.
- [ ] **Крок 5: Коміт** `feat(refunds): add full and partial refunds with paid limit`.

### Задача 8: Оплата на фронті

Гілки: `features/checkout-payment-panel` (крок 1, без бекенду), `features/checkout-payment` (підключення до бекенду після задач 4–5)

**Рішення Mark 2026-12-17:** форма картки показується одразу на `/checkout` (deferred intent), одна кнопка «Сплатити ₴ N», як на макеті. Чайових на `/checkout` немає (ТЗ: лише після доставки, окремим платежем, задача 9); розбіжність з макетом пояснюється в README.

**Файли:**
- Create: `frontend/src/features/checkout/components/PaymentPanel.tsx`, `frontend/src/shared/lib/stripe.ts` (`loadStripe(NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)` один раз)
- Modify: `frontend/src/screens/checkout/CheckoutScreen.tsx`, `components/OrderSummary.tsx`, `frontend/src/features/checkout/hooks/useCreateOrder.ts`, `frontend/src/screens/order/OrderScreen.tsx`, `frontend/src/i18n/messages/{uk,en}/checkout.json`, `errors.json`, `frontend/package.json` (`@stripe/stripe-js`, `@stripe/react-stripe-js`)

**Інтерфейси:**
- Consumes: `POST /orders` → `{ order, payment: { clientSecret } }` (задача 4), `GET /orders/:id` (статус).
- Крок 1 (панель): `<Elements stripe={stripePromise} options={{ mode: 'payment', amount: quote.total, currency: 'uah', locale }}>` праворуч під «Підсумком»; `PaymentElement` з `layout: 'tabs'`; підпис «Платіжна форма Stripe · ми не бачимо номер картки»; кнопка «Сплатити ₴ N»; місце для помилки. Коли квота змінюється — `elements.update({ amount })`.
- Крок 2 (підключення): «Сплатити» → `elements.submit()` (валідація полів) → `POST /orders` з тим самим `Idempotency-Key` на спробу → `stripe.confirmPayment({ elements, clientSecret, confirmParams: { return_url: <origin>/orders/:id }, redirect: 'if_required' })`. Помилка картки (`card_declined`, `insufficient_funds`, `incorrect_cvc`) → текст з `errors.json`, повтор з тим самим замовленням і PaymentIntent. Успіх → кошик очищується → `/orders/:id`.
- Крок 3 (очікування): `/orders/:id` поки `CREATED` показує «Чекаємо підтвердження оплати» й опитує `GET /orders/:id` кожні 2 с (до real-time).
- [ ] **Крок 1:** Playwright: `4242 4242 4242 4242` → «Оплачено» (через `stripe-cli`); `4000 0000 0000 0002` → повідомлення про відхилену картку і повтор; `4000 0025 0000 3155` → вікно 3-D Secure → «Оплачено».
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS.
- [ ] **Крок 5: Коміт** `feat(checkout): pay order with stripe payment element`.

### Задача 9: Чайові кур'єру

Гілка: `features/tips`

**Файли:**
- Modify: `backend/src/api/payments/payments.controller.ts`, `payments.service.ts`, `dto/create-tip.dto.ts`; фронт — екран підсумку замовлення.

**Інтерфейси:**
- Produces: `POST /orders/:id/tip { amount }` (власник, лише `DELIVERED`, 100..500000 копійок) → `{ clientSecret }`; `Payment(TIP)`, `idempotencyKey: 'order:<id>:tip'`; другі чайові → `409 TIP_ALREADY_PAID`. Вебхук `succeeded` для `TIP` лише позначає платіж, статус замовлення й `total` не змінюються.
- [ ] **Крок 1:** Тести: чайові для `PAID` замовлення → 409; оплачені чайові не змінюють `total`; повтор запиту → той самий `clientSecret`.
- [ ] **Кроки 2–4:** FAIL → реалізація → PASS.
- [ ] **Крок 5: Коміт** `feat(payments): add courier tips as separate payment`.

---

**Наступна частина етапу 3** (окремий план): прийняття/відхилення закладом, тайм-аут 3 хв з поверненням (BullMQ delayed job), кур'єри й диспетчеризація. Вона використовує `transition` і `RefundsService` з цього плану.
