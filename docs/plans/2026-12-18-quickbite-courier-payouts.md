# QuickBite — Накопичувальний рахунок кур'єра

> **Для виконавця:** дві задачі, кожна — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Задачі позначені **[бекенд]** або **[фронтенд]**.
>
> **Спрощено 2026-12-18 на прохання Mark:** без виплат і транзакцій на картку, без журналу. Лише поле балансу в Prisma, накопичення заробітку й показ на екрані кур'єра.

**Рішення Mark 2026-12-18:** накопичувальний рахунок; чайові йдуть на той самий рахунок; рахунок — одне поле `CourierProfile.balance` (варіант Б, без журналу).

**Мета:** кожна доставка додає заробіток кур'єра (`Order.courierEarning`) до його балансу, оплачені чайові — теж. Кур'єр на `/courier` бачить баланс, заробіток і кількість доставок за сьогодні й за тиждень, і список останніх доставок.

**Що є зараз (`origin/main`, 2026-12-18):** `Order.courierEarning` фіксується при призначенні (`4000 + 800 × км`); `CourierOrdersService.deliver` переводить у `DELIVERED` умовним `transition` і звільняє кур'єра; чайові — `Payment(TIP)`, у `PaymentsService.markOrderPaid` статус платежу ставиться `SUCCEEDED` безумовним `update`.

## Глобальні обмеження

- Усе з `CLAUDE.md`. Тести лише ключові.
- Гроші — `Int` у копійках UAH.
- Баланс змінюється лише атомарним `UPDATE "CourierProfile" SET balance = balance + :amount` у тій самій транзакції, що й подія (доставка, оплата чайових), а не «прочитав, додав, записав».
- **Один раз на подію.** Доставка: `transition(PICKED_UP → DELIVERED)` уже умовний, тож друге «Доставив» отримує `409` і до балансу не доходить. Чайові: статус платежу міняється умовно (`updateMany where id = :id AND status <> 'SUCCEEDED'`), і баланс збільшується, лише якщо оновився рівно 1 рядок. Так повтор вебхука або звірка одночасно з вебхуком не додадуть чайові двічі.
- Історії зарахувань у БД немає (вибір Б). Підсумки й список доставок рахуються з наявних даних: замовлення `DELIVERED` з `courierId` і `deliveredAt` + платежі `TIP` зі статусом `SUCCEEDED`.

---

### Задача 1 [бекенд]: Баланс, зарахування й API заробітку

Гілка: `features/courier-balance`

**Файли:**
- Modify: `backend/prisma/schema.prisma` — `CourierProfile.balance Int @default(0)`; міграція `courier_balance` (у міграції можна одразу заповнити баланс для вже доставлених замовлень: `UPDATE "CourierProfile" p SET balance = COALESCE((SELECT SUM("courierEarning") FROM "Order" o WHERE o."courierId" = p."userId" AND o.status = 'DELIVERED'), 0)`, щоб seed і старі дані не показували нуль).
- Modify: `backend/src/api/courier-orders/courier-orders.service.ts` — у транзакції `deliver` після `transition`: `tx.courierProfile.update({ where: { userId }, data: { balance: { increment: order.courierEarning ?? 0 } } })`.
- Modify: `backend/src/api/payments/payments.service.ts` — у `markOrderPaid` для `payment.type === 'TIP'`: умовне оновлення статусу (`updateMany` з `status: { not: 'SUCCEEDED' }`); якщо `count === 1` і в замовлення є `courierId` — `balance: { increment: payment.amount }`. Для `ORDER` поведінка не змінюється.
- Modify: `backend/src/api/courier-orders/courier-orders.controller.ts`, `courier-orders.service.ts`, `courier-orders.types.ts`:
  ```ts
  GET /courier/earnings   @Roles('COURIER') →
  {
    balance: number;
    today: { earnings: number; tips: number; deliveries: number };
    week:  { earnings: number; tips: number; deliveries: number };   // з понеділка 00:00 за Києвом
    recent: { orderId: string; number: number; deliveredAt: string; earning: number; tip: number }[]; // останні 20 доставок
  }
  ```
  `earnings` і `deliveries` — `aggregate` по `Order` (`courierId = me`, `status = DELIVERED`, `deliveredAt >= межа`); `tips` — сума `Payment(TIP, SUCCEEDED)` тих самих замовлень; межі дня й тижня — `@date-fns/tz` з `Europe/Kyiv`.
- Test: `backend/test/courier-balance.e2e-spec.ts`:
  - кур'єр доставив замовлення → `balance` = `courierEarning`, `today.deliveries = 1`;
  - вебхук оплати чайових для цього замовлення приходить двічі → баланс зріс на чайові один раз;
  - клієнт на `/courier/earnings` → `403`.
- [ ] **Кроки:** тести → FAIL → реалізація → PASS; `make test` зелений.
- [ ] **Коміт** `feat(couriers): accumulate courier balance from deliveries and tips`.

### Задача 2 [фронтенд]: Заробіток на екрані кур'єра

Гілка: `features/courier-earnings-screen`. Після задачі 1.

**Файли:**
- Modify: `frontend/src/entities/courier/courier.api.ts` (`getEarnings`), `courier.queries.ts` (`courierKeys.earnings`), `courier.types.ts` (`CourierEarnings`).
- Create: `frontend/src/screens/courier/components/EarningsPanel.tsx` (великий баланс, «Сьогодні: ₴ 216 · 3 доставки», «Тиждень: …», чайові окремим рядком), `components/RecentDeliveries.tsx` («№N · 14:20 · +₴ 72», чайові поруч, якщо є).
- Modify: `frontend/src/screens/courier/CourierScreen.tsx` (вкладки «Зміна» і «Заробіток»), `components/CourierHeader.tsx` (баланс коротко), `hooks/useDeliveryActions.ts` (після «Доставив» — `invalidateQueries(courierKeys.earnings)`), `frontend/src/i18n/messages/{uk,en}/courier.json` (ICU plural «доставка/доставки/доставок»).
- Гроші — спільний `useMoney`.
- [ ] e2e: доповнити `frontend/e2e/courier.spec.ts` однією перевіркою — після «Доставив» на вкладці «Заробіток» баланс зріс на заробіток замовлення.
- [ ] **Коміт** `feat(courier): show accumulated earnings`.

---

## Поза цим планом

- Виплати на картку й обнулення балансу — якщо знадобляться, знадобиться й журнал (історія виплат), окремий план.
- Ручні коригування й штрафи адміном.
