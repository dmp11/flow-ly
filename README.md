# Flowly — трекер задач для проектной команды (MVP)

MVP по техническому заданию `Flowly_TZ_v1.3.md`, визуальный стиль — по `flowly_brandbook.html` (изд. 3.0).

## Что внутри

- **apps/web** — фронтенд (React 18 + Vite + TypeScript). Канбан на dnd-kit, SSE, оптимистичные drag-and-drop, карточка задачи с комментариями/вложениями/историей/чек-листом.
- **apps/server** — бэкенд (Node.js 20 + Express + TypeScript), API `/api/*`, SSE `GET /api/events/stream`, загрузка файлов в локальную директорию.
- **packages/shared** — общие Zod-схемы, типы и дизайн-токены.
- **amvera.yml** — конфигурация Amvera (Dockerfile, порт 80, постоянное хранилище `/app/uploads`).
- **docker-compose.yml** — PostgreSQL + сервер для локального запуска/VM (Amvera не поддерживает docker-compose).

## Быстрый старт (Docker Compose)

```bash
cd flowly
copy apps\server\.env.example apps\server\.env
docker compose up --build
```

После старта:

- Приложение: http://localhost:3000
- Swagger: http://localhost:3000/api/docs
- Health: http://localhost:3000/api/health

## Локальный запуск (разработка)

### Требования

- Node.js 20+
- PostgreSQL 16 (локально или в Docker)
- npm 10+

### 1. Зависимости

```bash
cd flowly
npm install
```

### 2. База данных

Создайте базу `flowly` и задайте `DATABASE_URL` в `apps/server/.env` (пример — `apps/server/.env.example`).

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

Демо-пользователь: `demo@flowly.local` / `flowly2026`

### 3. Запуск в режиме разработки

```bash
npm run dev
```

Фронтенд: http://localhost:5173 (прокси `/api` на самоподписанный HTTPS бэкенда, см. ниже).  
Бэкенд: HTTPS на http://localhost:3000 (по умолчанию `APP_URL`).

### HTTPS для разработки (self-signed)

При старте `npm run dev -w @flowly/server` автоматически создаются сертификаты в `apps/server/certs` (ключ/сертификат), если их нет. Первый запуск может потребовать принять сертификат в браузере при обращении к https://localhost:3000.

Если нужен HTTP (не рекомендуется, но возможно), выставьте `HTTPS_KEY`/`HTTPS_CERT` пустыми не получится по текущему коду — можно временно убрать проверку или запускать через Docker.

## Переменные окружения (сервер)

| Переменная | Описание |
| --- | --- |
| `NODE_ENV` | `development` / `production` / `test` |
| `PORT` | Порт сервера (по умолчанию 3000) |
| `DATABASE_URL` | Строка подключения PostgreSQL |
| `JWT_SECRET` | Секрет access-токенов (обязательно поменять в production) |
| `JWT_REFRESH_SECRET` | Секрет refresh/сброса пароля |
| `APP_URL` | Публичный URL приложения (используется для ссылок приглашений) |
| `CORS_ORIGIN` | `*` или список через запятую |
| `UPLOAD_DIR` | Директория вложений (по умолчанию `./uploads`) |
| `WEB_DIST` | Путь к собранному фронтенду для раздачи из сервера (в Docker: `/app/apps/web/dist`) |
| `HTTPS_KEY` / `HTTPS_CERT` | Пути к TLS-ключу/сертификату (если заданы и файлы существуют — сервер поднимается по HTTPS) |
| `LOG_LEVEL` | Уровень pino (`info`, `warn`, `error`) |
| `RATE_LIMIT_MAX` | Лимит попыток входа в минуту на `/api/auth/*` (по умолчанию 5) |

## Полезные команды

```bash
npm run build          # собрать shared + server + web
npm run typecheck      # проверка типов по всем пакетам
npm run test           # vitest (сервер)
npm run test:coverage  # покрытие сервисов (цель ≥80%, см. vitest.config.ts)
npm run test:e2e       # Playwright (нужен запущенный web/dev сервер, настройте перед запуском)
npm run db:migrate     # prisma migrate dev
npm run db:seed        # демо-данные
```

## Тесты

- **Юнит/интеграция сервисов**: `cd flowly && npm test` (сервер). Конфиг покрытия в `apps/server/vitest.config.ts`.
- **E2E**: `apps/web/e2e` + `apps/web/playwright.config.ts` (используются при `npm run test:e2e` из корня `flowly` после установки зависимостей).

## API

