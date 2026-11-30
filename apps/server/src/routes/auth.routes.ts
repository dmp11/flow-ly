import { Router, type CookieOptions, type Request, type Response } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@flowly/shared';
import { env } from '../env.js';
import { asyncRoute } from '../middleware/error.js';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimit, refreshRateLimit } from '../middleware/rateLimit.js';
import * as auth from '../services/auth.service.js';
import { ok } from '../utils/response.js';

const COOKIE_NAME = 'flowly_refresh';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function refreshFrom(req: Request): string | undefined {
  const bodyToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined;
  return bodyToken ?? req.cookies?.[COOKIE_NAME];
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, cookieOptions);
}

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimit,
  asyncRoute(async (req, res) => {
    const result = await auth.register(registerSchema.parse(req.body));
    setRefreshCookie(res, result.refreshToken);
    return ok(res, result, 201);
  }),
);

authRouter.post(
  '/login',
  authRateLimit,
  asyncRoute(async (req, res) => {
    const result = await auth.login(loginSchema.parse(req.body));
    setRefreshCookie(res, result.refreshToken);
    return ok(res, result);
  }),
);

authRouter.post(
  '/refresh',
  refreshRateLimit,
  asyncRoute(async (req, res) => {
    const result = await auth.refresh(refreshFrom(req));
    setRefreshCookie(res, result.refreshToken);
    return ok(res, result);
  }),
);

authRouter.post(
  '/logout',
  asyncRoute(async (req, res) => {
    await auth.logout(refreshFrom(req));
    res.clearCookie(COOKIE_NAME, cookieOptions);
    return ok(res, { ok: true });
  }),
);

authRouter.post(
  '/forgot-password',
  authRateLimit,
  asyncRoute(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    return ok(res, await auth.forgotPassword(email));
  }),
);

authRouter.post(
  '/reset-password',
  authRateLimit,
  asyncRoute(async (req, res) => {
    const { token, password } = resetPasswordSchema.parse(req.body);
    return ok(res, await auth.resetPassword(token, password));
  }),
);

authRouter.get(
  '/me',
  requireAuth(),
  asyncRoute(async (req, res) => ok(res, await auth.getMe(req.user!.id))),
);
