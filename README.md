# QuickBite

Food delivery service with four roles. A client orders food, the restaurant cooks it, the nearest free courier delivers it, and the client watches the courier on a live map. Payments use Stripe in test mode.

Stage 1 (this state of the repo) covers infrastructure, authentication, roles, protected routes, i18n (UK/EN) and theming. Catalog, orders, payments and tracking come in later stages.

Stack: NestJS 12, Prisma 7, PostgreSQL + PostGIS, Redis, Next.js 16, next-intl, TanStack Query, Zustand, shadcn/ui, Tailwind, Playwright.

## Run

```
make up
make seed
```

`make up` creates `docker/.env`, `backend/.env` and `frontend/.env` from the `.env.example` files if they are missing, then starts everything. Images are built only on the first run, when they do not exist yet.

Run `make build` instead after changing dependencies (`package.json`, `package-lock.json`) or a `Dockerfile`. It rebuilds the images and recreates the `node_modules` volumes, so the containers see the new packages. Database data is kept.

Without make: `docker compose -f docker/compose.yml up --build -d`, then `docker compose -f docker/compose.yml exec backend npx prisma db seed`.

- App: http://localhost:3000
- API: http://localhost:4000
- Swagger: http://localhost:4000/docs
- Health: http://localhost:4000/health

If ports 5432 or 6379 are busy on your machine, change `POSTGRES_PORT` and `REDIS_PORT` in `docker/.env`.

## Test accounts

`make seed` creates these accounts. The password for all of them is the `SEED_PASSWORD` value from `backend/.env`.

| Role       | Email                                                      |
| ---------- | ---------------------------------------------------------- |
| Admin      | `admin@quickbite.test`                                     |
| Client     | `olena@quickbite.test`                                     |
| Restaurant | `napoli@quickbite.test` (and 7 more, see `prisma/seed.ts`) |
| Courier    | `maksym@quickbite.test` (and 4 more)                       |

Registration on the site creates client accounts only.

## Tests

- `make test`: backend unit and integration tests. Starts a separate in-memory Postgres and Redis (`docker/compose.test.yml`), runs the tests, stops them.
- `make e2e`: Playwright tests against the running app (`make up && make seed` first). The first time, install the browser with `cd frontend && npx playwright install chromium`.

## Decisions

**Docker layout.** All compose files live in `docker/`, with a `Makefile` in the root as the single entry point. Backend and frontend run in a `dev` image stage with the source mounted for hot reload and `node_modules` kept in an anonymous volume, so host and container dependencies never mix. `make build` refreshes those volumes with `--renew-anon-volumes` when dependencies change, while `make up` only starts the existing images. Tests use their own compose project with tmpfs storage, so they never touch dev data.

**Sessions with refresh rotation.** The access token is a short JWT (15 minutes) kept only in memory on the frontend, so a script injected into the page cannot read it from storage. The refresh token is a random value in an `httpOnly` cookie, stored in the database only as a SHA-256 hash. Each refresh deletes the old token and issues a new one in one atomic `DELETE ... RETURNING`, so a stolen token works at most once.

**Two tabs.** Both tabs share one refresh cookie. When they refresh at the same moment, one wins the rotation and the other gets 401 with an already rotated cookie. The frontend retries the refresh once after 300 ms, by which time the browser holds the new cookie, so the user stays signed in. Inside one tab, parallel 401s share a single refresh request.

**Rate limiting.** A soft global limit (120 requests per minute per IP) and a strict one (10 per minute) on login and registration against password guessing. Session refresh is not under the strict limit, since every page load calls it. Counters live in Redis, so they survive restarts and work across instances.

**Error codes instead of texts.** The backend returns `{ code, message, requestId, details? }`. The frontend translates `code` through `errors.json`, so the API stays language-neutral and every error has a translation in both languages. `requestId` is also in the logs, which links a user's report to the server log line.

**`as-needed` locales.** Ukrainian is the default language and has no URL prefix (`/restaurants`), English has `/en` (`/en/restaurants`). The choice is stored in the `NEXT_LOCALE` cookie for a year. Plurals use ICU rules, which cover all four Ukrainian forms.

Design: `docs/specs/2026-12-15-quickbite-design.md`. Plans: `docs/plans/`.
