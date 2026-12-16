# QuickBite — Етап 2: заклади, меню, ціна, промокоди, створення замовлення

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом. Кроки позначені чекбоксами (`- [ ]`). Кожна задача — окрема гілка `features/<назва>` від свіжого `main`; гілки й коміти створює лише Mark, Claude дає команди.

**Мета:** клієнт знаходить заклади поруч зі своєю адресою (фільтри, сортування за відстанню, пагінація без пропусків), бачить меню з опціями й стоп-листом, отримує розрахунок ціни від сервера й створює замовлення в статусі `CREATED` з промокодом, ліміт якого не обійти паралельними запитами. Власник закладу керує меню через API.

**Архітектура:** чисті функції (відстань, доставка, ETA, години роботи, правила промокоду, підсумок кошика) лежать окремо від сервісів і покриваються юніт-тестами. Геопошук — PostGIS через `$queryRaw`: у `Restaurant` є звичайні `lat`/`lng` для Prisma і згенерована колонка `location geography(Point, 4326)` з GIST-індексом для запитів. Створення замовлення — одна транзакція: замовлення, рядок історії, redemption промокоду й умовний `UPDATE` лічильника. Stripe і машина станів додаються в етапі 3 поверх цього ж шляху створення.

**Стек етапу:** NestJS 12, Prisma 7.10.1 (`$queryRaw` + `Prisma.sql`), PostGIS, `date-fns` + `@date-fns/tz`, class-validator, Vitest + supertest. Для фото: multer, `file-type`, `sharp`, `@nestjs/serve-static`. Для геокодингу: Photon + Redis-кеш.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md` (розділи 6, 7.1, 7.2, 7.13, 7.16, 12). ТЗ: `delivery-task.html`, «Етап 2».

## Глобальні обмеження

- Усе з `CLAUDE.md` і плану етапу 1: без коментарів, типи поруч з використанням, `class-validator` у `dto/`, імпорт `@/` → `backend/src`, тести на Vitest (`*.spec.ts` поруч, `test/*.e2e-spec.ts` — справжні Postgres і Redis).
- Гроші — `Int` у копійках UAH. Сума від клієнта не приймається в жодному DTO.
- Ціну рахує лише `api/orders/pricing.service.ts`; у замовленні зберігаються знімки назв, цін і опцій.
- Тариф доставки: `deliveryFee = deliveryBaseFee + deliveryPerKmFee × max(0, км − 1)`, округлено до гривні (до 100 копійок, `Math.round`).
- ETA в дорозі: `ceil(відстань_км × 1.3 / 25 × 60)` хвилин. ETA для каталогу: `avgPrepMinutes + travel`, показ діапазоном `[eta, eta + 10]`.
- Знижка — від `subtotal`, не більша за `subtotal`; відсоток округлюється вниз (`Math.floor`), щоб не дати більше, ніж обіцяно.
- Промокод: `code` зберігається у верхньому регістрі, введення нормалізується `trim().toUpperCase()`.
- Дні тижня — ISO: 1 = понеділок … 7 = неділя (так само, як `EXTRACT(ISODOW ...)` у Postgres).
- Години роботи: `opensAtMin` у `0..1439`, `closesAtMin` у `opensAtMin+1 .. 2880`; значення понад 1440 означає закриття після півночі наступного дня.
- Кожен ендпоінт власника перевіряє, що ресурс належить його закладу; чужий ресурс → `404 NOT_FOUND` (не розкриваємо, що він існує).
- Нові змінні середовища додаються в `backend/.env.example` із заглушкою.

## Фокус рев'ю

1. **Курсор каталогу від іншої адреси.** Клієнт гортає список для Хрещатика, змінює адресу, а фронт надсилає старий `cursor` з новими `lat/lng` → `400 VALIDATION_FAILED`, а не перемішана сторінка. Тест — Задача 4.
2. **Заклад, що працює після півночі** (Sakura 11:00–02:00), запит о 01:30 у вівторок за Києвом → «відкрито», бо діє рядок понеділка. І той самий момент для закладу в іншому поясі дає інший результат. Тести — Задачі 3 і 4.
3. **Опції, підсунуті руками:** опція іншої страви, та сама опція двічі, порожня обов'язкова група, більше за `maxSelect` → `422 INVALID_OPTIONS`, замовлення не створюється. Тест — Задача 7.
4. **Подвійне натискання «Оформити»** (два паралельні `POST /orders` з одним `Idempotency-Key`) → одне замовлення, обидві відповіді з тим самим `id`, промокод списано один раз. Тест — Задача 8.
5. **Стоп-лист між кошиком і оформленням:** заклад вимкнув страву, клієнт оформлює старий кошик → `422 ITEM_UNAVAILABLE` з `details.menuItemIds`, щоб фронт підсвітив, що прибрати. Тест — Задача 7.

## Відхилення від дизайну (погоджено Mark 2026-12-16)

- **Курсор каталогу** — `(distanceM, id)` для сортування за відстанню і `(ratingAvg, id)` за рейтингом, а не `(createdAt, id)`. Це закриває прогалину з огляду ТЗ.
- **`Order.idempotencyKey`** — унікальний у парі з клієнтом (`@@unique([clientId, idempotencyKey])`), а не глобально: ключ одного клієнта не може «зачепити» чуже замовлення.
- **У замовленні етапу 2 немає полів етапу 3** (`courierId`, `refundedTotal`, `scheduledFor`, `releasedAt`, `acceptDeadline`, `courierEarning`). Етап 3 додає їх своєю міграцією.
- **Збережених адрес (`Address`) поки немає.** Квота й замовлення приймають точку й рядок адреси напряму; збережені адреси — в етапі 4, якщо будуть потрібні.
- **Доставка «на певний час» і валюта відображення** в етап 2 не входять.

---

### Задача 1: Відстань, вартість доставки, ETA (чисті функції)

Гілка: `features/distance-delivery-fee-eta`

**Файли:**
- Create: `backend/src/common/utils/geo.ts`, `backend/src/common/utils/geo.spec.ts`
- Create: `backend/src/common/utils/delivery.ts`, `backend/src/common/utils/delivery.spec.ts`

**Інтерфейси:**
- Produces:
  - `type GeoPoint = { lat: number; lng: number }` (у `geo.ts`, експортується)
  - `haversineMeters(a: GeoPoint, b: GeoPoint): number` — радіус Землі 6 371 008.8 м, результат округлений до цілого метра.
  - `deliveryFee(distanceM: number, baseFee: number, perKmFee: number): number`
  - `travelMinutes(distanceM: number): number`
  - `etaRange(avgPrepMinutes: number, distanceM: number): { min: number; max: number }`

- [ ] **Крок 1: Тести, що падають.**

```ts
describe('haversineMeters', () => {
  it('is zero for the same point', () => {
    expect(haversineMeters({ lat: 50.45, lng: 30.52 }, { lat: 50.45, lng: 30.52 })).toBe(0);
  });
  it('matches the Khreshchatyk to Olimpiiska distance within 1%', () => {
    const d = haversineMeters({ lat: 50.4474, lng: 30.5223 }, { lat: 50.4320, lng: 30.5165 });
    expect(d).toBeGreaterThan(1_740);
    expect(d).toBeLessThan(1_780);
  });
  it('is symmetric', () => { /* a→b === b→a */ });
});

