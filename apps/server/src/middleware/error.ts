import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError, isAppError } from '../errors.js';
import { logger } from '../logger.js';
import { fail } from '../utils/response.js';

export function notFoundMiddleware(req: Request, res: Response): Response {
  return fail(res, 404, 'Такого маршрута нет. Проверьте адрес', { path: req.path });
}

export function errorMiddleware(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (isAppError(error)) {
    return fail(res, error.statusCode, error.message, error.details);
  }

  if (error instanceof ZodError) {
    return fail(res, 400, 'Проверьте поля формы', error.flatten());
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return fail(res, 409, 'Такое значение уже занято');
    if (error.code === 'P2025') return fail(res, 404, 'Запись не найдена или уже удалена');
    if (error.code === 'P2003') return fail(res, 400, 'Связанная запись не найдена');
    if (error.code === 'P2021' || error.code === 'P2022') {
      logger.error({ code: error.code, meta: error.meta, path: req.path }, 'database schema is not migrated');
      return fail(
        res,
        503,
        'База данных не готова: миграции не применены. Перезапустите контейнер и проверьте лог «Запуск»',
        { code: error.code },
      );
    }
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError && error.code.startsWith('P1'))
  ) {
    logger.error({ err: error, path: req.path }, 'database is unreachable');
    return fail(
      res,
      503,
      'Нет соединения с базой данных. Проверьте DATABASE_URL и что БД в том же регионе',
    );
  }

  if (error instanceof SyntaxError && 'body' in error) {
    return fail(res, 400, 'Некорректный JSON');
  }

  if (error instanceof Error && error.name === 'MulterError') {
    const message = error.message.includes('File too large')
      ? 'Файл больше 50 МБ'
      : 'Слишком много файлов — максимум 10';
    return fail(res, 400, message);
  }

  if (error instanceof Error && error.name === 'JsonWebTokenError') {
    return fail(res, 401, 'Токен недействителен. Войдите заново');
  }
  if (error instanceof Error && error.name === 'TokenExpiredError') {
    return fail(res, 401, 'Сессия закончилась. Обновите токен');
  }

  logger.error(
    { err: error instanceof Error ? { message: error.message, stack: error.stack } : error, path: req.path },
    'unhandled request error',
  );
  return fail(res, 500, 'Не получилось выполнить запрос. Попробуем ещё раз');
}

export function asyncRoute<T extends Request>(
  handler: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req as T, res, next).catch(next);
  };
}

export { AppError };
