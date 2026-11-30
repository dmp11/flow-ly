import { rateLimit } from 'express-rate-limit';
import { env } from '../env.js';
import { fail } from '../utils/response.js';

/** 5 попыток в минуту на /auth/* — как в техническом задании. */
export const authRateLimit = rateLimit({
  windowMs: 60_000,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    fail(res, 429, 'Слишком много попыток. Подождите минуту и попробуйте снова');
  },
});

/**
 * Обновление сессии происходит при каждой загрузке страницы и после истечения
 * access-токена, поэтому лимит здесь мягче, чем на ввод пароля.
 */
export const refreshRateLimit = rateLimit({
  windowMs: 60_000,
  limit: Math.max(env.RATE_LIMIT_MAX, 60),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    fail(res, 429, 'Слишком много обновлений сессии. Подождите минуту');
  },
});