describe('deliveryFee', () => {
  it('charges only the base fee for the first km', () => {
    expect(deliveryFee(0, 2900, 800)).toBe(2900);
    expect(deliveryFee(1000, 2900, 800)).toBe(2900);
  });
  it('adds per-km fee after the first km and rounds to whole hryvnia', () => {
    expect(deliveryFee(2300, 2900, 800)).toBe(3900);
    expect(deliveryFee(1500, 2900, 850)).toBe(3300);
  });
  it('returns zero for a free-delivery restaurant', () => {
    expect(deliveryFee(4000, 0, 0)).toBe(0);
  });
});

describe('travelMinutes / etaRange', () => {
  it('uses 1.3 route factor at 25 km/h and rounds up', () => {
    expect(travelMinutes(0)).toBe(0);
    expect(travelMinutes(2300)).toBe(8);
    expect(travelMinutes(5000)).toBe(16);
  });
  it('adds prep time and a 10 minute window', () => {
    expect(etaRange(20, 2300)).toEqual({ min: 28, max: 38 });
  });
});
```

- [ ] **Крок 2:** `cd backend && npx vitest run src/common/utils` → FAIL (модулів немає).
- [ ] **Крок 3:** Реалізувати чотири функції з сигнатурами вище. `deliveryFee`: `Math.round((base + perKm * Math.max(0, distanceM - 1000) / 1000) / 100) * 100`.
- [ ] **Крок 4:** Та сама команда → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/distance-delivery-fee-eta
git add backend/src/common/utils/geo.ts backend/src/common/utils/geo.spec.ts backend/src/common/utils/delivery.ts backend/src/common/utils/delivery.spec.ts
git commit -m "feat(utils): add distance, delivery fee and eta helpers"
```

---

### Задача 2: Схема каталогу, PostGIS і seed закладів

Гілка: `features/catalog-schema`

**Файли:**
- Modify: `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, `backend/test/seed.e2e-spec.ts`
- Create: `backend/prisma/migrations/<ts>_catalog/migration.sql` (через `prisma migrate dev --create-only --name catalog`, потім ручна правка)

**Інтерфейси:**
- Produces (Prisma):
  - `enum Cuisine { PIZZA SUSHI BURGERS HEALTHY DESSERTS ASIAN ITALIAN MEXICAN }`
  - `model Restaurant { id String @id @default(uuid()); ownerId String @unique; slug String @unique; name String; description String?; cuisine Cuisine; addressText String; lat Float; lng Float; location Unsupported("geography(Point, 4326)")?; deliveryRadiusM Int; timezone String @default("Europe/Kyiv"); deliveryBaseFee Int; deliveryPerKmFee Int; avgPrepMinutes Int; ratingAvg Float @default(0); ratingCount Int @default(0); isAcceptingOrders Boolean @default(true); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; owner User @relation(...); openingHours OpeningHours[]; categories MenuCategory[] }`, `@@index([cuisine])`
  - `model OpeningHours { id String @id @default(uuid()); restaurantId String; weekday Int; opensAtMin Int; closesAtMin Int; @@index([restaurantId, weekday]) }` (onDelete Cascade)
  - `model MenuCategory { id String @id @default(uuid()); restaurantId String; name String; sortOrder Int; items MenuItem[]; @@index([restaurantId, sortOrder]) }`
  - `model MenuItem { id String @id @default(uuid()); categoryId String; restaurantId String; name String; description String?; price Int; imageUrl String?; isAvailable Boolean @default(true); sortOrder Int; optionGroups OptionGroup[]; @@index([categoryId, sortOrder]) @@index([restaurantId]) }` — `restaurantId` продубльовано свідомо: перевірка «страва належить закладу» стає одним `WHERE`, без join.
  - `model OptionGroup { id String @id @default(uuid()); itemId String; name String; isRequired Boolean; minSelect Int; maxSelect Int; sortOrder Int; options Option[] }`
  - `model Option { id String @id @default(uuid()); groupId String; name String; priceDelta Int @default(0); sortOrder Int }`
  - Каскадне видалення вниз по дереву: Restaurant → Category → Item → Group → Option.
- Ручна частина міграції:

```sql
ALTER TABLE "Restaurant" DROP COLUMN "location";
ALTER TABLE "Restaurant" ADD COLUMN "location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("lng", "lat"), 4326)::geography) STORED;
CREATE INDEX "Restaurant_location_gist" ON "Restaurant" USING GIST ("location");
ALTER TABLE "OpeningHours" ADD CONSTRAINT "OpeningHours_range" CHECK (
  "weekday" BETWEEN 1 AND 7 AND "opensAtMin" BETWEEN 0 AND 1439
  AND "closesAtMin" > "opensAtMin" AND "closesAtMin" <= 2880);
