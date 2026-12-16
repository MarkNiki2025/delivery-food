# QuickBite

Food delivery service with four roles. A client orders food, the restaurant cooks it, the nearest free courier delivers it, and the client watches the courier on a live map. Payments use Stripe in test mode.

Stage 1 covers infrastructure, authentication, roles, protected routes, i18n (UK/EN) and theming. Stage 2 (this state of the repo) adds the restaurant catalog, menus with options, the restaurant cabinet, promo codes, server-side pricing, order creation, dish photos and address search. Payments, order statuses and couriers come in stage 3.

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

## Catalog, pricing and orders (stage 2)

**PostGIS with a generated column.** A restaurant stores plain `lat` and `lng`, and Postgres derives `location geography(Point)` from them as a `GENERATED ALWAYS ... STORED` column with a GiST index. The seed and the cabinet only ever write two numbers, so the point can never drift from them. Distance and the delivery zone are computed in SQL (`ST_Distance`, `ST_DWithin` with each restaurant's own `deliveryRadiusM`), which uses the index instead of loading every restaurant into Node.

**Keyset cursor.** The list pages by `(distanceM, id)` when sorted by distance and by `(ratingAvg, id)` when sorted by rating, with `WHERE (key, id) > (:key, :id)`. Unlike `OFFSET`, a page never repeats or skips a restaurant when rows are added in between, and the cost does not grow with the page number. `id` breaks ties between equal distances. The distance cursor carries the address it was made for, because distances only mean something from one point; reusing it with another address returns 400. Trade-off: if a rating changes while someone scrolls, that restaurant can move across the page boundary, which is acceptable for a rating list.

**Delivery fee and ETA.** The first kilometre is included in the base fee:

```
fee = round_to_hryvnia(baseFee + perKmFee * max(0, distanceM - 1000) / 1000)
eta = avgPrepMinutes + ceil(distanceM * 1.3 / (25 km/h)) .. +10 min
```

The `1.3` turns straight-line distance into a rough road distance. A restaurant outside its delivery radius shows no fee and no ETA. All amounts are integers in kopecks.

**Price only on the server.** `POST /orders/quote` and `POST /orders` take dish ids, option ids and quantities, never amounts. `PricingService` reloads the menu, checks availability, option group limits, the delivery zone and opening hours, applies the promo code and returns every line with its price. The order stores snapshots of names, prices and options, so a later menu change does not rewrite an old order.

**Promo limit without races.** A promo use is a row in `PromoRedemption`, unique per user and code, plus `UPDATE "PromoCode" SET "usedCount" = "usedCount" + 1 WHERE id = :id AND "usedCount" < "usageLimit"` in the same transaction as the order. Postgres locks the row for the update, so the second of two parallel requests sees the new count, and zero updated rows means the limit is reached. A "read the count, then write" check in code lets both requests pass. A `CHECK` constraint backs this up in the database. `test/promo-concurrency.e2e-spec.ts` sends ten orders at once for a code with a limit of three: exactly three succeed and seven get `PROMO_LIMIT_REACHED`. Replacing the conditional update with a read-then-write check makes that test fail.

**Idempotent order creation.** `POST /orders` requires an `Idempotency-Key` header, unique per client. A repeated request, or two parallel ones with the same key, return the same order with 200 instead of creating a second one.

**Dish photos.** The cabinet uploads a photo with `PUT /cabinet/menu/items/:id/photo`. The server checks the real file type by its bytes (JPEG, PNG or WebP, up to 5 MB), then `sharp` rotates it, resizes it to 800 px, converts it to WebP and strips metadata, so an uploaded file is never served as is. Files are served from `/uploads`.

**Address search.** `GET /geo/search` and `GET /geo/reverse` proxy the public Photon geocoder (OpenStreetMap data). Answers are cached in Redis for 24 hours, because addresses rarely change and the public server throttles heavy use. Requests are limited to 30 per minute per IP and to Ukraine. When Photon is slow (3 s) or fails, the API answers 503 `GEOCODER_UNAVAILABLE` and caches nothing, and the client can pick the point on the map instead.

Design: `docs/specs/2026-12-15-quickbite-design.md`. Plans: `docs/plans/`.