- Все ответы: `{ "success": boolean, "data"?: ..., "error"?: string }`
- Защищённые маршруты: заголовок `Authorization: Bearer <accessToken>` или cookie `flowly_refresh` для обновления (см. `/api/auth/refresh`).
- Документация OpenAPI: `/api/docs`, схема: `/api/openapi.json`.

## Ключевые эндпоинты (сводно)

| Метод | Путь | Назначение |
| --- | --- | --- |
| POST | /api/auth/register | Регистрация |
| POST | /api/auth/login | Вход |
| POST | /api/auth/refresh | Обновление токена |
| POST | /api/auth/logout | Выход |
| POST | /api/auth/forgot-password | Сброс (ссылка в лог сервера в MVP) |
| POST | /api/auth/reset-password | Новый пароль |
| GET | /api/auth/me | Текущий пользователь |
| GET | /api/projects | Список проектов |
| POST | /api/projects | Создать проект |
| PATCH | /api/projects/:id | Обновить |
| DELETE | /api/projects/:id | Удалить (admin) |
| GET | /api/projects/:id/members | Участники |
| POST | /api/projects/:id/invite | Пригласительная ссылка (admin) |
| POST | /api/projects/invites/accept | Принять приглашение |
| GET | /api/projects/:id/boards | Список досок проекта |
| GET | /api/boards/:boardId | Доска с колонками и задачами |
| POST | /api/boards | Создать доску (admin) |
| PATCH | /api/boards/:boardId | Переименовать доску (admin) |
| DELETE | /api/boards/:boardId | Удалить доску (admin) |
| POST | /api/columns | Создать колонку (admin) |
| PATCH | /api/columns/:id | Переименовать колонку (admin) |
| PATCH | /api/columns/:id/order | Порядок колонок `{ ids }` (admin, id = boardId) |
| DELETE | /api/columns/:id | Удалить колонку (admin) |
| POST | /api/tasks | Создать задачу |
| PATCH | /api/tasks/:id | Обновить / переместить |
| DELETE | /api/tasks/:id | Удалить задачу (admin) |
| GET | /api/tasks/:id/comments | Комментарии |
| POST | /api/tasks/:id/comments | Добавить комментарий |
| GET | /api/tasks/:id/history | История |
| POST | /api/tasks/:id/checklist | Чек-лист |
| PATCH | /api/tasks/:id/checklist/:itemId | Обновить пункт |
| DELETE | /api/tasks/:id/checklist/:itemId | Удалить пункт |
| POST | /api/attachments/task/:taskId | Загрузить файлы (multipart, поле `files`) |
| GET | /api/attachments/:attachmentId/download | Скачать / `?inline=1` для превью |
| DELETE | /api/attachments/:attachmentId | Удалить вложение |
| GET | /api/events/stream?projectId= | SSE |
| GET | /api/notifications | Уведомления |
| POST | /api/notifications/read | Пометить прочитанными |

## Деплой (Amvera Cloud)

### Важно про Amvera

- **Amvera не поддерживает `docker-compose.yml`** — только классический `Dockerfile`. `docker-compose.yml` в репозитории оставлен для локального запуска/VM.
- Для сборки используется `apps/server/Dockerfile`, а путь к нему задаётся в `amvera.yml` (`build.dockerfile`). Контекст сборки — корень репозитория (папка Code).
- Переменные окружения и секреты задаются **в интерфейсе Amvera** (раздел «Переменные»), не в `amvera.yml`. На этапе сборки они недоступны; чтобы применить их — перезапустите контейнер.
- Образ собирает `@flowly/shared`, `@flowly/server`, `@flowly/web`, выполняет `prisma generate` (с временным `DATABASE_URL` внутри Dockerfile — он нужен только на этапе generate) и при старте запускает:

`npx prisma migrate deploy && node dist/index.js`

- Приложение слушает `PORT` и биндится на `0.0.0.0`. В `amvera.yml` указан `containerPort: 80`, поэтому задайте переменную `PORT=80`.
- `HTTPS_KEY`/`HTTPS_CERT` **не задавайте**: Amvera терминирует HTTPS на своём входном контроллере при добавлении доменного имени.

Файл `amvera.yml` в корне:

```yaml
meta:
  environment: docker
  toolchain:
    name: docker

build:
  dockerfile: apps/server/Dockerfile
  skip: false

run:
  containerPort: 80
  persistenceMount: /app/uploads
```

`persistenceMount: /app/uploads` — это постоянное хранилище (папка Data). Оно совпадает с `UPLOAD_DIR`, поэтому вложения не теряются при рестарте/редеплое.

### Точные переменные окружения для Amvera

Создайте их в разделе **«Переменные»** проекта. Секреты (`JWT_SECRET`, `JWT_REFRESH_SECRET`, пароль БД) лучше добавлять как **секреты**, остальные — как обычные переменные.