ALTER TABLE "OptionGroup" ADD CONSTRAINT "OptionGroup_select_range" CHECK (
  "minSelect" >= 0 AND "maxSelect" >= "minSelect" AND (NOT "isRequired" OR "minSelect" >= 1));
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_price_positive" CHECK ("price" > 0);
```

- Seed: 8 закладів у Києві за макетом ТЗ, по одному на кожного RESTAURANT-користувача (upsert за `slug`); меню створюється, лише якщо в закладу ще немає категорій (повторний seed безпечний). Обов'язково:
  - `napoli-pizza`: PIZZA, `deliveryBaseFee 2900`, `deliveryPerKmFee 800`, радіус 5000, `avgPrepMinutes 20`, рейтинг 4.8 (320); категорії Піци / Закуски / Напої / Десерти; «Маргарита» 18900 з групою «Розмір» (required, 1..1: «30 см» +0, «40 см» +8000) і «Додатки» (0..3: «Додатковий сир» +3000, «Бекон» +4000); «Трюфельна» з `isAvailable: false`; «Cola 0.5» 4200.
  - `green-bowl`: `deliveryBaseFee 0`, `deliveryPerKmFee 0` (безкоштовна доставка).
  - `sakura`: години 11:00–02:00 (`opensAtMin 660`, `closesAtMin 1560`) щодня.
  - Один заклад з радіусом 2000 м на Оболоні, щоб «поза зоною» було видно з центру.
  - Решта — 10:00–22:00 щодня, по 2 категорії × 3 страви.
  - Усі заклади, крім оболонського, мають радіус, що дістає до Хрещатика, 22 (`50.4474, 30.5223`): на цій точці тримаються e2e-тести каталогу й квоти.

- [ ] **Крок 1: Тест, що падає** — доповнити `test/seed.e2e-spec.ts`: після seed 8 закладів, у кожного є години на всі 7 днів; «Маргарита» має 2 групи; повторний `seed()` не змінює кількість категорій і страв; `location` заповнений:

```ts
const [row] = await ctx.prisma.$queryRaw<{ d: number }[]>`
  SELECT round(ST_Distance(location, ST_MakePoint(30.5223, 50.4474)::geography))::int AS d
  FROM "Restaurant" WHERE slug = 'napoli-pizza'`;
expect(row.d).toBeGreaterThanOrEqual(0);
```

- [ ] **Крок 2:** `make test` → FAIL.
- [ ] **Крок 3:** Схема → `npx prisma migrate dev --create-only --name catalog` → дописати SQL вище → `npx prisma migrate dev` → seed.
- [ ] **Крок 4: Перевірка дрейфу.** Ще раз `npx prisma migrate dev --name drift_check` → «Already in sync», нова міграція не створюється. Якщо Prisma пропонує прибрати GIST-індекс чи generated-колонку — зупинитись і показати Mark вивід.
- [ ] **Крок 5:** `make test` → PASS.
- [ ] **Крок 6: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/catalog-schema
git add backend/prisma/schema.prisma backend/prisma/migrations backend/prisma/seed.ts backend/test/seed.e2e-spec.ts
git commit -m "feat(catalog): add restaurant and menu schema with postgis and seed"
```

---

### Задача 3: Години роботи з часовим поясом

Гілка: `features/opening-hours`

**Файли:**
- Create: `backend/src/api/restaurants/opening-hours.ts`, `backend/src/api/restaurants/opening-hours.spec.ts`
- Modify: `backend/package.json` (`date-fns`, `@date-fns/tz`)

**Інтерфейси:**
- Produces:
  - `type HoursRow = { weekday: number; opensAtMin: number; closesAtMin: number }` (експорт)
  - `localWeekMinute(at: Date, timezone: string): { weekday: number; minute: number }`
  - `isOpenAt(hours: HoursRow[], timezone: string, at: Date): boolean` — відкрито, якщо є рядок сьогоднішнього дня з `opensAtMin ≤ minute < closesAtMin`, або рядок учорашнього дня з `minute + 1440 < closesAtMin`.
  - `closesAtLocal(hours: HoursRow[], timezone: string, at: Date): string | null` — `"HH:mm"` закриття поточного інтервалу, `null`, якщо зачинено.

- [ ] **Крок 1: Тести, що падають** (усі моменти задані в UTC, щоб тест не залежав від поясу машини):

```ts
const daily = (open: number, close: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: open, closesAtMin: close }));

it('is open inside regular hours in Kyiv', () => {
  expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe(true);
});
it('is closed right at closing minute', () => {
  expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T20:00:00Z'))).toBe(false);
});
it('stays open after midnight using the previous day row', () => {
  const mondayOnly = [{ weekday: 1, opensAtMin: 660, closesAtMin: 1560 }];
  expect(isOpenAt(mondayOnly, 'Europe/Kyiv', new Date('2026-12-14T23:30:00Z'))).toBe(true);
  expect(isOpenAt(mondayOnly, 'Europe/Kyiv', new Date('2026-12-15T00:30:00Z'))).toBe(false);
});
it('gives different answers for the same instant in different timezones', () => {
  const at = new Date('2026-12-15T20:30:00Z');
  expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', at)).toBe(false);
  expect(isOpenAt(daily(600, 1320), 'Europe/Warsaw', at)).toBe(true);
});
it('handles the DST switch day', () => {
  expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-03-29T07:30:00Z'))).toBe(true);
});
it('reports closing time of the current interval', () => {
  expect(closesAtLocal(daily(660, 1560), 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe('02:00');
  expect(closesAtLocal(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T21:00:00Z'))).toBeNull();
});
```

