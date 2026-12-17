# QuickBite — Етап 3, частина 4: живе відстеження через Socket.IO

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом. Кожна задача — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди. Перед кодом — вибір Марка з розділу «Рішення». Задачі позначені **[бекенд]** або **[фронтенд]**.

**Мета:** клієнт на `/orders/:id` бачить зміну статусу й рух кур'єра по карті без опитування сервера. Кур'єр отримує пропозицію подією й шле позицію через сокет. Заклад бачить нові й змінені замовлення без перезавантаження. Після обриву зв'язку все наздоганяється само.

**Архітектура:** один модуль `api/realtime/` з `RealtimeGateway` (Socket.IO, авторизація, кімнати) і `RealtimeService` (методи «опублікувати», які викликають інші сервіси). Gateway не має бізнес-логіки: позицію кур'єра обробляє той самий `CourierShiftService.updateLocation`, що й HTTP-ендпоінт з плану кур'єрів. Кожна подія про замовлення несе `historyId` і повний `OrderView`, тож фронт просто кладе стан у кеш TanStack Query, якщо `historyId` новіший.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`, розділи 7.11, 7.12, таблиця підходів («Real-time»).

**Зв'язок з іншими планами:**
- `2026-12-17-quickbite-couriers.md` — цей план і є відкладене там рішення 1А. Потрібні задачі 2–4 звідти (`CourierShiftService`, `DeliveryOffer`, `courier-orders`) у `main`.
- `2026-12-17-quickbite-order-map.md` (лише на гілці `features/map`) — задачі 4 і 6 цього плану замінюють його кроки 2 («Сокет») і 3 («Живий кур'єр»).

## Глобальні обмеження

- Усе з `CLAUDE.md`. Тести лише ключові: авторизація сокета, чужа кімната, одна подія статусу, одна подія позиції.
- Права перевіряються на бекенді при вході в кімнату, а не лише на фронті.
- Подія відправляється **після** коміту транзакції, ніколи всередині: інакше клієнт побачить стан, який потім відкотиться.
- `historyId` (`BigInt` у БД) у JSON передається рядком, на фронті порівнюється через `BigInt()`.
- Access token — лише з `shared/api/token-store.ts`; сокет передає його в `auth` при підключенні.
- Нові залежності: бекенд `@nestjs/websockets@12`, `@nestjs/platform-socket.io@12`, `socket.io@4`; фронт `socket.io-client@4`. Після встановлення — перезбірка контейнерів з `-V` (`node_modules` живе в контейнері).

## Рішення (вибирає Mark)

### 1. Як сервіси повідомляють про зміну замовлення

- **А (раджу): явний виклик після транзакції.** Кожне місце, де викликається `transition` (заклад приймає / відхиляє / готово, клієнт скасовує, оплата, тайм-аути, кур'єр забрав / доставив, призначення кур'єра), після `$transaction` викликає `realtime.orderChanged(orderId)`. Сервіс сам дочитує `OrderView` і останній `historyId`. Плюси: просто, видно в коді, звідки йде подія. Мінус: забутий виклик — пропущена подія (її підбере перепідключення, але не одразу). Місць зараз 9, список у задачі 2.
- **Б: тригер у Postgres + `LISTEN/NOTIFY`.** Тригер на `INSERT` в `OrderStatusHistory` робить `pg_notify('order_changed', orderId)`, `RealtimeService` слухає канал окремим з'єднанням. Плюс: жоден перехід не пропуститься, і подія йде лише після коміту автоматично. Мінуси: окреме `pg`-з'єднання поза Prisma, SQL-тригер у міграції, складніше пояснити й налагодити.

### 2. Що робити після перепідключення

- **А (раджу): знімок стану.** При вході в кімнату `order:join` відповідає поточним `OrderView` з останнім `historyId`; фронт кладе його в кеш, якщо він новіший, і додатково інвалідує активні запити. Оскільки кожна подія і так несе повний стан, «пропущені події» нічого не додають до знімка.
- **Б: дослати пропущені події, як у дизайні 7.12.** Клієнт шле останній відомий `historyId`, сервер вибирає з `OrderStatusHistory` усе новіше й шле по одній події. Точно як у дизайні, але більше коду на обох боках без видимої різниці для користувача.

### 3. Які кімнати в цьому плані

- **А (раджу): `order:<id>`, `courier:<id>`, `restaurant:<id>`.** Клієнт, кур'єр і заклад перестають опитувати сервер. Кімната `admin` — разом з адмінкою.
- **Б: лише `order:<id>`** (те, що просив Mark: клієнт бачить кур'єра й статус). Кур'єр і заклад лишаються на опитуванні до наступного плану. Менше задач, але опитування на екрані кур'єра лишиться.

## Відхилення від дизайну (з рекомендованими варіантами)

- Без `@socket.io/redis-adapter`: бекенд один (горизонтальне масштабування — не-ціль), BullMQ-процесори працюють у тому самому процесі й шлють події через той самий сервер. Адаптер додається одним рядком, якщо інстансів стане кілька; пояснення — у README.
- Перепідключення — знімком, а не досиланням подій (рішення 2А).
- Кімната `admin` — у плані адмінки.

## Контракт сокета

Підключення: `io(NEXT_PUBLIC_API_URL, { auth: (cb) => cb({ token: getAccessToken() }), transports: ['websocket'] })`. Без токена або з простроченим — `connect_error` з `message: 'UNAUTHORIZED'`; фронт оновлює токен через refresh і підключається знову.

Кімнати, куди сервер додає сам при підключенні: кур'єр → `courier:<userId>`, власник закладу → `restaurant:<restaurantId>`.

**Клієнт → сервер** (з відповіддю-`ack`):
```ts
'order:join'      { orderId: string }        → { ok: true; historyId: string; order: OrderView } | { ok: false; code: 'NOT_FOUND' }
'order:leave'     { orderId: string }        → { ok: true }
'courier:location' { lat: number; lng: number } → { ok: true } | { ok: false; code: 'COURIER_OFFLINE' | 'VALIDATION_FAILED' }
```

**Сервер → клієнт:**
```ts
'order:updated'          { historyId: string; order: OrderView }                       // у order:<id>, restaurant:<id>, courier:<courierId>
'order:courier-location' { orderId: string; lat: number; lng: number; etaMinutes: number | null; at: string } // у order:<id>
'courier:offer'          { offer: { id: string; expiresAt: string; order: OfferOrderView } } // у courier:<id>
'courier:offer-closed'   { offerId: string; status: 'ACCEPTED' | 'DECLINED' | 'EXPIRED' } // у courier:<id>
```
`OrderView` отримує поле `historyId: string` (останній рядок історії), щоб HTTP-відповіді й події порівнювались однаково.

---

### Задача 1 [бекенд]: Gateway, авторизація й кімнати

Гілка: `features/realtime-gateway`

**Файли:**
- Create: `backend/src/api/realtime/realtime.module.ts`, `realtime.gateway.ts`, `realtime.service.ts`, `realtime.types.ts`
- Modify: `backend/src/app.module.ts`, `backend/package.json`, `backend/src/api/orders/orders.types.ts` і `orders.service.ts` (`historyId` в `OrderView`), `backend/test/utils/create-test-app.ts` (`app.listen(0)`, щоб тест міг підключити `socket.io-client`)
- Test: `backend/test/realtime.e2e-spec.ts`

**Інтерфейси:**
- `@WebSocketGateway({ cors: { origin: FRONTEND_URL, credentials: true } })`; `handleConnection` перевіряє `auth.token` через `JwtService.verifyAsync`, кладе `AuthUser` у `socket.data.user`, інакше `socket.disconnect()` з помилкою `UNAUTHORIZED`; додає в `courier:<id>` / `restaurant:<id>`.
- `order:join` — `OrdersService.findVisible(user, orderId)` (ті самі права, що в HTTP) → `socket.join('order:<id>')` → `ack` зі знімком; чуже → `{ ok: false, code: 'NOT_FOUND' }`.
- `RealtimeService.orderChanged(orderId)`, `courierLocation(...)`, `offer(...)`, `offerClosed(...)` — лише `server.to(room).emit(...)`.
- [ ] **Крок 1:** тести: підключення без токена відхилено; клієнт заходить у кімнату свого замовлення й отримує знімок; чужий клієнт отримує `NOT_FOUND` → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(realtime): add socket gateway with auth and order rooms`.

