# Стандарты разработки

Структура и часть команд ниже описывают целевое состояние проекта: они появляются по мере выполнения
задач. `package.json` содержит только то, что уже используется.

## Стек и версии

| Пакет | Версия | Примечание |
|---|---|---|
| Node.js | 22.x | Prisma 7 требует `^22.12` |
| `next`, `eslint-config-next` | 16.5.3 | App Router, Server Actions |
| `prisma`, `@prisma/client`, `@prisma/adapter-pg` | **7.10.1** | Три пакета строго одной версии |
| `typescript` | **>=5.9 <6.1** | Верхняя граница из `typescript-eslint` |
| `eslint` | 10.x | Версия 9 больше не поддерживается |
| `tailwindcss`, `@tailwindcss/turbopack` | 4.3.3 | Подключён загрузчиком в `next.config.ts`, PostCSS не нужен |
| `zod` | 4.x | Проверка всех входных данных |
| `jose` | 6.x | Подпись cookie сессии |
| `libphonenumber-js` | 1.x | Нормализация телефона в E.164 |
| `vitest`, `@playwright/test` | 5.x, 1.x | Интеграционные и e2e тесты |

## Особенности Prisma 7

- Генератор `prisma-client` с обязательным `output`. Клиент создаётся в `src/generated/prisma`,
  каталог в `.gitignore`.
- Адрес базы задаётся в `prisma.config.ts`, а не в схеме. `.env` там загружает `dotenv/config`.
- `PrismaClient` создаётся только с адаптером `PrismaPg`, один экземпляр в `src/lib/db.ts`.
- `migrate dev` не запускает генерацию: после изменения схемы выполнять `prisma generate`.

## Команды

```bash
docker compose up -d       # локальный PostgreSQL
npm run dev                # http://localhost:3000
npm run db:migrate         # prisma migrate dev && prisma generate
npm run lint               # предупреждения считаются ошибкой
npm run typecheck
npm test                   # Vitest, нужна локальная база
npm run test:e2e           # Playwright
npm run build
```

Перед передачей на ревью должны пройти `lint`, `typecheck`, `test`, `test:e2e` и `build`.

## Структура

```
prisma/                 схема и миграции
src/app/                страницы и route handlers
src/components/         компоненты интерфейса
src/server/             бизнес-логика: auth, schedule, booking, webhook
src/lib/                чистые функции: slots, phone, env, db
tests/                  интеграционные и e2e тесты
docs/                   общий план, решения (DECISIONS.md), планы задач (todos/), ручной тест-план, промпт для дизайна
```

## Особенности Next.js 16.5

- Перед использованием незнакомого API читать документацию установленной версии:
  `node_modules/next/dist/docs/`.
- `cacheComponents` из стандартного шаблона не включён: свободные места должны быть всегда свежими,
  а кешировать в прототипе почти нечего.
- `agentRules` и `experimental.agentUpgrade` выключены, иначе `next dev` создаёт `AGENTS.md`.

## Соглашения

- Server Action только проверяет ввод через Zod, определяет пользователя и вызывает `src/server/`.
- Каждый запрос к личным данным фильтруется по `userId` из сессии, а не из формы.
- Время хранится в UTC. Слоты строятся и показываются в часовом поясе календаря.
- Местное время считать только через `Intl` с явным `timeZone` (`src/lib/slots.ts`). Методы вроде
  `getHours()` дают время сервера, а на PaaS это UTC.
- Слот и его лимит определяет только `slotAt`: и для показа, и для проверки при записи.
- Ожидаемые отказы («мест нет») возвращаются значением `{ ok: false, code }`, а не исключением.
- Сырой SQL только через параметризованный `$queryRaw` и только для блокировки строки.
- Клиентские компоненты только там, где нужна интерактивность.
- Комментарии на английском, до двух строк, объясняют причину, а не действие.
- Доступность: подписи полей, видимый фокус, области нажатия от 44 px.

## Тесты

- Файлы тестов работают параллельно с одной базой: телефоны создавать через `uniquePhone()` из
  `tests/phone.ts`, не рассчитывать на пустые таблицы.
- Конкурентность проверять по состоянию PostgreSQL (`pg_blocking_pids`), а не паузой. Образец:
  `tests/integration/db.test.ts`.

## Архитектурные решения

Обоснования записаны в `docs/DECISIONS.md`.