- [ ] **Крок 2:** `npx vitest run src/api/restaurants/opening-hours.spec.ts` → FAIL.
- [ ] **Крок 3:** `npm i date-fns @date-fns/tz`; реалізувати через `TZDate` з `@date-fns/tz` + `getISODay`, `getHours`, `getMinutes`.
- [ ] **Крок 4:** → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/opening-hours
git add backend/package.json backend/package-lock.json backend/src/api/restaurants/opening-hours.ts backend/src/api/restaurants/opening-hours.spec.ts
git commit -m "feat(restaurants): add timezone-aware opening hours"
```

---

### Задача 4: Публічний каталог і сторінка закладу

Гілка: `features/catalog-api`

**Файли:**
- Create: `backend/src/api/restaurants/restaurants.module.ts`, `catalog.controller.ts`, `catalog.service.ts`, `catalog-cursor.ts`, `catalog-cursor.spec.ts`, `restaurants.types.ts`, `dto/catalog-query.dto.ts`
- Modify: `backend/src/app.module.ts`
- Test: `backend/test/catalog.e2e-spec.ts`

**Інтерфейси:**
- Consumes: `deliveryFee`, `etaRange`, `travelMinutes` (Задача 1); `isOpenAt`, `closesAtLocal`, `HoursRow` (Задача 3).
- Produces:
  - `GET /restaurants` (`@Public`). Query (`CatalogQueryDto`): `lat?`, `lng?` (обидва або жоден; `-90..90`, `-180..180`), `q?` (≤ 100 символів), `cuisine?: Cuisine`, `openNow?: boolean`, `maxEta?: number` (10..120), `sort?: 'distance' | 'rating'` (за замовчуванням `distance`, якщо є точка, інакше `rating`; `distance` без точки → 400), `cursor?`, `limit` (1..50, 20).
  - Коли точка є — лише заклади, що доставляють туди: `ST_DWithin(location, point, "deliveryRadiusM")`. `maxEta` без точки → 400.
  - `q` шукає `ILIKE` за назвою закладу або назвою будь-якої його страви (`EXISTS`).
  - `openNow` — SQL-предикат, що повторює `isOpenAt`: місцевий час `($now::timestamptz AT TIME ZONE r.timezone)`, `$now` передається з Node (`new Date()`), щоб тест міг заморозити час.
  - Відповідь: `CursorPage<CatalogCard>`, де `CatalogCard = { id, slug, name, cuisine, ratingAvg, ratingCount, isOpen: boolean, distanceM: number | null, deliveryFee: number | null, eta: { min, max } | null, isAcceptingOrders }`.
  - `catalog-cursor.ts`: `encodeCatalogCursor(c: CatalogCursor): string`, `decodeCatalogCursor(raw: string, expected: { sort; lat?; lng? }): CatalogCursor`, де `CatalogCursor = { sort: 'distance' | 'rating'; key: number; id: string; lat?: number; lng?: number }`. Сортування й точка всередині курсору мусять збігатися з запитом, інакше `VALIDATION_FAILED` (`details.cursor`).
  - Keyset: `distance` → `ORDER BY "distanceM" ASC, id ASC`, `WHERE ("distanceM", id) > ($key, $id)`, де `distanceM = round(ST_Distance(...))::int` — ціле число, тож порівняння стабільне. `rating` → `ORDER BY "ratingAvg" DESC, id ASC` з відповідною умовою.
  - `GET /restaurants/:slug` (`@Public`), query `lat?`, `lng?`: `RestaurantDetails = CatalogCard & { description, addressText, lat, lng, deliveryRadiusM, closesAt: string | null, openingHours: HoursRow[], categories: { id, name, items: { id, name, description, price, imageUrl, isAvailable, optionGroups: { id, name, isRequired, minSelect, maxSelect, options: { id, name, priceDelta }[] }[] }[] }[] }`, усе відсортоване за `sortOrder`. Страви зі стоп-листа повертаються з `isAvailable: false`. Немає закладу → 404.

- [ ] **Крок 1: Юніт-тест, що падає** — `catalog-cursor.spec.ts`: round-trip; курсор `sort=rating` для запиту `sort=distance` → кидає `AppException` з кодом `VALIDATION_FAILED`; курсор з `lat 50.45` для запиту з `lat 50.50` → кидає; сміття → кидає.
- [ ] **Крок 2: E2E-тести, що падають** — `test/catalog.e2e-spec.ts` (seed перед кожним тестом; час фіксується `vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime`):

```ts
const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };

it('pages by distance without gaps or duplicates', async () => {
  const ids: string[] = []; let prev = -1; let cursor: string | null = null;
  do {
    const res = await http().get('/restaurants').query({ ...KHRESHCHATYK, limit: 3, ...(cursor ? { cursor } : {}) }).expect(200);
    for (const card of res.body.items) { expect(card.distanceM).toBeGreaterThanOrEqual(prev); prev = card.distanceM; ids.push(card.id); }
    cursor = res.body.nextCursor;
  } while (cursor);
  expect(new Set(ids).size).toBe(ids.length);
});
it('hides restaurants whose radius does not reach the address', async () => { /* Оболонь-заклад (2 км) відсутній для Хрещатика */ });
it('rejects a distance cursor reused with another address', async () => { /* 400 VALIDATION_FAILED */ });
it('filters open now using restaurant timezone', async () => {
  vi.setSystemTime(new Date('2026-12-15T23:30:00Z'));
  const res = await http().get('/restaurants').query({ ...KHRESHCHATYK, openNow: true }).expect(200);
  expect(res.body.items.map((r: { slug: string }) => r.slug)).toEqual(['sakura']);
});
it('finds a restaurant by dish name', async () => { /* q=маргарита → napoli-pizza */ });
it('filters by cuisine and maxEta', async () => { /* кожна картка: cuisine збігається, eta.min <= maxEta */ });
it('quotes delivery fee consistent with deliveryFee()', async () => { /* card.deliveryFee === deliveryFee(card.distanceM, ...) */ });
it('returns restaurant with menu, options and stop-listed items', async () => {
  const res = await http().get('/restaurants/napoli-pizza').expect(200);
  const pizzas = res.body.categories[0];
  expect(pizzas.items.find((i: { name: string }) => i.name === 'Трюфельна').isAvailable).toBe(false);
  expect(pizzas.items.find((i: { name: string }) => i.name === 'Маргарита').optionGroups).toHaveLength(2);
});
it('returns 404 for unknown slug', async () => { /* code NOT_FOUND */ });
it('requires both lat and lng', async () => { /* lat без lng → 400 */ });
```

- [ ] **Крок 3:** `npx vitest run src/api/restaurants` і `make test` → FAIL.
- [ ] **Крок 4:** Реалізувати. Запит каталогу — один `$queryRaw` зі складанням умов через `Prisma.sql` / `Prisma.empty` (ніякого `$queryRawUnsafe` із рядками від клієнта). Формула ETA в SQL (`"avgPrepMinutes" + ceil("distanceM" * 1.3 / 25000.0 * 60)`) мусить давати те саме, що `etaRange().min`, — це перевіряє тест з `maxEta`. `isOpen` у картці рахується в Node через `isOpenAt` для вже вибраної сторінки (не більше 50 закладів), години беруться одним `findMany` за `id IN (...)`.
- [ ] **Крок 5:** → PASS. Swagger показує обидва ендпоінти з описом query.
- [ ] **Крок 6: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/catalog-api
git add backend/src/api/restaurants backend/src/app.module.ts backend/test/catalog.e2e-spec.ts
git commit -m "feat(restaurants): add catalog search with distance cursor and details"
```

---

### Задача 5: Кабінет закладу — профіль, години, меню, стоп-лист

Гілка: `features/menu-management`

**Файли:**
- Create: `backend/src/api/restaurants/restaurant-owner.controller.ts`, `restaurant-owner.service.ts`, `dto/update-restaurant.dto.ts`, `dto/replace-hours.dto.ts`
- Create: `backend/src/api/menu/menu.module.ts`, `menu.controller.ts`, `menu.service.ts`, `dto/category.dto.ts`, `dto/menu-item.dto.ts`, `dto/option-group.dto.ts`, `dto/reorder.dto.ts`
- Modify: `backend/src/app.module.ts`
- Test: `backend/test/menu-management.e2e-spec.ts`

