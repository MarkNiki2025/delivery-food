# QuickBite — Головна сторінка кур'єра `/courier`

> **Для виконавця:** лише фронтенд. Це розгорнута задача 5 плану `2026-12-17-quickbite-couriers.md`. Дві гілки від свіжого `main`: `features/courier-screen` (крок 1, можна починати зараз) і `features/courier-delivery-actions` (крок 2, після задач 3–4 бекенду кур'єрів). Гілки й коміти створює лише Mark, Claude дає команди. Перед кодом — вибір Марка з розділу «Рішення».

**Що мається на увазі під «лендінгом кур'єра»:** сторінка, на яку кур'єр потрапляє після входу (`role-home.ts` вже веде `COURIER` на `/courier`). Публічної сторінки «Стань кур'єром» тут немає: за дизайном кур'єрів створює адмін або seed, реєстрації кур'єрів немає.

**Мета:** кур'єр з телефона виходить на лінію, бачить, що його позиція надсилається, отримує пропозицію з відліком 30 с, приймає її, бачить заклад і клієнта на карті, натискає «Забрав» і «Доставив», після чого знову чекає замовлення.

## Що є зараз (`main`, 2026-12-17)

- Роут `app/[locale]/(protected)/courier/page.tsx` — `PlaceholderScreen`; `layout.tsx` — `AuthGuard roles={['COURIER']}`, вузька колонка `max-w-md`, `UserMenu` угорі.
- Бекенд `api/courier-shift` (PR #48): `POST /courier/online`, `POST /courier/offline`, `POST /courier/location { lat, lng }` (усі `204`), `GET /courier/me` → `{ isOnline, position, offer: null, activeOrder: null }`. Поля `offer` і `activeOrder` заповнять задачі 3–4 плану кур'єрів (у роботі).
- Помилки: `COURIER_OFFLINE` (позиція поза лінією), `COURIER_HAS_ACTIVE_ORDER` (вихід з лінії з замовленням).
- Карта: `screens/order/components/OrderMap.tsx`, `MapMarker.tsx`, `screens/order/hooks/useMapStyle.ts`. Тепер вона потрібна двом сторінкам, тож за правилом `CLAUDE.md` переїжджає в `src/components/Map/`.
- Сокет-gateway уже в `main` (PR #46), але подій пропозицій ще немає: вони прийдуть із задачею 2 плану real-time.

## Контракт, на який розрахований екран

```ts
GET /courier/me → {
  isOnline: boolean;
  position: { lat: number; lng: number } | null;
  offer: { id: string; expiresAt: string; order: OfferOrder } | null;
  activeOrder: Order | null;
}
type OfferOrder = {
  id: string; number: number;
  restaurant: { name: string; addressText: string; lat: number; lng: number };
  addressText: string; lat: number; lng: number;
  distanceM: number; pickupDistanceM: number; courierEarning: number;
};
POST /courier/offers/:id/accept   → Order      (409 OFFER_NOT_AVAILABLE | COURIER_BUSY | ORDER_ALREADY_ASSIGNED)
POST /courier/offers/:id/decline  → 204
POST /courier/orders/:id/pick-up  → Order      (409 INVALID_TRANSITION, поки не READY)
POST /courier/orders/:id/deliver  → Order
```
Якщо бекенд у задачах 3–4 змінить назви полів, тип виправляється в `entities/courier/courier.types.ts`, а не в компонентах.

## Рішення (вибирає Mark)

### 1. Вигляд

- **А (раджу): одна колонка під телефон.** Угорі велика картка зміни: статус «На лінії / Поза лінією», перемикач, рядок «Позиція оновлена 3 с тому». Під нею одна з трьох карток: «Чекаємо замовлення», пропозиція або активне замовлення з невеликою картою. Просто, нічого не перекриває кнопки, добре в e2e.
- **Б: карта на весь екран і нижня шторка** (як у справжніх застосунках доставки). Гарніше, але шторка, жести й карта на весь екран — помітно більше роботи й крихкіші тести.

### 2. Як екран отримує пропозиції, поки немає подій сокета

- **А (раджу): опитування `GET /courier/me` кожні 3 с, коли кур'єр на лінії.** Задача 5 плану real-time потім замінить це на події `courier:offer` без змін у компонентах (міняється лише хук).
- **Б: одразу через сокет.** Тоді екран чекає задачі 2 плану real-time, і крок 1 не можна почати зараз.

## Поведінка

- **Поза лінією:** картка «Ви поза лінією» і кнопка «Вийти на лінію». Натискання → запит геолокації браузера → `POST /courier/online` → перша позиція.
- **Геолокація заборонена або недоступна:** пояснення «Без геолокації ми не можемо пропонувати замовлення поруч», кнопка «Спробувати ще». На лінію не виходимо.
- **На лінії:** `navigator.geolocation.watchPosition`; нова точка надсилається, якщо від попередньої минуло ≥ 4 с (без власних таймерів, порівняння часу). `COURIER_OFFLINE` у відповідь → стан «поза лінією» і тост.
- **Вийти з лінії:** доступно лише без активного замовлення (кнопка вимкнена з підказкою); `COURIER_HAS_ACTIVE_ORDER` → тост.
- **Пропозиція:** заклад і його адреса, адреса клієнта, «До закладу 1,2 км», «Доставка 3,4 км», заробіток великим шрифтом, круговий або лінійний відлік до `expiresAt`, кнопки «Прийняти» (основна) і «Відхилити». Відлік дійшов до нуля → картка зникає, тост «Пропозиція прострочена». `409` на прийнятті → тост з `errors.json` і оновлення `GET /courier/me`.
- **Активне замовлення:** `№ number`, статус, заклад з адресою, адреса клієнта з квартирою й коментарем, карта (`OrderMap` з маркером кур'єра), кнопки за статусом: `PREPARING` — «Забрав» вимкнена з підписом «Заклад ще готує»; `READY` — «Забрав»; `PICKED_UP` — «Доставив» з підтвердженням. Після `DELIVERED` — тост «Доставлено, +₴ N» і повернення до «Чекаємо замовлення».
- Гроші — спільний `useMoney`; відстані — `useFormatter().number` у км; усі тексти — `courier.json`.

## Крок 1: зміна кур'єра й каркас екрана (можна зараз)

Гілка: `features/courier-screen`

**Файли:**
- Move: `frontend/src/screens/order/components/OrderMap.tsx`, `MapMarker.tsx`, `frontend/src/screens/order/hooks/useMapStyle.ts` → `frontend/src/components/Map/` (оновити імпорти в `OrderScreen`). `OrderMap` отримує необов'язковий проп `courier?: { lat: number; lng: number }`.
- Create:
  - `frontend/src/entities/courier/courier.types.ts` (`CourierMe`, `OfferOrder`), `courier.api.ts` (`getCourierMe`, `goOnline`, `goOffline`, `sendLocation`), `courier.queries.ts` (`courierKeys`, `courierMeQuery` з `refetchInterval: 3000` лише коли `isOnline` — рішення 2А);
  - `frontend/src/features/courier-location/useCourierLocation.ts` (`watchPosition`, відправка не частіше ніж раз на 4 с, прибирання `clearWatch`), `courier-location.store.ts` (Zustand: остання точка, час відправки, помилка геолокації);
  - `frontend/src/screens/courier/CourierScreen.tsx`, `components/ShiftCard.tsx`, `components/WaitingCard.tsx`, `components/OfferCard.tsx`, `components/ActiveOrderCard.tsx` (у кроці 1 картки пропозиції й замовлення лише показують дані, кнопки ще без дій), `hooks/useShift.ts` (мутації online/offline);
  - `frontend/src/i18n/messages/{uk,en}/courier.json`;
  - Test: `frontend/e2e/courier.spec.ts`.
- Modify: `frontend/src/app/[locale]/(protected)/courier/page.tsx` (замість заглушки), `frontend/src/i18n/request.ts` (namespace `courier`), `frontend/src/i18n/messages/{uk,en}/errors.json` (`COURIER_OFFLINE`, `COURIER_HAS_ACTIVE_ORDER`).

- [ ] **Крок 1.1:** e2e: Максим входить (геолокація підмінена `context.grantPermissions(['geolocation'])` + `setGeolocation`), натискає «Вийти на лінію» → бачить «На лінії» і «Чекаємо замовлення» → «Вийти з лінії» → «Поза лінією».
- [ ] **Крок 1.2:** реалізація; `typecheck`, `lint`, `make e2e` один раз.
- [ ] **Крок 1.3: Коміт** `feat(courier): add courier shift screen with live location`.

## Крок 2: дії з пропозицією й доставкою (після задач 3–4 бекенду кур'єрів)

Гілка: `features/courier-delivery-actions`

**Файли:**
- Create: `frontend/src/screens/courier/hooks/useOfferActions.ts`, `useDeliveryActions.ts`, `useCountdown.ts` (якщо в `main` вже є такий з екрана закладу — перенести його в `shared/lib` і використати обидва рази).
- Modify: `frontend/src/entities/courier/courier.api.ts` (`acceptOffer`, `declineOffer`, `pickUp`, `deliver`), `OfferCard.tsx`, `ActiveOrderCard.tsx` (кнопки), `courier.json`, `errors.json` (`OFFER_NOT_AVAILABLE`, `COURIER_BUSY`, `ORDER_ALREADY_ASSIGNED`), `courier.types.ts` (звірити з фактичним бекендом).
- [ ] **Крок 2.1:** доповнити `courier.spec.ts` одним сценарієм: кур'єр на лінії біля закладу, клієнт оплатив, заклад прийняв (через API) → пропозиція → «Прийняти» → заклад «Готово» (API) → «Забрав» → «Доставив» → «Чекаємо замовлення».
- [ ] **Крок 2.2:** реалізація; `typecheck`, `lint`, `make e2e` один раз.
- [ ] **Крок 2.3: Коміт** `feat(courier): accept offers and complete deliveries`.

## Поза цим планом

- Пропозиції подією сокета й позиція через сокет — задача 5 плану real-time.
- Історія доставок і заробіток за день.
- Публічна сторінка «Стань кур'єром» — якщо потрібна, окремим планом.
