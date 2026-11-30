import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../env.js';

export type TokenPurpose = 'access' | 'refresh' | 'reset';

export interface AccessPayload {
  sub: string;
  email: string;
  purpose: 'access';
}

export interface RefreshPayload {
  sub: string;
  purpose: 'refresh';
  jti: string;
}

export interface ResetPayload {
  sub: string;
  purpose: 'reset';
  jti: string;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function signAccess(user: { id: string; email: string }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, purpose: 'access' } satisfies AccessPayload,
    env.JWT_SECRET,
    { expiresIn: '15m' },
  );
}

export function signRefresh(userId: string): { token: string; jti: string } {
  const jti = randomBytes(16).toString('hex');
  const token = jwt.sign(
    { sub: userId, purpose: 'refresh', jti } satisfies RefreshPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' },
  );
  return { token, jti };
}

export function signReset(userId: string): string {
  return jwt.sign(
    { sub: userId, purpose: 'reset', jti: randomBytes(16).toString('hex') } satisfies ResetPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: '30m' },
  );
}

export function verifyToken<T extends object>(
  token: string,
  kind: TokenPurpose,
  secret: string,
): T {
  const decoded = jwt.verify(token, secret) as Record<string, unknown>;
  if (decoded.purpose !== kind || typeof decoded.sub !== 'string') {
    throw new Error(`Неверный тип токена: ожидался ${kind}`);
  }
  return decoded as T;
}

export function verifyAccess(token: string): AccessPayload {
  return verifyToken<AccessPayload>(token, 'access', env.JWT_SECRET);
}

export function verifyRefresh(token: string): RefreshPayload {
  return verifyToken<RefreshPayload>(token, 'refresh', env.JWT_REFRESH_SECRET);
}

export function verifyReset(token: string): ResetPayload {
  return verifyToken<ResetPayload>(token, 'reset', env.JWT_REFRESH_SECRET);
}