**Інтерфейси:**
- Consumes: моделі Задачі 2; `@Roles('RESTAURANT')`, `@CurrentUser()` з етапу 1.
- Produces (усі під `@Roles('RESTAURANT')`; заклад визначається як `Restaurant where ownerId = user.id`, ніколи не з тіла чи URL):
  - `GET /restaurants/me` → `RestaurantDetails` (Задача 4).
  - `PATCH /restaurants/me` — `name?`, `description?`, `isAcceptingOrders?`, `avgPrepMinutes?` (5..120), `deliveryRadiusM?` (500..20000), `deliveryBaseFee?`, `deliveryPerKmFee?` (0..100000).
  - `PUT /restaurants/me/hours` — `{ hours: HoursRow[] }` замінює всі рядки в одній транзакції; валідація як у CHECK-обмеженні, плюс інтервали одного дня не перетинаються.
  - `POST/PATCH/DELETE /menu/categories[/:id]`, `PUT /menu/categories/order { ids: string[] }`.
  - `POST/PATCH/DELETE /menu/items[/:id]` (`categoryId`, `name`, `description?`, `price` 1..10 000 000, `imageUrl?`), `PATCH /menu/items/:id/availability { isAvailable }`, `PUT /menu/categories/:id/items/order { ids }`.
  - `PUT /menu/items/:id/option-groups { groups: { name, isRequired, minSelect, maxSelect, options: { name, priceDelta }[] }[] }` — замінює всі групи страви в транзакції.
  - Reorder: `ids` мусить бути рівно тією самою множиною, що в БД (ні більше, ні менше, без дублів), інакше `400 VALIDATION_FAILED`; `sortOrder` = індекс у масиві.
  - Ресурс чужого закладу → `404 NOT_FOUND`.

- [ ] **Крок 1: Тести, що падають:**
  - `napoli` вимикає «Маргариту» → `GET /restaurants/napoli-pizza` показує `isAvailable: false`.
  - `sakura` намагається `PATCH /menu/items/<id Маргарити>` → 404, страва не змінилась.
  - `olena` (CLIENT) на `GET /restaurants/me` → 403.
  - Reorder з пропущеним id → 400; з правильним набором → новий порядок у публічному меню.
  - Група з `isRequired: true, minSelect: 0` → 400; `maxSelect < minSelect` → 400.
  - `PUT /restaurants/me/hours` з перетином інтервалів одного дня → 400.
- [ ] **Крок 2:** `make test` → FAIL.
- [ ] **Крок 3:** Реалізувати. Кожен запис іде через `where: { id, restaurantId }` (або через категорію закладу), тож чужий id просто не знаходиться.
- [ ] **Крок 4:** → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/menu-management
git add backend/src/api/restaurants backend/src/api/menu backend/src/app.module.ts backend/test/menu-management.e2e-spec.ts
git commit -m "feat(menu): add owner menu, hours and stop-list management"
```

---

### Задача 6: Промокоди — схема, правила, seed

Гілка: `features/promo-codes`

**Файли:**
- Modify: `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`
- Create: `backend/prisma/migrations/<ts>_promo_codes/`
- Create: `backend/src/api/promo-codes/promo-codes.module.ts`, `promo-rules.ts`, `promo-rules.spec.ts`
- Modify: `backend/src/common/errors/error-codes.ts`

**Інтерфейси:**
- Produces (Prisma):
  - `enum PromoType { PERCENT FIXED }`
  - `model PromoCode { id String @id @default(uuid()); code String @unique; type PromoType; value Int; minOrderAmount Int @default(0); validFrom DateTime; validTo DateTime; usageLimit Int; usedCount Int @default(0); restaurantId String?; createdAt DateTime @default(now()) }` + CHECK `"usedCount" >= 0 AND "usedCount" <= "usageLimit"` і `("type" <> 'PERCENT' OR "value" BETWEEN 1 AND 100)` (ручна правка міграції). `value` для PERCENT — відсотки, для FIXED — копійки.
  - `model PromoRedemption { id String @id @default(uuid()); promoCodeId String; userId String; orderId String @unique; createdAt DateTime @default(now()); @@unique([promoCodeId, userId]) }` (FK на `Order` додає Задача 9).
- Produces (TS):
  - `type PromoError = 'PROMO_NOT_FOUND' | 'PROMO_NOT_ACTIVE' | 'PROMO_MIN_ORDER' | 'PROMO_WRONG_RESTAURANT' | 'PROMO_ALREADY_USED' | 'PROMO_LIMIT_REACHED'`
  - `evaluatePromo(promo: PromoRule, ctx: { subtotal: number; restaurantId: string; now: Date }): { ok: true; discount: number } | { ok: false; error: PromoError }` — перевіряє термін `[validFrom, validTo)`, мінімальну суму, заклад, `usedCount < usageLimit` (лише як підказку для квоти; гарантію дає Задача 9). `PromoRule` — `Pick<PromoCode, 'type' | 'value' | 'minOrderAmount' | 'validFrom' | 'validTo' | 'usageLimit' | 'usedCount' | 'restaurantId'>`.
  - `normalizePromoCode(input: string): string`
  - `ErrorCode` розширюється: `PROMO_*` вище, а також `OUT_OF_DELIVERY_ZONE`, `RESTAURANT_CLOSED`, `RESTAURANT_NOT_ACCEPTING`, `ITEM_UNAVAILABLE`, `INVALID_OPTIONS`, `IDEMPOTENCY_KEY_REQUIRED`.
- Seed (upsert за `code`): `PIZZA10` — 10 %, лише Napoli, мін. 20000, ліміт 100; `WELCOME50` — FIXED 5000, усі заклади, мін. 30000, ліміт 1000; `EXPIRED` — термін минув; усі `validTo` відносно дати запуску seed + 1 рік.

- [ ] **Крок 1: Тести, що падають** — `promo-rules.spec.ts`: 10 % від 42000 → 4200; 10 % від 18950 → 1895 (floor); FIXED 5000 при subtotal 3000 — дорівнює 3000 (не більше subtotal); FIXED при subtotal нижче `minOrderAmount` → `PROMO_MIN_ORDER`; `now === validTo` → `PROMO_NOT_ACTIVE`; чужий заклад → `PROMO_WRONG_RESTAURANT`; `usedCount === usageLimit` → `PROMO_LIMIT_REACHED`; `normalizePromoCode(' pizza10 ')` → `'PIZZA10'`.
- [ ] **Крок 2:** → FAIL.
- [ ] **Крок 3:** Схема, міграція з CHECK, функції, seed.
- [ ] **Крок 4:** `npx vitest run src/api/promo-codes` і `make test` → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/promo-codes
git add backend/prisma backend/src/api/promo-codes backend/src/common/errors/error-codes.ts
git commit -m "feat(promo): add promo code schema, rules and seed"
```

