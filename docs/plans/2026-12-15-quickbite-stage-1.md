# QuickBite — Етап 1: інфраструктура, автентифікація, ролі, i18n

> **Для виконавця:** задачі йдуть по черзі, кожна закінчується робочим результатом і комітом. Кроки позначені чекбоксами (`- [ ]`).

**Мета:** `make up` піднімає Postgres (PostGIS), Redis, бекенд і фронтенд; користувач реєструється як клієнт або входить під будь-якою з чотирьох ролей і потрапляє на свою домашню сторінку двома мовами.

**Архітектура:** окремі `backend/` (NestJS + Prisma 7) і `frontend/` (Next.js 16, FSD), оркестрація в `docker/compose.yml`, команди в кореневому `Makefile`. Access token живе в пам'яті фронту, refresh token — у httpOnly cookie з ротацією. Помилки бекенду — коди, фронт їх перекладає.

**Стек етапу:** NestJS, Prisma 7 (`@prisma/adapter-pg`), PostgreSQL + PostGIS, Redis (ioredis), passport-jwt, argon2, class-validator, `@nestjs/throttler`, `nestjs-pino`, `@nestjs/terminus`, `@nestjs/swagger`, Jest + supertest; Next.js 16, next-intl, axios, TanStack Query, Zustand, react-hook-form + Zod, shadcn/ui, Tailwind, next-themes, Playwright.

**Спека:** `docs/specs/2026-12-15-quickbite-design.md`

## Глобальні обмеження

- Без коментарів у коді.
- Типи — максимально близько до використання; окремий файл `<модуль>.types.ts` лише поруч з тими, хто його використовує; папок `types/` немає.
- Zod-схеми — у файлі, де використовуються.
- Папки компонентів — `components`; `src/components/ui` лише для shadcn; у `entities` компонентів немає; хуки сторінки — у `screens/<сторінка>/hooks`.
- Коміти — Conventional Commits англійською, коротко.
- Порти: frontend `3000`, backend `4000`, Postgres `5432`, Redis `6379`.
- Node — образ `node:24-alpine`.
- `locales: ['uk', 'en']`, `defaultLocale: 'uk'`, `localePrefix: 'as-needed'`; у Next.js 16 middleware-файл називається `proxy.ts`.
- Реєстрація створює лише роль CLIENT; RESTAURANT, COURIER, ADMIN — лише через seed (і пізніше адмінку).
- Формат помилки бекенду: `{ code: string, message: string, requestId: string, details?: unknown }`.
- Секрети лише в `.env`; у репозиторії — `.env.example` із заглушками.

## Фокус рев'ю

1. **Два одночасні refresh** (дві вкладки після сну ноутбука): користувача не має викинути з акаунта. Один запит отримує нову пару, другий — 401, після чого фронт повторює refresh уже з новою cookie. Тест — Задача 4.
2. **Email з великими літерами чи пробілами** (`" Olena@Mail.com "`): вхід має працювати як для `olena@mail.com`. Тест — Задача 4.
3. **Спроба зареєструватися з `role: "ADMIN"` у тілі:** запит відхиляється з `VALIDATION_FAILED`, роль не створюється. Тест — Задача 4.
4. **Refresh після logout:** старий refresh token більше не працює. Тест — Задача 4.
5. **Користувач вибрав EN і повернувся на `/`:** його перенаправляє на `/en`. Тест — Задача 9.

---

### Задача 1: Каркас репозиторію та інфраструктура

**Файли:**
- Create: `Makefile`, `.gitignore`, `README.md`, `docker/compose.yml`, `docker/compose.test.yml`, `docker/postgres/init.sql`, `docs/specs/2026-12-15-quickbite-design.md`, `docs/plans/2026-12-15-quickbite-stage-1.md`

**Інтерфейси:**
- Produces: сервіси `postgres` (образ `postgis/postgis:17-3.5`, volume `pgdata`, healthcheck `pg_isready`), `redis` (образ `redis:7-alpine`, healthcheck `redis-cli ping`); volumes `pgdata`, `uploads`; цілі Makefile `up`, `down`, `logs`, `seed`, `test`, `e2e`, `stripe-secret` (останні три поки заглушки, заповнюються в задачах 2 і 9).