> Если в логах запуска видно `P1012: Environment variable not found: DATABASE_URL` — переменная не попала в контейнер приложения. Проверьте, что она добавлена именно в проекте **приложения** (не в проекте PostgreSQL), сохраните и нажмите **«Перезапустить»**. Переменные Amvera не доступны на этапе сборки, поэтому в Dockerfile для `prisma generate` используется временный `DATABASE_URL`; в рантайме нужен настоящий. Стартовый скрипт `apps/server/scripts/start.sh` теперь печатает понятную ошибку, если переменной нет.

| Переменная | Обязательность | Значение / комментарий |
| --- | --- | --- |
| `NODE_ENV` | обязательно | `production` |
| `PORT` | обязательно | `80` — должно совпадать с `run.containerPort` в `amvera.yml`. Сервер сам слушает `0.0.0.0`. |
| `DATABASE_URL` | обязательно | Internal connection string managed PostgreSQL Amvera: `postgresql://<user>:<password>@cnpg-<project_name>-rw:5432/<db_name>?schema=public`. Внутренний домен `cnpg-<project_name>-rw` берётся из вкладки «Домены» БД; проект приложения и БД должны быть в **одном регионе**. Для внутреннего соединения можно добавить `&sslmode=disable`; если подключаетесь через внешний POSTGRES-домен — используйте SSL (`sslmode=require`). Пароль передавайте секретом. |
| `JWT_SECRET` | обязательно | Длинный случайный секрет access-токенов (например `openssl rand -base64 48`). Добавьте как секрет. |
| `JWT_REFRESH_SECRET` | обязательно | Отдельный длинный секрет для refresh-токенов и сброса пароля; отличается от `JWT_SECRET`. Добавьте как секрет. |
| `APP_URL` | обязательно | Публичный адрес приложения **без слэша на конце**: `https://<translit-project>-<username>.<region>.amvera.tech` (бесплатный домен Amvera) или ваш домен. Используется в ссылках приглашений и в логах. |
| `CORS_ORIGIN` | обязательно (рекомендуется) | Тот же origin, что и `APP_URL`. API и UI отдаёт один контейнер, этого достаточно. `*` — только для теста. |
| `UPLOAD_DIR` | обязательно | `/app/uploads` — абсолютный путь, совпадающий с `persistenceMount`. Относительный `./uploads` на Amvera не подойдёт. |
| `WEB_DIST` | обычно не задавать | Dockerfile копирует сборку в `/app/apps/web/dist`; сервер находит этот путь по умолчанию (WORKDIR — `/app/apps/server`). Задавайте переменную только при изменении структуры образа. |
| `LOG_LEVEL` | опционально | `info` (по умолчанию), `warn` или `error`. |
| `RATE_LIMIT_MAX` | опционально | Лимит запросов на `/api/auth/*` в минуту, по умолчанию `5`. |
| `HTTPS_KEY` / `HTTPS_CERT` | **не задавать** | TLS обеспечивает входной контроллер Amvera. |

### PostgreSQL на Amvera

1. Создайте managed PostgreSQL: главная → **PostgreSQL** → «Создать базу данных». Задайте имя БД (например `flowly`) и пользователя (например `flowly`), пароль. Имя `postgres` зарезервировано.
2. Разместите БД и приложение в одном регионе. Во вкладке «Домены» БД возьмите внутреннее имя вида `cnpg-<project_name>-rw`.
3. Соберите `DATABASE_URL`: `postgresql://flowly:<password>@cnpg-<project_name>-rw:5432/flowly?schema=public`. Внутренняя сеть Amvera не шифруется, при необходимости добавьте `sslmode=disable`; для внешнего POSTGRES-домена — наоборот, SSL обязателен.
4. Миграции применяются автоматически при старте контейнера (`npx prisma migrate deploy`). Отдельный шаг в Amvera не нужен.
5. Демо-данные (только для теста) не обязательны: проще зарегистрироваться через UI. `npm run db:seed` требует dev-зависимость `tsx`, которой нет в production-образе, поэтому запускайте seed только локально, подключившись к внешнему POSTGRES-домену БД. В production seed не запускайте.

### Если регистрация отвечает «Не получилось выполнить запрос. Попробуем ещё раз»

Этот текст — ответ сервера с кодом **500**, то есть необработанная ошибка внутри API. Сообщение формы при этом ничего не говорит о причине, поэтому смотрите лог **«Запуск»** (не «Сборка») в проекте приложения. После нажатия кнопки «Создать аккаунт» там появится блок `unhandled request error` или `prisma error` с настоящей причиной.

