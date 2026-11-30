# Flowly — трекер задач для проектной команды (MVP)

MVP по техническому заданию `Flowly_TZ_v1.3.md`, визуальный стиль — по `flowly_brandbook.html` (изд. 3.0).

## Что внутри

- **apps/web** — фронтенд (React 18 + Vite + TypeScript). Канбан на dnd-kit, SSE, оптимистичные drag-and-drop, карточка задачи с комментариями/вложениями/историей/чек-листом.
- **apps/server** — бэкенд (Node.js 20 + Express + TypeScript), API `/api/*`, SSE `GET /api/events/stream`, загрузка файлов в локальную директорию.
- **packages/shared** — общие Zod-схемы, типы и дизайн-токены.
- **docker-compose.yml** — PostgreSQL + сервер (сервер раздаёт собранный фронтенд и выполняет `prisma migrate deploy` при старте).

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

## Деплой (Railway / контейнер)

### Рекомендуемый вариант: один сервис приложения из Dockerfile (сервер отдаёт собранный web)

Контекст сборки — **корень репозитория** (`flowly-release`), Dockerfile: `apps/server/Dockerfile`. Образ собирает `@flowly/shared`, `@flowly/server`, `@flowly/web`, выполняет `prisma generate`, копирует статику в образ и при старте контейнера запускает:

`npx prisma migrate deploy && node dist/index.js`

Сервер слушает `PORT` (по умолчанию `3000`). В production обычно не задают `HTTPS_KEY`/`HTTPS_CERT`: Railway терминирует HTTPS на своём edge, приложение работает по HTTP внутри.

### Точные переменные окружения для Railway (сервис приложения)

Задайте в Variables сервиса (обязательно для продакшена):

| Переменная | Обязательность | Значение / комментарий |
| --- | --- | --- |
| `NODE_ENV` | обязательно | `production` |
| `PORT` | обычно автоматически | Railway подставляет порт; приложение его читает из `PORT`. Явно задавать не обязательно, если не требуется фиксированное значение. |
| `DATABASE_URL` | обязательно | Строка подключения PostgreSQL от Railway (Postgres plugin / reference). Пример формата: `postgresql://USER:PASSWORD@HOST:PORT/railway?schema=public`. Используйте переменную из Railway, не хардкодьте пароль в репозитории. |
| `JWT_SECRET` | обязательно | Длинный случайный секрет (access-токены). Сгенерируйте, например: `openssl rand -base64 48`. |
| `JWT_REFRESH_SECRET` | обязательно | Отдельный длинный случайный секрет (refresh и сброс пароля). Отличается от `JWT_SECRET`. |
| `APP_URL` | обязательно | Публичный URL приложения **без слэша в конце**, например `https://your-app.up.railway.app`. Используется в ссылках приглашений и в логике приложения; должен совпадать с доменом, который открывают пользователи. |
| `CORS_ORIGIN` | обязательно (рекомендуется) | Для одного фронта укажите точный origin, например `https://your-app.up.railway.app`. Если по какой-то причине нужен широкий доступ (не рекомендуется), можно `*` — учтите риски безопасности. |
| `WEB_DIST` | обычно не нужно задавать | В образе уже выставлено в Dockerfile/CMD контексте сборки путь `/app/apps/web/dist`. Задавать вручную не обязательно, если не меняли структуру образа. |
| `UPLOAD_DIR` | опционально | По умолчанию в коде `./uploads`. В контейнере при необходимости задайте путь на смонтированный volume, например `/app/uploads` (и подключите volume в Railway), иначе файлы могут не сохраняться между перезапусками. |
| `LOG_LEVEL` | опционально | `info` (по умолчанию в docker-compose в примере) или `warn`/`error`. |
| `RATE_LIMIT_MAX` | опционально | Лимит запросов в минуту на `/api/auth/*` (по умолчанию `5`). |
| `HTTPS_KEY` / `HTTPS_CERT` | не задавать на Railway | Не указывайте: HTTPS обеспечивает Railway. Задавать только если сами терминируете TLS вне Railway. |

### База данных PostgreSQL на Railway

1. Создайте сервис **PostgreSQL** в том же проекте Railway.
2. В сервисе приложения добавьте переменную `DATABASE_URL` (reference к переменной БД Railway). Убедитесь, что в строке указан `schema=public`, если это не задано провайдером — добавьте `?schema=public` при необходимости.
3. Миграции применяются автоматически при каждом старте контейнера командой `prisma migrate deploy` (см. Dockerfile). Дополнительно выполнять миграции вручную обычно не нужно; если нужно — выполните в shell сервиса:  
   `cd apps/server && npx prisma migrate deploy`

Опционально (демо-данные, только для тестового окружения): `npm run db:seed` из корня репозитория в среде с тем же `DATABASE_URL` (локально или временно в job). В production seed не запускайте без необходимости.

### Шаги деплоя (краткий чеклист)

1. Репозиторий с содержимым `flowly-release` (или корень монорепо с теми же путями) подключён к Railway.
2. Создан PostgreSQL, в приложении задана `DATABASE_URL`.
3. В приложении заданы `NODE_ENV=production`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `APP_URL` (ваш `https://...`), `CORS_ORIGIN` (тот же origin или согласованный список).
4. Настройка сборки: **Dockerfile** `apps/server/Dockerfile`, **Build context** — корень репозитория.
5. После деплоя проверьте: `https://<ваш-домен>/api/health`, затем вход/регистрацию в UI.

### Альтернатива: docker-compose локально / на VM

Локально можно использовать `docker-compose.yml` из корня (`Postgres` + сервис `server`, миграции на старте). Переменные для compose можно задать в корневом `.env` (см. `.env.example`) или в окружении shell. Это **не** обязательный путь для Railway (Railway обычно деплоит один сервис из Dockerfile/репозитория).

### Прочее

- Файлы вложений хранятся на диске контейнера в `UPLOAD_DIR` (по умолчанию `./uploads` внутри процесса). Для устойчивого хранения подключите **Volume** в Railway и задайте `UPLOAD_DIR`, например `/app/uploads`.
- Если меняете домен, обязательно обновите `APP_URL` и при необходимости `CORS_ORIGIN`.

## Вне скоупа MVP

## Вне скоупа MVP

Email-рассылки, Telegram-бот, S3, мобильные приложения, аналитика/дашборды, Гант. 