- [ ] **Крок 1:** `git init`, `.gitignore` (`node_modules`, `.env`, `dist`, `.next`, `coverage`, `playwright-report`, `test-results`).
- [ ] **Крок 2:** `docker/postgres/init.sql` з `CREATE EXTENSION IF NOT EXISTS postgis;` монтується в `/docker-entrypoint-initdb.d/`.
- [ ] **Крок 3:** `docker/compose.yml` з `postgres` і `redis` (healthchecks, volumes). `docker/compose.test.yml` — окремі `postgres-test` (БД `quickbite_test`, без volume) і `redis-test`.
- [ ] **Крок 4:** `Makefile`, де `COMPOSE = docker compose -f docker/compose.yml`, `up: $(COMPOSE) up --build`.
- [ ] **Крок 5: Перевірка.** `make up` → у `docker ps` обидва сервіси `healthy`; `docker compose -f docker/compose.yml exec postgres psql -U quickbite -c "SELECT postgis_version();"` повертає версію.
- [ ] **Крок 6: Коміт.**

```bash
git add .
git commit -m "chore: add docker infrastructure and design docs"
```

---

### Задача 2: Каркас бекенду

**Файли:**
- Create: `backend/` (Nest CLI), `backend/Dockerfile`, `backend/.env.example`, `backend/prisma.config.ts`, `backend/prisma/schema.prisma`
- Create: `src/main.ts`, `src/app.module.ts`, `src/app.setup.ts`
- Create: `src/config/env.validation.ts`
- Create: `src/infra/prisma/prisma.module.ts`, `src/infra/prisma/prisma.service.ts`
- Create: `src/infra/redis/redis.module.ts`, `src/infra/redis/redis.service.ts`
- Create: `src/common/errors/error-codes.ts`, `src/common/errors/app.exception.ts`, `src/common/errors/all-exceptions.filter.ts`
- Create: `src/api/health/health.module.ts`, `src/api/health/health.controller.ts`
- Create: `test/utils/create-test-app.ts`, `test/utils/reset-db.ts`, `test/jest-e2e.json`, `test/health.e2e-spec.ts`
- Modify: `docker/compose.yml` (сервіс `backend`), `Makefile` (`test`)

**Інтерфейси:**
- Produces:
  - `configureApp(app: INestApplication): void` у `app.setup.ts` — глобальний `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`, `AllExceptionsFilter`, `cookie-parser`, Swagger на `/docs`, CORS для `FRONTEND_URL` з `credentials: true`. Викликається і в `main.ts`, і в тестах.
  - `PrismaService extends PrismaClient` (адаптер `PrismaPg`, `DATABASE_URL`).
  - `RedisService` з полем `client: Redis`.
  - `type ErrorCode = 'VALIDATION_FAILED' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'EMAIL_TAKEN' | 'INVALID_CREDENTIALS' | 'INVALID_REFRESH_TOKEN' | 'RATE_LIMITED' | 'INTERNAL'`.
  - `class AppException extends HttpException` — `constructor(code: ErrorCode, status: HttpStatus, details?: unknown)`.
  - `createTestApp(): Promise<{ app: INestApplication; prisma: PrismaService }>`; `resetDb(prisma: PrismaService): Promise<void>` (TRUNCATE усіх таблиць крім `_prisma_migrations` з `CASCADE`).
  - `GET /health` → `200 { status: 'ok', info: { database, redis } }`.
- Env: `DATABASE_URL`, `REDIS_URL`, `PORT=4000`, `FRONTEND_URL=http://localhost:3000`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL=15m`, `REFRESH_TTL_DAYS=30`, `SEED_PASSWORD`. Відсутня змінна → бекенд не стартує.

- [ ] **Крок 1: Тест, що падає** — `test/health.e2e-spec.ts`:

```ts
describe('health', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.app.close(); });

  it('reports database and redis up', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/health').expect(200);
    expect(res.body.info.database.status).toBe('up');
    expect(res.body.info.redis.status).toBe('up');
  });

  it('returns unified error shape with request id', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/nope')
      .set('x-request-id', 'test-req-1')
      .expect(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND', requestId: 'test-req-1' });
    expect(res.headers['x-request-id']).toBe('test-req-1');
  });
});
```

- [ ] **Крок 2:** `make test` → FAIL (модулів ще немає).
- [ ] **Крок 3:** Реалізувати файли з переліку. `nestjs-pino`: `genReqId` бере `x-request-id` або `randomUUID()`, `customProps` додає `requestId`, відповідь отримує заголовок `x-request-id`. Фільтр перетворює помилки `ValidationPipe` у `VALIDATION_FAILED` з `details` (поле → повідомлення), стандартні `HttpException` — у відповідний код за статусом, решту — у `INTERNAL` (500) із записом у лог. Health — `@nestjs/terminus`, Redis-індикатор через `client.ping()`.
- [ ] **Крок 4:** `make test` → PASS.
- [ ] **Крок 5:** `make up` → `http://localhost:4000/docs` відкриває Swagger.
- [ ] **Крок 6: Коміт.**