---

### Задача 7: Розрахунок ціни й `POST /orders/quote`

Гілка: `features/order-quote`

**Файли:**
- Create: `backend/src/api/orders/orders.module.ts`, `orders.controller.ts`, `pricing.service.ts`, `pricing.ts`, `pricing.spec.ts`, `orders.types.ts`, `dto/quote.dto.ts`
- Modify: `backend/src/app.module.ts`
- Test: `backend/test/quote.e2e-spec.ts`

**Інтерфейси:**
- Consumes: `deliveryFee`, `travelMinutes` (Задача 1); `isOpenAt` (Задача 3); `evaluatePromo`, `normalizePromoCode` (Задача 6).
- Produces:
  - `QuoteDto`: `restaurantId` (uuid), `location: { lat, lng }`, `items: { menuItemId: uuid; quantity: 1..50; optionIds: uuid[] (≤ 20) }[]` (1..50 рядків), `promoCode?` (≤ 32). Поля ціни в DTO немає; `forbidNonWhitelisted` відхилить `price`/`total` від клієнта з 400.
  - `pricing.ts` (чисті):
    - `priceLines(items: CartLineInput[], menu: Map<string, PricedItem>): PricedLine[]` — кидає `ITEM_UNAVAILABLE` (`details.menuItemIds`), якщо страви немає в закладі або вона в стоп-листі; `INVALID_OPTIONS` (`details: { menuItemId, groupId?, reason }`), якщо опція не цієї страви, повторюється, група порушує `minSelect/maxSelect`.
    - `PricedLine = { menuItemId; name; unitPrice; quantity; options: { id; name; priceDelta }[]; lineTotal }`, де `unitPrice = price + Σ priceDelta`, `lineTotal = unitPrice × quantity`.
  - `PricingService.quote(userId: string, dto: QuoteDto, tx?: Prisma.TransactionClient): Promise<Quote>`:
    - заклад не знайдено → 404; `isAcceptingOrders = false` → `422 RESTAURANT_NOT_ACCEPTING`; `isOpenAt = false` → `422 RESTAURANT_CLOSED`;
    - відстань — `round(ST_Distance(location, point))::int` у Postgres; більше за радіус → `422 OUT_OF_DELIVERY_ZONE` (`details: { distanceM, radiusM }`);
    - промокод: `evaluatePromo` + перевірка, що цей користувач ще не має redemption.
  - `Quote = { restaurantId; lines: PricedLine[]; subtotal; distanceM; deliveryFee; discount; total; etaMinutes; promo: { code: string; applied: true; discount: number } | { code: string; applied: false; error: PromoError } | null }`.
  - `POST /orders/quote` — `@Roles('CLIENT')`, 200 `Quote`. Помилка промокоду в квоті не кидає виняток, а приходить у `promo.error` (екрану оформлення так зручніше).

- [ ] **Крок 1: Юніт-тести, що падають** — `pricing.spec.ts` на фікстурі «Маргарита»: 30 см + сир × 2 → `unitPrice 21900`, `lineTotal 43800`; без обов'язкового розміру → `INVALID_OPTIONS`; два розміри → `INVALID_OPTIONS`; 4 додатки при `maxSelect 3` → `INVALID_OPTIONS`; опція «Бекон» двічі → `INVALID_OPTIONS`; опція іншої страви → `INVALID_OPTIONS`; страва в стоп-листі → `ITEM_UNAVAILABLE` з її id.
- [ ] **Крок 2: E2E-тести, що падають** — `test/quote.e2e-spec.ts`:
  - Маргарита 30 см × 2 + Cola з Хрещатика, `PIZZA10` → `subtotal 42000`, `discount 4200`, `total = subtotal + deliveryFee − discount`, `deliveryFee === deliveryFee(distanceM, 2900, 800)`.
  - Точка за радіусом → 422 `OUT_OF_DELIVERY_ZONE`.
  - Тіло з `total: 1` → 400 `VALIDATION_FAILED`.
  - «Трюфельна» → 422 `ITEM_UNAVAILABLE`, `details.menuItemIds` містить її id.
  - `PIZZA10` для Sakura → 200, `promo: { applied: false, error: 'PROMO_WRONG_RESTAURANT' }`, `discount 0`.
  - Заклад зачинено (час заморожено вночі) → 422 `RESTAURANT_CLOSED`.
  - Курʼєр (COURIER) → 403.