Что делает стартовый скрипт `apps/server/scripts/start.sh` (обновлён):

1. печатает `DATABASE_URL` с замаскированным паролем и список миграций, попавших в образ;
2. выполняет `prisma migrate deploy` с 5 попытками;
3. печатает `prisma migrate status`;
4. запускает `scripts/check-db.mjs`: проверяет, что таблица `User` реально существует и доступна.

Типичные причины и что делать:

| В логе | Причина | Решение |
| --- | --- | --- |
| `[db-check] FAILED (P2021)` / `The table public.User does not exist` | миграции не применились к этой БД | Проверить `DATABASE_URL` (та ли база и схема), перезапустить контейнер; при необходимости применить миграции вручную |
| `Prisma Client could not locate the Query Engine for runtime "debian-openssl-3.0.x"` | Prisma-клиент сгенерирован под openssl 1.1.x | В `prisma/schema.prisma` должно быть `binaryTargets = ["native", "debian-openssl-3.0.x"]`, а в build-стадии Dockerfile установлен `openssl`. Пересобрать образ (`prisma generate` выполняется на сборке) |
| `[start] migrations in image:` пусто | в собранный образ не попала папка `prisma/migrations` | Убедиться, что папка закоммичена в git и пересобрать проект |
| `Can't reach database server` / `P1001` | неверный хост/порт или БД в другом регионе | Взять внутренний домен `cnpg-...-rw` из вкладки «Домены» БД, регион должен совпадать |
| `Authentication failed` / `P1000` | неверный пользователь/пароль в `DATABASE_URL` | Пересоздать переменную, пароль из букв и цифр |
| `[db-check] FAILED (P2022)` | в БД старая схема (часть колонок отсутствует) | Применить миграции: `npx prisma migrate deploy` |
| `[start] ERROR: migrations failed after 5 attempts` | миграция падает, например на `CREATE EXTENSION` | Скопировать текст ошибки из лога; миграции выполняются в транзакции, поэтому БД остаётся в исходном состоянии |

Проверить API вручную (PowerShell, подставьте свой домен):

```powershell
curl.exe -i -X POST "https://<домен>/api/auth/register" `
  -H "Content-Type: application/json" `
  -d "{\"name\":\"Test\",\"email\":\"test@example.com\",\"password\":\"password123\"}"
```

- `201` — регистрация работает;
- `409` — такой email уже есть;
- `429` — сработал лимит (5 запросов в минуту), подождите;
- `503` с текстом про миграции — схема БД не готова;
- `500` — смотрите лог «Запуск», там будет `unhandled request error`.


### Домен и HTTPS

Во вкладке «Домены» приложения нажмите «Добавить доменное имя» → тип подключения **HTTPS**, тип домена «Бесплатный домен Амвера» (или свой домен). После этого приложение будет доступно по `https://...amvera.tech`. Выданный адрес запишите в `APP_URL` и `CORS_ORIGIN`, затем перезапустите контейнер, чтобы переменные применились. Выдача сертификата может занять некоторое время.

### Шаги деплоя (краткий чеклист)

1. Залейте содержимое `flowly-release` в git-репозиторий Amvera (или подключите GitHub). В корне должны быть `amvera.yml` и `apps/server/Dockerfile`.
2. Создайте PostgreSQL в том же регионе, получите внутренний домен `cnpg-...-rw`.
3. В разделе «Переменные» приложения задайте все переменные из таблицы выше; `PORT=80`, `UPLOAD_DIR=/app/uploads`.
4. Добавьте HTTPS-домен; скопируйте его в `APP_URL`/`CORS_ORIGIN`.
5. Дождитесь сборки и запуска. Проверьте `https://<ваш-домен>/api/health`, `/api/docs`, затем вход/регистрацию в UI.
6. Если меняете домен или переменные — перезапустите контейнер (Amvera применяет окружение только после рестарта).

### Альтернатива: docker-compose локально / на VM

Локально можно использовать `docker-compose.yml` из корня (Postgres + сервис `server`, миграции на старте). Переменные задаются в корневом `.env` (см. `.env.example`) или в окружении shell. **На Amvera этот файл не используется.**

### Прочее

- Вложения пишутся в `/app/uploads` (папка Data Amvera). Не меняйте `persistenceMount` без переноса файлов.
- SSE и фоновые таймеры работают, пока контейнер запущен; если Amvera останавливает проект по расписанию/паузе, подписки прерываются до повторного запуска.
- Часовой пояс серверов Amvera — UTC (учитывайте при дедлайнах).

## Вне скоупа MVP

Email-рассылки, Telegram-бот, S3, мобильные приложения, аналитика/дашборды, Гант.
