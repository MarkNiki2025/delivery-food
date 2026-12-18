# QuickBite — Заробіток кур'єра й щотижнева виплата

> **Для виконавця:** задачі йдуть по черзі, кожна — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Перед кодом — вибір Марка з розділу «Рішення». Задачі позначені **[бекенд]** або **[фронтенд]**.

**Рішення Mark 2026-12-18:** накопичувальний рахунок. Кур'єр бачить, скільки заробив, і раз на тиждень гроші автоматично виплачуються на його картку.

**Мета:** кожна доставка додає заробіток кур'єра (`Order.courierEarning`) на його рахунок, оплачені чайові — теж. Кур'єр на `/courier` бачить баланс, заробіток за тиждень, список доставок і дату наступної виплати. Щопонеділка задача BullMQ виплачує все, що накопичилось за минулий тиждень, і баланс стає нулем. Повторний запуск задачі не виплачує двічі.

**Що є зараз (`origin/main`, 2026-12-18):** `Order.courierEarning` фіксується при призначенні (`4000 + 800 × км`); `CourierOrdersService.deliver` переводить у `DELIVERED` і звільняє кур'єра; чайові — окремий `Payment(TIP)`, позначається оплаченим у вебхуку (`PaymentsService.markOrderPaid` / звірка). Моделей рахунку й виплат немає.

## Глобальні обмеження

- Усе з `CLAUDE.md`. Тести лише ключові.
- Гроші — `Int` у копійках UAH.
- **Баланс не зберігається окремим числом**, а рахується як сума записів журналу (`CourierLedgerEntry`). Так баланс неможливо «розсинхронізувати», а кожна гривня має пояснення (яке замовлення, яка виплата).
- Зарахування — у тій самій транзакції, що й подія, яка його спричинила (доставка, оплата чайових). Унікальний індекс `(orderId, type)` не дає зарахувати те саме двічі (повтор вебхука, звірка й вебхук одночасно).
- Виплата — ідемпотентна: унікальний `(courierId, periodEnd)`; повторний запуск задачі або подвійний клік адміна не створює другої виплати.
- Таймер — лише BullMQ Job Scheduler, не `setInterval`.
- **Номер картки ніколи не потрапляє на сервер** (інваріант `CLAUDE.md`). Тож у варіанті 1А кур'єр вводить лише останні 4 цифри як підпис, у 1Б картку збирає сам Stripe.

## Рішення (вибирає Mark)

**Вибір Mark 2026-12-18: ААА** — імітація виплати, чайові на той самий рахунок, щопонеділка о 09:00 за Києвом + кнопка адміна «Виплатити зараз». Рішення 4: **4А** — кур'єр на вкладці «Рахунок» вводить лише останні 4 цифри й ім'я на картці. Усе погоджено, план готовий до виконання.

### 1. Що означає «транзакція на картку» в тестовому Stripe

- **А (раджу): імітація виплати.** Задача створює `CourierPayout` зі статусом `PAID` і методом `SIMULATED`, на екрані — «Виплачено ₴ 1 240 на картку •••• 4242». Реальних грошей у Stripe не рухається. Плюси: усе працює одразу на seed-кур'єрах, без онбордингу, без конвертації валют; журнал, баланс і задача ті самі, що були б із справжнім Stripe. Мінус: на картку нічого не надходить; у README пишемо, що наступний крок — Stripe Connect.
- **Б: справжній тестовий переказ через Stripe Connect.** Кожен кур'єр проходить онбординг Express-акаунта (сторінка Stripe, у тесті з тестовими даними), задача робить `transfers.create` на його акаунт з `idempotencyKey: payout:<id>`, статус оновлює вебхук `transfer.*`. Плюс: справжній рух у Dashboard. Мінуси: онбординг для кожного кур'єра (seed не може пройти його автоматично), баланс платформи в PLN, тож суми в гривнях треба конвертувати при переказі, і перекази в тестовому режимі вимагають доступного балансу (спершу оплати тестовою карткою `4000 0000 0000 0077`). Це бонус з дизайну («Stripe Connect»), приблизно ще один план.

### 2. Чайові — на той самий рахунок

- **А (раджу): так.** Оплачені чайові зараховуються кур'єру замовлення повністю (запис `TIP`) і виплачуються разом із заробітком.
- **Б: ні,** чайові лише показуються кур'єру окремо, у виплату не входять.

### 3. Розклад виплат

- **А (раджу): щопонеділка о 09:00 за Києвом** за минулий тиждень (понеділок 00:00 — неділя 23:59:59). Для демо — кнопка адміна «Виплатити зараз» (той самий код, період — до поточного моменту).
- **Б: кожні 7 днів від останньої виплати кожного кур'єра.** Гнучкіше, але в кожного кур'єра свій день, і важче пояснити й тестувати.

### 4. Як кур'єр додає картку для виплат (вкладка «Рахунок»)