- [ ] **Крок 3:** → FAIL.
- [ ] **Крок 4:** Реалізувати. Дані меню — один `findMany` страв закладу за `id IN (...) AND restaurantId = :id` з групами й опціями.
- [ ] **Крок 5:** → PASS.
- [ ] **Крок 6: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/order-quote
git add backend/src/api/orders backend/src/app.module.ts backend/test/quote.e2e-spec.ts
git commit -m "feat(orders): add server-side pricing and quote endpoint"
```

---

### Задача 8: Створення замовлення з ідемпотентністю й промокодом

Гілка: `features/order-create`

**Файли:**
- Modify: `backend/prisma/schema.prisma`, `backend/src/api/orders/orders.controller.ts`, `backend/src/api/orders/orders.module.ts`
- Create: `backend/prisma/migrations/<ts>_orders/`, `backend/src/api/orders/orders.service.ts`, `backend/src/api/orders/dto/create-order.dto.ts`, `backend/src/api/promo-codes/promo-codes.service.ts`
- Test: `backend/test/orders.e2e-spec.ts`, `backend/test/utils/auth-as.ts`

**Інтерфейси:**
- Consumes: `PricingService.quote(userId, dto, tx)` (Задача 7); моделі Задачі 6.
- Produces (Prisma):
  - `enum OrderStatus { CREATED PAID ACCEPTED PREPARING READY PICKED_UP DELIVERED CANCELLED REJECTED }` — повний список одразу, переходи додає етап 3.
  - `model Order { id String @id @default(uuid()); number Int @unique @default(autoincrement()); clientId String; restaurantId String; status OrderStatus @default(CREATED); addressText String; addressApartment String?; addressComment String?; lat Float; lng Float; distanceM Int; subtotal Int; deliveryFee Int; discount Int; total Int; promoCodeId String?; idempotencyKey String; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; items OrderItem[]; history OrderStatusHistory[]; @@unique([clientId, idempotencyKey]) @@index([clientId, createdAt, id]) @@index([restaurantId, status]) }`
  - `model OrderItem { id String @id @default(uuid()); orderId String; menuItemId String?; name String; unitPrice Int; quantity Int; options Json; lineTotal Int }` (`menuItemId` → `MenuItem` з `onDelete: SetNull`, знімок не залежить від меню).
  - `model OrderStatusHistory { id BigInt @id @default(autoincrement()); orderId String; from OrderStatus?; to OrderStatus; actorId String?; actorRole Role?; reason String?; createdAt DateTime @default(now()) }` — `BigInt` автоінкремент, бо id потім стане курсором пропущених подій.
  - FK `PromoRedemption.orderId → Order.id` (`onDelete: Cascade`).
- Produces (API):
  - `POST /orders` — `@Roles('CLIENT')`, заголовок `Idempotency-Key` (UUID; немає чи не UUID → `400 IDEMPOTENCY_KEY_REQUIRED`). Тіло `CreateOrderDto = QuoteDto & { addressText (1..200); addressApartment? (≤ 20); addressComment? (≤ 300) }`. 201 → `OrderView`; повтор з тим самим ключем → 200 з тим самим замовленням (тіло другого запиту ігнорується).
  - `OrderView = { id, number, status, restaurantId, addressText, addressApartment, addressComment, lat, lng, distanceM, subtotal, deliveryFee, discount, total, items: { name, unitPrice, quantity, options, lineTotal }[], createdAt }`.
  - `GET /orders/:id` → `OrderView`. Бачить клієнт-власник, власник закладу замовлення, ADMIN; решта → 404.
  - `PromoCodesService.redeem(tx: Prisma.TransactionClient, args: { code: string; userId: string; orderId: string }): Promise<void>`:
    1. `INSERT PromoRedemption` — `P2002` → `409 PROMO_ALREADY_USED`;
    2. `UPDATE "PromoCode" SET "usedCount" = "usedCount" + 1 WHERE id = $id AND "usedCount" < "usageLimit"` через `$executeRaw`; 0 рядків → `409 PROMO_LIMIT_REACHED`.
  - `OrdersService.create(user: AuthUser, key: string, dto: CreateOrderDto): Promise<{ order: OrderView; created: boolean }>` — одна `$transaction`: `quote(..., tx)` (якщо промокод у квоті не застосовано → кинути його `error` як 422/409) → `order.create` з `items` → `orderStatusHistory.create({ from: null, to: CREATED, actorId, actorRole: CLIENT })` → `redeem`. Будь-який `P2002` під час транзакції: спершу шукаємо замовлення за `(clientId, key)`; знайдено → повертаємо його з `created: false`, інакше — `PROMO_ALREADY_USED`.
  - `test/utils/auth-as.ts`: `createClientTokens(app, prisma, n): Promise<string[]>` — створює `n` CLIENT-користувачів через Prisma й підписує access token через `JwtService` з контейнера (обхід strict throttle на `/auth/login`).

- [ ] **Крок 1: Тести, що падають** — `test/orders.e2e-spec.ts`:
  - Створення → 201, `status 'CREATED'`, `total` збігається з квотою, `OrderItem.options` містить назви й `priceDelta`, в історії один рядок `from: null, to: CREATED`.
  - Після створення Napoli змінює ціну «Маргарити» → `GET /orders/:id` показує стару `unitPrice` (знімок).
  - Той самий ключ ще раз → 200, той самий `id`, у БД одне замовлення.
  - Два паралельні запити з одним ключем (`Promise.all`) → один 201, один 200, однаковий `id`, `PIZZA10.usedCount === 1`.
  - Без заголовка → 400 `IDEMPOTENCY_KEY_REQUIRED`.
  - Той самий клієнт, `PIZZA10` удруге з іншим ключем → 409 `PROMO_ALREADY_USED`, друге замовлення не створене.
  - Інший клієнт на `GET /orders/:id` → 404; `sakura` → 404; `napoli` → 200; `admin` → 200.
- [ ] **Крок 2:** `make test` → FAIL.
- [ ] **Крок 3:** Схема → міграція → реалізація.
- [ ] **Крок 4:** → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/order-create
git add backend/prisma backend/src/api/orders backend/src/api/promo-codes backend/test/orders.e2e-spec.ts backend/test/utils/auth-as.ts
git commit -m "feat(orders): create orders idempotently with price snapshot and promo redemption"
```

---

### Задача 9: Конкурентний тест ліміту промокоду

Гілка: `features/promo-concurrency-test`

**Файли:**
- Create: `backend/test/promo-concurrency.e2e-spec.ts`

**Інтерфейси:**
- Consumes: `POST /orders` (Задача 8), `createClientTokens` (Задача 8).