### Задача 2 [бекенд]: Події замовлень і пропозицій

Гілка: `features/realtime-order-events`

**Файли (варіант 1А) — Modify:** після `$transaction` виклик `realtime.orderChanged(id)` у
- `backend/src/api/cabinet-orders/cabinet-orders.service.ts` — `accept`, `reject`, `ready`;
- `backend/src/api/orders/orders.service.ts` — скасування клієнтом;
- `backend/src/api/payments/payments.service.ts` — `markOrderPaid`, `cancelUnpaid`, `cancelNotAccepted`;
- `backend/src/api/courier-orders/courier-orders.service.ts` — `accept` (призначення кур'єра, статус не змінюється, але клієнт має побачити кур'єра), `pick-up`, `deliver`;
- `backend/src/api/dispatch/dispatch.service.ts` — нова пропозиція → `realtime.offer`, прострочена → `realtime.offerClosed`;
- відповідні `*.module.ts` — імпорт `RealtimeModule`.

Для 1Б замість цього: міграція з тригером `pg_notify`, слухач у `RealtimeService` (пакет `pg`).

- Помилка відправки події не валить запит (подію підбере перепідключення) — лише лог.
- [ ] **Крок 1:** тест у `realtime.e2e-spec.ts`: клієнт у кімнаті замовлення, заклад приймає через HTTP → клієнт отримує `order:updated` зі статусом `PREPARING` і більшим `historyId` → FAIL.
- [ ] **Крок 2:** реалізація → PASS; `make test` зелений.
- [ ] **Крок 3: Коміт** `feat(realtime): publish order changes and courier offers`.

