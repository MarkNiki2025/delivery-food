# QuickBite

Food delivery service with four roles: client, restaurant, courier, admin.

## Run

```
make up
```

`make up` creates `docker/.env` and `backend/.env` from the `.env.example` files if they are missing.

- API: http://localhost:4000
- Swagger: http://localhost:4000/docs
- Health: http://localhost:4000/health

Tests: `make test` (starts a separate in-memory Postgres and Redis, runs the backend tests, stops them).

Without make: `docker compose -f docker/compose.yml up --build -d`.

If ports 5432 or 6379 are busy on your machine, change `POSTGRES_PORT` and `REDIS_PORT` in `docker/.env`.

Design: `docs/specs/2026-12-15-quickbite-design.md`. Plans: `docs/plans/`.