- [ ] **Крок 1: Тест** (обов'язковий за ТЗ):

```ts
it('never exceeds usage limit under parallel orders', async () => {
  await ctx.prisma.promoCode.create({ data: { code: 'RACE3', type: 'FIXED', value: 1000, usageLimit: 3, validFrom: past, validTo: future } });
  const tokens = await createClientTokens(ctx.app, ctx.prisma, 10);
  const results = await Promise.all(tokens.map((t) =>
    http().post('/orders').set('Authorization', `Bearer ${t}`).set('Idempotency-Key', randomUUID())
      .send({ ...margheritaOrder, promoCode: 'race3' })));
  expect(results.filter((r) => r.status === 201)).toHaveLength(3);
  expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'PROMO_LIMIT_REACHED')).toBe(true);
  const promo = await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'RACE3' } });
  expect(promo.usedCount).toBe(3);
  expect(await ctx.prisma.promoRedemption.count({ where: { promoCodeId: promo.id } })).toBe(3);
  expect(await ctx.prisma.order.count({ where: { promoCodeId: promo.id } })).toBe(3);
});

it('lets one user redeem once even with parallel different keys', async () => {
  /* 5 паралельних запитів одного клієнта з різними ключами → рівно один 201, решта 409 PROMO_ALREADY_USED */
});
```

- [ ] **Крок 2:** `make test` → PASS одразу (код уже є з Задачі 8). Щоб переконатись, що тест справді ловить гонку: тимчасово замінити умовний `UPDATE` на «прочитав `usedCount` → перевірив → записав `+1`», запустити → тест має впасти (більше 3 успіхів); повернути код. Цю перевірку не комітити.
- [ ] **Крок 3:** Прогнати тест 5 разів поспіль (`npx vitest run --config vitest.config.e2e.ts test/promo-concurrency.e2e-spec.ts` у циклі) → стабільно PASS.
- [ ] **Крок 4: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/promo-concurrency-test
git add backend/test/promo-concurrency.e2e-spec.ts
git commit -m "test(promo): verify usage limit under concurrent orders"
```

---

### Задача 10: Фото страв

Гілка: `features/menu-photos`

**Файли:**
- Create: `backend/src/api/uploads/uploads.module.ts`, `uploads.controller.ts`, `uploads.service.ts`
- Modify: `backend/src/app.module.ts` (`ServeStaticModule` для `UPLOADS_DIR` на `/uploads`), `backend/src/config/env.validation.ts`, `backend/.env.example` (`UPLOADS_DIR=/app/uploads`), `docker/compose.yml` (volume `uploads` → `/app/uploads`), `backend/src/common/errors/error-codes.ts` (`INVALID_FILE`, `FILE_TOO_LARGE`), `backend/src/api/menu/dto/menu-item.dto.ts` (`imageUrl` лише виду `/uploads/<uuid>.webp`)
- Test: `backend/test/uploads.e2e-spec.ts`, `backend/test/fixtures/` (маленькі `pixel.png`, `fake.png` — текст з розширенням .png)

**Інтерфейси:**
- Produces: `POST /uploads/menu-images` — `@Roles('RESTAURANT')`, multipart поле `file`, multer `memoryStorage`, ліміт 5 МБ → `413 FILE_TOO_LARGE`; `file-type` за magic bytes, лише `image/jpeg | image/png | image/webp` → інакше `422 INVALID_FILE`; `sharp` → ширина ≤ 800, WebP, без метаданих → `<UPLOADS_DIR>/<uuid>.webp`. Відповідь `{ url: '/uploads/<uuid>.webp' }`, яку власник передає в `imageUrl` страви (Задача 5). `imageUrl` у DTO страви приймає лише шлях виду `/uploads/<uuid>.webp`.

- [ ] **Крок 1: Тести, що падають:** справжній PNG → 201, файл існує, `GET url` → 200 з `content-type: image/webp`; `fake.png` → 422 `INVALID_FILE`; 6 МБ → 413; CLIENT → 403; `PATCH /menu/items/:id` з `imageUrl: 'https://evil.example/x.png'` → 400.
- [ ] **Крок 2:** → FAIL.
- [ ] **Крок 3:** `npm i multer file-type sharp @nestjs/serve-static` + `-D @types/multer`; реалізувати. У тестах `UPLOADS_DIR` — тимчасова тека (`.env.test`).
- [ ] **Крок 4:** → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/menu-photos
git add backend/src/api/uploads backend/src/app.module.ts backend/src/config/env.validation.ts backend/.env.example backend/src/common/errors/error-codes.ts backend/src/api/menu/dto/menu-item.dto.ts docker/compose.yml backend/test/uploads.e2e-spec.ts backend/test/fixtures backend/package.json backend/package-lock.json
git commit -m "feat(uploads): add validated menu photo uploads"
```

---

### Задача 11: Геокодинг через бекенд (Photon)

Гілка: `features/geo-proxy`

**Файли:**
- Create: `backend/src/api/geo/geo.module.ts`, `geo.controller.ts`, `geo.service.ts`, `dto/geo-search.dto.ts`, `dto/geo-reverse.dto.ts`, `geo.service.spec.ts`
- Modify: `backend/src/app.module.ts`, `backend/src/config/env.validation.ts`, `backend/.env.example` (`PHOTON_URL=https://photon.komoot.io`), `backend/src/common/errors/error-codes.ts` (`GEOCODER_UNAVAILABLE`)

**Інтерфейси:**
- Produces: `GET /geo/search?q=&lat?=&lng?=` (q 3..100, `@Public`, ліміт 30/хв на IP) і `GET /geo/reverse?lat=&lng=` → `{ items: { label: string; lat: number; lng: number }[] }` (до 5). Кеш у Redis на 24 год за ключем `geo:search:<q lower>:<lat,lng до 2 знаків>` / `geo:reverse:<lat,lng до 5 знаків>`. Photon недоступний або відповів не 200 за 3 с → `503 GEOCODER_UNAVAILABLE` (фронт тоді пропонує вибрати точку на карті). Запит до Photon обмежений bbox України.

- [ ] **Крок 1: Тести, що падають** — `geo.service.spec.ts` з підміненим `fetch`: перетворення GeoJSON Photon у `{ label, lat, lng }` (label = `name, street housenumber, city` без порожніх частин); другий однаковий запит не викликає `fetch` (кеш); тайм-аут → `GEOCODER_UNAVAILABLE`.
- [ ] **Крок 2:** → FAIL.
- [ ] **Крок 3:** Реалізувати на вбудованому `fetch` з `AbortSignal.timeout(3000)`.
- [ ] **Крок 4:** → PASS. Ручна перевірка: `curl 'localhost:4000/geo/search?q=Хрещатик 22'` повертає точку біля `50.447, 30.522`.
- [ ] **Крок 5: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/geo-proxy
git add backend/src/api/geo backend/src/app.module.ts backend/src/config/env.validation.ts backend/.env.example backend/src/common/errors/error-codes.ts
git commit -m "feat(geo): add cached photon geocoding proxy"
```

---

### Задача 12: README і звіт ментору

Гілка: `features/stage-2-docs`

**Файли:**
- Modify: `README.md`, `docs/specs/2026-12-15-quickbite-design.md` (розділ 13 — відхилення з цього плану, які Mark погодив)

- [ ] **Крок 1:** README: розділ «Каталог і ціна» — чому PostGIS з generated-колонкою, чому keyset-курсор за `(distanceM, id)` і чому він прив'язаний до точки, як рахується ціна й доставка (формули), чому ліміт промокоду тримається умовним `UPDATE`, а не перевіркою в коді, і як це доведено тестом. Компроміс: сортування за рейтингом може зсунутись, якщо рейтинг зміниться посеред гортання.
- [ ] **Крок 2: Перевірка.** `make test` — усі юніт- і e2e-тести зелені; `make up && make seed` → `curl 'localhost:4000/restaurants?lat=50.4474&lng=30.5223'` повертає заклади за відстанню.
- [ ] **Крок 3:** Повідомлення ментору: що готово (список ендпоінтів), що відкладено (доставка на час, валюта, збережені адреси), що блокує (Stripe-акаунт з UAH — потрібен до етапу 3).
- [ ] **Крок 4: Коміт.**

```bash
git checkout main && git pull && git checkout -b features/stage-2-docs
git add README.md docs/specs/2026-12-15-quickbite-design.md
git commit -m "docs: describe catalog, pricing and promo decisions"
```
