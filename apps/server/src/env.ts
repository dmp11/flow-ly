import { z } from 'zod';

const DEV_DATABASE = 'postgresql://flowly:flowly@localhost:5432/flowly?schema=public';
const DEV_SECRET = 'flowly-dev-secret-change-me-in-production';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1).default(DEV_DATABASE),
  JWT_SECRET: z.string().min(16).default(DEV_SECRET),
  JWT_REFRESH_SECRET: z.string().min(16).default(DEV_SECRET),
  APP_URL: z.string().url().default('http://localhost:3000'),
  CORS_ORIGIN: z.string().default('*'),
  UPLOAD_DIR: z.string().default('./uploads'),
  WEB_DIST: z.string().optional(),
  HTTPS_KEY: z.string().default('./certs/key.pem'),
  HTTPS_CERT: z.string().default('./certs/cert.pem'),
  LOG_LEVEL: z.string().default('info'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
});

export const env = schema.parse(process.env);

if (
  env.NODE_ENV === 'production' &&
  (env.JWT_SECRET === DEV_SECRET || env.JWT_REFRESH_SECRET === DEV_SECRET)
) {
  throw new Error('JWT_SECRET и JWT_REFRESH_SECRET должны быть заменены в production');
}
