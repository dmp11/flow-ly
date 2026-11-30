const jsonResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
});

const bodyRef = (name: string) => ({
  required: true,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${name}` } } },
});

const idParam = (name: string) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
});

export const openapiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Flowly API',
    version: '1.0.0',
    description: 'Трекер задач Flowly. Все ответы: { success, data?, error? }',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'auth', description: 'Аутентификация' },
    { name: 'projects', description: 'Проекты и участники' },
    { name: 'boards', description: 'Доски и колонки' },
    { name: 'tasks', description: 'Задачи, комментарии, вложения' },
    { name: 'events', description: 'Server-Sent Events' },
    { name: 'notifications', description: 'Уведомления' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      ApiResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: { nullable: true },
          error: { type: 'string', nullable: true },
        },
      },
      Register: {
        type: 'object',
        required: ['email', 'password', 'name'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
          name: { type: 'string', minLength: 2 },
        },
      },
      Login: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string' },
        },
      },
      Project: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', minLength: 1 } },
      },
      Board: {
        type: 'object',
        required: ['projectId', 'name'],
        properties: {
          projectId: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
        },
      },
      Column: {
        type: 'object',
        required: ['boardId', 'name'],
        properties: {
          boardId: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
        },
      },
      Reorder: {
        type: 'object',
        required: ['ids'],
        properties: { ids: { type: 'array', items: { type: 'string', format: 'uuid' } } },
      },
      Task: {
        type: 'object',
        required: ['columnId', 'title'],
        properties: {
          columnId: { type: 'string', format: 'uuid' },
          title: { type: 'string', minLength: 1 },
          description: { type: 'string', nullable: true },
          priority: { type: 'string', enum: ['low', 'medium', 'high'] },
          deadline: { type: 'string', format: 'date-time', nullable: true },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
          watcherIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
          order: { type: 'integer', minimum: 0 },
        },
      },
      Comment: {
        type: 'object',
        required: ['text'],
        properties: { text: { type: 'string', minLength: 1 } },
      },
      Invite: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['editor'], default: 'editor' },
          expiresInDays: { type: 'integer', default: 7 },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/register': {
      tags: ['auth'],
      security: [],
      post: {
        summary: 'Регистрация',
        requestBody: bodyRef('Register'),
        responses: { 201: jsonResponse('Токены и пользователь') },
      },
    },
    '/auth/login': {
      tags: ['auth'],
      security: [],
      post: {
        summary: 'Вход',
        requestBody: bodyRef('Login'),
        responses: { 200: jsonResponse('Токены и пользователь') },
      },
    },
    '/auth/refresh': {
      tags: ['auth'],
      security: [],
      post: {
        summary: 'Обновить access-токен (ротация refresh)',
        requestBody: {
          content: {
            'application/json': { schema: { type: 'object', properties: { refreshToken: { type: 'string' } } } },
          },
        },
        responses: { 200: jsonResponse('Новые токены') },
      },
    },
    '/auth/logout': {
      tags: ['auth'],
      post: { summary: 'Выход, инвалидация refresh', responses: { 200: jsonResponse('ok') } },
    },
    '/auth/forgot-password': {
      tags: ['auth'],
      security: [],
      post: { summary: 'Ссылка восстановления (в MVP — в лог сервера)', responses: { 200: jsonResponse('ok') } },
    },
    '/auth/reset-password': {
      tags: ['auth'],
      security: [],
      post: { summary: 'Новый пароль по токену', responses: { 200: jsonResponse('ok') } },
    },
    '/auth/me': {
      tags: ['auth'],
      get: { summary: 'Текущий пользователь', responses: { 200: jsonResponse('Профиль') } },
    },
    '/projects': {
      tags: ['projects'],
      get: { summary: 'Мои проекты', responses: { 200: jsonResponse('Массив проектов') } },
      post: {
        summary: 'Создать проект (с доской и 4 колонками)',
        requestBody: bodyRef('Project'),
        responses: { 201: jsonResponse('Проект') },
      },
    },
    '/projects/{id}': {
      tags: ['projects'],
      parameters: [idParam('id')],
      patch: { summary: 'Переименовать проект (admin)', responses: { 200: jsonResponse('Проект') } },
      delete: { summary: 'Удалить проект (admin)', responses: { 200: jsonResponse('ok') } },
    },
    '/projects/{id}/members': {
      tags: ['projects'],
      parameters: [idParam('id')],
      get: { summary: 'Участники проекта', responses: { 200: jsonResponse('Участники') } },
    },
    '/projects/{id}/invite': {
      tags: ['projects'],
      parameters: [idParam('id')],
      post: {
        summary: 'Пригласительная ссылка (admin)',
        requestBody: bodyRef('Invite'),
        responses: { 200: jsonResponse('token, url, expiresAt') },
      },
    },
    '/projects/invites/accept': {
      tags: ['projects'],
      post: { summary: 'Принять приглашение', responses: { 200: jsonResponse('Проект и роль') } },
    },
    '/projects/{id}/members/role': {
      tags: ['projects'],
      parameters: [idParam('id')],
      patch: { summary: 'Сменить роль участника (admin)', responses: { 200: jsonResponse('Участник') } },
    },
    '/boards/{boardId}': {
      tags: ['boards'],
      parameters: [idParam('boardId')],
      get: { summary: 'Доска: колонки + задачи', responses: { 200: jsonResponse('BoardDTO') } },
      patch: { summary: 'Переименовать доску (admin)', responses: { 200: jsonResponse('Доска') } },
      delete: { summary: 'Удалить доску (admin)', responses: { 200: jsonResponse('ok') } },
    },
    '/boards': {
      tags: ['boards'],
      post: {
        summary: 'Создать доску (admin)',
        requestBody: bodyRef('Board'),
        responses: { 201: jsonResponse('Доска') },
      },
    },
    '/columns': {
      tags: ['boards'],
      post: {
        summary: 'Создать колонку (admin)',
        requestBody: bodyRef('Column'),
        responses: { 201: jsonResponse('Колонка') },
      },
    },
    '/columns/{id}': {
      tags: ['boards'],
      parameters: [idParam('id')],
      patch: { summary: 'Переименовать колонку (admin)', responses: { 200: jsonResponse('Колонка') } },
      delete: { summary: 'Удалить колонку (admin)', responses: { 200: jsonResponse('ok') } },
    },
    '/columns/{id}/order': {
      tags: ['boards'],
      parameters: [{ ...idParam('id'), description: 'ID доски' }],
      patch: {
        summary: 'Новый порядок колонок (admin)',
        requestBody: bodyRef('Reorder'),
        responses: { 200: jsonResponse('Колонки') },
      },
    },
    '/tasks': {
      tags: ['tasks'],
      post: {
        summary: 'Создать задачу (admin/editor)',
        requestBody: bodyRef('Task'),
        responses: { 201: jsonResponse('task, projectId') },
      },
    },
    '/tasks/{id}': {
      tags: ['tasks'],
      parameters: [idParam('id')],
      patch: {
        summary: 'Обновить задачу, в т.ч. columnId + order (admin/editor)',
        requestBody: bodyRef('Task'),
        responses: { 200: jsonResponse('task, projectId, moved') },
      },
      delete: { summary: 'Удалить задачу (admin)', responses: { 200: jsonResponse('ok') } },
    },
    '/tasks/{id}/comments': {
      tags: ['tasks'],
      parameters: [idParam('id')],
      get: { summary: 'Комментарии', responses: { 200: jsonResponse('Комментарии') } },
      post: {
        summary: 'Добавить комментарий, @имя создаёт уведомление',
        requestBody: bodyRef('Comment'),
        responses: { 201: jsonResponse('comment, task') },
      },
    },
    '/tasks/{id}/history': {
      tags: ['tasks'],
      parameters: [idParam('id')],
      get: { summary: 'История изменений', responses: { 200: jsonResponse('История') } },
    },
    '/tasks/{id}/checklist': {
      tags: ['tasks'],
      parameters: [idParam('id')],
      post: { summary: 'Добавить пункт чек-листа', responses: { 201: jsonResponse('Задача') } },
    },
    '/tasks/{id}/checklist/{itemId}': {
      tags: ['tasks'],
      parameters: [idParam('id'), idParam('itemId')],
      patch: { summary: 'Отметить/переименовать пункт', responses: { 200: jsonResponse('Задача') } },
      delete: { summary: 'Удалить пункт', responses: { 200: jsonResponse('Задача') } },
    },
    '/attachments/task/{taskId}': {
      tags: ['tasks'],
      parameters: [idParam('taskId')],
      post: {
        summary: 'Загрузить до 10 файлов, по 50 МБ каждый (multipart/form-data)',
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } },
            },
          },
        },
        responses: { 201: jsonResponse('Вложения') },
      },
    },
    '/attachments/{attachmentId}/download': {
      tags: ['tasks'],
      parameters: [idParam('attachmentId'), { name: 'inline', in: 'query', schema: { type: 'string' } }],
      get: { summary: 'Скачать или открыть превью', responses: { 200: { description: 'Файл' } } },
    },
    '/attachments/{attachmentId}': {
      tags: ['tasks'],
      parameters: [idParam('attachmentId')],
      delete: { summary: 'Удалить вложение', responses: { 200: jsonResponse('ok') } },
    },
    '/events/stream': {
      tags: ['events'],
      parameters: [
        { name: 'projectId', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
        { name: 'token', in: 'query', required: false, schema: { type: 'string' }, description: 'Access-токен для EventSource' },
      ],
      get: {
        summary: 'SSE-поток проекта',
        responses: { 200: { description: 'text/event-stream', content: { 'text/event-stream': { schema: { type: 'string' } } } } },
      },
    },
    '/notifications': {
      tags: ['notifications'],
      get: { summary: 'Уведомления текущего пользователя', responses: { 200: jsonResponse('Уведомления') } },
    },
    '/notifications/read': {
      tags: ['notifications'],
      post: { summary: 'Отметить прочитанными', responses: { 200: jsonResponse('ok') } },
    },
  },
};