```bash
git commit -m "feat(backend): scaffold nest app with health, logging and error filter"
```

---

### Задача 3: Користувачі в схемі та seed

**Файли:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*` (через `prisma migrate dev --name init_users`), `prisma/seed.ts`
- Modify: `prisma.config.ts` (команда seed), `Makefile` (`seed`)
- Test: `test/seed.e2e-spec.ts`

**Інтерфейси:**
- Produces (Prisma):
  - `enum Role { CLIENT RESTAURANT COURIER ADMIN }`
  - `model User { id String @id @default(uuid()); email String @unique; passwordHash String; name String; phone String?; role Role @default(CLIENT); locale String @default("uk"); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; refreshTokens RefreshToken[] }`, індекс `@@index([createdAt, id])`
  - `model RefreshToken { id String @id @default(uuid()); userId String; tokenHash String @unique; expiresAt DateTime; createdAt DateTime @default(now()); user User @relation(fields: [userId], references: [id], onDelete: Cascade) }`
- Seed (усім пароль із `SEED_PASSWORD`, хеш argon2; upsert за email, тому повторний запуск безпечний):
  - `admin@quickbite.test` — ADMIN
  - `olena@quickbite.test` — CLIENT, «Олена»
  - `napoli@`, `greenbowl@`, `burgerlab@`, `sakura@`, `sweetcorner@`, `phohanoi@`, `trattoria@`, `tacoloco@quickbite.test` — RESTAURANT
  - `maksym@`, `ihor@`, `andrii@`, `oksana@`, `taras@quickbite.test` — COURIER

- [ ] **Крок 1: Тест, що падає** — `test/seed.e2e-spec.ts`: після `resetDb` і виклику `seed(prisma)` у БД 1 ADMIN, 1 CLIENT, 8 RESTAURANT, 5 COURIER; другий виклик `seed(prisma)` не змінює кількість.
- [ ] **Крок 2:** Запустити → FAIL.
- [ ] **Крок 3:** Схема, міграція, `export async function seed(prisma: PrismaClient): Promise<void>` у `prisma/seed.ts` (і запуск при прямому виклику файлу).
- [ ] **Крок 4:** Тест → PASS; `make seed` на робочій БД проходить.
- [ ] **Крок 5: Коміт.**

```bash
git commit -m "feat(backend): add users schema and seed accounts"
```

---

### Задача 4: Автентифікація

**Файли:**
- Create: `src/api/auth/auth.module.ts`, `auth.controller.ts`, `auth.service.ts`, `tokens.service.ts`, `jwt.strategy.ts`, `auth.types.ts`, `dto/register.dto.ts`, `dto/login.dto.ts`
- Create: `src/common/decorators/public.decorator.ts`, `src/common/decorators/current-user.decorator.ts`
- Modify: `src/app.module.ts` (`ThrottlerModule` зі сховищем у Redis)
- Test: `test/auth.e2e-spec.ts`

**Інтерфейси:**
- Consumes: `PrismaService`, `RedisService`, `AppException`, `configureApp`.
- Produces:
  - `type AuthUser = { id: string; role: Role }` (`auth.types.ts`) — те, що кладе `JwtStrategy` у `req.user`.
  - `type PublicUser = { id: string; email: string; name: string; role: Role; locale: string }`.
  - `type AuthResponse = { accessToken: string; user: PublicUser }`.
  - `@Public()`, `@CurrentUser(): AuthUser`.
  - `POST /auth/register` `{ email, password (8–72), name (2–60), phone? }` → `201 AuthResponse` + cookie.
  - `POST /auth/login` `{ email, password }` → `200 AuthResponse` + cookie.
  - `POST /auth/refresh` (cookie) → `200 AuthResponse` + нова cookie.
  - `POST /auth/logout` → `204`, видаляє refresh-запис і cookie.
  - `GET /auth/me` → `200 PublicUser`.
- Правила:
  - email: `trim().toLowerCase()` у DTO (`@Transform`).
  - Access JWT: payload `{ sub, role }`, TTL `JWT_ACCESS_TTL`.
  - Refresh: `randomBytes(48).toString('base64url')`, у БД — `sha256` хеш; cookie `qb_refresh`, `httpOnly`, `sameSite: 'lax'`, `secure` лише в production, `path: '/auth'`, `maxAge` = `REFRESH_TTL_DAYS`.
  - Ротація: у транзакції `deleteMany({ where: { tokenHash, expiresAt: { gt: now } } })`; якщо видалено 0 — `401 INVALID_REFRESH_TOKEN`; інакше створити новий запис.
  - Невірний email і невірний пароль дають однакову `401 INVALID_CREDENTIALS`.
  - Throttle на `/auth/*`: 10 запитів на хвилину з IP → `429 RATE_LIMITED`.

- [ ] **Крок 1: Тести, що падають** — `test/auth.e2e-spec.ts`:

```ts
it('registers a client and sets refresh cookie', async () => {
  const res = await http().post('/auth/register')
    .send({ email: 'new@test.dev', password: 'Secret123!', name: 'Новий' }).expect(201);
  expect(res.body.user.role).toBe('CLIENT');
  expect(res.body.accessToken).toEqual(expect.any(String));
  expect(res.headers['set-cookie'][0]).toMatch(/qb_refresh=.*HttpOnly/);
});

it('rejects role in register body', async () => {
  const res = await http().post('/auth/register')
    .send({ email: 'x@test.dev', password: 'Secret123!', name: 'X', role: 'ADMIN' }).expect(400);
  expect(res.body.code).toBe('VALIDATION_FAILED');
  expect(await ctx.prisma.user.count({ where: { email: 'x@test.dev' } })).toBe(0);
});

it('rejects duplicate email', async () => {
  await register('dup@test.dev');
  const res = await http().post('/auth/register')
    .send({ email: 'DUP@test.dev', password: 'Secret123!', name: 'D' }).expect(409);
  expect(res.body.code).toBe('EMAIL_TAKEN');
});

it('logs in with normalized email', async () => {
  await register('olena2@test.dev');
  await http().post('/auth/login')
    .send({ email: '  Olena2@Test.dev ', password: 'Secret123!' }).expect(200);
});

it('same error for wrong email and wrong password', async () => {
  await register('a@test.dev');
  const r1 = await http().post('/auth/login').send({ email: 'none@test.dev', password: 'Secret123!' }).expect(401);
  const r2 = await http().post('/auth/login').send({ email: 'a@test.dev', password: 'Wrong123!' }).expect(401);
  expect(r1.body.code).toBe('INVALID_CREDENTIALS');
  expect(r2.body.code).toBe('INVALID_CREDENTIALS');
});

it('rotates refresh token', async () => {
  const cookie = (await register('r@test.dev')).headers['set-cookie'];
  const first = await http().post('/auth/refresh').set('Cookie', cookie).expect(200);
  await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
  await http().post('/auth/refresh').set('Cookie', first.headers['set-cookie']).expect(200);
});

it('only one of two concurrent refreshes succeeds', async () => {
  const cookie = (await register('c@test.dev')).headers['set-cookie'];
  const results = await Promise.all([
    http().post('/auth/refresh').set('Cookie', cookie),
    http().post('/auth/refresh').set('Cookie', cookie),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
});

it('refresh fails after logout', async () => {
  const res = await register('l@test.dev');
  const cookie = res.headers['set-cookie'];
  await http().post('/auth/logout').set('Cookie', cookie)
    .set('Authorization', `Bearer ${res.body.accessToken}`).expect(204);
  await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
});

it('me requires token', async () => {
  const res = await register('m@test.dev');
  await http().get('/auth/me').expect(401);
  const me = await http().get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
  expect(me.body.email).toBe('m@test.dev');
  expect(me.body.passwordHash).toBeUndefined();
});
```

`http()` = `request(ctx.app.getHttpServer())`; `register(email)` — допоміжна функція у файлі тесту. У тестовому оточенні ліміт throttle підвищується через env `THROTTLE_LIMIT`, окремий тест на `429` робить 11 запитів з лімітом 10.

- [ ] **Крок 2:** `make test` → FAIL.
- [ ] **Крок 3:** Реалізація. `JwtAuthGuard` поки вішається на `/auth/me` і `/auth/logout` локально (глобальним стане в задачі 5).
- [ ] **Крок 4:** `make test` → PASS.
- [ ] **Крок 5: Коміт.**

```bash
git commit -m "feat(auth): add register, login, refresh rotation and logout"
```

---

### Задача 5: Глобальні guards, ролі, cursor-пагінація

**Файли:**
- Create: `src/common/guards/jwt-auth.guard.ts`, `src/common/guards/roles.guard.ts`, `src/common/decorators/roles.decorator.ts`
- Create: `src/common/pagination/cursor.ts`, `src/common/pagination/cursor.spec.ts`, `src/common/pagination/cursor-query.dto.ts`
- Create: `src/api/users/users.module.ts`, `users.controller.ts`, `users.service.ts`
- Modify: `src/app.module.ts` (`APP_GUARD`: спершу `ThrottlerGuard`, потім `JwtAuthGuard`, потім `RolesGuard`), `src/api/auth/auth.controller.ts` (`@Public()` на register/login/refresh, прибрати локальні guards)
- Test: `test/roles.e2e-spec.ts`

**Інтерфейси:**
- Consumes: `AuthUser`, `PublicUser`, `@Public()`.
- Produces:
  - `@Roles(...roles: Role[])`; без `@Roles` — доступ будь-якому залогіненому.
  - `type CursorPage<T> = { items: T[]; nextCursor: string | null }` (`cursor.ts`).
  - `encodeCursor(row: { createdAt: Date; id: string }): string` і `decodeCursor(cursor: string): { createdAt: Date; id: string }` — base64url від JSON; невалідний курсор → `400 VALIDATION_FAILED`.
  - `CursorQueryDto { cursor?: string; limit: number = 20 (1–100) }`.
  - `GET /users?cursor&limit` — лише ADMIN, сортування `createdAt DESC, id DESC`, умова `(createdAt, id) < (cursor.createdAt, cursor.id)`, повертає `CursorPage<PublicUser>`.

- [ ] **Крок 1: Тести, що падають.** `cursor.spec.ts`: `decodeCursor(encodeCursor(row))` дорівнює `row`; `decodeCursor('garbage')` кидає `AppException` з кодом `VALIDATION_FAILED`. `test/roles.e2e-spec.ts`:

```ts
it('client gets 403 on admin route', async () => {
  const token = await loginAs('olena@quickbite.test');
  const res = await http().get('/users').set('Authorization', `Bearer ${token}`).expect(403);
  expect(res.body.code).toBe('FORBIDDEN');
});

it('admin pages through users without gaps or duplicates', async () => {
  const token = await loginAs('admin@quickbite.test');
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const res = await http().get('/users').query({ limit: 4, ...(cursor ? { cursor } : {}) })
      .set('Authorization', `Bearer ${token}`).expect(200);
    seen.push(...res.body.items.map((u: { id: string }) => u.id));
    cursor = res.body.nextCursor;
  } while (cursor);
  expect(seen).toHaveLength(15);
  expect(new Set(seen).size).toBe(15);
});

it('anonymous gets 401 on protected route', async () => {
  const res = await http().get('/users').expect(401);
  expect(res.body.code).toBe('UNAUTHORIZED');
});
```

`beforeEach`: `resetDb` + `seed`; `loginAs(email)` логіниться з `SEED_PASSWORD` і повертає `accessToken`.

- [ ] **Крок 2:** Запустити → FAIL.
- [ ] **Крок 3:** Реалізація.
- [ ] **Крок 4:** Усі тести бекенду → PASS (зокрема `auth.e2e-spec.ts` після переходу на глобальні guards).
- [ ] **Крок 5: Коміт.**

```bash
git commit -m "feat(backend): add global auth and role guards with cursor pagination"
```

---

### Задача 6: Каркас фронтенду, i18n і теми

**Файли:**
- Create: `frontend/` (`create-next-app`, TypeScript, Tailwind, App Router, `src/`), `frontend/Dockerfile`, `frontend/.env.example` (`NEXT_PUBLIC_API_URL=http://localhost:4000`)
- Create: `src/proxy.ts`, `src/global.d.ts`
- Create: `src/i18n/routing.ts`, `src/i18n/request.ts`, `src/i18n/navigation.ts`
- Create: `src/i18n/messages/uk/{common,auth,errors}.json`, `src/i18n/messages/en/{common,auth,errors}.json`
- Create: `src/app/[locale]/layout.tsx`, `src/app/[locale]/page.tsx`, `src/app/providers.tsx`
- Create: `src/shared/lib/query-client.ts`
- Create: `src/components/ui/*` (shadcn: `button`, `input`, `label`, `card`, `dropdown-menu`, `sonner`, `skeleton`)
- Modify: `docker/compose.yml` (сервіс `frontend`)

**Інтерфейси:**
- Produces:
  - `routing` (`defineRouting`), `Link`, `redirect`, `useRouter`, `usePathname` з `i18n/navigation.ts`.
  - `request.ts` збирає namespaces: `{ common, auth, errors }` з `messages/<locale>/*.json`.
  - `global.d.ts`: `declare module 'next-intl' { interface AppConfig { Locale: (typeof routing.locales)[number]; Messages: typeof import('./i18n/messages/uk/common.json') & ... } }` — ключі типізовані.
  - `Providers({ children })`: `QueryClientProvider`, `ThemeProvider` (`attribute="class"`, `defaultTheme="system"`), `Toaster`.
  - `createQueryClient()`: `staleTime: 30_000`, `retry` — до 2 разів, але не для статусів 4xx.
  - `common.json` містить `"dishes": "{count, plural, one {# страва} few {# страви} many {# страв} other {# страви}}"` (en: `one {# dish} other {# dishes}`).
  - `errors.json` містить переклад кожного `ErrorCode` із задачі 2 плюс `NETWORK`.
- `app/[locale]/page.tsx` поки рендерить `t('common.dishes', { count })` для 1, 2, 5 — тимчасова перевірка множини, видаляється в задачі 8.

- [ ] **Крок 1:** Створити проєкт, підключити shadcn, next-intl, next-themes, TanStack Query.
- [ ] **Крок 2: Перевірка.** `make up`:
  - `/` показує «1 страва, 2 страви, 5 страв»;
  - `/en` показує «1 dish, 2 dishes, 5 dishes»;
  - `/uk` перенаправляє на `/` (бо `as-needed`);
  - перемикання теми системою ОС змінює клас `dark` на `<html>`;
  - `npx tsc --noEmit` проходить, а `t('common.nonexistent')` дає помилку типів.
- [ ] **Крок 3: Коміт.**

```bash
git commit -m "feat(frontend): scaffold next app with i18n, theming and providers"
```

---

### Задача 7: API-шар і стан автентифікації на фронті

**Файли:**
- Create: `src/shared/api/api.ts`, `src/shared/api/token-store.ts`, `src/shared/api/api-error.ts`
- Create: `src/features/auth/auth.types.ts`, `src/features/auth/model/auth.store.ts`, `src/features/auth/auth.api.ts`
- Create: `src/features/auth/hooks/{useSessionBootstrap,useLogin,useRegister,useLogout}.ts`
- Create: `src/features/auth/components/{AuthGuard,GuestGuard,SessionBootstrap}.tsx`
- Create: `src/features/auth/role-home.ts`
- Modify: `src/app/providers.tsx` (додати `SessionBootstrap`)

**Інтерфейси:**
- Consumes: ендпоінти й типи відповіді з задачі 4; `ErrorCode` (дублюється рядковим union у `api-error.ts`).
- Produces:
  - `api` — інстанція axios: `baseURL: NEXT_PUBLIC_API_URL`, `withCredentials: true`.
  - `getAccessToken(): string | null`, `setAccessToken(token: string | null): void`, `onSessionExpired(cb: () => void): void` (`token-store.ts`).
  - Request interceptor: `Authorization: Bearer <token>`, `Accept-Language: <поточна локаль з document.documentElement.lang>`.
  - Response interceptor: на `401` (крім запитів до `/auth/*`) — **один** спільний виклик `refreshSession()` для всіх запитів, що впали одночасно (single-flight через збережений Promise), потім повтор оригінального запиту з новим токеном. Якщо refresh повернув 401 — одна повторна спроба через 300 мс (друга вкладка могла щойно ротувати cookie); якщо знову 401 — `setAccessToken(null)` і `onSessionExpired`.
  - `refreshSession(): Promise<AuthResponse>` (`auth.api.ts`), а також `login`, `register`, `logout`, `getMe`.
  - `type ApiError = { code: string; status: number; details?: unknown }`; `toApiError(e: unknown): ApiError` — без відповіді сервера → `{ code: 'NETWORK', status: 0 }`.
  - `useAuthStore`: `{ user: PublicUser | null; status: 'loading' | 'authenticated' | 'guest'; setSession(r: AuthResponse): void; clear(): void }`. Access token у сторі не дублюється — він лише в `token-store`.
  - `useSessionBootstrap()`: при першому монтуванні викликає `refreshSession()`; успіх → `setSession`, 401 → `status: 'guest'`.
  - `roleHomePath(role: Role): string` — CLIENT `/restaurants`, RESTAURANT `/restaurant/orders`, COURIER `/courier`, ADMIN `/admin/live`.
  - `AuthGuard({ roles?: Role[]; children })`: `loading` → skeleton; `guest` → `redirect` на `/login?redirect=<поточний шлях>`; роль не з `roles` → `redirect(roleHomePath(user.role))`.
  - `GuestGuard({ children })`: `authenticated` → `redirect(searchParams.redirect ?? roleHomePath(user.role))`.
  - `useLogin()`, `useRegister()` — `useMutation`, на успіх `setSession`; `useLogout()` — `logout()`, `clear()`, `queryClient.clear()`, перехід на `/login`.

- [ ] **Крок 1:** Реалізувати файли.
- [ ] **Крок 2: Перевірка** (тимчасова кнопка «Увійти як Олена» на `/`, видаляється в задачі 8):
  - після входу й перезавантаження сторінки користувач лишається залогіненим (спрацював `useSessionBootstrap`);
  - з `JWT_ACCESS_TTL=20s` у `.env` через 30 с запит до `/auth/me` проходить без викидання (у Network видно один `/auth/refresh` і повтор);
  - вимкнений бекенд → toast з перекладом `errors.NETWORK`.
- [ ] **Крок 3: Коміт.**

```bash
git commit -m "feat(frontend): add axios client with token refresh and auth store"
```

---

### Задача 8: Маршрути, сторінки входу й шапка

**Файли:**
- Create: `src/app/[locale]/(guest)/layout.tsx`, `(guest)/login/page.tsx`, `(guest)/register/page.tsx`
- Create: `src/app/[locale]/(protected)/layout.tsx`, `(protected)/(client)/layout.tsx`, `(protected)/(client)/orders/page.tsx`
- Create: `src/app/[locale]/(protected)/restaurant/layout.tsx`, `restaurant/orders/page.tsx`
- Create: `src/app/[locale]/(protected)/courier/layout.tsx`, `courier/page.tsx`
- Create: `src/app/[locale]/(protected)/admin/layout.tsx`, `admin/live/page.tsx`
- Create: `src/app/[locale]/restaurants/page.tsx`
- Create: `src/screens/login/LoginScreen.tsx`, `src/screens/register/RegisterScreen.tsx`, `src/screens/placeholder/PlaceholderScreen.tsx`
- Create: `src/components/Header.tsx`, `src/components/LocaleSwitcher.tsx`, `src/components/ThemeToggle.tsx`, `src/components/UserMenu.tsx`
- Modify: `src/app/[locale]/page.tsx` → `redirect('/restaurants')`; `src/i18n/messages/*/{common,auth}.json`

**Інтерфейси:**
- Consumes: `AuthGuard`, `GuestGuard`, `useLogin`, `useRegister`, `useLogout`, `toApiError`, `roleHomePath`.
- Produces:
  - `(guest)/layout.tsx` → `GuestGuard`; `(protected)/layout.tsx` → `AuthGuard` без ролей; `(client)` → `roles={['CLIENT']}`; `restaurant` → `['RESTAURANT']`; `courier` → `['COURIER']`; `admin` → `['ADMIN']`.
  - `LoginScreen`: Zod-схема в цьому ж файлі (`email`, `password` min 8); помилка сервера показується під формою через `t(\`errors.${code}\`)`; кнопка disabled під час запиту.
  - `RegisterScreen`: Zod у файлі (`name` 2–60, `email`, `password` 8–72, `confirmPassword` збігається); `VALIDATION_FAILED.details` розкладаються по полях форми через `setError`.
  - `Header`: логотип → `/restaurants`, `LocaleSwitcher` (`UK | EN`, `router.replace(pathname, { locale })` — зберігає поточну сторінку), `ThemeToggle` (світла / темна / системна), `UserMenu` (ім'я, «Вийти») або кнопка «Увійти».
  - `PlaceholderScreen({ titleKey })` — заголовок і рядок «З'явиться на етапі N»; сторінки ролей поки рендерять лише його.
- Шапка кур'єра не показується: `courier/layout.tsx` рендерить мобільну оболонку без `Header` (макет 7).

- [ ] **Крок 1:** Реалізувати.
- [ ] **Крок 2: Перевірка вручну:**
  - гість на `/orders` → `/login?redirect=/orders`; після входу як Олена → `/orders`;
  - Олена на `/admin/live` → `/restaurants`;
  - `maksym@quickbite.test` після входу → `/courier`, без шапки;
  - залогінений користувач на `/login` → своя домашня сторінка;
  - `UK | EN` на `/restaurant/orders` → `/en/restaurant/orders`;
  - навігація клавіатурою: Tab проходить усі елементи форми й шапки, фокус видимий.
- [ ] **Крок 3: Коміт.**

```bash
git commit -m "feat(frontend): add route groups, auth screens and header"
```

---

### Задача 9: E2E, README і звіт ментору

**Файли:**
- Create: `frontend/playwright.config.ts` (`baseURL: http://localhost:3000`), `frontend/e2e/auth.spec.ts`
- Modify: `Makefile` (`e2e: cd frontend && npx playwright test`), `README.md`

**Інтерфейси:**
- Consumes: усе з задач 1–8, seed-акаунти, `SEED_PASSWORD`.

- [ ] **Крок 1: Тести** — `frontend/e2e/auth.spec.ts`:

```ts
test('client registers and lands on catalog', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Ім’я').fill('Тест');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@test.dev`);
  await page.getByLabel('Пароль', { exact: true }).fill('Secret123!');
  await page.getByLabel('Повторіть пароль').fill('Secret123!');
  await page.getByRole('button', { name: 'Зареєструватися' }).click();
  await expect(page).toHaveURL('/restaurants');
});