Місце: третя вкладка на `/courier` — «Зміна · Заробіток · Рахунок» (окремої сторінки профілю в кур'єра немає, а екран і так вкладковий). Повний номер картки на наш сервер не потрапляє в жодному варіанті.

- **А (раджу): лише підпис картки.** Кур'єр вводить останні 4 цифри й ім'я власника картки; сервер зберігає `payoutCardLast4` і `payoutCardHolder`. Виплата пише «на картку •••• 4242, Ігор К.». Найпростіше, чесно для імітації, жодних нових інтеграцій. Мінус: цифри ніхто не перевіряє.
- **Б: картка через Stripe (SetupIntent + Payment Element).** Кур'єр вводить повну картку у формі Stripe (як клієнт при оплаті), Stripe зберігає її як `PaymentMethod` у `Customer` кур'єра, а ми зберігаємо лише `stripePaymentMethodId`, `brand` і `last4` з відповіді Stripe. Виглядає по-справжньому, тестова картка `4242…` перевіряється Stripe, інваріант дотримано. Мінуси: новий ендпоінт `POST /courier/payout-card/setup` (SetupIntent), вебхук або підтвердження `setup_intent.succeeded`, і чесна примітка в README: збережену картку Stripe не дає використати для виплат без Connect, тож виплата лишається імітацією.
- **В: онбординг Stripe Connect** — це відхилений варіант 1Б (справжні перекази).

---

### Задача 1 [бекенд]: Журнал заробітку й зарахування

Гілка: `features/courier-ledger`

**Файли:**
- Modify: `backend/prisma/schema.prisma`, міграція `courier_ledger`:
  ```prisma
  enum LedgerEntryType { EARNING  TIP  PAYOUT }
  enum PayoutStatus { PENDING  PAID  FAILED }

  model CourierLedgerEntry {
    id        String          @id @default(uuid())
    courierId String
    type      LedgerEntryType
    amount    Int
    orderId   String?
    payoutId  String?
    createdAt DateTime        @default(now())
    @@unique([orderId, type])
    @@index([courierId, createdAt, id])
  }

  model CourierPayout {
    id          String       @id @default(uuid())
    courierId   String
    amount      Int
    periodStart DateTime
    periodEnd   DateTime
    status      PayoutStatus @default(PENDING)
    method      String
    cardLast4   String?
    externalId  String?
    createdAt   DateTime     @default(now())
    paidAt      DateTime?
    @@unique([courierId, periodEnd])
  }
  ```
  `amount` у журналі зі знаком: `EARNING`, `TIP` — додатні, `PAYOUT` — від'ємний. `CourierProfile.payoutCardLast4 String?`, `payoutCardHolder String?` (4А) або `stripeCustomerId String?`, `stripePaymentMethodId String?`, `payoutCardBrand String?`, `payoutCardLast4 String?` (4Б).
- Modify: `backend/src/api/courier-orders/courier-orders.service.ts` — у транзакції `deliver` запис `EARNING` на `order.courierEarning`;
- Modify: `backend/src/api/payments/payments.service.ts` — там, де `Payment(TIP)` стає `SUCCEEDED`, у тій самій транзакції запис `TIP` для `order.courierId` (рішення 2А); `createMany({ skipDuplicates: true })` або перехоплення `P2002`, щоб повтор вебхука не падав.
- Test: `backend/test/courier-ledger.e2e-spec.ts`:
  - кур'єр доставив замовлення → один запис `EARNING` на `courierEarning`;
  - вебхук оплати чайових приходить двічі → один запис `TIP`.
- [ ] **Кроки:** тести → FAIL → реалізація → PASS.
- [ ] **Коміт** `feat(couriers): record courier earnings and tips in ledger`.

### Задача 2 [бекенд]: Щотижнева виплата

Гілка: `features/courier-payouts`

**Файли:**
- Create: `backend/src/api/courier-payouts/courier-payouts.module.ts`, `courier-payouts.controller.ts`, `courier-payouts.service.ts`, `processors/courier-payouts.processor.ts`, `backend/src/common/utils/payout-period.ts` (+ `payout-period.spec.ts`: межі минулого тижня за Києвом через `@date-fns/tz`, перехід на літній час не ламає межі).
- Modify: `backend/src/app.module.ts`, `backend/src/config/env.validation.ts`, `backend/.env.example`, `backend/.env.test` (`PAYOUT_JOBS_ENABLED=false`, як `PAYMENT_JOBS_ENABLED`).

**Інтерфейси:**
- Processor (черга `payouts`): `upsertJobScheduler('weekly-payout', { pattern: '0 9 * * 1', tz: 'Europe/Kyiv' })` → `CourierPayoutsService.runWeekly(periodEnd = кінець минулої неділі)`.
- `runWeekly(periodEnd)`: для кожного кур'єра із сумою записів до `periodEnd` > 0 — окрема транзакція:
  1. `INSERT CourierPayout (courierId, periodEnd, amount = сума, status PENDING, method)`; конфлікт `(courierId, periodEnd)` → кур'єр уже виплачений, пропуск;
  2. `INSERT CourierLedgerEntry (type PAYOUT, amount = −сума, payoutId)`;
  3. для 1А — одразу `status PAID`, `paidAt`, `cardLast4` з профілю.
  Для 1Б після транзакції — `stripe.transfers.create(..., { idempotencyKey: 'payout:<id>' })`; помилка → `FAILED` і компенсаційний запис `+сума`, щоб гроші повернулись на баланс.
  Сума рахується в тій самій транзакції з `SELECT ... FOR UPDATE` на `CourierProfile`, щоб доставка, яка прийшла в цю мить, не загубилась між підрахунком і записом.
- `POST /admin/payouts/run` (`@Roles('ADMIN')`) — та сама функція з `periodEnd = now`, для демо (рішення 3А); `AdminAction`.
- Test: `backend/test/courier-payouts.e2e-spec.ts`:
  - у кур'єра дві доставки й одні чайові минулого тижня → `runWeekly` створює одну виплату на суму всіх трьох, баланс 0;
  - `runWeekly` удруге з тим самим `periodEnd` → виплата одна;
  - доставка цього тижня в минулотижневу виплату не потрапляє.
- [ ] **Коміт** `feat(couriers): pay out courier balance weekly`.

### Задача 3 [бекенд]: Заробіток для екрана кур'єра

Гілка: `features/courier-earnings-api` (можна в тій самій гілці, що задача 2).

**Інтерфейси (`@Roles('COURIER')`, у модулі `courier-payouts`):**
```ts
GET /courier/earnings →
{
  balance: number;
  week: { from: string; earnings: number; tips: number; deliveries: number };
  nextPayoutAt: string;
  payoutCardLast4: string | null;
  payouts: { id: string; amount: number; periodStart: string; periodEnd: string; status: PayoutStatus; paidAt: string | null }[];   // останні 10
}
GET /courier/earnings/entries?cursor=&limit=20 →
{ items: { id: string; type: LedgerEntryType; amount: number; orderNumber: number | null; createdAt: string }[]; nextCursor: string | null }
PUT /courier/payout-card { last4: string; holder: string }   // 4А; @Matches(/^\d{4}$/), holder ≤ 60 символів
POST /courier/payout-card/setup → { clientSecret }           // 4Б; SetupIntent, після підтвердження сервер забирає brand і last4 зі Stripe
```
- Test: додати в `courier-payouts.e2e-spec.ts` — кур'єр бачить свій баланс, чужий кур'єр — свій (нуль); клієнт → `403`.
- [ ] **Коміт** `feat(couriers): expose courier earnings and payouts`.

### Задача 4 [фронтенд]: Вкладка «Заробіток» на `/courier`

Гілка: `features/courier-earnings-screen`. Після задачі 3.

**Файли:**
- Create: `frontend/src/entities/courier/courier-earnings.api.ts` і запити в `courier.queries.ts` (`courierKeys.earnings`, `courierKeys.entries`); `frontend/src/screens/courier/components/EarningsPanel.tsx` (великий баланс, «Наступна виплата в понеділок, 22 грудня», заробіток і кількість доставок за тиждень, чайові окремим рядком), `components/LedgerList.tsx` (доставка №N +₴ 72, чайові +₴ 50, виплата −₴ 1 240; «Показати ще»), `components/PayoutHistory.tsx`, `components/PayoutAccountPanel.tsx` (вкладка «Рахунок»: поточна картка або «Картку не додано», кнопка «Додати / Змінити»; 4А — поля «Останні 4 цифри» і «Ім'я на картці» з поясненням «Повний номер ми не зберігаємо»; 4Б — `PaymentElement` у режимі `setup` з `shared/lib/stripe.ts`). Без картки виплата все одно проходить, але показується «на картку не вказано».
- Modify: `frontend/src/screens/courier/CourierScreen.tsx` (три вкладки «Зміна», «Заробіток», «Рахунок»), `frontend/src/screens/courier/components/CourierHeader.tsx` (баланс коротко), `frontend/src/i18n/messages/{uk,en}/courier.json`.
- Після `deliver` і події сокета про чайові — `invalidateQueries(courierKeys.earnings)`.
- Адмінка: кнопка «Виплатити кур'єрам зараз» — у задачі 2 плану адмінки (огляд) або тут на сторінці статистики; один `POST /admin/payouts/run` з підтвердженням.
- [ ] e2e: доповнити `frontend/e2e/courier.spec.ts` однією перевіркою — після «Доставив» на вкладці «Заробіток» баланс зріс на заробіток замовлення.
- [ ] **Коміт** `feat(courier): show earnings, ledger and payouts`.

---

## Поза цим планом

- Stripe Connect (варіант 1Б), якщо обрано А — окремий план-бонус.
- Штрафи й ручні коригування адміном (тип `ADJUSTMENT`).
- Мінімальна сума виплати й податкові звіти.