### Задача 3 [бекенд]: Позиція кур'єра через сокет і пройдений шлях

Гілка: `features/realtime-courier-location`

**Файли:**
- Modify: `backend/src/api/realtime/realtime.gateway.ts` (`courier:location` → `CourierShiftService.updateLocation`, валідація тим самим `UpdateLocationDto` через `ValidationPipe`), `backend/src/api/courier-shift/courier-shift.service.ts` (якщо оновлення прийняте і є активне замовлення — `realtime.courierLocation` з `etaMinutes` у `PICKED_UP`), `backend/src/api/orders/orders.controller.ts` і `orders.service.ts` (`GET /orders/:id/track` → `{ points: { lat: number; lng: number }[] }` з Redis-списку `order:<id>:track`, права як у `findVisible`).
- HTTP `POST /courier/location` лишається: ним користується симулятор.
- [ ] **Крок 1:** тест: кур'єр з активним замовленням шле `courier:location` → клієнт у кімнаті отримує `order:courier-location`; друге оновлення раніше ніж за 2 с не надсилається → FAIL.
- [ ] **Крок 2:** реалізація → PASS.
- [ ] **Крок 3: Коміт** `feat(realtime): stream courier location to order room`.

### Задача 4 [фронтенд]: Сокет, місток у кеш і сторінка замовлення без опитування

Гілка: `features/realtime-client`

**Файли:**
- Create:
  - `frontend/src/shared/socket/socket.ts` — один екземпляр `socket.io-client` на вкладку, `autoConnect: false`, `auth` читає токен із `token-store`; на `connect_error: UNAUTHORIZED` — refresh і повтор;
  - `frontend/src/features/realtime/components/RealtimeProvider.tsx` — підключає сокет, коли є користувач, відключає при виході; після `reconnect` — `queryClient.invalidateQueries({ type: 'active' })`;
  - `frontend/src/features/realtime/useOrderRoom.ts` — `order:join` при монтуванні й після кожного `reconnect`, `order:leave` при розмонтуванні; знімок і `order:updated` → `setQueryData(orderKeys.detail(id))`, лише якщо `BigInt(historyId)` більший за той, що в кеші; списки замовлень — `invalidateQueries`;
  - `frontend/src/features/realtime/useRestaurantOrdersFeed.ts` — `order:updated` у кабінеті закладу → інвалідація списку замовлень закладу.