test('courier is sent to courier home', async ({ page }) => {
  await login(page, 'maksym@quickbite.test');
  await expect(page).toHaveURL('/courier');
});

test('client cannot open admin', async ({ page }) => {
  await login(page, 'olena@quickbite.test');
  await page.goto('/admin/live');
  await expect(page).toHaveURL('/restaurants');
});

test('session survives reload', async ({ page }) => {
  await login(page, 'olena@quickbite.test');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Олена' })).toBeVisible();
});

test('english choice is remembered', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('button', { name: 'EN' }).click();
  await expect(page).toHaveURL('/en/restaurants');
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\//);
});
```

`login(page, email)` — допоміжна функція у файлі тесту, пароль з `process.env.SEED_PASSWORD`. Підписи полів мають збігатися з `auth.json`.

- [ ] **Крок 2:** `make up && make seed && make e2e` → PASS.
- [ ] **Крок 3:** README: опис проєкту; запуск (`make up`, запасна команда `docker compose -f docker/compose.yml up --build`, `make seed`); таблиця тестових акаунтів з паролем; посилання на `/docs`; розділ «Рішення» з обґрунтуванням стеку етапу 1 (Docker-розкладка, refresh-ротація і поведінка при двох вкладках, коди помилок замість текстів, `as-needed` локалі).
- [ ] **Крок 4: Коміт.**

```bash
git commit -m "test(e2e): add auth flow tests and readme"
```

- [ ] **Крок 5:** Повідомлення ментору: що готово (інфраструктура однією командою, 4 ролі, вхід/реєстрація з refresh-ротацією, захищені маршрути, UK/EN з множиною, теми), що блокує (якщо щось), і рішення про чайові після доставки згідно з текстом вимог.
