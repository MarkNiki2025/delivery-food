# QuickBite

Food delivery service with four roles: client, restaurant, courier, admin.

## Run

```
cp docker/.env.example docker/.env
make up
```

Without make: `docker compose -f docker/compose.yml up --build -d`.

If ports 5432 or 6379 are busy on your machine, change `POSTGRES_PORT` and `REDIS_PORT` in `docker/.env`.

Design: `docs/specs/2026-12-15-quickbite-design.md`. Plans: `docs/plans/`.
