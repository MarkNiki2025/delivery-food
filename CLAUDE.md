# QuickBite

Тестове завдання full-stack trainee: сервіс доставки їжі з ролями клієнт, заклад, кур'єр, адмін. Клієнт замовляє, заклад готує, найближчий вільний кур'єр везе, клієнт бачить кур'єра на карті в реальному часі. Оплата — Stripe у тестовому режимі.

- Дизайн (джерело правди для рішень): `docs/specs/2026-12-15-quickbite-design.md`
- Плани етапів: `docs/plans/`
- Якщо задача суперечить дизайн-документу — зупинись і спитай, а не вирішуй мовчки.

## Як працювати зі мною

- Спілкування українською. Код, назви, коміти — англійською.
- Я вчуся: пояснюй максимально — чому саме цей підхід, чому файл лежить саме тут, що робить код.
- Перед будь-якою реалізацією: спершу план — варіанти з плюсами й мінусами, твоя рекомендація, точний список файлів, які створюються чи змінюються, і в яких папках. Чекай мого вибору, потім пиши код.
- Не роби нічого, про що я не просив. Помітив проблему поза задачею — скажи одним рядком.

## Команди

```
make up          # docker compose -f docker/compose.yml up --build
make down
make logs
make seed        # seed-дані: заклади, меню, тестові акаунти
make test        # тести бекенду на окремій тестовій БД (docker/compose.test.yml)
make e2e         # Playwright, потрібен запущений make up
make stripe-secret
```

Порти: frontend `3000`, backend `4000` (Swagger на `/docs`, health на `/health`), Postgres `5432`, Redis `6379`.

## Структура

```
docker/         compose.yml, compose.test.yml, postgres/init.sql
backend/        NestJS + Prisma 7
  prisma/       schema.prisma, migrations/, seed.ts
  simulator/    боти-кур'єри; лише HTTP API й сокет, нічого не імпортує з src/
  test/         інтеграційні й конкурентні тести (справжні Postgres і Redis)
  src/
    common/     decorators, guards, errors, pagination, utils (чисті функції)
    infra/      prisma, redis, queue, stripe — обгортки, без ендпоінтів
    api/<module>/  module, controller, service, dto/, processors/, *.spec.ts поруч
frontend/       Next.js 16, FSD
  src/
    app/[locale]/   лише тонкі page.tsx; (guest), (protected)/(client|restaurant|courier|admin)
    screens/<page>/ Screen.tsx, components/, hooks/, <page>.types.ts
    features/       дії з логікою: auth, cart, checkout, realtime, courier-location
    entities/       запити, query keys, типи сутностей — БЕЗ компонентів
    components/     компоненти для кількох сторінок; components/ui — лише shadcn
    shared/         api (axios), lib, socket, config
    i18n/           routing.ts, request.ts, navigation.ts, messages/<locale>/<namespace>.json
    proxy.ts        next-intl (у Next 16 замість middleware.ts)
```

## Конвенції коду

- **Жодних коментарів у коді.**
- **Типи — максимально близько до використання.** Потрібен одному файлу — оголошуй у ньому. Кільком файлам модуля — `<module>.types.ts` поруч з ними. Спільна сутність — `entities/<entity>/<entity>.types.ts`. Папок `types/` не створювати.
- **Zod-схеми — у файлі, де використовуються**, ніколи в окремому файлі чи папці `schemas`.
- Папки компонентів називаються `components`, ніколи `ui` (виняток — `src/components/ui` для shadcn).
- Хуки сторінки — у `screens/<page>/hooks`, не в `lib`.
- Бекенд-валідація — `class-validator` у `dto/`.
- **Один модуль в `api/` = один контролер і один сервіс.** Велика тема ділиться на окремі модулі-сусіди (`cabinet-restaurant`, `cabinet-menu`), а не на кілька контролерів чи сервісів в одній папці.
- Коміти — Conventional Commits англійською, коротко: `feat(orders): add state machine`.
- `.env` ніколи не комітити; нові змінні додавати в `.env.example` із заглушкою.

## Git: гілки й коміти

- **Кожна фіча — на новій гілці** `features/<назва-через-дефіс>`, від актуальної основної гілки. Приклад: `features/login-page`, `features/order-state-machine`.
- **Коміти робить лише Mark.** Claude ніколи сам не запускає `git commit`.
- Коли зміни готові до коміту, Claude дає:
  1. команду створення гілки, якщо її ще нема: `git checkout -b features/login-page`;
  2. команду `git add` з конкретними файлами;
  3. готову команду коміту з повідомленням у форматі Conventional Commits англійською, наприклад `git commit -m "feat(auth): add login page"`.

## Інваріанти домену (порушувати не можна)

- **Гроші** — `Int` у копійках UAH скрізь: БД, API, Stripe. Валюта PLN/USD/EUR — лише для відображення на фронті, у розрахунки не потрапляє.
- **Ціну рахує лише сервер** (`api/pricing/pricing.service.ts`). Суму від клієнта не читати. У замовленні зберігаються знімки цін і опцій.
- **Оплаченим замовлення робить лише вебхук Stripe або звірка**, через одну ідемпотентну функцію `markOrderPaid`. Ніколи — відповідь браузера.
- **Вебхук:** сирий body + перевірка підпису; id події пишеться в `StripeEvent`, дублі ігноруються; обробник дивиться на поточний статус, а не на порядок подій.
- **Переходи статусів** — лише через `order-state-machine.ts` + умовний `UPDATE ... WHERE status = :from`; кожен перехід — рядок в `OrderStatusHistory` у тій самій транзакції.
- **Конкурентність** — атомарні умовні UPDATE і унікальні індекси, а не «перевірив, потім записав»: ліміт промокоду (`usedCount < usageLimit`), один кур'єр — одне замовлення (`activeOrderId IS NULL`).
- **Повернення:** сума повернень ніколи не перевищує сплаченого; перевірка з `SELECT ... FOR UPDATE`.
- **Таймери й фонові задачі** — лише BullMQ (Redis), ніколи `setTimeout`/`setInterval`: вони мають пережити рестарт.
- **Права** перевіряються на бекенді для кожної дії, незалежно від того, що показує фронт.
- **Номер картки** ніколи не потрапляє на сервер і в логи — лише Stripe Payment Element.
- Помилки бекенду — `{ code, message, requestId, details? }`; фронт перекладає `code` через `errors.json`.

## Фронтенд: дані

- Серверні дані — TanStack Query (запити через `shared/api` axios).
- Клієнтський і живий стан (кошик, з'єднання, позиція кур'єра) — Zustand, без дублювання серверних даних.
- Сокет-події оновлюють кеш Query через місток у `features/realtime` за `historyId`; старіші події ігноруються.
- Access token — лише в пам'яті (`shared/api/token-store.ts`); сесія відновлюється через refresh cookie.
- Тексти — лише через next-intl; множина ICU; гроші, дати, відстані — `useFormatter()`.

## Тести

- Бекенд — TDD: спершу тест, що падає, потім код.
- Конкурентні сценарії — лише на справжніх Postgres і Redis (`test/`), не на моках.
- Перед словами «готово» — запусти тести й покажи результат.
