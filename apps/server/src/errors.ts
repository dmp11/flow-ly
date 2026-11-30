export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'bad_request', message, details);
export const unauthorized = (message = 'Нужно войти в аккаунт') =>
  new AppError(401, 'unauthorized', message);
export const forbidden = (message = 'У вас нет прав на это действие') =>
  new AppError(403, 'forbidden', message);
export const notFound = (message = 'Не нашли то, что искали') =>
  new AppError(404, 'not_found', message);
export const conflict = (message = 'Такое уже есть') =>
  new AppError(409, 'conflict', message);
export const tooMany = (message = 'Слишком много запросов. Немного подождём') =>
  new AppError(429, 'too_many_requests', message);

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