- Modify: `frontend/package.json`, `frontend/src/app/[locale]/layout.tsx` (або провайдери — поруч з `QueryClientProvider`), `frontend/src/entities/order/order.types.ts` (`historyId`), `frontend/src/screens/order/OrderScreen.tsx` (`useOrderRoom(id)`; `refetchInterval` прибрати, лишити лише як запасний варіант, коли сокет не підключений), сторінка замовлень кабінету закладу (`useRestaurantOrdersFeed`; опитування прибрати).
- [ ] **Крок 1:** e2e `frontend/e2e/realtime.spec.ts`, один сценарій: клієнт відкрив оплачене замовлення, заклад приймає через API → статус «Готується» з'являється без перезавантаження.
- [ ] **Крок 2:** реалізація; `typecheck`, `lint`, `make e2e` один раз.
- [ ] **Крок 3: Коміт** `feat(realtime): update order pages from socket events`.

### Задача 5 [фронтенд]: Екран кур'єра на сокетах

Гілка: `features/realtime-courier`. Пропускається, якщо вибрано 3Б.

**Файли — Modify:**
- `frontend/src/screens/courier/hooks/useCourierMe.ts` — без `refetchInterval`; `courier:offer` і `courier:offer-closed` оновлюють кеш `GET /courier/me` через `setQueryData`; `order:updated` для активного замовлення — теж;
- `frontend/src/features/courier-location/useCourierLocation.ts` — шле `courier:location` через сокет замість `POST`, якщо сокет підключений; інакше HTTP як і раніше.
- [ ] **Крок 1:** наявний `frontend/e2e/courier.spec.ts` має пройти без змін (пропозиція тепер приходить подією).
- [ ] **Крок 2: Коміт** `feat(courier): receive offers and send location over socket`.

### Задача 6 [фронтенд]: Живий кур'єр на карті (крок 3 плану карти)

Гілка: `features/live-courier-map`

**Файли:**
- Create: `frontend/src/features/courier-location/tracked-courier.store.ts` (Zustand: `{ [orderId]: { lat, lng, etaMinutes, at, trail: [lng, lat][] } }`, не в кеші Query, як у дизайні 7.12), `frontend/src/components/Map/useAnimatedPoint.ts` (плавний перехід маркера між двома точками за ~1 с через `requestAnimationFrame`).
- Modify: `frontend/src/features/realtime/useOrderRoom.ts` (`order:courier-location` → стор), `frontend/src/components/Map/OrderMap.tsx` (маркер кур'єра з `MapMarker` з іконкою скутера, лінія пройденого шляху `trail`), `frontend/src/screens/order/OrderScreen.tsx` (початковий шлях з `GET /orders/:id/track`, «Кур'єр буде за ~N хв»), `frontend/src/entities/order/order.queries.ts` (`track`), `frontend/src/i18n/messages/{uk,en}/order.json`.
- Маркер кур'єра й шлях показуються лише в `PICKED_UP` (і в `PREPARING`/`READY`, якщо кур'єр уже призначений — він їде до закладу).
- [ ] **Крок 1:** без нового e2e; перевірка вручну з симулятором (`make up`, замовити, дивитись, як кур'єр їде). `typecheck`, `lint`.
- [ ] **Крок 2: Коміт** `feat(orders): show live courier position on order map`.

---

## Поза цим планом

- Кімната `admin` і «живий» екран адмінки — план адмінки.
- `@socket.io/redis-adapter` — лише якщо бекендів стане кілька.
- Рух симулятора маршрутом OSRM — етап 5 за дизайном; зараз бот їде прямою, і на карті це видно як пряму лінію.
